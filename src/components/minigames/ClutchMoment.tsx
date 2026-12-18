"use client";
// The Clutch Moment popup. EventModal hands the "clutch-moment" event to this component, which shows
// the setup, then either launches the sport's minigame or lets the moment pass (auto-resolved by rating).
// Only the player's inputs go into the engine (playClutch); the engine re-judges them deterministically.
import { useMemo, useState } from "react";
import { Modal, Pill } from "@/components/ui";
import { fillText } from "@/engine/core";
import { currentEvent, eventText } from "@/engine/events";
import type { GameState } from "@/engine/types";
import { useGame } from "@/lib/store";
import { playClutch, specOf } from "@/systems/clutch";
import { Fx } from "@/components/activities/kit";
import FourthDown from "./FourthDown";
import FreeThrows from "./FreeThrows";
import PenaltyKick from "./PenaltyKick";
import { useKeys } from "./clutchKit";

const GAME_NAME = { soccer: "Penalty kick", football: "Fourth & goal", basketball: "Free throws" } as const;
const EMOJI = { soccer: "⚽", football: "🏈", basketball: "🏀" } as const;

/** Mount with key={pending uid}. `onPass` resolves the "let the moment pass" choice. */
export default function ClutchMoment({ s, onPass }: { s: GameState; onPass: () => void }) {
  const act = useGame((g) => g.act);
  const cur = useMemo(() => currentEvent(s), [s]);
  const [playing, setPlaying] = useState(false);
  const vars = cur?.pending.vars;
  const spec = useMemo(() => specOf(vars ?? {}), [vars]);
  useKeys(!!cur && !playing, (k) => {
    if (k === "1" || k === "Enter") setPlaying(true);
    else if (k === "2") onPass();
  });
  if (!cur || !vars) return null;
  const { def, ctx } = cur;
  const derby = vars.kind === "derby";
  const finish = (input: number[]) => act((d) => void playClutch(d, input));

  return (
    <Modal wide>
      <Fx />
      <div className="bg-gradient-to-br from-amber-400/25 via-transparent to-pink-500/25 px-5 pb-4 pt-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="text-4xl">{EMOJI[spec.sport]}</div>
          <span className="rounded-full bg-black/30 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200">{derby ? "⚔️ Derby day" : "⏱️ Clutch moment"}</span>
        </div>
        <h2 className="text-xl font-black tracking-wide">{fillText(def.title ?? "", ctx)}</h2>
        {!playing ? <p className="mt-1.5 text-[15px] leading-relaxed text-white/90">{eventText(def, ctx)}</p> : null}
      </div>
      <div className="p-4">
        {playing ? (
          spec.sport === "soccer" ? (
            <PenaltyKick spec={spec} onDone={finish} />
          ) : spec.sport === "football" ? (
            <FourthDown spec={spec} onDone={finish} />
          ) : (
            <FreeThrows spec={spec} onDone={finish} />
          )
        ) : (
          <div className="space-y-2">
            <div className="mb-1 flex flex-wrap gap-2">
              <Pill tone="gold">My rating {spec.rating}</Pill>
              <Pill tone="neutral">Opponent {spec.opp}</Pill>
              {spec.final ? <Pill tone="bad">🏆 Final</Pill> : null}
              {derby ? <Pill tone="bad">⚔️ vs {String(vars.opp)}</Pill> : null}
              {derby && Number(vars.trash) === 1 ? <Pill tone="gold">🗣️ Trash talk: stakes up</Pill> : null}
            </div>
            <button
              type="button"
              onClick={() => setPlaying(true)}
              className="flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-amber-400 to-pink-500 px-4 py-3 text-left font-bold text-black transition active:scale-[0.99]"
            >
              <span className="text-xl">🎯</span>
              <span className="flex-1">
                {fillText(String(vars.stepLabel ?? "Step up"), ctx)}
                <span className="block text-xs font-semibold text-black/60">{GAME_NAME[spec.sport]} minigame · under 20 seconds</span>
              </span>
              <span className="hidden text-xs text-black/40 sm:inline">1</span>
            </button>
            <button
              type="button"
              onClick={onPass}
              className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-left font-semibold transition hover:bg-white/10 active:scale-[0.99]"
            >
              <span className="text-xl">🎲</span>
              <span className="flex-1">
                Let the moment pass
                <span className="block text-xs font-normal text-white/50">Auto-resolve on my rating: {Number(vars.odds) || 0}% to come through</span>
              </span>
              <span className="hidden text-xs text-white/30 sm:inline">2</span>
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
