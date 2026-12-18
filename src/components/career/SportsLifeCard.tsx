"use client";
// National team card (athletes) and the coach-track sport picker (Special tab).
import { useState } from "react";
import { Btn, Pill, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { countryById } from "@/engine/world";
import { COACH_SPORTS, coachOdds } from "@/systems/coaching";
import { leagueSportOf, type LeagueSport } from "@/systems/leagues";
import { nationalInfo } from "@/systems/nationalTeam";
import type { GameState } from "@/engine/types";
import { Card, Chips, Hint, Odds } from "./kit";

export function NationalCard({ s }: { s: GameState }) {
  const info = nationalInfo(s);
  if (!info || (!info.caps && s.player.career?.track !== "athlete")) return null;
  const c = countryById(s.player.country);
  return (
    <Card className="border-sky-300/15">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="text-sm font-bold">
          {c.flag} {c.name} national team
        </div>
        {info.captain ? <Pill tone="gold">©️ Captain</Pill> : info.active ? <Pill tone="good">In the squad</Pill> : <Pill>Not selected</Pill>}
      </div>
      <div className="flex flex-wrap gap-1.5 text-xs">
        <Pill>🧢 {info.caps} caps</Pill>
        {info.goals ? <Pill>⚽ {info.goals} intl goals</Pill> : null}
        {info.cups ? <Pill tone="gold">🌍 {info.cups}× Global Cup</Pill> : null}
        {info.golds ? <Pill tone="gold">🥇 {info.golds}× Intl Games gold</Pill> : null}
      </div>
      {info.last ? <div className="mt-1.5 text-xs text-white/55">Last tournament: {info.last}</div> : null}
      {s.player.career?.track === "athlete" ? (
        <div className="mt-1.5 flex items-center justify-between text-xs text-white/50">
          <span>
            Next {info.nextName}: {info.nextYear} · call-up bar rating {info.bar}+
          </span>
          <Odds p={info.odds} label="Call-up" />
        </div>
      ) : null}
    </Card>
  );
}

export function CoachPicker({ s, act, reason }: PanelProps & { reason: string | false }) {
  const ex = leagueSportOf(s.player.flags.exSport);
  const [sport, setSport] = useState<LeagueSport>(ex ?? "soccer");
  const st = actionState(s, "coach-start");
  const why = reason || (st.ok ? false : st.reason);
  return (
    <>
      <div className="mb-1 text-xs text-white/50">Sport</div>
      <div className="mb-2">
        <Chips options={COACH_SPORTS.map((x) => ({ id: x.id, label: x.name, emoji: x.emoji }))} value={sport} onChange={setSport} />
      </div>
      <div className="mb-3 flex items-center justify-between text-xs text-white/60">
        <span>Start at a struggling club in a lower division. Win and bigger clubs call.</span>
        {!why ? <Odds p={coachOdds(s)} label="Hired" /> : null}
      </div>
      <Btn full disabled={!!why} onClick={() => act((d) => runAction(d, "coach-start", undefined, { sport }))}>
        {why ? `🔒 ${why}` : "Find a coaching job"}
      </Btn>
      <Hint>Your old sport and playing rating set your starting skill. Finish bottom and the board might sack you.</Hint>
    </>
  );
}
