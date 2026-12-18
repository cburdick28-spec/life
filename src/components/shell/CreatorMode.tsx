"use client";
// Creator Mode: free, always-on editor for yourself and every NPC. Any edit seals the life.
import { useState } from "react";
import { TALENTS } from "@/engine/state";
import { releaseFromPrison } from "@/systems/prison";
import { clamp, fmtMoney, fullName, log, roleLabel } from "@/engine/core";
import { HIDDEN_KEYS, STAT_KEYS, type GameState, type HiddenKey, type Sexuality, type StatKey } from "@/engine/types";
import { Avatar, Btn, Empty, Pill, Row, Section, Sheet, Tabs, type PanelProps } from "@/components/ui";

const LABEL: Record<StatKey | HiddenKey, string> = {
  happiness: "😊 Happiness",
  health: "❤️ Health",
  smarts: "🧠 Smarts",
  looks: "✨ Looks",
  karma: "☯️ Karma",
  athleticism: "🏃 Athleticism",
  discipline: "📏 Discipline",
  fertility: "🍼 Fertility",
  willpower: "💪 Willpower",
  craziness: "🌀 Craziness",
  charisma: "🗣️ Charisma",
};

function seal(s: GameState) {
  s.player.flags.sealEdited = true;
  s.godMode = true;
}

