"use client";
import { MyLeague } from "./LeagueTable";
import { NationalCard } from "./SportsLifeCard";
// My Job: performance, pay, actions, boss/coworkers for jobs; bars & actions for special careers;
// plus the royal court and any running campaign.
import { useState } from "react";
import { Bar, Empty, Pill, Section, type PanelProps } from "@/components/ui";
import { fmtMoney } from "@/engine/core";
import { HUSTLES, SPOTS, TRACKS, ladderOf, workNpcs } from "@/systems/career";
import { officeById, officeTitle, electionOdds } from "@/systems/politics";
import { DECREES } from "@/systems/royalty";
import type { Person } from "@/engine/types";
import { countryById } from "@/engine/world";
import { ActionRow, Actions, Bars, Card, Chips, Hint, Odds, PeopleActions, StatTile } from "./kit";

export default function MyJobTab(props: PanelProps) {
  const { s } = props;
  const p = s.player;
  const c = p.career;
  return (
    <>
      {p.royalty ? <RoyalCard {...props} /> : null}
      {p.flags.campaignOffice ? <CampaignCard {...props} /> : null}
      {c ? c.track && TRACKS[c.track] ? <TrackView {...props} /> : <JobView {...props} /> : <NoJob {...props} />}
    </>
  );
}

function NoJob({ s }: PanelProps) {
  const p = s.player;
  if (p.prison) return <Empty>No job while I&apos;m locked up. My employer was very understanding (they fired me).</Empty>;
  if (p.retired)
    return (
      <Card>
        <div className="text-base font-bold">🏖️ Retired</div>
        <div className="text-sm text-white/60">{p.pension > 0 ? `My pension pays ${fmtMoney(p.pension)} a year (before tax).` : "No pension. Living on savings, vibes and early-bird specials."}</div>
        <div className="mt-1 text-xs text-white/40">I can still un-retire: apply for any job.</div>
      </Card>
    );
  return <Empty>{p.age < 14 ? "No job yet. I'm a professional kid." : "Unemployed. The Jobs, Gigs and Special tabs are hiring."}</Empty>;
}

function JobView(props: PanelProps) {
  const { s } = props;
  const p = s.player;
  const c = p.career!;
  const ladder = ladderOf(c);
  const next = ladder[c.level + 1];
  const tax = countryById(p.country).tax;
  const boss = workNpcs(s).filter((n) => n.role === "boss");
  const coworkers = workNpcs(s).filter((n) => n.role === "coworker");
  return (
    <>
      <Card>
        <div className="mb-2 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-lg font-black">{c.title}</div>
            <div className="truncate text-xs text-white/50">{c.company}</div>
          </div>
          <Pill tone={c.partTime ? "neutral" : "gold"}>{c.partTime ? "Part-time" : `Level ${c.level + 1}/${ladder.length}`}</Pill>
        </div>
        <div className="mb-2 flex gap-2">
          <StatTile label={c.partTime ? "Hourly" : "Salary"}>{c.partTime ? fmtMoney(Number(c.meta.hourly) || 0) : fmtMoney(c.salary)}</StatTile>
          <StatTile label="Take-home/yr">{fmtMoney(Math.round(c.salary * (1 - tax)))}</StatTile>
          <StatTile label="Years">{c.yearsTotal}</StatTile>
        </div>
        <Bar label="Performance" emoji="📈" value={c.performance} />
        <div className="mt-1.5 text-xs text-white/45">
          {c.performance <= 30 ? "🔥 Danger zone: I could get fired at my next birthday." : c.performance >= 70 ? (next ? `Promotion-ready after 2 years in role (${c.yearsInRole} so far). Next: ${next.title}.` : "At the top of the ladder.") : next ? `Next rung: ${next.title}. Get performance to 70%+.` : "Keep it up."}
        </div>
      </Card>
      <Actions {...props} group="job" title="Work" />
      <PeopleActions {...props} people={boss} group="job-boss" title="Boss" label={(n: Person) => n.jobTitle ?? "Boss"} />
      <PeopleActions {...props} people={coworkers} group="job-coworker" title="Coworkers" label={(n: Person) => `${n.jobTitle ?? "Coworker"} · age ${n.age}`} />
      <Hint>Raises of 3-8% land every birthday based on performance. Retire after 10+ years with decent performance to earn a pension.</Hint>
    </>
  );
}

