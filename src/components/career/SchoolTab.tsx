"use client";
// School / university tab: context-aware by age and stage.
import { useState } from "react";
import { Bar, Empty, Pill, Row, Section, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { fmtMoney } from "@/engine/core";
import {
  CC_PROGRAMS,
  CLIQUES,
  CLUBS,
  GRAD_PROGRAMS,
  SCHOOL_SPORTS,
  ccById,
  clubReason,
  cliqueById,
  cliqueOdds,
  cliqueReason,
  clubsOf,
  educationSummary,
  gradChance,
  gradReason,
  gradeLabel,
  hasAssociate,
  hasMajor,
  inK12,
  isStudent,
  offeredMajors,
  sportById,
  sportOdds,
  sportReason,
  sportsOf,
  tuitionFor,
  uniChance,
  uniReason,
} from "@/systems/education";
import type { Person } from "@/engine/types";
import { ActionRow, Actions, Card, Chips, Hint, Odds, PeopleActions, StatTile } from "./kit";
import AcademyCard from "./AcademyCard";

export default function SchoolTab(props: PanelProps) {
  const { s } = props;
  const p = s.player;
  if (p.prison) {
    return (
      <Empty>
        School is on pause while I&apos;m locked up. When I&apos;m out, I can go back (or take the GED).
      </Empty>
    );
  }
  if (p.age < 3 || (p.education.stage === "none" && p.age < 18 && !p.education.dropout)) {
    return <Empty>Too young for school. My current job is being adorable. Preschool starts at 3.</Empty>;
  }
  if (inK12(p)) return <K12 {...props} />;
  if (isStudent(p)) return <College {...props} />;
  return <AfterSchool {...props} />;
}

// ---------------------------------------------------------------------------

function K12(props: PanelProps) {
  const { s } = props;
  const p = s.player;
  const e = p.education;
  const teachers = Object.values(s.people).filter((n) => n.role === "teacher" && n.alive);
  const classmates = Object.values(s.people).filter((n) => n.role === "classmate" && n.alive);
  const canClubs = e.stage === "middle" || e.stage === "high";
  const strikes = Number(p.flags.schoolStrikes) || 0;
  return (
    <>
      <Card>
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-base font-bold">{gradeLabel(p)}</div>
            <div className="text-xs text-white/50">{p.city} · year {e.yearsInStage + 1}</div>
          </div>
          {strikes ? <Pill tone="bad">{strikes === 1 ? "1 strike" : `${strikes} strikes`}</Pill> : <Pill tone="good">Clean record</Pill>}
        </div>
        {e.stage !== "preschool" ? (
          <div className="space-y-1.5">
            <Bar label="Grades" emoji="📝" value={e.grades} />
            <Bar label="Popularity" emoji="⭐" value={e.popularity} />
          </div>
        ) : (
          <p className="text-sm text-white/60">Preschool is mostly naps, glue and emotional growth.</p>
        )}
      </Card>
      <Actions {...props} group="school" title="School life" />
      {canClubs ? <Extracurriculars {...props} /> : null}
      <AcademyCard {...props} />
      <PeopleActions {...props} people={teachers} group="school-teacher" title="Teachers" label={(n: Person) => `${n.meta.subject ?? "Class"} teacher · ${Number(n.meta.strict) >= 60 ? "strict" : "chill"}`} />
      <PeopleActions {...props} people={classmates} group="school-classmate" title="Classmates" label={(n: Person) => `Classmate, age ${n.age}`} />
      {p.education.dropout ? null : <Hint>Tip: grades and sports years carry into college admissions, scholarships and the pro draft.</Hint>}
    </>
  );
}

function Extracurriculars(props: PanelProps) {
  const { s, act } = props;
  const p = s.player;
  const mine = clubsOf(p);
  const teams = sportsOf(p);
  const clique = cliqueById(p.education.clique);
  const join = actionState(s, "edu-join-club");
  const tryout = actionState(s, "edu-tryout");
  const cliqueSt = actionState(s, "edu-join-clique");
  return (
    <>
      <Section title={`Clubs & teams${mine.length + teams.length ? ` (${mine.length + teams.length})` : ""}`}>
        {mine.map((id) => {
          const c = CLUBS.find((x) => x.id === id);
          return <ActionRow key={id} {...props} id="edu-leave-club" vars={{ club: id }} emoji={c?.emoji ?? "🧩"} label={c?.name ?? id} subtitle="Member · tap to quit" />;
        })}
        {teams.map((id) => {
          const sp = sportById(id);
          return <ActionRow key={id} {...props} id="edu-leave-club" vars={{ club: `sport:${id}` }} emoji={sp?.emoji ?? "🏅"} label={`${sp?.name ?? id} team`} subtitle={`On the team · ${Number(p.flags.sportYears) || 0} season(s) total · tap to quit`} />;
        })}
        <ActionRow {...props} id="edu-practice" />
        {clique ? <ActionRow {...props} id="edu-leave-clique" emoji={clique.emoji} label={`Leave the ${clique.name}`} /> : null}
        {!mine.length && !teams.length && !clique ? <Row emoji="🫥" title="Not in anything yet" subtitle="Clubs boost popularity; teams build athleticism" /> : null}
      </Section>
      <Section title="Join a club" right={<span className="text-xs text-white/40">{join.ok ? "" : join.reason}</span>}>
        {CLUBS.map((c) => {
          const why = clubReason(s, c);
          return <Row key={c.id} emoji={c.emoji} title={c.name} disabled={!!why || !join.ok} reason={why || undefined} subtitle={c.minGrades ? `Grades ${c.minGrades}+` : c.minPopularity ? `Popularity ${c.minPopularity}+` : "Open to all"} onClick={() => act((d) => runAction(d, "edu-join-club", undefined, { club: c.id }))} />;
        })}
      </Section>
      <Section title="Sports tryouts" right={<span className="text-xs text-white/40">{tryout.ok ? "" : tryout.reason}</span>}>
        {SCHOOL_SPORTS.map((sp) => {
          const why = sportReason(s, sp);
          return <Row key={sp.id} emoji={sp.emoji} title={sp.name} disabled={!!why || !tryout.ok} reason={why || undefined} subtitle={sp.pro ? "Can lead to a pro career" : "Just for the glory"} right={why ? undefined : <Odds p={sportOdds(s, sp)} />} onClick={() => act((d) => runAction(d, "edu-tryout", undefined, { sport: sp.id }))} />;
        })}
      </Section>
      <Section title="Cliques" right={<span className="text-xs text-white/40">{cliqueSt.ok ? "" : cliqueSt.reason}</span>}>
        {CLIQUES.map((c) => {
          const why = cliqueReason(s, c);
          return <Row key={c.id} emoji={c.emoji} title={c.name} disabled={!!why || !cliqueSt.ok} reason={why || undefined} right={why ? undefined : <Odds p={cliqueOdds(s)} />} onClick={() => act((d) => runAction(d, "edu-join-clique", undefined, { clique: c.id }))} />;
        })}
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------

function College(props: PanelProps) {
  const { s } = props;
  const p = s.player;
  const e = p.education;
  const profs = Object.values(s.people).filter((n) => n.role === "teacher" && n.alive);
  const classmates = Object.values(s.people).filter((n) => n.role === "classmate" && n.alive);
  const share = p.flags.tuitionShare === undefined ? 1 : Number(p.flags.tuitionShare);
  const kind = e.stage === "grad" ? (e.gradProgram ?? "law") : p.flags.eduCC ? "cc" : "uni";
  const tuition = tuitionFor(s, kind as Parameters<typeof tuitionFor>[1]);
  return (
    <>
      <Card>
        <div className="mb-2 text-base font-bold">{gradeLabel(p)}</div>
        <div className="mb-2 flex gap-2">
          <StatTile label={tuition < 0 ? "Stipend" : "Tuition/yr"}>{tuition < 0 ? fmtMoney(-tuition) : fmtMoney(Math.round(tuition * share))}</StatTile>
          <StatTile label="Loans" tone={e.studentLoans > 0 ? "bad" : undefined}>{fmtMoney(e.studentLoans)}</StatTile>
        </div>
        {e.scholarship ? <div className="mb-2"><Pill tone="gold">🎖️ {e.scholarship}</Pill></div> : null}
        {p.flags.collegeAthlete ? <div className="mb-2"><Pill tone="good">🏅 College athlete</Pill></div> : null}
        <Bar label="Grades" emoji="📝" value={e.grades} />
      </Card>
      <Actions {...props} group="school" title="Campus life" />
      <Section title="Sports">
        <ActionRow {...props} id="edu-practice" />
      </Section>
      <PeopleActions {...props} people={profs} group="school-teacher" title="Professors" label={(n: Person) => `Professor of ${n.meta.subject ?? "Stuff"}`} />
      <PeopleActions {...props} people={classmates} group="school-classmate" title="Classmates" label={(n: Person) => `Classmate, age ${n.age}`} />
    </>
  );
}

// ---------------------------------------------------------------------------

function AfterSchool(props: PanelProps) {
  const { s, act } = props;
  const p = s.player;
  const e = p.education;
  const [funding, setFunding] = useState<"loans" | "parents">("loans");
  const [open, setOpen] = useState<"uni" | "cc" | "grad" | null>(null);
  const uni = actionState(s, "edu-apply-uni");
  const cc = actionState(s, "edu-apply-cc");
  const grad = actionState(s, "edu-apply-grad");
  const uniWhy = uniReason(s);
  const majors = offeredMajors(s);
  const tuition = tuitionFor(s, "uni");
  return (
    <>
      <Card>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-white/45">Education</div>
        <div className="text-base font-bold">{educationSummary(p)}</div>
        {e.degrees.length ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {e.degrees.map((d) => (
              <Pill key={d} tone="gold">🎓 {d.replace(":", " · ")}</Pill>
            ))}
          </div>
        ) : null}
        {e.studentLoans > 0 ? <div className="mt-2 text-sm text-rose-300">Student loans: {fmtMoney(e.studentLoans)}</div> : null}
      </Card>

      <Actions {...props} group="edu" title="Options" exclude={["edu-apply-uni", "edu-apply-cc", "edu-apply-grad"]} />

      <Section title="University (4 years)" right={uniWhy ? <span className="text-xs text-white/40">{uniWhy}</span> : <Odds p={uniChance(s)} label="Accept" />}>
        <Row emoji="🎓" title="Choose a major" subtitle={uni.ok ? `${majors.length} majors offered this year · ${tuition ? `${fmtMoney(tuition)}/yr` : "free tuition here"}` : uni.reason} disabled={!uni.ok} onClick={() => setOpen(open === "uni" ? null : "uni")} right={open === "uni" ? "▾" : "▸"} />
        {open === "uni" && uni.ok ? (
          <div className="border-t border-white/5 bg-black/20 p-2">
            {tuition > 0 ? (
              <div className="mb-2 px-1">
                <div className="mb-1 text-xs text-white/50">Who pays?</div>
                <Chips options={[{ id: "loans", label: "Student loans", emoji: "🏦" }, { id: "parents", label: "Ask my parents", emoji: "🙏" }]} value={funding} onChange={setFunding} />
              </div>
            ) : null}
            <div className="max-h-72 overflow-y-auto rounded-xl">
              {majors.map((m) => (
                <Row key={m.id} emoji={m.emoji} title={m.name} subtitle={`${m.kind}${m.stem ? " · STEM" : ""}${m.grad.length ? ` · leads to ${m.grad.slice(0, 3).join(", ")}` : ""}`} disabled={hasMajor(p, m.name)} reason={hasMajor(p, m.name) ? "Already have this degree" : undefined} onClick={() => act((d) => runAction(d, "edu-apply-uni", undefined, { major: m.id, funding }))} />
              ))}
            </div>
            <Hint>Majors on offer change every year. Grades 85+ and Smarts 80+ can earn a full scholarship; varsity athletes may get a full ride.</Hint>
          </div>
        ) : null}
      </Section>

      <Section title="Community college (2 years)">
        <Row emoji="🏫" title="Pick a trade program" subtitle={cc.ok ? `Open admission · ${fmtMoney(tuitionFor(s, "cc"))}/yr` : cc.reason} disabled={!cc.ok} onClick={() => setOpen(open === "cc" ? null : "cc")} right={open === "cc" ? "▾" : "▸"} />
        {open === "cc" && cc.ok ? (
          <div className="border-t border-white/5 bg-black/20 p-2">
            {CC_PROGRAMS.map((c) => (
              <Row key={c.id} emoji={c.emoji} title={c.name} disabled={hasAssociate(p, c.name)} reason={hasAssociate(p, c.name) ? "Already finished" : undefined} onClick={() => act((d) => runAction(d, "edu-apply-cc", undefined, { program: c.id }))} />
            ))}
          </div>
        ) : null}
      </Section>

      <Section title="Grad school">
        <Row emoji="🏛️" title="Law, medicine, business, PhD..." subtitle={grad.ok ? "Each program needs a matching major" : grad.reason} disabled={!grad.ok && !e.degrees.length} onClick={() => setOpen(open === "grad" ? null : "grad")} right={open === "grad" ? "▾" : "▸"} />
        {open === "grad" ? (
          <div className="border-t border-white/5 bg-black/20 p-2">
            {GRAD_PROGRAMS.map((g) => {
              const why = gradReason(s, g);
              const t = tuitionFor(s, g.id);
              return (
                <Row
                  key={g.id}
                  emoji={g.emoji}
                  title={`${g.name} (${g.degree})`}
                  subtitle={`${g.years} yrs · ${t < 0 ? `stipend ${fmtMoney(-t)}/yr` : `${fmtMoney(t)}/yr`}`}
                  disabled={!!why || !grad.ok}
                  reason={why || (!grad.ok ? grad.reason : undefined)}
                  right={why ? undefined : <Odds p={gradChance(s, g)} />}
                  onClick={() => act((d) => runAction(d, "edu-apply-grad", undefined, { program: g.id }))}
                />
              );
            })}
          </div>
        ) : null}
      </Section>
      {p.flags.eduCC ? <Hint>Currently enrolled: {ccById(p.flags.eduCC)?.name}</Hint> : null}
    </>
  );
}
