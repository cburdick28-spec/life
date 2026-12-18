"use client";
// The choice popup for the first queued event.
import { useEffect, useMemo } from "react";
import { currentEvent, eventText, visibleChoices } from "@/engine/events";
import { fillText } from "@/engine/core";
import type { GameState } from "@/engine/types";
import { Avatar, Modal } from "@/components/ui";
import ClutchMoment from "@/components/minigames/ClutchMoment";
import { isClutchEvent } from "@/systems/clutch";

export default function EventModal({ s, onChoose, onFate }: { s: GameState; onChoose: (index: number) => void; onFate: () => void }) {
  const cur = useMemo(() => currentEvent(s), [s]);
  const choices = useMemo(() => (cur ? visibleChoices(cur.def, cur.ctx) : []), [cur]);

  const clutch = isClutchEvent(cur?.def.id);

  useEffect(() => {
    if (clutch) return; // the clutch popup handles its own keys
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= choices.length) {
        e.preventDefault();
        onChoose(choices[n - 1].index);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choices, onChoose, clutch]);

  if (!cur) {
    // orphaned queue item: let the player clear it
    return (
      <Modal>
        <div className="p-5 text-center">
          <p className="mb-4 text-white/70">The moment passed.</p>
          <button className="rounded-xl bg-white/10 px-4 py-2 font-bold" onClick={onFate}>
            Continue
          </button>
        </div>
      </Modal>
    );
  }

  if (clutch) return <ClutchMoment key={cur.pending.uid} s={s} onPass={() => onChoose(1)} />;

  const { def, ctx } = cur;
  const npc = ctx.npc;
  return (
    <Modal>
      <div className="bg-gradient-to-br from-pink-500/25 via-transparent to-amber-400/20 px-5 pb-4 pt-5">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="text-4xl">{def.emoji ?? (npc ? "" : "❓")}</div>
          {def.tag ? <span className="rounded-full bg-black/30 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white/70">{def.tag}</span> : null}
        </div>
        {npc ? (
          <div className="mb-2 flex items-center gap-2">
            <Avatar gender={npc.gender} age={npc.age} size={32} />
            <span className="text-sm text-white/70">
              {npc.first} {npc.last}
            </span>
          </div>
        ) : null}
        {def.title ? <h2 className="text-xl font-black tracking-wide">{fillText(def.title, ctx)}</h2> : null}
        <p className="mt-1.5 text-[15px] leading-relaxed text-white/90">{eventText(def, ctx)}</p>
      </div>
      <div className="space-y-2 p-4">
        {choices.map(({ choice, index }, i) => (
          <button
            key={index}
            onClick={() => onChoose(index)}
            className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-left font-semibold transition hover:bg-white/10 active:scale-[0.99]"
          >
            <span className="text-xl">{choice.emoji ?? "👉"}</span>
            <span className="flex-1">{fillText(choice.label, ctx)}</span>
            <span className="hidden text-xs text-white/30 sm:inline">{i + 1}</span>
          </button>
        ))}
        <button onClick={onFate} className="w-full rounded-2xl px-4 py-2 text-sm font-semibold text-white/50 hover:bg-white/5">
          🎲 Let fate decide
        </button>
      </div>
    </Modal>
  );
}
