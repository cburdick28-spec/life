"use client";
// Shared UI kit. Every panel uses these so the game looks consistent.
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { actionState, runAction } from "@/engine/actions";
import { ctxOf, fmtMoney } from "@/engine/core";
import { actionsFor } from "@/engine/registry";
import type { GameState, Person } from "@/engine/types";

/** Props every panel / sub-panel receives. */
export interface PanelProps {
  s: GameState;
  /** Apply an engine mutation. Clones state, runs fn, saves. */
  act: (fn: (s: GameState) => void) => void;
  /** Close the whole sheet (e.g. after an action that should return to the journal). */
  close: () => void;
}

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

/** "modal" = bottom sheet overlay (mobile). "inline" = fills the desktop actions pane. */
export const SheetMode = createContext<"modal" | "inline">("modal");

export function Sheet({ title, onClose, onBack, children, emoji }: { title: string; onClose: () => void; onBack?: () => void; children: ReactNode; emoji?: string }) {
  const mode = useContext(SheetMode);
  useEffect(() => {
    if (mode === "inline") return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (onBack ? onBack() : onClose());
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack, onClose, mode]);
  const header = (
    <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
      {onBack ? (
        <button onClick={onBack} className="rounded-full px-2 py-1 text-lg text-white/70 hover:bg-white/10" aria-label="Back">
          ←
        </button>
      ) : null}
      <h2 className="flex-1 truncate text-lg font-bold">
        {emoji ? <span className="mr-1.5">{emoji}</span> : null}
        {title}
      </h2>
      {mode === "modal" ? (
        <button onClick={onClose} className="rounded-full px-2 py-1 text-lg text-white/70 hover:bg-white/10" aria-label="Close">
          ✕
        </button>
      ) : null}
    </div>
  );
  if (mode === "inline") {
    return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-white/10 bg-[var(--panel)]" aria-label={title}>
        {header}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">{children}</div>
      </div>
    );
  }
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close" className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="sheet-in relative flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[var(--panel)] shadow-2xl sm:rounded-3xl">
        {header}
        <div className="flex-1 overflow-y-auto overscroll-contain p-3">{children}</div>
      </div>
    </div>
  );
}

/** true on wide screens (desktop 3-pane layout). Always false during SSR / first render. */
export function useIsDesktop(): boolean {
  const [d, setD] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setD(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return d;
}

/** Circular stat gauge. */
export function Ring({ value, emoji, label, size = 48 }: { value: number; emoji: string; label: string; size?: number }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const r = size / 2 - 4;
  const c = 2 * Math.PI * r;
  const color = v >= 70 ? "#34d399" : v >= 40 ? "#fbbf24" : "#f43f5e";
  return (
    <div className="flex flex-col items-center" title={`${label} ${v}%`} role="meter" aria-label={label} aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.1)" strokeWidth={5} fill="none" />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={5}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - v / 100)}
            style={{ transition: "stroke-dashoffset 0.5s ease" }}
          />
        </svg>
        <span className="absolute inset-0 grid place-items-center" style={{ fontSize: size * 0.36 }}>
          {emoji}
        </span>
      </div>
      <span className="mt-0.5 text-[10px] font-semibold tabular-nums text-white/60">{v}%</span>
    </div>
  );
}

export function Modal({ children, onClose, wide }: { children: ReactNode; onClose?: () => void; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className={cx("pop-in relative max-h-[calc(100dvh-2rem)] w-full overflow-y-auto overscroll-contain rounded-3xl border border-white/10 bg-[var(--panel)] shadow-2xl", wide ? "max-w-lg" : "max-w-sm")}>{children}</div>
    </div>
  );
}

export function Section({ title, children, right }: { title?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="mb-4">
      {title ? (
        <div className="mb-1.5 flex items-center justify-between px-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-white/50">{title}</h3>
          {right}
        </div>
      ) : null}
      <div className="overflow-hidden rounded-2xl border border-white/5 bg-white/[0.03]">{children}</div>
    </section>
  );
}

