"use client";
// Activities → Crime. Every crime shows its success and arrest odds up front.
import { useState } from "react";
import BurglaryGame from "@/components/minigames/BurglaryGame";
import PersonPicker from "@/components/crime/PersonPicker";
import { Bar, Btn, Empty, Pill, Row, Section, Tabs, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { fmtMoney, roleLabel, used } from "@/engine/core";
import {
  CRIMES,
  EXPUNGE,
  MURDER_METHODS,
  burglaryOdds,
  burglaryTargets,
  crimeOdds,
  crimeSeverity,
  expungeInfo,
  murderOdds,
  notoriety,
  oddsPct,
  type BurglaryTarget,
} from "@/engine/systems/crime";
import { TIER_INFO } from "@/engine/systems/burglaryMap";
import { LIFE } from "@/engine/systems/prison";
import type { Person } from "@/engine/types";

type View = { kind: "list" } | { kind: "houses" } | { kind: "burgle"; t: BurglaryTarget } | { kind: "victim" } | { kind: "method"; npc: Person };

const pct = (x: number) => `${Math.round(x * 100)}%`;
const sevTone = (sev: string) => (sev === "violent" ? "bad" : sev === "felony" ? "gold" : "neutral") as "bad" | "gold" | "neutral";

function OddsPills({ success, arrest }: { success: number; arrest: number }) {
  return (
    <span className="flex flex-col items-end gap-1">
      <Pill tone={success >= 60 ? "good" : success >= 35 ? "gold" : "bad"}>✅ {success}%</Pill>
      <Pill tone={arrest >= 30 ? "bad" : "neutral"}>🚔 {arrest}%</Pill>
    </span>
  );
}

export default function CrimePanel({ s, act }: PanelProps) {
  const [tab, setTab] = useState<"crimes" | "record">("crimes");
  const [view, setView] = useState<View>({ kind: "list" });
  const [method, setMethod] = useState<string | null>(null);
  const p = s.player;

  // ---------- burglary ----------
  if (view.kind === "burgle") {
    const t = view.t;
    const o = oddsPct(burglaryOdds(s, t));
    const vars = { tier: t.tier, dog: t.dog ? 1 : 0, ownerHome: t.ownerHome ? 1 : 0 };
    return (
      <div>
        <h3 className="mb-2 px-1 text-sm font-bold text-white/70">
          {TIER_INFO[t.tier].emoji} {t.address}
        </h3>
        <BurglaryGame
          key={`${t.seed}-${used(s, "act:crime-burglary")}`}
          seed={t.seed + used(s, "act:crime-burglary") * 7919}
          tier={t.tier}
          dog={t.dog}
          ownerHome={t.ownerHome}
          autoOdds={o.success}
          onCancel={() => setView({ kind: "houses" })}
          onAuto={() => {
            act((d) => runAction(d, "crime-burglary", undefined, vars));
            setView({ kind: "houses" });
          }}
          onFinish={(r) => {
            act((d) => runAction(d, "crime-burglary", undefined, { ...vars, played: 1, caught: r.caught ? 1 : 0, loot: r.loot }));
            setView({ kind: "houses" });
          }}
        />
      </div>
    );
  }

  if (view.kind === "houses") {
    const st = actionState(s, "crime-burglary");
    const left = Math.max(0, 3 - used(s, "act:crime-burglary"));
    return (
      <div>
        <div className="mb-2">
          <Btn small variant="ghost" onClick={() => setView({ kind: "list" })}>
            ← Crimes
          </Btn>
        </div>
        <Section title={`Houses on the block · ${left} attempt${left === 1 ? "" : "s"} left this year`}>
          {burglaryTargets(s).map((t) => {
            const o = oddsPct(burglaryOdds(s, t));
            const info = TIER_INFO[t.tier];
            return (
              <Row
                key={t.address}
                emoji={info.emoji}
                title={info.label}
                subtitle={`${t.address} · ${t.ownerHome ? "😴 owner home" : "🏚️ nobody home"}${t.dog ? " · 🐕 dog" : ""}${t.tier >= 2 ? ` · 📹 ${t.tier === 2 ? "1 camera" : "cameras"}` : ""}`}
                right={<OddsPills success={o.success} arrest={o.arrest} />}
                disabled={!st.ok}
                reason={st.ok ? undefined : st.reason}
                onClick={() => setView({ kind: "burgle", t })}
              />
            );
          })}
        </Section>
        <p className="px-2 text-xs text-white/40">The list of targets refreshes every birthday. Nicer houses, nicer loot, tighter security.</p>
      </div>
    );
  }

  // ---------- murder ----------
  if (view.kind === "victim") {
    return (
      <div>
        <div className="mb-2">
          <Btn small variant="ghost" onClick={() => setView({ kind: "list" })}>
            ← Crimes
          </Btn>
        </div>
        <PersonPicker
          s={s}
          title="Who has to go?"
          reason={(n) => {
            const st = actionState(s, "crime-murder", n.id);
            return st.ok ? false : st.reason ?? "Unavailable";
          }}
          onPick={(n) => {
            setMethod(null);
            setView({ kind: "method", npc: n });
          }}
        />
      </div>
    );
  }

  if (view.kind === "method") {
    const npc = s.people[view.npc.id];
    if (!npc || !npc.alive) {
      return (
        <div>
          <Empty>They&apos;re no longer around.</Empty>
          <Btn full variant="secondary" onClick={() => setView({ kind: "list" })}>
            Back
          </Btn>
        </div>
      );
    }
    const chosen = MURDER_METHODS.find((m) => m.id === method);
    const co = chosen ? murderOdds(s, npc, chosen.id) : null;
    return (
      <div>
        <div className="mb-2">
          <Btn small variant="ghost" onClick={() => setView({ kind: "victim" })}>
            ← Pick someone else
          </Btn>
        </div>
        <Section title={`Target: ${npc.first} (${roleLabel(npc)})`}>
          {MURDER_METHODS.map((m) => {
            const o = murderOdds(s, npc, m.id);
            return (
              <Row
                key={m.id}
                emoji={m.emoji}
                title={m.label}
                subtitle={`Uses ${m.trait === "ath" ? "athleticism" : m.trait === "smarts" ? "smarts" : "craziness"} · ${pct(o.investigate)} chance cops pin it on me`}
                right={<OddsPills success={Math.round(o.success * 100)} arrest={Math.round(o.caught * 100)} />}
                onClick={() => setMethod(m.id)}
              />
            );
          })}
        </Section>
        {chosen && co ? (
          <div className="pop-in rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3">
            <p className="mb-2 text-sm">
              <b>{chosen.label}</b> on <b>{npc.first}</b>. {pct(co.success)} it works, {pct(co.caught)} I end up arrested. Murder means karma ruin, a possible life sentence, and there&apos;s no undo.
            </p>
            <div className="flex gap-2">
              <Btn full variant="secondary" onClick={() => setMethod(null)}>
                Cancel
              </Btn>
              <Btn
                full
                variant="danger"
                onClick={() => {
                  act((d) => runAction(d, "crime-murder", npc.id, { method: chosen.id }));
                  setMethod(null);
                  setView({ kind: "list" });
                }}
              >
                Do it
              </Btn>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  // ---------- main list ----------
  const ex = expungeInfo(s);
  const turnIn = actionState(s, "crime-turn-in");
  return (
    <div>
      <Tabs
        tabs={[
          { id: "crimes", label: "Crimes" },
          { id: "record", label: `Record (${p.criminalRecord.length})` },
        ]}
        value={tab}
        onChange={setTab}
      />
      {p.flags.fugitive ? (
        <div className="mb-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm">🏃 I&apos;m a fugitive. Every year there&apos;s a real chance they catch me.</div>
      ) : null}

      {tab === "crimes" ? (
        <>
          {(p.wanted > 0 || notoriety(p) > 0) && (
            <Section title="Heat">
              <div className="space-y-2 p-3">
                <Bar label="Wanted" emoji="🚨" value={p.wanted} color={p.wanted >= 50 ? "bg-rose-500" : "bg-amber-400"} />
                <Bar label="Notoriety" emoji="😈" value={notoriety(p)} color="bg-violet-400" />
                <p className="text-xs text-white/40">Unsolved crimes raise heat. It cools every year, but detectives might come knocking first.</p>
              </div>
            </Section>
          )}
          <Section title="Crimes">
            {CRIMES.map((c) => {
              const id = `crime-${c.id}`;
              const st = actionState(s, id);
              if (c.mode === "minigame") {
                return (
                  <Row
                    key={c.id}
                    emoji={c.emoji}
                    title={c.label}
                    subtitle="Minigame · pick a house"
                    disabled={!st.ok}
                    reason={st.ok ? undefined : st.reason}
                    onClick={() => setView({ kind: "houses" })}
                  />
                );
              }
              if (c.mode === "target") {
                const ok = p.age >= c.minAge && !p.prison;
                return (
                  <Row
                    key={c.id}
                    emoji={c.emoji}
                    title={c.label}
                    subtitle={c.blurb}
                    right={<Pill tone="bad">high stakes</Pill>}
                    disabled={!ok}
                    reason={ok ? undefined : p.prison ? "Not from a cell" : `Age ${c.minAge}+`}
                    onClick={() => setView({ kind: "victim" })}
                  />
                );
              }
              const o = oddsPct(crimeOdds(s, c.id));
              const payout = c.payout[1] > 0 ? `${fmtMoney(c.payout[0])}–${fmtMoney(c.payout[1])}` : "Bragging rights";
              return (
                <Row
                  key={c.id}
                  emoji={c.emoji}
                  title={c.label}
                  subtitle={c.mode === "event" ? `${c.blurb} · multi-step · ${payout}` : `${c.blurb} · ${payout}`}
                  right={st.ok || p.age >= c.minAge ? <OddsPills success={o.success} arrest={o.arrest} /> : undefined}
                  disabled={!st.ok}
                  reason={st.ok ? undefined : st.reason}
                  onClick={() => act((d) => runAction(d, id))}
                />
              );
            })}
          </Section>
          <p className="px-2 text-xs text-white/40">
            Odds depend on athleticism, smarts, craziness and karma. Repeating the same crime too often makes it riskier. Kids get juvie instead of prison.
          </p>
        </>
      ) : (
        <>
          <Section title="Criminal record">
            {p.criminalRecord.length === 0 ? (
              <Empty>Squeaky clean. For now.</Empty>
            ) : (
              p.criminalRecord.map((r, i) => {
                const sev = crimeSeverity(r.crime);
                return (
                  <Row
                    key={`${r.crime}-${r.age}-${i}`}
                    emoji={sev === "violent" ? "🩸" : sev === "felony" ? "📕" : "📄"}
                    title={r.crime.charAt(0).toUpperCase() + r.crime.slice(1)}
                    subtitle={`Age ${r.age} · ${r.sentence >= LIFE ? "life sentence" : r.sentence > 0 ? `${r.sentence} yr sentence` : "fine / probation"}`}
                    right={<Pill tone={sevTone(sev)}>{sev}</Pill>}
                  />
                );
              })
            )}
          </Section>
          <Section title="Clean slate">
            <Row
              emoji="🧽"
              title="Expunge my record"
              subtitle={ex.eligible.length ? `${ex.eligible.length} eligible · ${fmtMoney(ex.cost)} · ${Math.round(EXPUNGE.odds * 100)}% approval` : `Petty: ${EXPUNGE.pettyYears} clean yrs · Felony: ${EXPUNGE.felonyYears} · Violent: never`}
              right={ex.eligible.length ? <Pill tone="good">{Math.round(EXPUNGE.odds * 100)}%</Pill> : undefined}
              disabled={!!ex.reason || !actionState(s, "crime-expunge").ok}
              reason={ex.reason || actionState(s, "crime-expunge").reason}
              onClick={() => act((d) => runAction(d, "crime-expunge"))}
            />
            <Row
              emoji="🙋"
              title="Turn myself in"
              subtitle={p.flags.fugitive ? "End life on the run" : "Confess to an open case (karma +)"}
              disabled={!turnIn.ok}
              reason={turnIn.ok ? undefined : turnIn.reason}
              onClick={() => act((d) => runAction(d, "crime-turn-in"))}
              danger
            />
          </Section>
          <p className="px-2 text-xs text-white/40">
            Clean years so far: {ex.cleanYears}. Juvenile records (non-violent) are sealed automatically at 25.
          </p>
        </>
      )}
    </div>
  );
}
