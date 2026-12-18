"use client";
// Small building blocks shared by the career / school / social screens.
import { useState, type ReactNode } from "react";
import { Bar, Row, Section, cx, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { ctxOf, used } from "@/engine/core";
import { ACTIONS, actionsFor } from "@/engine/registry";
import type { Ctx, Person } from "@/engine/types";

/** Destructive actions ask for a second tap. */
export const CONFIRM = new Set([
  "job-quit",
  "job-retire",
  "edu-dropout",
  "mil-awol",
  "mil-discharge",
  "royal-abdicate",
  "royal-renounce",
  "sm-delete",
  "pol-resign",
  "ath-retire",
  "pol-bribe",
  "acad-quit",
  "coach-retire",
  "pundit-quit",
]);

/** Horizontally scrollable pill tabs. */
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
              value === t.id ? "border-sky-300/50 bg-sky-300/15 text-sky-100" : "border-white/10 bg-white/5 text-white/60 hover:text-white",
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

/** Choice chips (single select). */
export function Chips<T extends string>({ options, value, onChange }: { options: { id: T; label: string; emoji?: string; disabled?: boolean }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.id}
          disabled={o.disabled}
          onClick={() => onChange(o.id)}
          className={cx(
            "rounded-full border px-2.5 py-1 text-xs font-semibold transition disabled:opacity-35",
            value === o.id ? "border-amber-300/60 bg-amber-300/20 text-amber-100" : "border-white/10 bg-white/5 text-white/70 hover:text-white",
          )}
        >
          {o.emoji ? <span className="mr-1">{o.emoji}</span> : null}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mb-3 rounded-2xl border border-white/5 bg-white/[0.04] p-3", className)}>{children}</div>;
}

export function StatTile({ label, children, tone }: { label: string; children: ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="min-w-0 flex-1 rounded-2xl border border-white/5 bg-white/[0.04] px-3 py-2">
      <div className="truncate text-[11px] font-semibold uppercase tracking-wider text-white/45">{label}</div>
      <div className={cx("truncate text-base font-bold tabular-nums", tone === "good" && "text-emerald-300", tone === "bad" && "text-rose-300")}>{children}</div>
    </div>
  );
}

/** "62%" odds badge, colored by how good the odds are. */
export function Odds({ p, label }: { p: number; label?: string }) {
  const v = Math.round(Math.max(0, Math.min(1, p)) * 100);
  const c = v >= 65 ? "bg-emerald-500/20 text-emerald-300" : v >= 35 ? "bg-amber-400/20 text-amber-200" : "bg-rose-500/20 text-rose-300";
  return <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold tabular-nums", c)}>{label ? `${label} ` : ""}{v}%</span>;
}

export function Hint({ children }: { children: ReactNode }) {
  return <p className="mb-3 px-1 text-xs leading-relaxed text-white/45">{children}</p>;
}

export function Bars({ bars }: { bars: { label: string; value: number; emoji?: string }[] }) {
  if (!bars.length) return null;
  return (
    <div className="space-y-1.5">
      {bars.map((b) => (
        <Bar key={b.label} label={b.label} emoji={b.emoji} value={b.value} />
      ))}
    </div>
  );
}

function remaining(s: PanelProps["s"], id: string, npcId?: string): string | undefined {
  const a = ACTIONS.find((x) => x.id === id);
  if (!a || a.perYear === undefined) return undefined;
  const key = npcId ? `act:${id}:${npcId}` : `act:${id}`;
  const left = Math.max(0, a.perYear - used(s, key));
  return `${left}/${a.perYear}`;
}

/** One registered action as a row (with optional vars and confirm). */
export function ActionRow({ s, act, id, npc, vars, label, subtitle, emoji, right }: PanelProps & { id: string; npc?: Person; vars?: Ctx["vars"]; label?: string; subtitle?: string; emoji?: string; right?: ReactNode }) {
  const [armed, setArmed] = useState(false);
  const a = ACTIONS.find((x) => x.id === id);
  if (!a) return null;
  const st = actionState(s, id, npc?.id);
  const needsConfirm = CONFIRM.has(id);
  const run = () => {
    if (needsConfirm && !armed) {
      setArmed(true);
      return;
    }
    setArmed(false);
    act((d) => runAction(d, id, npc?.id, vars ?? {}));
  };
  return (
    <Row
      emoji={emoji ?? a.emoji}
      title={armed ? `Tap again: ${label ?? a.label}` : (label ?? a.label)}
      subtitle={subtitle ?? a.description}
      danger={needsConfirm}
      disabled={!st.ok}
      reason={st.ok ? undefined : st.reason}
      right={right ?? (st.ok ? remaining(s, id, npc?.id) : undefined)}
      onClick={run}
    />
  );
}

/** Every registered action in a group (filtered by age / when), with confirms for destructive ones. */
export function Actions({ s, act, close, group, npc, title, exclude }: PanelProps & { group: string; npc?: Person; title?: string; exclude?: string[] }) {
  const list = actionsFor(group, ctxOf(s, npc)).filter((a) => !exclude?.includes(a.id));
  if (!list.length) return null;
  return (
    <Section title={title}>
      {list.map((a) => (
        <ActionRow key={a.id} s={s} act={act} close={close} id={a.id} npc={npc} />
      ))}
    </Section>
  );
}

/** A list of NPCs; tapping one expands its per-person actions. */
export function PeopleActions({ s, act, close, people, group, title, label }: PanelProps & { people: Person[]; group: string; title: string; label?: (n: Person) => string }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!people.length) return null;
  return (
    <Section title={title}>
      {people.map((n) => (
        <div key={n.id}>
          <Row
            emoji={n.gender === "male" ? "👨" : "👩"}
            title={`${n.first} ${n.last}`}
            subtitle={label ? label(n) : (n.jobTitle ?? n.role)}
            right={<span className="tabular-nums">{Math.round(n.relationship)}% {open === n.id ? "▾" : "▸"}</span>}
            onClick={() => setOpen(open === n.id ? null : n.id)}
          />
          {open === n.id ? (
            <div className="border-b border-white/5 bg-black/20 px-2 py-2">
              <Bar label="Relationship" value={n.relationship} emoji="❤️" />
              <div className="mt-2">
                <Actions s={s} act={act} close={close} group={group} npc={n} />
              </div>
            </div>
          ) : null}
        </div>
      ))}
    </Section>
  );
}