export function Row({
  emoji,
  title,
  subtitle,
  right,
  onClick,
  disabled,
  reason,
  danger,
}: {
  emoji?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  reason?: string;
  danger?: boolean;
}) {
  const inner = (
    <>
      {emoji !== undefined ? <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/5 text-xl">{emoji}</span> : null}
      <span className="min-w-0 flex-1 text-left">
        <span className={cx("block truncate font-semibold", danger && "text-rose-300")}>{title}</span>
        {subtitle || reason ? <span className="block truncate text-xs text-white/50">{reason ?? subtitle}</span> : null}
      </span>
      {right !== undefined ? <span className="shrink-0 text-sm text-white/70">{right}</span> : onClick ? <span className="text-white/30">›</span> : null}
    </>
  );
  const cls = "flex w-full items-center gap-3 border-b border-white/5 px-3 py-2.5 last:border-b-0";
  if (!onClick) return <div className={cls}>{inner}</div>;
  return (
    <button onClick={onClick} disabled={disabled} className={cx(cls, "transition hover:bg-white/5 active:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40")}>
      {inner}
    </button>
  );
}

export function Btn({
  children,
  onClick,
  variant = "primary",
  disabled,
  full,
  small,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "danger" | "ghost" | "good";
  disabled?: boolean;
  full?: boolean;
  small?: boolean;
}) {
  const v = {
    primary: "bg-gradient-to-r from-amber-400 to-pink-500 text-black",
    good: "bg-emerald-500 text-black",
    secondary: "bg-white/10 text-white hover:bg-white/15",
    danger: "bg-rose-500 text-white",
    ghost: "bg-transparent text-white/70 hover:bg-white/5",
  }[variant];
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cx("rounded-xl font-bold transition active:scale-[0.98] disabled:opacity-40", small ? "px-3 py-1.5 text-sm" : "px-4 py-2.5", full && "w-full", v)}
    >
      {children}
    </button>
  );
}

export function barColor(v: number) {
  if (v >= 70) return "bg-emerald-400";
  if (v >= 40) return "bg-amber-400";
  return "bg-rose-500";
}

export function Bar({ label, value, emoji, color }: { label?: string; value: number; emoji?: string; color?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="flex items-center gap-2 text-sm">
      {label ? (
        <span className="w-24 shrink-0 truncate text-white/70">
          {emoji ? `${emoji} ` : ""}
          {label}
        </span>
      ) : null}
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/10">
        <div className={cx("h-full rounded-full transition-all duration-500", color ?? barColor(v))} style={{ width: `${v}%` }} />
      </div>
      <span className="w-9 text-right tabular-nums text-white/60">{v}%</span>
    </div>
  );
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "bad" | "gold" }) {
  const t = { neutral: "bg-white/10 text-white/80", good: "bg-emerald-500/20 text-emerald-300", bad: "bg-rose-500/20 text-rose-300", gold: "bg-amber-400/20 text-amber-300" }[tone];
  return <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold", t)}>{children}</span>;
}

export function Money({ n, className }: { n: number; className?: string }) {
  return <span className={cx("tabular-nums", n < 0 && "text-rose-300", className)}>{fmtMoney(n)}</span>;
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="mb-3 flex gap-1 rounded-xl bg-white/5 p-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={cx("flex-1 rounded-lg px-2 py-1.5 text-sm font-semibold transition", value === t.id ? "bg-white/15 text-white" : "text-white/50 hover:text-white/80")}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-4 py-6 text-center text-sm text-white/40">{children}</div>;
}

/** Renders every registered action in a group as rows. Clicking runs it through act(). */
export function ActionList({ s, act, group, npc, title }: PanelProps & { group: string; npc?: Person; title?: string }) {
  const list = actionsFor(group, ctxOf(s, npc));
  if (!list.length) return null;
  return (
    <Section title={title}>
      {list.map((a) => {
        const st = actionState(s, a.id, npc?.id);
        return (
          <Row
            key={a.id}
            emoji={a.emoji}
            title={a.label}
            subtitle={a.description}
            disabled={!st.ok}
            reason={st.ok ? undefined : st.reason}
            onClick={() => act((d) => runAction(d, a.id, npc?.id))}
          />
        );
      })}
    </Section>
  );
}

export function Avatar({ gender, age, skin = 0, size = 44, dead }: { gender: "male" | "female"; age: number; skin?: number; size?: number; dead?: boolean }) {
  const tones = ["🏻", "🏼", "🏽", "🏾", "🏿"];
  let base: string;
  if (dead) base = "🪦";
  else if (age < 3) base = "👶";
  else if (age < 13) base = gender === "male" ? "👦" : "👧";
  else if (age < 60) base = gender === "male" ? "👨" : "👩";
  else base = gender === "male" ? "👴" : "👵";
  const t = dead ? "" : tones[skin % tones.length];
  return (
    <span className="grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-white/15 to-white/5" style={{ width: size, height: size, fontSize: size * 0.6 }}>
      {base}
      {t}
    </span>
  );
}
