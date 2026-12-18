"use client";
// Shared bits for the Clutch Moment minigames: a sweeping timing meter, key handling and the result card.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Btn, cx } from "@/components/ui";

/**
 * A marker sweeping 0 → 1 → 0 at `speed` sweeps per second while `active`.
 * Returns the current position (for drawing) and a ref with the live value (for reading on tap).
 * Timing uses requestAnimationFrame timestamps only: no Date/Math.random, and nothing at render time.
 */
export function useSweep(speed: number, active: boolean, offset = 0) {
  const [pos, setPos] = useState(offset);
  const ref = useRef(offset);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let start: number | null = null;
    const tick = (t: number) => {
      if (start === null) start = t;
      const ph = ((t - start) / 1000) * speed + offset;
      const f = ph % 2;
      const x = f < 1 ? f : 2 - f;
      ref.current = x;
      setPos(x);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [speed, active, offset]);
  return [pos, ref] as const;
}

/** Calls `fn` on Space/Enter (and optional extra keys) while `on`. */
export function useKeys(on: boolean, fn: (key: string) => void) {
  const cb = useRef(fn);
  useEffect(() => {
    cb.current = fn;
  });
  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const k = e.key === " " ? "Space" : e.key;
      if ((k === "Enter" || k === "Space") && (e.target as HTMLElement | null)?.tagName === "BUTTON") return;
      if (["Space", "Enter", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "1", "2", "3", "4"].includes(k)) {
        e.preventDefault();
        cb.current(k);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [on]);
}

/** Horizontal timing bar: a green "clean" band, a softer "okay" band and the sweeping marker. */
export function Meter({ pos, center, zone, soft, label, tone = "emerald" }: { pos: number; center: number; zone: number; soft?: number; label: string; tone?: "emerald" | "amber" }) {
  const pct = (x: number) => `${Math.max(0, Math.min(100, x * 100))}%`;
  const band = (half: number) => ({ left: pct(center - half), width: pct(Math.min(1, center + half) - Math.max(0, center - half)) });
  return (
    <div className="select-none" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos * 100)}>
      <div className="relative h-7 overflow-hidden rounded-full border border-white/15 bg-black/40">
        {soft ? <div className="absolute inset-y-0 bg-white/10" style={band(soft)} /> : null}
        <div className={cx("absolute inset-y-0", tone === "emerald" ? "bg-emerald-400/60" : "bg-amber-300/60")} style={band(zone)} />
        <div className="absolute inset-y-0 w-1.5 -translate-x-1/2 rounded-full bg-white shadow-[0_0_10px_2px_rgba(255,255,255,.7)]" style={{ left: pct(pos) }} />
      </div>
    </div>
  );
}

/** Big tap target used for "stop the meter" moments. */
export function TapButton({ onTap, children, disabled }: { onTap: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={(e) => {
        e.preventDefault();
        if (!disabled) onTap();
      }}
      className="min-h-14 w-full touch-manipulation rounded-2xl bg-gradient-to-r from-amber-400 to-pink-500 px-4 py-3 text-lg font-black text-black shadow-lg transition active:scale-[0.98] disabled:opacity-40"
    >
      {children}
    </button>
  );
}

/** The outcome card shown under a finished minigame. Enter/Space continues. */
export function ClutchResult({ ok, title, text, onContinue }: { ok: boolean; title: string; text: string; onContinue: () => void }) {
  useKeys(true, (k) => {
    if (k === "Enter" || k === "Space") onContinue();
  });
  return (
    <div className={cx("ls-pop rounded-2xl border p-4 text-center", ok ? "border-emerald-400/40 bg-emerald-500/15" : "border-rose-400/40 bg-rose-500/15")} role="status" aria-live="polite">
      <div className="text-4xl">{ok ? "🔥" : "💀"}</div>
      <p className="mt-1 text-lg font-black">{title}</p>
      <p className="mb-3 text-sm text-white/70">{text}</p>
      <Btn full variant={ok ? "good" : "secondary"} onClick={onContinue}>
        See what it meant ↵
      </Btn>
    </div>
  );
}
