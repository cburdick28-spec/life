"use client";
// Hobbies & skills: start a hobby, practice it up through the tiers, compete, and get paid once you're great.
import { actionState, runAction } from "@/engine/actions";
import { fmtMoney } from "@/engine/core";
import { COMPETE_MIN, HOBBIES, SIDE_MIN, competeOdds, hasHobby, quitHobby, skillOf, skillTier, startHobby } from "@/systems/hobbies";
import { Bar, Btn, Pill, Row, Section, type PanelProps } from "@/components/ui";

export default function Hobbies({ s, act }: PanelProps) {
  const p = s.player;
  const mine = HOBBIES.filter((h) => hasHobby(p, h.id));
  const others = HOBBIES.filter((h) => !hasHobby(p, h.id));
  return (
    <div>
      <p className="mb-3 px-1 text-sm text-white/60">
        Practice to level up (4 sessions a year). At {COMPETE_MIN}+ skill you can compete for prizes; at {SIDE_MIN}+ it pays every year. Skip a year and you get rusty.
      </p>
      {mine.length ? (
        <Section title="My hobbies">
          {mine.map((h) => {
            const sk = skillOf(p, h.id);
            const prac = actionState(s, "hobby-practice");
            const used = s.yearCounters[`hobby:${h.id}`] ?? 0;
            const canComp = sk >= COMPETE_MIN && !(s.yearCounters[`compete:${h.id}`] ?? 0) && !p.prison;
            return (
              <div key={h.id} className="border-b border-white/5 px-3 py-3 last:border-b-0">
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="text-2xl">{h.emoji}</span>
                  <span className="flex-1 font-semibold">{h.name}</span>
                  <Pill tone={sk >= SIDE_MIN ? "gold" : sk >= COMPETE_MIN ? "good" : "neutral"}>{skillTier(sk)}</Pill>
                </div>
                <Bar value={sk} color="bg-sky-400" />
                <div className="mt-2 flex flex-wrap gap-2">
                  <Btn small disabled={!prac.ok || used >= 4} onClick={() => act((d) => runAction(d, "hobby-practice", undefined, { hobby: h.id }))}>
                    🔁 Practice ({4 - used} left)
                  </Btn>
                  <Btn small variant="good" disabled={!canComp} onClick={() => act((d) => runAction(d, "hobby-compete", undefined, { hobby: h.id }))}>
                    {h.compete.emoji} {sk >= COMPETE_MIN ? `${h.compete.name} · ${Math.round(competeOdds(p, h.id) * 100)}%` : `Compete at ${COMPETE_MIN}`}
                  </Btn>
                  <Btn small variant="ghost" onClick={() => act((d) => quitHobby(d, h.id))}>
                    Quit
                  </Btn>
                </div>
                {sk >= SIDE_MIN ? <p className="mt-1.5 text-xs text-amber-200/80">💸 Earning from {h.side.name} every year</p> : null}
              </div>
            );
          })}
        </Section>
      ) : null}
      <Section title="Pick up a hobby">
        {others.map((h) => {
          const cost = p.age < 18 ? 0 : h.startCost;
          const reason = p.prison ? "Not from a cell" : p.age < h.minAge ? `Age ${h.minAge}+` : p.money < cost ? `Need ${fmtMoney(cost)}` : undefined;
          const talent = p.talent && h.talents.includes(p.talent);
          return (
            <Row
              key={h.id}
              emoji={h.emoji}
              title={h.name}
              subtitle={`${cost ? fmtMoney(cost) + " to start" : "Free to start"}${talent ? " · ⚡ your talent: learn 60% faster" : ""}`}
              disabled={!!reason}
              reason={reason}
              onClick={() => act((d) => startHobby(d, h.id))}
            />
          );
        })}
      </Section>
    </div>
  );
}
