"use client";
// Burglary floor-plan minigame: sneak in, grab loot, get back to the door before anyone notices.
import { useCallback, useEffect, useState } from "react";
import { Bar, Btn, Money, Pill, cx } from "@/components/ui";
import { bdirTo, bsame, burglaryStep, canStep, generateBurglary, tileAt, type BDir, type BurglaryState } from "@/engine/systems/burglaryMap";

export interface BurglaryProps {
  seed: number;
  tier: 1 | 2 | 3;
  dog: boolean;
  ownerHome: boolean;
  autoOdds: number;
  onFinish: (r: { caught: boolean; loot: number }) => void;
  onAuto: () => void;
  onCancel: () => void;
}

const KEY_DIR: Record<string, BDir> = { ArrowUp: "up", ArrowRight: "right", ArrowDown: "down", ArrowLeft: "left", w: "up", d: "right", s: "down", a: "left" };

export default function BurglaryGame({ seed, tier, dog, ownerHome, autoOdds, onFinish, onAuto, onCancel }: BurglaryProps) {
  const [st, setSt] = useState<BurglaryState>(() => generateBurglary(seed, tier, { dog, ownerHome }));
  const lv = st.level;
  const move = useCallback((d: BDir) => setSt((prev) => burglaryStep(prev, d)), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const d = KEY_DIR[e.key];
      if (!d) return;
      e.preventDefault();
      move(d);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move]);

  const playing = st.status === "playing";
  const watched = new Set(lv.watched);
  const lootLeft = lv.loot.filter((l) => !l.taken).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 px-1 text-sm">
        <Pill tone="gold">
          💰 <Money n={st.loot} className="ml-1" />
        </Pill>
        <Pill>{lootLeft} item{lootLeft === 1 ? "" : "s"} left</Pill>
        {st.alarm !== null ? <Pill tone="bad">🚨 Cops in {st.alarm}</Pill> : null}
        {st.owner ? <Pill tone={st.owner.awake ? "bad" : "neutral"}>{st.owner.awake ? "😠 Owner awake" : "😴 Owner asleep"}</Pill> : null}
      </div>
      <div className="px-1">
        <Bar label="Noise" emoji="🔊" value={st.noise} color={st.noise >= 70 ? "bg-rose-500" : st.noise >= 40 ? "bg-amber-400" : "bg-emerald-400"} />
      </div>

      <div className="relative mx-auto w-full max-w-[340px]">
        <div className="grid overflow-hidden rounded-xl bg-black/40 p-1" style={{ gridTemplateColumns: `repeat(${lv.w}, minmax(0, 1fr))` }} role="grid" aria-label="House floor plan">
          {Array.from({ length: lv.w * lv.h }, (_, i) => {
            const r = Math.floor(i / lv.w);
            const c = i % lv.w;
            const pos = { r, c };
            const t = tileAt(lv, pos);
            const isP = bsame(pos, st.player);
            const isDog = !!st.dog && bsame(pos, st.dog);
            const isOwner = !!st.owner && bsame(pos, st.owner.pos);
            const cam = lv.cameras.find((k) => bsame(k.pos, pos));
            const loot = lv.loot.find((l) => !l.taken && bsame(l.pos, pos));
            const d = bdirTo(st.player, pos);
            const tappable = playing && d !== null && canStep(st, pos);
            let icon: string | null = null;
            if (isP) icon = "🥷";
            else if (isOwner) icon = st.owner!.awake ? "😠" : "😴";
            else if (isDog) icon = "🐕";
            else if (cam) icon = "📹";
            else if (loot) icon = loot.emoji;
            else if (t === "D") icon = "🚪";
            return (
              <button
                key={i}
                type="button"
                disabled={!tappable}
                onClick={() => d && move(d)}
                title={loot ? `${loot.name}` : undefined}
                aria-label={loot ? loot.name : t === "#" ? "Wall" : t === "D" ? "Front door" : "Floor"}
                className={cx(
                  "grid aspect-square place-items-center text-lg transition-colors sm:text-xl",
                  t === "#" ? "bg-zinc-700" : t === "D" ? "bg-emerald-600/40" : watched.has(r * lv.w + c) ? "bg-rose-500/25" : "bg-amber-950/60",
                  tappable && "ring-2 ring-inset ring-amber-300/60 hover:bg-amber-300/25",
                )}
              >
                {icon}
              </button>
            );
          })}
        </div>

        {!playing ? (
          <div className="pop-in absolute inset-0 grid place-items-center rounded-xl bg-black/75 p-4 text-center">
            <div>
              <div className="text-5xl">{st.status === "escaped" ? (st.loot > 0 ? "💰" : "🏃") : "🚔"}</div>
              <p className="mt-2 text-lg font-bold">{st.status === "escaped" ? (st.loot > 0 ? "Clean getaway!" : "Out empty-handed") : "Caught!"}</p>
              <p className="mb-3 text-sm text-white/60">{st.msg}</p>
              <Btn variant={st.status === "escaped" ? "good" : "danger"} onClick={() => onFinish({ caught: st.status === "caught", loot: st.status === "caught" ? 0 : st.loot })}>
                {st.status === "escaped" ? "Pawn the loot" : "Face the music"}
              </Btn>
            </div>
          </div>
        ) : null}
      </div>

      {playing ? (
        <>
          <p className="min-h-[1.25rem] px-2 text-center text-sm text-white/70">{st.msg}</p>
          <div className="mx-auto grid w-40 grid-cols-3 gap-1.5">
            <span />
            <Btn small variant="secondary" onClick={() => move("up")}>↑</Btn>
            <span />
            <Btn small variant="secondary" onClick={() => move("left")}>←</Btn>
            <span />
            <Btn small variant="secondary" onClick={() => move("right")}>→</Btn>
            <span />
            <Btn small variant="secondary" onClick={() => move("down")}>↓</Btn>
            <span />
          </div>
          <p className="px-2 text-center text-xs text-white/50">
            Tap a highlighted tile or use the arrow keys. Red tiles are watched by cameras. Noise wakes the owner; at 100 someone calls the cops. Step back on the 🚪 to leave.
          </p>
          <div className="flex gap-2">
            <Btn full variant="secondary" onClick={onCancel}>Back off</Btn>
            <Btn full variant="ghost" onClick={onAuto}>Auto-resolve ({autoOdds}%)</Btn>
          </div>
        </>
      ) : null}
    </div>
  );
}
