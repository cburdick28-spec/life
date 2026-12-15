"use client";
// Small shared pieces for the Activities category screens and the casino minigames.
import type { ReactNode } from "react";
import { actionState, runAction } from "@/engine/actions";
import { ctxOf, fmtMoney } from "@/engine/core";
import { ACTIONS } from "@/engine/registry";
import { costOf, oddsOf, riskOf } from "@/engine/systems/activities";
import type { ActionDef, GameState } from "@/engine/types";
import { Pill, Section, cx, type PanelProps } from "@/components/ui";

/** Keyframes used by the activity screens and minigames (React hoists + dedupes this by href). */
export function Fx() {
  return (
    <style href="lifespan-activities-fx" precedence="default">{`
@keyframes ls-deal { from { opacity: 0; transform: translateY(-18px) rotate(-8deg) scale(.9); } to { opacity: 1; transform: none; } }
@keyframes ls-pop { 0% { transform: scale(.6); opacity: 0; } 60% { transform: scale(1.12); opacity: 1; } 100% { transform: scale(1); } }
@keyframes ls-reel { from { transform: translateY(0); } to { transform: translateY(-50%); } }
@keyframes ls-shake { 0%,100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
@keyframes ls-glow { 0%,100% { box-shadow: 0 0 0 0 rgba(251,191,36,.0); } 50% { box-shadow: 0 0 24px 4px rgba(251,191,36,.45); } }
.ls-deal { animation: ls-deal .35s ease-out both; }
.ls-pop { animation: ls-pop .4s ease-out both; }
.ls-reel { animation: ls-reel .35s linear infinite; }
.ls-shake { animation: ls-shake .3s ease-in-out 2; }
.ls-glow { animation: ls-glow 1.2s ease-in-out infinite; }
`}</style>
  );
}

/** One activity row with cost, odds and risk pills. Disabled rows show the reason. */
export function ActRow({
  s,
  act,
  a,
  vars,
  label,
  emoji,
  subtitle,
  extraPills,
}: {
  s: GameState;
  act: PanelProps["act"];
  a: ActionDef;
  vars?: Record<string, string | number>;
  label?: string;
  emoji?: string;
  subtitle?: ReactNode;
  extraPills?: ReactNode;
}) {
  const st = actionState(s, a.id);
  const cost = costOf(s, a.id);
  const odds = oddsOf(s, a.id);
  const risk = riskOf(a.id);
  return (
    <button
      onClick={() => act((d) => runAction(d, a.id, undefined, vars ?? {}))}
      disabled={!st.ok}
      className="flex w-full items-center gap-3 border-b border-white/5 px-3 py-2.5 text-left transition last:border-b-0 hover:bg-white/5 active:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/5 text-2xl">{emoji ?? a.emoji}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{label ?? a.label}</span>
        {st.ok ? (
          subtitle || a.description ? <span className="block truncate text-xs text-white/50">{subtitle ?? a.description}</span> : null
        ) : (
          <span className="block truncate text-xs text-rose-300/80">{st.reason}</span>
        )}
        <span className="mt-1 flex flex-wrap gap-1">
          <Pill tone={cost > 0 ? "gold" : "good"}>{cost > 0 ? fmtMoney(cost) : "Free"}</Pill>
          {odds ? <Pill>{odds}</Pill> : null}
          {risk ? <Pill tone="bad">⚠️ {risk}</Pill> : null}
          {extraPills}
        </span>
      </span>
      <span className="text-white/30">›</span>
    </button>
  );
}

/** Every action in a group (age-gated ones stay visible but disabled). */
export function ActRows({ s, act, group, title, exclude, right }: { s: GameState; act: PanelProps["act"]; group: string; title?: string; exclude?: string[]; right?: ReactNode }) {
  const ctx = ctxOf(s);
  const list = ACTIONS.filter((a) => a.group === group && !exclude?.includes(a.id) && (!a.when || safeWhen(a, ctx)));
  if (!list.length) return null;
  return (
    <Section title={title} right={right}>
      {list.map((a) => (
        <ActRow key={a.id} s={s} act={act} a={a} />
      ))}
    </Section>
  );
}

function safeWhen(a: ActionDef, ctx: ReturnType<typeof ctxOf>) {
  try {
    return !!a.when?.(ctx);
  } catch {
    return false;
  }
}

export const actionById = (id: string) => ACTIONS.find((a) => a.id === id);

/** Big tappable chip used for bets, picks and options. */
export function Chip({ children, active, onClick, disabled, className }: { children: ReactNode; active?: boolean; onClick?: () => void; disabled?: boolean; className?: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "min-h-11 rounded-xl px-3 py-2 text-sm font-bold transition active:scale-95 disabled:opacity-35",
        active ? "bg-amber-400 text-black shadow-lg shadow-amber-400/20" : "bg-white/10 text-white hover:bg-white/15",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** A banner card at the top of a category. */
export function Hero({ emoji, title, children, tone = "neutral" }: { emoji: string; title: ReactNode; children?: ReactNode; tone?: "neutral" | "gold" | "good" | "bad" }) {
  const bg = {
    neutral: "from-white/10 to-white/[0.02]",
    gold: "from-amber-400/25 to-pink-500/10",
    good: "from-emerald-400/20 to-emerald-400/5",
    bad: "from-rose-500/25 to-rose-500/5",
  }[tone];
  return (
    <div className={cx("mb-4 rounded-2xl border border-white/10 bg-gradient-to-br p-4", bg)}>
      <div className="flex items-center gap-3">
        <span className="text-4xl">{emoji}</span>
        <div className="min-w-0 flex-1">
          <div className="text-lg font-black leading-tight">{title}</div>
          {children ? <div className="mt-1 text-sm text-white/70">{children}</div> : null}
        </div>
      </div>
    </div>
  );
}