function TrackView(props: PanelProps) {
  const { s } = props;
  const p = s.player;
  const c = p.career!;
  const t = TRACKS[c.track!];
  const bars = t.bars?.(s) ?? [];
  const info = t.info?.(s) ?? [];
  const people = workNpcs(s);
  return (
    <>
      <Card>
        <div className="mb-2 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-lg font-black">
              {t.emoji} {c.title}
            </div>
            <div className="truncate text-xs text-white/50">{c.company}</div>
          </div>
          <Pill tone="gold">{t.name}</Pill>
        </div>
        <div className="mb-2 flex gap-2">
          <StatTile label={c.salary ? "Pay/yr" : "Pay"}>{c.salary ? fmtMoney(c.salary) : "Per gig"}</StatTile>
          <StatTile label="Fame">{Math.round(p.fame.fame)}%</StatTile>
          <StatTile label="Years">{c.yearsTotal}</StatTile>
        </div>
        <Bars bars={bars} />
        {info.length ? (
          <ul className="mt-2 space-y-0.5 text-xs text-white/55">
            {info.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        ) : null}
      </Card>
      {c.track === "athlete" ? <NationalCard s={s} /> : null}
      {c.track === "athlete" || c.track === "coach" ? <MyLeague s={s} /> : null}
      {c.track === "hustle" ? <HustlePicker {...props} /> : null}
      <Actions {...props} group={t.group} title={t.name} exclude={c.track === "hustle" ? ["hustle-work"] : undefined} />
      <Actions {...props} group="job" title="Career" />
      {people.length ? <PeopleActions {...props} people={people} group={people[0]?.role === "boss" ? "job-boss" : "job-coworker"} title="Colleagues" /> : null}
    </>
  );
}

function HustlePicker(props: PanelProps) {
  const [hustle, setHustle] = useState<string>(HUSTLES[0].id);
  const [spot, setSpot] = useState<string>(SPOTS[1].id);
  const sp = SPOTS.find((x) => x.id === spot) ?? SPOTS[0];
  return (
    <Section title="Work the street">
      <div className="space-y-2 border-b border-white/5 px-3 py-2">
        <Chips options={HUSTLES.map((h) => ({ id: h.id, label: h.name, emoji: h.emoji }))} value={hustle} onChange={setHustle} />
        <Chips options={SPOTS.map((x) => ({ id: x.id, label: x.name }))} value={spot} onChange={setSpot} />
        <div className="text-xs text-white/50">
          Foot traffic ×{sp.traffic} · trouble risk {Math.round(sp.risk * 100)}%
        </div>
      </div>
      <ActionRow {...props} id="hustle-work" vars={{ hustle, spot }} subtitle="Earn cash and street rep" />
    </Section>
  );
}

function RoyalCard(props: PanelProps) {
  const { s } = props;
  const p = s.player;
  const r = p.royalty!;
  const country = countryById(r.country || p.country);
  return (
    <>
      <Card className="border-amber-300/30 bg-gradient-to-br from-amber-400/10 to-purple-900/10">
        <div className="mb-1 flex items-center justify-between gap-2">
          <div className="text-lg font-black">👑 {r.title}</div>
          {r.onThrone ? <Pill tone="gold">Reigning</Pill> : <Pill>#{r.heirRank} in line</Pill>}
        </div>
        <div className="mb-2 text-xs text-white/55">
          House of {s.legacy.familyName || p.last} · {country.flag} {country.name}
        </div>
        <Bar label="Respect" emoji="🙇" value={r.respect} />
        <div className="mt-1.5 text-xs text-white/45">{r.onThrone ? "Respect under 15% risks a polite uprising." : "I take the throne when the reigning monarch dies or abdicates."}</div>
      </Card>
      <Actions {...props} group="royal" title="Royal duties" />
      {r.onThrone ? (
        <Section title="Royal decrees">
          {DECREES.map((d) => (
            <ActionRow key={d.id} {...props} id="royal-decree" vars={{ decree: d.id }} emoji="📜" label={d.text.charAt(0).toUpperCase() + d.text.slice(1)} subtitle={d.money ? `${d.money > 0 ? "+" : ""}${fmtMoney(d.money)} treasury` : "Free"} />
          ))}
        </Section>
      ) : null}
    </>
  );
}

function CampaignCard(props: PanelProps) {
  const { s } = props;
  const p = s.player;
  const o = officeById(p.flags.campaignOffice);
  if (!o) return null;
  const odds = electionOdds(s, o, Number(p.flags.campaignBudget) || 0, Number(p.flags.campaignBonus) || 0);
  return (
    <>
      <Card className="border-sky-300/30">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-base font-bold">🗳️ Running for {officeTitle(s, o)}</div>
            <div className="text-xs text-white/50">Election day: my next birthday</div>
          </div>
          <Odds p={odds} label="Win" />
        </div>
      </Card>
      <Actions {...props} group="campaign" title="Campaign trail" />
    </>
  );
}
