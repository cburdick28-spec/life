"use client";
// The life journal. Past years fold into one line; current year stays open at the bottom.
import { useEffect, useRef, useState } from "react";
import { fmtMoney } from "@/engine/core";
import type { GameState, LogEntry, LogYear, StatKey } from "@/engine/types";
import { cx } from "@/components/ui";
import YearRecap from "./YearRecap";

const EMO: Record<StatKey, string> = { happiness: "😊", health: "❤️", smarts: "🧠", looks: "✨" };
const OPEN_RECENT = 3;

function Deltas({ e }: { e: LogEntry }) {
  const parts = Object.entries(e.deltas ?? {}).filter(([, v]) => v) as [StatKey, number][];
  if (!parts.length && !e.money) return null;
  return (
    <span className="ml-1 inline-flex flex-wrap gap-1 align-middle">
      {parts.map(([k, v]) => (
        <span key={k} className={cx("rounded-md px-1 text-[10px] font-bold", v > 0 ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300")}>
          {EMO[k]} {v > 0 ? "+" : ""}
          {v}
        </span>
      ))}
      {e.money ? (
        <span className={cx("rounded-md px-1 text-[10px] font-bold", e.money > 0 ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300")}>
          {e.money > 0 ? "+" : ""}
          {fmtMoney(e.money)}
        </span>
      ) : null}
    </span>
  );
}

function YearBlock({ y, open, onToggle, current }: { y: LogYear; open: boolean; onToggle: () => void; current: boolean }) {
  const headline = y.entries.find((e) => e.tone === "major") ?? y.entries[0];
  return (
    <div id={`age-${y.age}`} className={cx("rise rounded-2xl border px-3 py-2", current ? "border-white/15 bg-white/[0.06]" : "border-white/5 bg-white/[0.02]")}>
      <button onClick={onToggle} className="flex w-full items-center gap-2 text-left" aria-expanded={open}>
        <span className={cx("rounded-lg px-2 py-0.5 text-xs font-black", current ? "bg-gradient-to-r from-amber-400 to-pink-500 text-black" : "bg-white/10 text-white/70")}>Age {y.age}</span>
        <span className="text-[11px] text-white/35">{y.year}</span>
        {!open && headline ? <span className="min-w-0 flex-1 truncate text-sm text-white/50">{headline.text}</span> : <span className="flex-1" />}
        {!current ? <span className="text-xs text-white/30">{open ? "▾" : `▸ ${y.entries.length}`}</span> : null}
      </button>
      {open ? (
        <ul className="mt-1.5 space-y-1">
          {y.entries.map((e, i) => (
            <li
              key={i}
              className={cx(
                "text-[15px] leading-snug",
                e.tone === "good" && "text-emerald-200",
                e.tone === "bad" && "text-rose-200",
                e.tone === "major" && "font-semibold text-amber-200",
                (!e.tone || e.tone === "neutral") && "text-white/85",
              )}
            >
              {e.text}
              <Deltas e={e} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export default function Journal({ s }: { s: GameState }) {
  const [toggled, setToggled] = useState<Record<number, boolean>>({});
  const endRef = useRef<HTMLDivElement>(null);
  const total = s.log.reduce((a, y) => a + y.entries.length, 0);
  const lastAge = s.log[s.log.length - 1]?.age ?? 0;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [total, lastAge]);

  const isOpen = (y: LogYear, idx: number) => {
    const recent = idx >= s.log.length - OPEN_RECENT;
    return toggled[y.age] ?? recent;
  };

  return (
    <main className="relative min-h-0 flex-1 overflow-y-auto px-3 py-3" aria-live="polite">
      <YearRecap />
      {s.log.length > 8 ? (
        <div className="mb-2 flex justify-end">
          <select
            aria-label="Jump to age"
            className="rounded-lg border border-white/10 bg-[var(--panel)] px-2 py-1 text-xs text-white/70"
            value=""
            onChange={(e) => {
              const age = Number(e.target.value);
              setToggled((t) => ({ ...t, [age]: true }));
              setTimeout(() => document.getElementById(`age-${age}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
            }}
          >
            <option value="">Jump to age…</option>
            {s.log.map((y) => (
              <option key={y.age} value={y.age}>
                Age {y.age} ({y.year})
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="space-y-2">
        {s.log.map((y, i) => (
          <YearBlock
            key={`${y.age}-${i}`}
            y={y}
            current={i === s.log.length - 1}
            open={i === s.log.length - 1 || isOpen(y, i)}
            onToggle={() => setToggled((t) => ({ ...t, [y.age]: !isOpen(y, i) }))}
          />
        ))}
      </div>
      <div ref={endRef} className="h-24 lg:h-2" />
    </main>
  );
}
