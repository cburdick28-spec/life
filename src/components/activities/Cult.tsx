"use client";
// Start a Movement: found a (satirical, non-religious) movement, recruit, hold rituals, upgrade the commune.
import { useState } from "react";
import { Bar, Btn, Empty, Pill, Section, cx, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { fmtMoney } from "@/engine/core";
import { COMMUNES, DOCTRINES, FOUNDING_COST, RITUALS, donationsFor, foundingOptions, movementOf } from "@/engine/systems/cult";
import { ActRow, Chip, Fx, Hero, actionById } from "./kit";

function Founding({ s, act }: Pick<PanelProps, "s" | "act">) {
  const p = s.player;
  const opts = foundingOptions(p);
  const [name, setName] = useState<string | null>(null);
  const [docs, setDocs] = useState<string[]>([]);
  const brainstorm = actionState(s, "movement-options");
  const found = actionState(s, "movement-found");
  const chosenName = name && opts.names.includes(name) ? name : null;
  const chosenDocs = docs.filter((d) => opts.doctrines.some((x) => x.id === d));
  const toggle = (id: string) => setDocs((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur.filter((x) => opts.doctrines.some((o) => o.id === x)), id].slice(-2)));

  return (
    <div>
      <Hero emoji="🕯️" title="Start a Movement" tone="gold">
        Gather believers around two very important ideas. Collect donations. Try not to get investigated.
      </Hero>
      {!opts.names.length ? (
        <Btn full disabled={!brainstorm.ok} onClick={() => act((d) => runAction(d, "movement-options"))}>
          {brainstorm.ok ? "💡 Brainstorm a movement" : brainstorm.reason}
        </Btn>
      ) : (
        <>
          <Section title="1. Pick a name" right={<button className="text-xs font-bold text-amber-300" onClick={() => act((d) => runAction(d, "movement-options"))}>Reroll</button>}>
            <div className="grid gap-2 p-3">
              {opts.names.map((n) => (
                <Chip key={n} active={chosenName === n} onClick={() => setName(n)} className="text-left">
                  {n}
                </Chip>
              ))}
            </div>
          </Section>
          <Section title={`2. Pick two doctrines (${chosenDocs.length}/2)`}>
            <div className="grid gap-2 p-3">
              {opts.doctrines.map((d) => (
                <button
                  key={d.id}
                  onClick={() => toggle(d.id)}
                  className={cx(
                    "flex min-h-12 items-center gap-3 rounded-xl px-3 py-2 text-left transition active:scale-[0.98]",
                    chosenDocs.includes(d.id) ? "bg-amber-400/20 ring-2 ring-amber-400" : "bg-white/5 hover:bg-white/10",
                  )}
                >
                  <span className="text-2xl">{d.emoji}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{d.name}</span>
                    <span className="block text-xs text-white/50">{d.blurb}</span>
                  </span>
                </button>
              ))}
            </div>
          </Section>
          <Btn
            full
            disabled={!found.ok || !chosenName || chosenDocs.length !== 2}
            onClick={() => act((d) => runAction(d, "movement-found", undefined, { name: chosenName ?? "", d1: chosenDocs[0] ?? "", d2: chosenDocs[1] ?? "" }))}
          >
            {!found.ok ? found.reason : !chosenName ? "Pick a name" : chosenDocs.length !== 2 ? "Pick two doctrines" : `Found it · ${fmtMoney(FOUNDING_COST)}`}
          </Btn>
        </>
      )}
    </div>
  );
}

