"use client";
// Full-time job listings: requirements, pay range, interview odds and ladders.
import { useState } from "react";
import { Btn, Empty, Pill, Row, Section, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { fmtMoney } from "@/engine/core";
import { companyFor, eduLabel, hireChance, jobListings, jobReason, type JobDef } from "@/engine/systems/career";
import { scaled } from "@/engine/systems/education";
import type { GameState } from "@/engine/types";
import { ActionRow, Card, Hint, Odds } from "./kit";

function payRange(s: GameState, j: JobDef): string {
  const lo = scaled(s, j.ladder[0].pay[0] * 1000);
  const hi = scaled(s, j.ladder[0].pay[1] * 1000);
  return `${fmtMoney(lo)}–${fmtMoney(hi)}`;
}

function reqList(j: JobDef): string[] {
  const q = j.req;
  const out: string[] = [];
  const ed = eduLabel(q);
  if (ed) out.push(ed);
  if (q.minAge) out.push(`Age ${q.minAge}+`);
  if (q.smarts) out.push(`Smarts ${q.smarts}+`);
  if (q.looks) out.push(`Looks ${q.looks}+`);
  if (q.athleticism) out.push(`Athleticism ${q.athleticism}+`);
  if (q.health) out.push(`Health ${q.health}+`);
  if (q.charisma) out.push(`Charisma ${q.charisma}+`);
  if (q.license) out.push("Driver's license");
  if (q.pilot) out.push("Pilot's license");
  if (q.noFelony) out.push("No felonies");
  return out.length ? out : ["No requirements"];
}

export default function JobsTab(props: PanelProps) {
  const { s, act } = props;
  const p = s.player;
  const [open, setOpen] = useState<string | null>(null);
  if (p.age < 18) {
    return (
      <>
        <Empty>Full-time jobs open at 18. Until then: part-time work and gigs (see the Gigs tab).</Empty>
      </>
    );
  }
  if (p.prison) return <Empty>Hard to interview from a cell. Jobs will be here when I&apos;m out.</Empty>;
  const list = jobListings(s);
  const recruiter = Number(p.flags.recruiterAge) === p.age && p.flags.recruiterAge !== undefined;
  const apply = actionState(s, "job-apply");
  const qualified = list.filter((j) => !jobReason(s, j)).length;
  return (
    <>
      <Card>
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-base font-bold">{recruiter ? "Recruiter's picks" : "This year's listings"}</div>
            <div className="text-xs text-white/50">
              {list.length} openings · {qualified} I qualify for{p.criminalRecord.length ? " · my record hurts my odds" : ""}
            </div>
          </div>
          {recruiter ? <Pill tone="gold">🕵️ Recruiter</Pill> : null}
        </div>
      </Card>
      {!recruiter ? (
        <Section>
          <ActionRow {...props} id="job-recruiter" subtitle="See every job you qualify for this year" />
        </Section>
      ) : null}
      <Section title="Openings">
        {list.length === 0 ? <Row emoji="🫥" title="Nothing fits right now" subtitle="Get a degree or a license, then check again next year" /> : null}
        {list.map((j) => {
          const why = jobReason(s, j);
          const company = companyFor(s, j);
          const isOpen = open === j.id;
          return (
            <div key={j.id}>
              <Row
                emoji={j.emoji}
                title={j.ladder[0].title}
                subtitle={`${company} · ${payRange(s, j)}`}
                reason={why ? `${company} · ${why}` : undefined}
                right={why ? <span className="text-white/30">🔒</span> : <Odds p={hireChance(s, j)} />}
                onClick={() => setOpen(isOpen ? null : j.id)}
              />
              {isOpen ? (
                <div className="border-b border-white/5 bg-black/20 px-3 py-3">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-white/45">Career ladder</div>
                  <ol className="mb-3 space-y-1 text-sm">
                    {j.ladder.map((r, i) => (
                      <li key={r.title} className="flex justify-between gap-2">
                        <span className="truncate text-white/80">
                          {i + 1}. {r.title}
                        </span>
                        <span className="shrink-0 tabular-nums text-white/50">{fmtMoney(scaled(s, r.pay[0] * 1000))}+</span>
                      </li>
                    ))}
                  </ol>
                  <div className="mb-3 flex flex-wrap gap-1.5">
                    {reqList(j).map((x) => (
                      <Pill key={x}>{x}</Pill>
                    ))}
                  </div>
                  <Btn full disabled={!!why || !apply.ok} onClick={() => act((d) => runAction(d, "job-apply", undefined, { job: j.id, company }))}>
                    {why ? why : p.career?.jobId === j.id ? "Current job" : `Apply · ${Math.round(hireChance(s, j) * 100)}% interview odds`}
                  </Btn>
                </div>
              ) : null}
            </div>
          );
        })}
      </Section>
      <Hint>Applying opens an interview. Smarts and charisma raise the odds; a criminal record, a recent firing or old age lower them. Listings refresh every birthday.</Hint>
    </>
  );
}
