"use client";
// Birthday "Year in review": a slim banner pinned to the top of the journal after each +1 year.
// Never blocks popups and needs no click: it fades by itself (hover/focus pauses it) or can be dismissed.
import { useEffect, useState } from "react";
import { fmtMoney } from "@/engine/core";
import { useGame } from "@/lib/store";
import type { RecapDelta, YearRecap as Recap } from "@/lib/timeline";
import { cx } from "@/components/ui";

const SHOW_MS = 8000;
const FADE_MS = 700;

function compactMoney(n: number): string {
  const a = Math.abs(n);
  if (a >= 10_000 && a < 1_000_000) return `${n < 0 ? "-" : ""}$${Math.round(a / 1000)}k`;
  return fmtMoney(n);
}

function Chip({ x }: { x: RecapDelta }) {
  const v = x.money ? compactMoney(Math.abs(x.d)) : Math.abs(x.d);
  return (
    <span
      title={`${x.label} ${x.d > 0 ? "+" : "−"}${v}`}
      className={cx("inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums", x.good ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300")}
    >
      <span aria-hidden>{x.emoji}</span>
      <span aria-hidden>{x.d > 0 ? "▲" : "▼"}</span>
      <span className="sr-only">
        {x.label} {x.d > 0 ? "up" : "down"}
      </span>
      {v}
    </span>
  );
}

function Banner({ r, onDismiss, busy }: { r: Recap; onDismiss: () => void; busy: boolean }) {
  const [fading, setFading] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    // the clock only runs while nothing covers the journal, so the recap isn't missed behind a popup
    if (paused || busy) return;
    const t1 = setTimeout(() => setFading(true), SHOW_MS);
    const t2 = setTimeout(onDismiss, SHOW_MS + FADE_MS);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [paused, busy, onDismiss]);

  const pause = () => {
    setPaused(true);
    setFading(false);
  };

  return (
    <div
      role="status"
      onMouseEnter={pause}
      onFocus={pause}
      onMouseLeave={() => setPaused(false)}
      className={cx(
        "pop-in sticky top-0 z-10 mb-2 flex items-start gap-2 rounded-2xl border border-white/10 bg-[var(--panel)]/95 px-3 py-2 shadow-lg backdrop-blur transition-opacity",
        fading && "opacity-0",
      )}
      style={{ transitionDuration: `${FADE_MS}ms` }}
    >
      <span className="text-lg leading-6" aria-hidden>
        {r.emoji}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold text-white/80">
          Year in review <span className="font-normal text-white/45">· {r.headline} · now {r.age}</span>
        </div>
        {r.deltas.length ? (
          <div className="mt-1 flex flex-wrap gap-1">
            {r.deltas.map((x) => (
              <Chip key={x.key} x={x} />
            ))}
          </div>
        ) : (
          <div className="mt-0.5 text-[11px] text-white/45">Nothing moved. Not a single stat. Suspicious.</div>
        )}
      </div>
      <button onClick={onDismiss} aria-label="Dismiss year in review" className="-mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-white/40 hover:bg-white/10 hover:text-white/80">
        ✕
      </button>
    </div>
  );
}

export default function YearRecap() {
  const recap = useGame((g) => g.recap);
  const dismiss = useGame((g) => g.dismissRecap);
  const busy = useGame((g) => !!g.state && (g.state.queue.length > 0 || g.state.notices.length > 0));
  if (!recap) return null;
  return <Banner key={recap.age} r={recap} onDismiss={dismiss} busy={busy} />;
}