export default function Cult({ s, act }: PanelProps) {
  const p = s.player;
  const m = movementOf(p);
  const [ritual, setRitual] = useState(RITUALS[0].id);
  const [confirm, setConfirm] = useState(false);
  if (!m) {
    return (
      <div>
        <Fx />
        {p.flags.formerLeader ? <p className="mb-3 px-1 text-xs text-white/50">I&apos;ve led a movement before. Some people never learn.</p> : null}
        <Founding s={s} act={act} />
      </div>
    );
  }
  const home = COMMUNES[m.commune];
  const next = COMMUNES[m.commune + 1];
  const rit = actionState(s, "movement-ritual");
  const disband = actionState(s, "movement-disband");
  const recruit = actionById("movement-recruit");
  const commune = actionById("movement-commune");
  const lay = actionById("movement-laylow");
  return (
    <div>
      <Fx />
      <Hero emoji={home.emoji} title={m.name} tone={m.scandal >= 70 ? "bad" : "gold"}>
        <div className="flex flex-wrap gap-1">
          <Pill tone="gold">👥 {m.followers.toLocaleString("en-US")} followers</Pill>
          <Pill>{home.name}</Pill>
          <Pill>Year {m.years + 1}</Pill>
          <Pill tone="good">≈{fmtMoney(donationsFor(m))}/yr</Pill>
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {m.doctrines.map((d) => (
            <Pill key={d.id}>
              {d.emoji} {d.name}
            </Pill>
          ))}
        </div>
      </Hero>
      <div className="mb-4 grid gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
        <Bar label="Devotion" emoji="🙏" value={m.devotion} />
        <Bar label="Scandal" emoji="📰" value={m.scandal} color={m.scandal >= 70 ? "bg-rose-500" : m.scandal >= 35 ? "bg-amber-400" : "bg-sky-400"} />
        <Bar label="Capacity" emoji="🏠" value={(m.followers / home.cap) * 100} color="bg-violet-400" />
        {m.scandal >= 70 ? <p className="text-xs text-rose-300">⚠️ Investigators are sniffing around. Lay low or risk prison.</p> : null}
      </div>

      <Section title="Lead">
        {recruit ? <ActRow s={s} act={act} a={recruit} subtitle="Charisma and fame bring people in" /> : null}
        {commune ? <ActRow s={s} act={act} a={commune} label={next ? `Build a ${next.name}` : "Commune maxed"} emoji={next?.emoji ?? home.emoji} subtitle={next ? `Room for ${next.cap.toLocaleString("en-US")}, bigger donations` : "The citadel is complete"} extraPills={next ? <Pill tone="gold">{fmtMoney(next.cost)}</Pill> : null} /> : null}
        {lay ? <ActRow s={s} act={act} a={lay} subtitle="Cut scandal, lose a little devotion" /> : null}
      </Section>

      <Section title="Rituals">
        <div className="flex flex-wrap gap-2 p-3">
          {RITUALS.map((r) => (
            <Chip key={r.id} active={ritual === r.id} onClick={() => setRitual(r.id)}>
              {r.emoji} {r.name}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap gap-1 px-3">
          {(() => {
            const r = RITUALS.find((x) => x.id === ritual) ?? RITUALS[0];
            return (
              <>
                <Pill tone="good">
                  Devotion +{r.devotion[0]}-{r.devotion[1]}
                </Pill>
                <Pill tone={r.scandal[1] >= 6 ? "bad" : "neutral"}>
                  Scandal +{r.scandal[0]}-{r.scandal[1]}
                </Pill>
              </>
            );
          })()}
        </div>
        <div className="p-3">
          <Btn full disabled={!rit.ok} onClick={() => act((d) => runAction(d, "movement-ritual", undefined, { ritual }))}>
            {rit.ok ? "Hold the ritual" : rit.reason}
          </Btn>
        </div>
      </Section>

      <Section title="Doctrine guide">
        {DOCTRINES.filter((d) => m.doctrines.some((x) => x.id === d.id)).map((d) => (
          <div key={d.id} className="border-b border-white/5 px-3 py-2 text-sm last:border-b-0">
            <span className="font-semibold">
              {d.emoji} {d.name}
            </span>
            <span className="ml-2 text-white/50">{d.blurb}</span>
          </div>
        ))}
        {!m.doctrines.length ? <Empty>No doctrines. Bold.</Empty> : null}
      </Section>

      {confirm ? (
        <div className="grid grid-cols-2 gap-2">
          <Btn variant="danger" disabled={!disband.ok} onClick={() => act((d) => runAction(d, "movement-disband"))}>
            Yes, disband
          </Btn>
          <Btn variant="secondary" onClick={() => setConfirm(false)}>
            Keep it going
          </Btn>
        </div>
      ) : (
        <Btn full variant="ghost" disabled={!disband.ok} onClick={() => setConfirm(true)}>
          🧹 Disband the movement
        </Btn>
      )}
    </div>
  );
}
