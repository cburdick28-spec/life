"use client";
// Part-time jobs (14+) and freelance one-off gigs (13+).
import { useState } from "react";
import { Empty, Pill, Row, Section, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { fmtMoney, used } from "@/engine/core";
import { GIGS, GIG_RATES, gigReason, partTimeChance, partTimeListings, partTimeReason, type GigRate } from "@/engine/systems/career";
import { countryById } from "@/engine/world";
import { Card, Chips, Hint, Odds } from "./kit";

export default function GigsTab(props: PanelProps) {
  const { s, act } = props;
  const p = s.player;
  const [rate, setRate] = useState<GigRate>("fair");
  if (p.age < 13) return <Empty>Gigs open at 13 and part-time jobs at 14. For now my only employer is the tooth fairy.</Empty>;
  if (p.prison) return <Empty>No gigs from a cell. (Prison jobs live in Activities › Prison Life.)</Empty>;
  const wealth = countryById(p.country).wealth;
  const pt = actionState(s, "pt-apply");
  const gig = actionState(s, "gig-do");
  const gigsLeft = Math.max(0, 4 - used(s, "act:gig-do"));
  const c = p.career;
  return (
    <>
      {c?.partTime ? (
        <Card>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-base font-bold">{c.title}</div>
              <div className="truncate text-xs text-white/50">
                {fmtMoney(Number(c.meta.hourly) || 0)}/hr · {Number(c.meta.hours) || 0} hrs/week · ~{fmtMoney(c.salary)}/yr
              </div>
            </div>
            <Pill tone="good">Current job</Pill>
          </div>
          <div className="mt-1 text-xs text-white/40">Manage it in the My Job tab.</div>
        </Card>
      ) : null}

      <Section title="Part-time jobs" right={p.age >= 14 && pt.ok ? <Odds p={partTimeChance(s)} label="Hire" /> : <span className="text-xs text-white/40">{p.age < 14 ? "Age 14+" : pt.reason}</span>}>
        {partTimeListings(s).map((j) => {
          const why = partTimeReason(s, j);
          const hourly = j.wage * wealth;
          return (
            <Row
              key={j.id}
              emoji={j.emoji}
              title={j.title}
              subtitle={`${fmtMoney(hourly)}/hr · ${j.hours[0]}-${j.hours[1]} hrs/week`}
              reason={why || undefined}
              disabled={!!why || !pt.ok}
              onClick={() => act((d) => runAction(d, "pt-apply", undefined, { job: j.id }))}
            />
          );
        })}
      </Section>

      <Section title={`Freelance gigs · ${gigsLeft}/4 left this year`}>
        <div className="border-b border-white/5 px-3 py-2">
          <div className="mb-1 text-xs text-white/50">My rate</div>
          <Chips
            options={(Object.keys(GIG_RATES) as GigRate[]).map((k) => ({ id: k, label: `${GIG_RATES[k].label} · ${Math.round(GIG_RATES[k].odds * 100)}%` }))}
            value={rate}
            onChange={setRate}
          />
        </div>
        {GIGS.map((g) => {
          const why = gigReason(s, g);
          const r = GIG_RATES[rate];
          const lo = Math.round(g.rate * r.mult * g.hours[0] * wealth);
          const hi = Math.round(g.rate * r.mult * g.hours[1] * wealth);
          return (
            <Row
              key={g.id}
              emoji={g.emoji}
              title={g.label}
              subtitle={`${fmtMoney(lo)}–${fmtMoney(hi)} · ${g.hours[0]}-${g.hours[1]} hrs`}
              reason={why || (!gig.ok ? gig.reason : undefined)}
              disabled={!!why || !gig.ok}
              right={why ? undefined : <Odds p={r.odds} />}
              onClick={() => act((d) => runAction(d, "gig-do", undefined, { gig: g.id, rate }))}
            />
          );
        })}
      </Section>
      <Hint>Premium rates pay 60% more, but most people won&apos;t bite. Part-time jobs pay every year and fit around school.</Hint>
    </>
  );
}
