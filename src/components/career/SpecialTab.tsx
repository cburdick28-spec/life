"use client";
// Special careers: every one free and visible, gated only by in-game requirements (with odds shown).
import { useState } from "react";
import { Btn, Pill, Row, Section, cx, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { fmtMoney } from "@/engine/core";
import { BRANCHES, SPECIAL_LINKS, TRACKS, type TrackDef } from "@/systems/career";
import { inK12, sportById } from "@/systems/education";
import { PRO_SPORTS, draftOdds, skillOf } from "@/systems/fame";
import { BUDGET_LABELS, OFFICES, PARTIES, campaignCost, electionOdds, officeTitle, runReason } from "@/systems/politics";
import type { GameState } from "@/engine/types";
import { Actions, Card, Chips, Hint, Odds } from "./kit";
import AcademyCard from "./AcademyCard";
import { CoachPicker } from "./SportsLifeCard";

const text = (v: string | ((s: GameState) => string) | undefined, s: GameState) => (typeof v === "function" ? v(s) : (v ?? ""));

type Entry = { kind: "track"; t: TrackDef; order: number } | { kind: "link"; id: string; name: string; emoji: string; blurb: string; hint: string; active: boolean; reason: string | false; order: number };

export default function SpecialTab(props: PanelProps) {
  const { s } = props;
  const p = s.player;
  const [sel, setSel] = useState<string | null>(null);
  const entries: Entry[] = [
    ...Object.values(TRACKS).map((t) => ({ kind: "track" as const, t, order: t.order ?? 50 })),
    ...SPECIAL_LINKS.map((l) => ({ kind: "link" as const, id: l.id, name: l.name, emoji: l.emoji, blurb: l.blurb, hint: text(l.hint, s), active: l.active(s), reason: l.reason(s), order: l.order ?? 60 })),
  ].sort((a, b) => a.order - b.order);
  const selected = entries.find((e) => (e.kind === "track" ? e.t.id : e.id) === sel);
  return (
    <>
      <Hint>Every special career is free. They unlock through age, stats, skills and degrees only. Tap one for details and odds.</Hint>
      {!inK12(p) ? <AcademyCard {...props} /> : null}
      <div className="mb-3 grid grid-cols-2 gap-2">
        {entries.map((e) => {
          const id = e.kind === "track" ? e.t.id : e.id;
          const name = e.kind === "track" ? e.t.name : e.name;
          const emoji = e.kind === "track" ? e.t.emoji : e.emoji;
          const active = e.kind === "track" ? p.career?.track === e.t.id : e.active;
          const reason = e.kind === "track" ? (active ? false : e.t.startReason(s)) : e.reason;
          const odds = e.kind === "track" && !reason && !active && e.t.startOdds ? e.t.startOdds(s) : undefined;
          return (
            <button
              key={id}
              onClick={() => setSel(sel === id ? null : id)}
              className={cx(
                "flex min-h-[92px] flex-col items-start rounded-2xl border p-2.5 text-left transition active:scale-[0.98]",
                sel === id ? "border-sky-300/60 bg-sky-400/10" : active ? "border-emerald-400/40 bg-emerald-500/10" : reason ? "border-white/5 bg-white/[0.02]" : "border-amber-300/30 bg-amber-300/[0.06]",
              )}
            >
              <div className="flex w-full items-center justify-between">
                <span className={cx("text-2xl", reason && !active && "opacity-60 grayscale")}>{emoji}</span>
                {active ? <Pill tone="good">Active</Pill> : odds !== undefined ? <Odds p={odds} /> : reason ? <span className="text-xs text-white/30">🔒</span> : <Pill tone="gold">Open</Pill>}
              </div>
              <div className="mt-1 text-sm font-bold">{name}</div>
              <div className={cx("line-clamp-2 text-[11px] leading-snug", reason && !active ? "text-white/40" : "text-white/60")}>{active ? "You're doing this" : reason || (e.kind === "track" ? e.t.blurb : e.blurb)}</div>
            </button>
          );
        })}
      </div>
      {selected ? <Detail {...props} entry={selected} /> : null}

      <Section title="Other free careers">
        <Row emoji="🚀" title="Founder" subtitle="Start or buy a business: Things › Business" />
        <Row emoji="🕴️" title="Crime family" subtitle="Get noticed by the underworld: Do › Underworld" />
      </Section>

      <Actions {...props} group="lessons" title="Lessons (build career skills)" />
      <SkillBars s={s} />
      <Actions {...props} group="fame" title="Celebrity side hustles" />
    </>
  );
}

function SkillBars({ s }: { s: GameState }) {
  const p = s.player;
  const skills = [
    { k: "Acting", e: "🎭" },
    { k: "Music", e: "🎼" },
    { k: "Modeling", e: "📸" },
  ] as const;
  const any = skills.some((x) => skillOf(p, x.k) > 0) || !!p.talent;
  if (!any) return null;
  return (
    <Card>
      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/45">My skills</div>
      <div className="flex flex-wrap gap-1.5">
        {skills.map((x) => (
          <Pill key={x.k}>
            {x.e} {x.k} {skillOf(p, x.k)}%
          </Pill>
        ))}
        {p.talent ? <Pill tone="gold">✨ Gift: {p.talent}</Pill> : null}
        <Pill>💪 Sports seasons {Number(p.flags.sportYears) || 0}</Pill>
      </div>
    </Card>
  );
}

function Detail(props: PanelProps & { entry: Entry }) {
  const { s, entry } = props;
  const p = s.player;
  if (entry.kind === "link") {
    return (
      <Card className="border-sky-300/20">
        <div className="text-base font-bold">
          {entry.emoji} {entry.name}
        </div>
        <div className="mb-2 text-sm text-white/60">{entry.hint}</div>
        {entry.active ? <Pill tone="good">Manage it in the My Job tab</Pill> : <Pill tone="bad">{entry.reason || "Locked"}</Pill>}
      </Card>
    );
  }
  const t = entry.t;
  const active = p.career?.track === t.id;
  const reason = active ? false : t.startReason(s);
  return (
    <Card className="border-sky-300/20">
      <div className="mb-1 flex items-center justify-between gap-2">
        <div className="text-base font-bold">
          {t.emoji} {t.name}
        </div>
        {active ? <Pill tone="good">Active</Pill> : null}
      </div>
      <div className="mb-1 text-sm text-white/70">{t.blurb}</div>
      <div className="mb-3 text-xs text-white/45">Requirements: {text(t.hint, s)}</div>
      {active ? (
        <div className="text-sm text-emerald-300">This is my career now. Head to the My Job tab.</div>
      ) : t.id === "athlete" ? (
        <AthletePicker {...props} reason={reason} />
      ) : t.id === "coach" ? (
        <CoachPicker {...props} reason={reason} />
      ) : t.id === "military" ? (
        <MilitaryPicker {...props} reason={reason} />
      ) : t.id === "musician" ? (
        <MusicPicker {...props} reason={reason} />
      ) : t.id === "politics" ? (
        <PoliticsPicker {...props} reason={reason} />
      ) : (
        <StartButton {...props} t={t} reason={reason} />
      )}
    </Card>
  );
}

function StartButton({ s, act, t, reason, vars }: PanelProps & { t: TrackDef; reason: string | false; vars?: Record<string, string | number> }) {
  const st = actionState(s, t.startAction);
  const odds = !reason && t.startOdds ? t.startOdds(s) : undefined;
  const why = reason || (st.ok ? false : st.reason);
  return (
    <Btn full disabled={!!why} onClick={() => act((d) => runAction(d, t.startAction, undefined, vars ?? {}))}>
      {why ? `🔒 ${why}` : `${text(t.startLabel, s) || "Start"}${odds !== undefined && odds < 1 ? ` · ${Math.round(odds * 100)}%` : ""}`}
    </Btn>
  );
}

function AthletePicker(props: PanelProps & { reason: string | false }) {
  const { s, reason } = props;
  const main = sportById(s.player.flags.mainSport)?.pro;
  const [sport, setSport] = useState<string>(main ?? PRO_SPORTS[0].id);
  const sp = PRO_SPORTS.find((x) => x.id === sport) ?? PRO_SPORTS[0];
  return (
    <>
      <div className="mb-1 text-xs text-white/50">Sport</div>
      <div className="mb-2">
        <Chips options={PRO_SPORTS.map((x) => ({ id: x.id, label: x.name, emoji: x.emoji }))} value={sport} onChange={setSport} />
      </div>
      <div className="mb-3 flex items-center justify-between text-xs text-white/60">
        <span>{sp.id === "soccer" ? "Crown League · Primera Liga · Erste Liga · Serie Uno · Ligue Première (+2 lower divisions each)" : sp.id === "football" ? "National Gridiron League" : sp.id === "basketball" ? "Premier Hoops Association (or the Development League)" : sp.league}</span>
        {!reason ? <Odds p={draftOdds(s, sp.id)} label="Draft" /> : null}
      </div>
      <StartButton {...props} t={TRACKS.athlete} reason={reason} vars={{ sport }} />
      <Hint>Your school/college sport ({sportById(s.player.flags.mainSport)?.name ?? "none yet"}) gives the best odds. Each year you wait past 22 hurts.</Hint>
    </>
  );
}

function MilitaryPicker(props: PanelProps & { reason: string | false }) {
  const [branch, setBranch] = useState<string>(BRANCHES[0].id);
  return (
    <>
      <div className="mb-1 text-xs text-white/50">Branch</div>
      <div className="mb-3">
        <Chips options={BRANCHES.map((b) => ({ id: b.id, label: b.name, emoji: b.emoji }))} value={branch} onChange={setBranch} />
      </div>
      <StartButton {...props} t={TRACKS.military} reason={props.reason} vars={{ branch }} />
      <Hint>With a bachelor&apos;s degree you enlist as an officer. Deployments pay off in medals and promotions but carry a small risk of death (shown before you go).</Hint>
    </>
  );
}

function MusicPicker(props: PanelProps & { reason: string | false }) {
  const [mode, setMode] = useState<"solo" | "band">("solo");
  return (
    <>
      <div className="mb-3">
        <Chips options={[{ id: "solo", label: "Solo artist", emoji: "🎤" }, { id: "band", label: "Start a band", emoji: "🥁" }]} value={mode} onChange={setMode} />
      </div>
      <StartButton {...props} t={TRACKS.musician} reason={props.reason} vars={{ mode }} />
      <Hint>Record-deal odds rise with music skill, fame and hit singles. Tours and albums pay millions once you&apos;re famous.</Hint>
    </>
  );
}

function PoliticsPicker(props: PanelProps & { reason: string | false }) {
  const { s, act } = props;
  const p = s.player;
  const firstOpen = OFFICES.find((o) => !runReason(s, o)) ?? OFFICES[0];
  const [office, setOffice] = useState<string>(firstOpen.id);
  const [budget, setBudget] = useState<string>("0");
  const [party, setParty] = useState<string>(PARTIES[0].id);
  const o = OFFICES.find((x) => x.id === office) ?? OFFICES[0];
  const why = runReason(s, o);
  const cost = campaignCost(s, o, Number(budget));
  const st = actionState(s, "pol-run");
  const blocked = why || (!st.ok ? st.reason : false) || (p.money < cost ? `Need ${fmtMoney(cost)}` : false);
  if (p.flags.campaignOffice) return <div className="text-sm text-amber-200">Campaign in progress. Election day is next birthday. Boost your odds in the My Job tab.</div>;
  return (
    <>
      <div className="mb-1 text-xs text-white/50">Office</div>
      <div className="mb-2">
        <Chips options={OFFICES.map((x) => ({ id: x.id, label: officeTitle(s, x), emoji: x.emoji }))} value={office} onChange={setOffice} />
      </div>
      {why ? <div className="mb-2 text-xs text-rose-300">🔒 {why}</div> : null}
      <div className="mb-1 text-xs text-white/50">Campaign budget</div>
      <div className="mb-2">
        <Chips options={BUDGET_LABELS.map((l, i) => ({ id: String(i), label: `${l} · ${fmtMoney(campaignCost(s, o, i))}`, disabled: p.money < campaignCost(s, o, i) }))} value={budget} onChange={setBudget} />
      </div>
      <div className="mb-1 text-xs text-white/50">Party (all fictional, all ridiculous)</div>
      <div className="mb-3">
        <Chips options={PARTIES.map((x) => ({ id: x.id, label: x.name, emoji: x.emoji }))} value={party} onChange={setParty} />
      </div>
      <div className="mb-3 flex items-center justify-between text-xs text-white/60">
        <span>Salary if elected: {fmtMoney(Math.round(o.salary * 1))} base</span>
        {!why ? <Odds p={electionOdds(s, o, Number(budget))} label="Win" /> : null}
      </div>
      <Btn full disabled={!!blocked} onClick={() => act((d) => runAction(d, "pol-run", undefined, { office, budget: Number(budget), party }))}>
        {blocked ? `🔒 ${blocked}` : `Run for ${officeTitle(s, o)}`}
      </Btn>
    </>
  );
}
