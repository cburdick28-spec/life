"use client";
// Youth Academy card: tryout picker (with odds) or my academy status, contract outlook and actions.
import { useState } from "react";
import { Bar, Btn, Pill, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { ACADEMY_MAX_AGE, ACADEMY_MIN_AGE, ACADEMY_SPORTS, CONTRACT_AGE, academyLabel, academyOf, contractBar, contractOdds, expectedRating, tryoutOdds, tryoutReason, type AcademySport } from "@/systems/academy";
import { sportsOf } from "@/systems/education";
import { Actions, Card, Chips, Hint, Odds } from "./kit";

export default function AcademyCard(props: PanelProps) {
  const { s, act } = props;
  const p = s.player;
  const a = academyOf(p);
  const firstSport = sportsOf(p).find((x): x is AcademySport => ACADEMY_SPORTS.some((y) => y.id === x)) ?? "soccer";
  const [sport, setSport] = useState<AcademySport>(firstSport);
  if (!a && (p.age < ACADEMY_MIN_AGE - 1 || p.age > ACADEMY_MAX_AGE)) return null;
  if (a) {
    const bar = contractBar(a.sport, Math.max(p.age, CONTRACT_AGE[a.sport]));
    const odds = contractOdds(p, a);
    const atRisk = a.rating < expectedRating(p.age);
    return (
      <Card className="border-emerald-400/20">
        <div className="mb-2 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-200/70">Youth academy</div>
            <div className="truncate text-base font-bold">
              {ACADEMY_SPORTS.find((x) => x.id === a.sport)?.emoji} {academyLabel(a)}
            </div>
            <div className="text-xs text-white/50">
              Year {a.years + 1}
              {a.kind === "prep" && a.partner ? ` · feeds into the ${a.partner}` : a.kind === "youth" ? " · pro trials abroad" : ""}
            </div>
          </div>
          {a.scouted ? <Pill tone="gold">👀 Scouted</Pill> : atRisk ? <Pill tone="bad">At risk</Pill> : <Pill tone="good">Squad</Pill>}
        </div>
        <Bar label="Academy rating" emoji="📈" value={a.rating} />
        <div className="mt-1.5 text-xs text-white/50">
          {p.age < CONTRACT_AGE[a.sport]
            ? `First-team contracts from age ${CONTRACT_AGE[a.sport]} (rating ${bar}+ needed). Keep it above ${expectedRating(p.age)} or risk release.`
            : odds > 0
              ? <>Contract chance at my next birthday: <Odds p={odds} /></>
              : `Need rating ${bar}+ for a first-team offer.`}
        </div>
        <div className="mt-2">
          <Actions {...props} group="academy" />
        </div>
      </Card>
    );
  }
  const reason = tryoutReason(s, sport);
  const st = actionState(s, "acad-tryout");
  const why = reason || (st.ok ? false : st.reason);
  return (
    <Card>
      <div className="mb-1 text-base font-bold">🥅 Youth academy</div>
      <div className="mb-2 text-xs text-white/55">
        Ages {ACADEMY_MIN_AGE}-{ACADEMY_MAX_AGE}. Train with a real club (or a prep program) alongside school. At {CONTRACT_AGE.soccer}-18 the best get a first-team contract and skip the draft.
      </div>
      <div className="mb-2">
        <Chips options={ACADEMY_SPORTS.map((x) => ({ id: x.id, label: x.name, emoji: x.emoji }))} value={sport} onChange={setSport} />
      </div>
      <Btn full disabled={!!why} onClick={() => act((d) => runAction(d, "acad-tryout", undefined, { sport }))}>
        {why ? `🔒 ${why}` : <>Try out · {Math.round(tryoutOdds(s, sport) * 100)}%</>}
      </Btn>
      <Hint>Odds rise with athleticism, sports seasons and being on the school team for that sport.</Hint>
    </Card>
  );
}
