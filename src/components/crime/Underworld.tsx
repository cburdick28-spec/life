"use client";
// Activities → Underworld: six original crime families, a rank ladder, the informant path and hitmen.
import { useState } from "react";
import PersonPicker from "@/components/crime/PersonPicker";
import { Bar, Btn, Empty, Money, Pill, Row, Section, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { counter, fmtMoney, roleLabel } from "@/engine/core";
import { notoriety } from "@/engine/systems/crime";
import {
  CUTS,
  FAMILIES,
  MOB_JOBS,
  RANKS,
  hitmanCost,
  hitmanOdds,
  informantRisk,
  isInformant,
  joinReason,
  leaveSurvival,
  mobEarned,
  mobFamily,
  mobJobOdds,
  mobLoyalty,
  mobRank,
  promotionReq,
  rankName,
} from "@/engine/systems/mafia";
import type { Person } from "@/engine/types";

const pct = (x: number) => Math.round(x * 100);

function Odds({ success, arrest }: { success: number; arrest: number }) {
  return (
    <span className="flex flex-col items-end gap-1">
      <Pill tone={success >= 60 ? "good" : success >= 35 ? "gold" : "bad"}>✅ {success}%</Pill>
      <Pill tone={arrest >= 30 ? "bad" : "neutral"}>🚔 {arrest}%</Pill>
    </span>
  );
}

export default function Underworld({ s, act }: PanelProps) {
  const [hit, setHit] = useState<"off" | "pick" | Person>("off");
  const p = s.player;
  const fam = mobFamily(p);

  // ---------- hitman flow ----------
  if (hit === "pick") {
    return (
      <div>
        <div className="mb-2">
          <Btn small variant="ghost" onClick={() => setHit("off")}>
            ← Underworld
          </Btn>
        </div>
        <PersonPicker
          s={s}
          title={`Contract target · ${fmtMoney(hitmanCost(p))}`}
          reason={(n) => {
            const st = actionState(s, "mob-hitman", n.id);
            return st.ok ? false : st.reason ?? "Unavailable";
          }}
          onPick={(n) => setHit(n)}
        />
      </div>
    );
  }
  if (hit !== "off") {
    const npc = s.people[hit.id];
    const o = hitmanOdds(p);
    const st = npc ? actionState(s, "mob-hitman", npc.id) : { ok: false, reason: "Gone" };
    return (
      <div className="space-y-3">
        <div>
          <Btn small variant="ghost" onClick={() => setHit("pick")}>
            ← Pick someone else
          </Btn>
        </div>
        {npc ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm">
            <p className="mb-2 text-base font-bold">
              🎯 Contract on {npc.first} {npc.last} ({roleLabel(npc)})
            </p>
            <ul className="mb-3 space-y-1 text-white/80">
              <li>💵 Price: {fmtMoney(hitmanCost(p))}{fam ? " (family discount)" : ""}</li>
              <li>✅ Hit succeeds: {pct(o.success)}%</li>
              <li>💸 Hitman runs off with my cash: {pct(o.scam)}%</li>
              <li>🕵️ Police trace it to me (if it works): {pct(o.investigate)}%</li>
              <li>😈 Karma takes a massive hit either way.</li>
            </ul>
            <div className="flex gap-2">
              <Btn full variant="secondary" onClick={() => setHit("off")}>
                Cancel
              </Btn>
              <Btn
                full
                variant="danger"
                disabled={!st.ok}
                onClick={() => {
                  act((d) => runAction(d, "mob-hitman", npc.id));
                  setHit("off");
                }}
              >
                {st.ok ? "Make the call" : st.reason}
              </Btn>
            </div>
          </div>
        ) : (
          <Empty>They&apos;re no longer around.</Empty>
        )}
      </div>
    );
  }

  const hitmanSection = (
    <Section title="Contracts">
      <Row
        emoji="🎯"
        title="Hire a hitman"
        subtitle={`${fmtMoney(hitmanCost(p))} · ${pct(hitmanOdds(p).success)}% success · ${pct(hitmanOdds(p).investigate)}% investigated`}
        disabled={p.age < 18 || !!p.prison || p.money < hitmanCost(p)}
        reason={p.age < 18 ? "Age 18+" : p.prison ? "Not from a cell" : p.money < hitmanCost(p) ? `Need ${fmtMoney(hitmanCost(p))}` : undefined}
        onClick={() => setHit("pick")}
      />
    </Section>
  );

  // ---------- not in a family ----------
  if (!fam) {
    return (
      <div>
        <Section title="My street cred">
          <div className="space-y-2 p-3">
            <Bar label="Notoriety" emoji="😈" value={notoriety(p)} color="bg-violet-400" />
            <p className="text-xs text-white/50">
              Successful jobs: {counter(s, "crimeSuccess")} · Record: {p.criminalRecord.length}. Pull off enough jobs and a family might come knocking on its own.
            </p>
          </div>
        </Section>
        <Section title="Crime families">
          {FAMILIES.map((f) => {
            const why = joinReason(s, f);
            const st = actionState(s, "mob-join", undefined);
            const reason = why || (st.ok ? undefined : st.reason);
            return (
              <Row
                key={f.id}
                emoji={f.emoji}
                title={f.name}
                subtitle={`${f.turf} · "${f.motto}"`}
                right={<Pill tone={notoriety(p) >= f.minNotoriety ? "good" : "neutral"}>😈 {f.minNotoriety}+</Pill>}
                disabled={!!reason}
                reason={reason || undefined}
                onClick={() => act((d) => runAction(d, "mob-join", undefined, { family: f.id }))}
              />
            );
          })}
        </Section>
        {p.flags.witsec ? <p className="mb-3 px-2 text-xs text-white/40">🕶️ I&apos;m in witness protection. The families would love to know where I am.</p> : null}
        {hitmanSection}
      </div>
    );
  }

  // ---------- in a family ----------
  const r = mobRank(p);
  const req = promotionReq(p);
  const promo = actionState(s, "mob-promote");
  const kick = actionState(s, "mob-kickup");
  const leave = actionState(s, "mob-leave");
  const flip = actionState(s, "mob-informant");
  const wire = actionState(s, "mob-wire");
  return (
    <div>
      <div className="mb-4 rounded-2xl border border-white/10 bg-gradient-to-br from-violet-500/15 to-transparent p-4">
        <div className="flex items-center gap-3">
          <span className="text-4xl">{fam.emoji}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold">{fam.name}</p>
            <p className="text-sm text-white/60">
              {rankName(p)} · I keep {Math.round(CUTS[r] * 100)}% of every take
            </p>
          </div>
          {p.flags.crimeBoss && r === 4 ? <Pill tone="gold">👑 Boss</Pill> : null}
        </div>
        <div className="mt-3 space-y-2">
          <Bar label="Loyalty" emoji="🤝" value={mobLoyalty(p)} />
          <Bar label="Notoriety" emoji="😈" value={notoriety(p)} color="bg-violet-400" />
          <div className="flex justify-between text-sm text-white/60">
            <span>Earned for the family</span>
            <Money n={mobEarned(p)} />
          </div>
        </div>
        <div className="mt-3 flex gap-1">
          {RANKS.map((name, i) => (
            <span key={name} className={`h-1.5 flex-1 rounded-full ${i <= r ? "bg-amber-400" : "bg-white/10"}`} title={name} />
          ))}
        </div>
      </div>

      <Section title="Jobs">
        {MOB_JOBS.map((j) => {
          const st = actionState(s, `mob-${j.id}`);
          const o = mobJobOdds(p, j);
          return (
            <Row
              key={j.id}
              emoji={j.emoji}
              title={j.label}
              subtitle={`${j.blurb} · ${fmtMoney(j.take[0])}–${fmtMoney(j.take[1])}`}
              right={<Odds success={pct(o.success)} arrest={pct(o.arrest)} />}
              disabled={!st.ok}
              reason={st.ok ? undefined : st.reason}
              onClick={() => act((d) => runAction(d, `mob-${j.id}`))}
            />
          );
        })}
        <Row
          emoji="🎁"
          title="Kick up extra cash"
          subtitle={`${fmtMoney(10000 * (r + 1))} from my pocket · loyalty +10`}
          disabled={!kick.ok}
          reason={kick.ok ? undefined : kick.reason}
          onClick={() => act((d) => runAction(d, "mob-kickup"))}
        />
      </Section>

      <Section title="Climb the ladder">
        <Row
          emoji="📈"
          title={r >= 4 ? "I run this family" : r === 3 ? "Make a play for the top" : `Promotion to ${req.next}`}
          subtitle={req.ok ? "All requirements met" : req.needs.join(" · ")}
          right={req.ok ? <Pill tone="good">ready</Pill> : undefined}
          disabled={!promo.ok}
          reason={promo.ok ? undefined : req.ok ? promo.reason : undefined}
          onClick={() => act((d) => runAction(d, "mob-promote"))}
        />
      </Section>

      <Section title="Exits">
        {isInformant(p) ? (
          <>
            <div className="space-y-1 p-3">
              <Bar label="Case file" emoji="📁" value={Number(p.flags.mobEvidence) || 0} color="bg-sky-400" />
              <p className="text-xs text-white/50">At 100% the feds move in and offer witness protection. Each year there&apos;s a ~{pct(informantRisk(p))}% chance the family finds out.</p>
            </div>
            <Row
              emoji="🎙️"
              title="Wear a wire"
              subtitle="Builds the case fast, raises the risk"
              right={<Pill tone="bad">⚠️ {pct(informantRisk(p) * 0.6)}%</Pill>}
              disabled={!wire.ok}
              reason={wire.ok ? undefined : wire.reason}
              onClick={() => act((d) => runAction(d, "mob-wire"))}
            />
          </>
        ) : (
          <Row
            emoji="🕵️"
            title="Flip: become an informant"
            subtitle="Feed the feds → witness protection. Get caught → get buried."
            disabled={!flip.ok}
            reason={flip.ok ? undefined : flip.reason}
            onClick={() => act((d) => runAction(d, "mob-informant"))}
          />
        )}
        <Row
          emoji="🚪"
          title={r === 4 ? "Retire as boss" : "Walk away"}
          subtitle={r === 0 ? "Associates can leave freely" : r === 4 ? "Bosses get to retire" : `${pct(leaveSurvival(p))}% chance they let me live`}
          disabled={!leave.ok}
          reason={leave.ok ? undefined : leave.reason}
          onClick={() => act((d) => runAction(d, "mob-leave"))}
          danger={r > 0 && r < 4}
        />
      </Section>

      {hitmanSection}
    </div>
  );
}
