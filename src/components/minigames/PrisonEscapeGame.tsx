"use client";
// Prison escape maze. The guard takes two greedy steps per move of mine: lure it into dead ends.
import { useCallback, useEffect, useState } from "react";
import { Btn, Pill, cx } from "@/components/ui";
import { E, N, S, W, canMove, dirTo, escapeMove, generateMaze, hasWall, same, startEscape, type Dir, type EscapeState } from "@/engine/systems/maze";

export interface PrisonEscapeProps {
  seed: number;
  size: number;
  /** auto-resolve odds 0..100 shown on the skip button */
  autoOdds: number;
  onFinish: (won: boolean) => void;
  onAuto: () => void;
  onCancel: () => void;
}

const KEY_DIR: Record<string, Dir> = { ArrowUp: N, ArrowRight: E, ArrowDown: S, ArrowLeft: W, w: N, d: E, s: S, a: W };

export default function PrisonEscapeGame({ seed, size, autoOdds, onFinish, onAuto, onCancel }: PrisonEscapeProps) {
  const [st, setSt] = useState<EscapeState>(() => startEscape(generateMaze(seed, size)));
  const m = st.maze;

  const move = useCallback((d: Dir | null) => setSt((prev) => escapeMove(prev, d)), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        move(null);
        return;
      }
      const d = KEY_DIR[e.key];
      if (d === undefined) return;
      e.preventDefault();
      move(d);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move]);

  const playing = st.status === "playing";
  const wallPx = 3;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 px-1 text-sm">
        <Pill tone="neutral">Moves: {st.moves}</Pill>
        <Pill tone="gold">👮 moves 2 for every 1</Pill>
        {st.guardStuck && playing ? <Pill tone="good">Guard is stuck!</Pill> : null}
      </div>

      <div className="relative mx-auto w-full max-w-[340px]">
        <div
          className="grid overflow-hidden rounded-xl bg-zinc-900 p-1"
          style={{ gridTemplateColumns: `repeat(${m.w}, minmax(0, 1fr))` }}
          role="grid"
          aria-label="Escape maze"
        >
          {Array.from({ length: m.w * m.h }, (_, i) => {
            const r = Math.floor(i / m.w);
            const c = i % m.w;
            const pos = { r, c };
            const isP = same(pos, st.player);
            const isG = same(pos, st.guard);
            const isX = same(pos, m.exit);
            const d = dirTo(st.player, pos);
            const tappable = playing && d !== null && canMove(m, st.player, d);
            const wall = (dir: Dir) => (hasWall(m, pos, dir) && !(isX && dir === m.exitSide) ? `${wallPx}px solid rgb(161 161 170)` : "1px solid rgba(255,255,255,0.05)");
            return (
              <button
                key={i}
                type="button"
                disabled={!tappable}
                onClick={() => d !== null && move(d)}
                aria-label={isP ? "Me" : isG ? "Guard" : isX ? "Exit" : `Cell ${r + 1}, ${c + 1}`}
                className={cx(
                  "relative grid aspect-square place-items-center text-xl transition-colors sm:text-2xl",
                  isX ? "bg-emerald-500/25" : "bg-zinc-800/60",
                  tappable && "bg-amber-300/15 hover:bg-amber-300/30",
                )}
                style={{ borderTop: wall(N), borderRight: wall(E), borderBottom: wall(S), borderLeft: wall(W) }}
              >
                {isP && isG ? "💥" : isP ? "🏃" : isG ? "👮" : isX ? "🚪" : null}
              </button>
            );
          })}
        </div>

        {!playing ? (
          <div className="pop-in absolute inset-0 grid place-items-center rounded-xl bg-black/75 p-4 text-center">
            <div>
              <div className="text-5xl">{st.status === "won" ? "🌙" : "🚨"}</div>
              <p className="mt-2 text-lg font-bold">{st.status === "won" ? "I made it out!" : "The guard got me."}</p>
              <p className="mb-3 text-sm text-white/60">{st.status === "won" ? "Freedom smells like cut grass." : "Failed escapes add time and tighten security."}</p>
              <Btn variant={st.status === "won" ? "good" : "danger"} onClick={() => onFinish(st.status === "won")}>
                {st.status === "won" ? "Run!" : "Back to my cell"}
              </Btn>
            </div>
          </div>
        ) : null}
      </div>

      {playing ? (
        <>
          <div className="mx-auto grid w-44 grid-cols-3 gap-1.5">
            <span />
            <Btn small variant="secondary" onClick={() => move(N)}>↑</Btn>
            <span />
            <Btn small variant="secondary" onClick={() => move(W)}>←</Btn>
            <Btn small variant="ghost" onClick={() => move(null)}>wait</Btn>
            <Btn small variant="secondary" onClick={() => move(E)}>→</Btn>
            <span />
            <Btn small variant="secondary" onClick={() => move(S)}>↓</Btn>
            <span />
          </div>
          <p className="px-2 text-center text-xs text-white/50">
            Tap a highlighted cell or use the arrow keys (space = wait). The guard always moves toward me, bigger gap first, and can&apos;t think around walls. Use that.
          </p>
          <div className="flex gap-2">
            <Btn full variant="secondary" onClick={onCancel}>Not now</Btn>
            <Btn full variant="ghost" onClick={onAuto}>Auto-resolve ({autoOdds}%)</Btn>
          </div>
        </>
      ) : null}
    </div>
  );
}
