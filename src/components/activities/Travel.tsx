"use client";
// Travel (18+): vacations to original-flavored destinations, and emigrating to another country.
import { useState } from "react";
import { Btn, Pill, Section, Tabs, cx, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { counter, fmtMoney } from "@/engine/core";
import { DESTINATIONS, STRICT_IMMIGRATION, emigrateBlocked, emigrateFee } from "@/engine/systems/activities";
import { COUNTRIES, countryById } from "@/engine/world";
import { Chip, Fx, Hero } from "./kit";

type Tab = "vacation" | "move";

export default function Travel({ s, act }: PanelProps) {
  const p = s.player;
  const [tab, setTab] = useState<Tab>("vacation");
  const [target, setTarget] = useState<string | null>(null);
  const [city, setCity] = useState<string | null>(null);
  const here = countryById(p.country);
  const vac = actionState(s, "trav-vacation");
  const mv = actionState(s, "trav-emigrate");
  const visited = new Set(String(p.flags.placesVisited ?? "").split(",").filter(Boolean));
  const dest = target ? countryById(target) : null;
  const chosenCity = dest && city && dest.cities.includes(city) ? city : dest?.cities[0];
  const why = dest ? emigrateBlocked(s, dest.id) || (mv.ok ? false : mv.reason) : false;

  return (
    <div>
      <Fx />
      <Hero emoji="✈️" title="Travel">
        Home base: {here.flag} {p.city}, {here.name}
        <div className="mt-2 flex flex-wrap gap-1">
          <Pill>🧳 {counter(s, "vacations")} trips</Pill>
          <Pill>🗺️ {visited.size}/{DESTINATIONS.length} places</Pill>
          {counter(s, "emigrations") ? <Pill tone="gold">🌍 Moved {counter(s, "emigrations")}x</Pill> : null}
        </div>
      </Hero>
      <Tabs
        tabs={[
          { id: "vacation", label: "Vacation" },
          { id: "move", label: "Emigrate" },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "vacation" ? (
        <Section title={vac.ok ? "Where to?" : `Where to? (${vac.reason})`}>
          {DESTINATIONS.map((d) => {
            const afford = p.money >= d.cost;
            const ok = vac.ok && afford;
            return (
              <button
                key={d.id}
                disabled={!ok}
                onClick={() => act((x) => runAction(x, "trav-vacation", undefined, { dest: d.id }))}
                className="flex w-full items-center gap-3 border-b border-white/5 px-3 py-2.5 text-left transition last:border-b-0 hover:bg-white/5 active:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/5 text-2xl">{d.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {d.name} {visited.has(d.id) ? <span className="text-xs text-emerald-300">✓ been</span> : null}
                  </span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    <Pill tone="gold">{fmtMoney(d.cost)}</Pill>
                    <Pill tone="good">😊 +{d.joy[0]}-{d.joy[1]}</Pill>
                    <Pill>20% mishap</Pill>
                  </span>
                </span>
                <span className="text-white/30">›</span>
              </button>
            );
          })}
        </Section>
      ) : (
        <div>
          <Section title="Pick a country">
            <div className="grid grid-cols-2 gap-2 p-3">
              {COUNTRIES.filter((c) => c.id !== p.country).map((c) => {
                const blocked = emigrateBlocked(s, c.id);
                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      setTarget(c.id);
                      setCity(null);
                    }}
                    className={cx(
                      "flex min-h-12 items-center gap-2 rounded-xl px-2 py-2 text-left text-sm transition active:scale-95",
                      target === c.id ? "bg-amber-400/20 ring-2 ring-amber-400" : "bg-white/5 hover:bg-white/10",
                      blocked && "opacity-50",
                    )}
                  >
                    <span className="text-2xl">{c.flag}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{c.name}</span>
                      <span className="block text-xs text-white/50">{fmtMoney(emigrateFee(c.id))}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </Section>
          {dest ? (
            <Section title={`${dest.flag} Cities in ${dest.name}`}>
              <div className="flex flex-wrap gap-2 p-3">
                {dest.cities.map((c) => (
                  <Chip key={c} active={chosenCity === c} onClick={() => setCity(c)}>
                    {c}
                  </Chip>
                ))}
              </div>
              <div className="flex flex-wrap gap-1 px-3 pb-2">
                <Pill tone="gold">Moving cost {fmtMoney(emigrateFee(dest.id))}</Pill>
                <Pill>Life expectancy {dest.lifeExpectancy}</Pill>
                {dest.freeHealth ? <Pill tone="good">Public healthcare</Pill> : null}
                {dest.freeUni ? <Pill tone="good">Free university</Pill> : null}
                {STRICT_IMMIGRATION.includes(dest.id) ? <Pill tone="bad">Strict visas</Pill> : null}
              </div>
              <div className="p-3 pt-1">
                <Btn full disabled={!!why} onClick={() => act((x) => runAction(x, "trav-emigrate", undefined, { country: dest.id, city: chosenCity ?? "" }))}>
                  {why ? why : `Move to ${chosenCity}, ${dest.name}`}
                </Btn>
                {p.career && !p.career.track ? <p className="mt-2 text-center text-xs text-white/40">My employer might not transfer me (60% chance I lose my job).</p> : null}
              </div>
            </Section>
          ) : (
            <p className="px-1 text-center text-xs text-white/40">Some countries refuse visas to people with a criminal record.</p>
          )}
        </div>
      )}
    </div>
  );
}