function Slider({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  const [v, setV] = useState(value);
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    setPrev(value);
    setV(value);
  }
  return (
    <label className="flex items-center gap-3 border-b border-white/5 px-3 py-2 text-sm last:border-b-0">
      <span className="w-32 shrink-0 text-white/75">{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={v}
        onChange={(e) => setV(Number(e.target.value))}
        onPointerUp={() => onCommit(v)}
        onKeyUp={() => onCommit(v)}
        onBlur={() => v !== value && onCommit(v)}
        className="flex-1 accent-amber-400"
      />
      <span className="w-9 text-right tabular-nums text-white/60">{v}</span>
    </label>
  );
}

export default function CreatorMode({ s, act, close }: PanelProps) {
  const [tab, setTab] = useState<"me" | "people">("me");
  const [personId, setPersonId] = useState<string | null>(null);
  const [first, setFirst] = useState(s.player.first);
  const p = s.player;
  const person = personId ? s.people[personId] : undefined;

  if (person) {
    return (
      <Sheet title={`Edit ${person.first}`} emoji="✨" onClose={close} onBack={() => setPersonId(null)}>
        <Section title={`${roleLabel(person)} · age ${person.age}`}>
          <Slider label="❤️ Relationship" value={Math.round(person.relationship)} onCommit={(v) => act((d) => { const n = d.people[person.id]; if (n) n.relationship = v; seal(d); })} />
          {STAT_KEYS.map((k) => (
            <Slider key={k} label={LABEL[k]} value={Math.round(person.stats[k])} onCommit={(v) => act((d) => { const n = d.people[person.id]; if (n) n.stats[k] = v; seal(d); })} />
          ))}
          <Slider label="🌀 Craziness" value={Math.round(person.craziness)} onCommit={(v) => act((d) => { const n = d.people[person.id]; if (n) n.craziness = v; seal(d); })} />
          <Slider label="🎁 Generosity" value={Math.round(person.generosity)} onCommit={(v) => act((d) => { const n = d.people[person.id]; if (n) n.generosity = v; seal(d); })} />
        </Section>
        <Section title="Money">
          <Row title="Their money" right={fmtMoney(person.money)} />
          <div className="flex gap-2 p-3">
            <Btn small variant="secondary" onClick={() => act((d) => { const n = d.people[person.id]; if (n) n.money += 100_000; seal(d); })}>+$100K</Btn>
            <Btn small variant="secondary" onClick={() => act((d) => { const n = d.people[person.id]; if (n) n.money += 10_000_000; seal(d); })}>+$10M</Btn>
            <Btn small variant="ghost" onClick={() => act((d) => { const n = d.people[person.id]; if (n) n.money = 0; seal(d); })}>Zero</Btn>
          </div>
        </Section>
      </Sheet>
    );
  }

  return (
    <Sheet title="Creator Mode" emoji="✨" onClose={close}>
      <p className="mb-3 px-1 text-sm text-white/60">
        Bend reality. It&apos;s free. Edited lives get a <Pill tone="gold">✨ Edited</Pill> seal so honest runs stay special.
      </p>
      <Tabs
        tabs={[
          { id: "me", label: "Me" },
          { id: "people", label: "People" },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "me" ? (
        <>
          <Section title="Identity">
            <div className="flex gap-2 p-3">
              <input value={first} onChange={(e) => setFirst(e.target.value)} maxLength={20} className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2" />
              <Btn small onClick={() => first.trim() && act((d) => { d.player.first = first.trim(); seal(d); log(d, `I legally changed my name to ${d.player.first}.`); })}>
                Rename
              </Btn>
            </div>
            <div className="grid grid-cols-2 gap-2 px-3 pb-3">
              <select value={p.sexuality} onChange={(e) => act((d) => { d.player.sexuality = e.target.value as Sexuality; seal(d); })} className="rounded-xl border border-white/10 bg-[var(--panel)] px-3 py-2 text-sm">
                <option value="straight">Straight</option>
                <option value="gay">Gay</option>
                <option value="bi">Bisexual</option>
              </select>
              <select value={p.talent ?? ""} onChange={(e) => act((d) => { d.player.talent = e.target.value || undefined; seal(d); })} className="rounded-xl border border-white/10 bg-[var(--panel)] px-3 py-2 text-sm">
                <option value="">No talent</option>
                {TALENTS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </Section>
          <Section title="Stats">
            {STAT_KEYS.map((k) => (
              <Slider key={k} label={LABEL[k]} value={Math.round(p.stats[k])} onCommit={(v) => act((d) => { d.player.stats[k] = clamp(v); seal(d); })} />
            ))}
          </Section>
          <Section title="Hidden traits">
            {HIDDEN_KEYS.map((k) => (
              <Slider key={k} label={LABEL[k]} value={Math.round(p.hidden[k])} onCommit={(v) => act((d) => { d.player.hidden[k] = clamp(v); seal(d); })} />
            ))}
          </Section>
          <Section title={`Money · ${fmtMoney(p.money)}`}>
            <div className="flex flex-wrap gap-2 p-3">
              {[10_000, 1_000_000, 100_000_000].map((n) => (
                <Btn key={n} small variant="secondary" onClick={() => act((d) => { d.player.money += n; seal(d); })}>
                  +{fmtMoney(n)}
                </Btn>
              ))}
              <Btn small variant="ghost" onClick={() => act((d) => { d.player.money = 0; d.player.education.studentLoans = 0; seal(d); })}>
                Reset & clear loans
              </Btn>
            </div>
          </Section>
          <Section title="Miracles">
            <Row emoji="♾️" title={p.flags.immortal ? "Immortality: ON" : "Immortality: OFF"} subtitle="Nothing can kill you" onClick={() => act((d) => { if (d.player.flags.immortal) delete d.player.flags.immortal; else d.player.flags.immortal = true; seal(d); })} />
            <Row emoji="💊" title="Cure all illnesses" disabled={!p.diseases.length} reason={p.diseases.length ? undefined : "You're healthy"} onClick={() => act((d) => { d.player.diseases = []; seal(d); log(d, "Every illness I had vanished overnight. Doctors are baffled.", "good"); })} />
            <Row emoji="🧼" title="Wipe criminal record" disabled={!p.criminalRecord.length} reason={p.criminalRecord.length ? undefined : "Clean record"} onClick={() => act((d) => { d.player.criminalRecord = []; d.player.wanted = 0; seal(d); })} />
            <Row emoji="🔓" title="Walk out of prison" disabled={!p.prison} reason={p.prison ? undefined : "Not in prison"} onClick={() => act((d) => { releaseFromPrison(d, "pardon"); d.player.prison = null; delete d.player.flags.fugitive; seal(d); log(d, "The cell door just… opened. Nobody stopped me.", "major"); })} />
            <Row emoji="👑" title="Make me royalty" disabled={!!p.royalty} reason={p.royalty ? "Already royal" : undefined} onClick={() => act((d) => { d.player.royalty = { title: d.player.gender === "male" ? "Prince" : "Princess", country: d.player.country, respect: 60, onThrone: false, heirRank: 1 }; seal(d); log(d, "Turns out I'm secretly royal. Long story.", "major"); })} />
          </Section>
        </>
      ) : (
        <PeopleList s={s} onPick={setPersonId} />
      )}
    </Sheet>
  );
}

function PeopleList({ s, onPick }: { s: GameState; onPick: (id: string) => void }) {
  const list = Object.values(s.people).filter((x) => x.alive);
  if (!list.length) return <Empty>No one to edit yet.</Empty>;
  return (
    <Section>
      {list.map((x) => (
        <Row key={x.id} emoji={<Avatar gender={x.gender} age={x.age} size={36} />} title={fullName(x)} subtitle={`${roleLabel(x)} · age ${x.age}`} onClick={() => onPick(x.id)} />
      ))}
    </Section>
  );
}
