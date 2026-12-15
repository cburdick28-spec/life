"use client";
// Doctor: my conditions, who treats them (with cure odds + price), checkups, therapy, ER, blood drives.
import { useState } from "react";
import { Bar, Empty, Pill, Section, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { fmtMoney } from "@/engine/core";
import { PROVIDERS, cureChance, isMental } from "@/engine/systems/activities";
import { diseaseDef } from "@/engine/systems/health";
import { countryById } from "@/engine/world";
import { ActRows, Fx, Hero } from "./kit";
import { costOf } from "@/engine/systems/activities";

export default function Doctor({ s, act }: PanelProps) {
  const p = s.player;
  const [picked, setPicked] = useState<string | null>(null);
  const country = countryById(p.country);
  const minor = p.age < 18;
  const selected = p.diseases.find((d) => d.id === picked) ?? p.diseases[0];
  return (
    <div>
      <Fx />
      <Hero emoji="🩺" title="Doctor" tone={p.stats.health < 35 ? "bad" : "neutral"}>
        <Bar label="Health" emoji="❤️" value={p.stats.health} />
        <div className="mt-2 flex flex-wrap gap-1">
          {minor ? <Pill tone="good">👪 Parents cover my visits</Pill> : null}
          {country.freeHealth && !minor ? <Pill tone="good">{country.flag} Public healthcare</Pill> : null}
          {!country.freeHealth && !minor ? <Pill tone="gold">{country.flag} Private healthcare</Pill> : null}
        </div>
      </Hero>

      <Section title={`My conditions (${p.diseases.length})`}>
        {p.diseases.length === 0 ? (
          <Empty>No known conditions. A checkup can catch things early.</Empty>
        ) : (
          p.diseases.map((d) => {
            const def = diseaseDef(d.id);
            const on = selected?.id === d.id;
            return (
              <button
                key={d.id}
                onClick={() => setPicked(d.id)}
                className={`flex w-full items-center gap-3 border-b border-white/5 px-3 py-2.5 text-left transition last:border-b-0 ${on ? "bg-white/10" : "hover:bg-white/5"}`}
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/5 text-2xl">{def?.emoji ?? "🤒"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{d.name}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {def?.chronic ? <Pill tone="bad">Chronic</Pill> : null}
                    {def?.fatal ? <Pill tone="bad">Serious</Pill> : null}
                    {def?.mental ? <Pill>Mental health</Pill> : null}
                    <Pill>{d.years === 0 ? "New this year" : `${d.years} yr${d.years === 1 ? "" : "s"}`}</Pill>
                  </span>
                </span>
                {on ? <span className="text-amber-300">●</span> : null}
              </button>
            );
          })
        )}
      </Section>

      {selected ? (
        <Section title={`Treat my ${selected.name.toLowerCase()}`}>
          {PROVIDERS.map((pr) => {
            const st = actionState(s, pr.id);
            const cost = costOf(s, pr.id);
            const odds = Math.round(cureChance(selected.id, pr.method) * 100);
            return (
              <button
                key={pr.id}
                disabled={!st.ok}
                onClick={() => act((d) => runAction(d, pr.id, undefined, { disease: selected.id }))}
                className="flex w-full items-center gap-3 border-b border-white/5 px-3 py-2.5 text-left transition last:border-b-0 hover:bg-white/5 active:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/5 text-2xl">{pr.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{pr.label}</span>
                  <span className={`block truncate text-xs ${st.ok ? "text-white/50" : "text-rose-300/80"}`}>{st.ok ? pr.blurb : st.reason}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    <Pill tone={cost > 0 ? "gold" : "good"}>{cost > 0 ? fmtMoney(cost) : "Free"}</Pill>
                    <Pill tone={odds >= 70 ? "good" : odds >= 30 ? "neutral" : "bad"}>{odds}% cure</Pill>
                    {pr.method === "witch" ? <Pill tone="bad">⚠️ ≈1% fatal · 40% worse</Pill> : null}
                  </span>
                </span>
                <span className="text-white/30">›</span>
              </button>
            );
          })}
          {isMental(selected.id) ? <div className="px-3 py-2 text-xs text-white/50">Tip: a therapist treats mental health conditions with specialist-level odds.</div> : null}
        </Section>
      ) : null}

      <ActRows s={s} act={act} group="doctor" title="Other care" exclude={PROVIDERS.map((x) => x.id)} />
    </div>
  );
}
