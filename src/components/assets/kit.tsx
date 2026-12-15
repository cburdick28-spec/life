"use client";
// Small building blocks shared by the asset screens.
import { useSyncExternalStore, type ReactNode } from "react";
import { cx } from "@/components/ui";
import { fmtMoney } from "@/engine/core";
import { localDay } from "@/engine/systems/heirlooms";
import type { Asset, GameState } from "@/engine/types";

export type AssetsAct = (fn: (s: GameState) => void) => void;

/** Horizontally scrollable tab strip (7 tabs don't fit a phone otherwise). */
export function TabStrip<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; emoji: string; dot?: boolean }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="-mx-3 mb-3 overflow-x-auto px-3 [scrollbar-width:none]" role="tablist">
      <div className="flex w-max gap-1.5">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={value === t.id}
            onClick={() => onChange(t.id)}
            className={cx(
              "relative flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition",
              value === t.id ? "border-amber-300/50 bg-amber-300/15 text-amber-100" : "border-white/10 bg-white/5 text-white/60 hover:text-white",
            )}
          >
            <span aria-hidden>{t.emoji}</span>
            {t.label}
            {t.dot ? <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-pink-500" /> : null}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Inline SVG sparkline. */
export function Sparkline({ data, width = 72, height = 24 }: { data: number[]; width?: number; height?: number }) {
  const pts = data.filter((x) => Number.isFinite(x) && x > 0);
  if (pts.length < 2) return <span className="inline-block" style={{ width, height }} />;
  // log scale so crypto moonshots don't flatten everything else
  const ys = pts.map((x) => Math.log(x));
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const span = hi - lo || 1;
  const step = width / (pts.length - 1);
  const d = ys.map((y, i) => `${(i * step).toFixed(1)},${(height - 2 - ((y - lo) / span) * (height - 4)).toFixed(1)}`).join(" ");
  const up = pts[pts.length - 1] >= pts[0];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="shrink-0">
      <polyline points={d} fill="none" stroke={up ? "#34d399" : "#fb7185"} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Tiny condition meter for list rows. */
export function CondDot({ value }: { value: number }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const c = v >= 70 ? "bg-emerald-400" : v >= 40 ? "bg-amber-400" : "bg-rose-500";
  return (
    <span className="inline-flex items-center gap-1 align-middle">
      <span className="inline-block h-1.5 w-10 overflow-hidden rounded-full bg-white/10">
        <span className={cx("block h-full rounded-full", c)} style={{ width: `${v}%` }} />
      </span>
      <span className="tabular-nums">{v}%</span>
    </span>
  );
}

export function StatTile({ label, children, tone }: { label: string; children: ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="min-w-0 flex-1 rounded-2xl border border-white/5 bg-white/[0.04] px-3 py-2">
      <div className="truncate text-[11px] font-semibold uppercase tracking-wider text-white/45">{label}</div>
      <div className={cx("truncate text-base font-bold tabular-nums", tone === "good" && "text-emerald-300", tone === "bad" && "text-rose-300")}>{children}</div>
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mb-3 rounded-2xl border border-white/5 bg-white/[0.04] p-3", className)}>{children}</div>;
}

export function Note({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "bad" | "good" }) {
  return (
    <div
      className={cx(
        "mb-3 rounded-2xl border px-3 py-2 text-sm",
        tone === "bad" && "border-rose-400/30 bg-rose-500/10 text-rose-200",
        tone === "good" && "border-emerald-400/30 bg-emerald-500/10 text-emerald-200",
        tone === "neutral" && "border-white/10 bg-white/5 text-white/70",
      )}
    >
      {children}
    </div>
  );
}

export function OddsPill({ p }: { p: number }) {
  const v = Math.round(Math.max(0, Math.min(1, p)) * 100);
  const tone = v >= 70 ? "text-emerald-300 bg-emerald-500/15" : v >= 35 ? "text-amber-200 bg-amber-400/15" : "text-rose-300 bg-rose-500/15";
  return <span className={cx("rounded-full px-2 py-0.5 text-xs font-bold tabular-nums", tone)}>{v}% odds</span>;
}

/** Slider over a money range with a live label. */
export function MoneySlider({ value, min, max, step, onChange, label }: { value: number; min: number; max: number; step?: number; onChange: (n: number) => void; label?: string }) {
  const st = step ?? Math.max(1, Math.round((max - min) / 100));
  return (
    <label className="block">
      {label ? <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-white/45">{label}</span> : null}
      <div className="flex items-center gap-3">
        <input type="range" min={min} max={max} step={st} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-2 flex-1 cursor-pointer accent-amber-400" />
        <span className="w-24 text-right text-sm font-bold tabular-nums">{fmtMoney(value)}</span>
      </div>
    </label>
  );
}

export const KIND_LABEL: Record<Asset["kind"], string> = {
  house: "Homes",
  car: "Cars",
  boat: "Boats",
  aircraft: "Aircraft",
  jewelry: "Jewelry",
  instrument: "Instruments",
  heirloom: "Heirlooms",
  collectible: "Collectibles",
  business: "Businesses",
};

export const pctText = (x: number) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(Math.abs(x) < 0.1 ? 1 : 0)}%`;

// "today" for the once-a-day attic, read safely during render (never during SSR prerender).
const noop = () => () => {};
export function useToday(): string {
  return useSyncExternalStore(noop, () => localDay(), () => "");
}
