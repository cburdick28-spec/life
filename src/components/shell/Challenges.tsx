"use client";
// Weekly challenges + free archive. Same week = same challenge = same starting life for everyone.
import { useState } from "react";
import { CHALLENGES, challengeById, challengeForWeek, weekIndex } from "@/content/challenges";
import type { GameState } from "@/engine/types";
import { loadCompletedChallenges } from "@/lib/save";
import { Btn, Modal, Pill, Row, Section, Sheet } from "@/components/ui";

export default function Challenges({ s, onClose, onStart }: { s: GameState; onClose: () => void; onStart: (id: string, week: number) => void }) {
  const [week] = useState(() => weekIndex(new Date()));
  const [completed] = useState(() => loadCompletedChallenges());
  const [confirm, setConfirm] = useState<string | null>(null);
  const current = challengeForWeek(week);
  const active = s.challenge ? challengeById(s.challenge.id) : undefined;
  const doneIds = new Set(completed.map((k) => k.split(":")[0]));

  return (
    <Sheet title="Challenges" emoji="🎯" onClose={onClose}>
      {active ? (
        <Section title="In progress" right={<Pill tone="gold">{s.challenge!.done.length}/{active.tasks.length}</Pill>}>
          <Row emoji={active.emoji} title={active.name} subtitle={active.blurb} />
          {active.tasks.map((t) => (
            <Row key={t.id} emoji={s.challenge!.done.includes(t.id) ? "✅" : "⬜"} title={t.label} />
          ))}
        </Section>
      ) : null}
      <Section title="This week" right={<Pill>Week {week}</Pill>}>
        <Row emoji={current.emoji} title={current.name} subtitle={`${current.blurb} Everyone starts the same life.`} right={doneIds.has(current.id) ? "🏆" : undefined} />
        {current.tasks.map((t) => (
          <Row key={t.id} emoji="•" title={t.label} />
        ))}
        <div className="p-3">
          <Btn full onClick={() => setConfirm(current.id)}>
            Start this week&apos;s life
          </Btn>
        </div>
      </Section>
      <Section title="Archive (free, forever)">
        {CHALLENGES.filter((c) => c.id !== current.id).map((c) => (
          <Row key={c.id} emoji={c.emoji} title={c.name} subtitle={c.blurb} right={doneIds.has(c.id) ? "🏆" : undefined} onClick={() => setConfirm(c.id)} />
        ))}
      </Section>
      <p className="px-2 text-center text-xs text-white/35">Edited (Creator Mode) lives can play challenges but don&apos;t earn the 🏆.</p>
      {confirm ? (
        <Modal onClose={() => setConfirm(null)}>
          <div className="p-5 text-center">
            <div className="text-4xl">{challengeById(confirm)?.emoji}</div>
            <h2 className="mt-2 text-lg font-black">Start &quot;{challengeById(confirm)?.name}&quot;?</h2>
            <p className="mt-1 text-sm text-white/60">This starts a brand-new life. Your current life&apos;s save will be replaced.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Btn variant="secondary" onClick={() => setConfirm(null)}>
                Cancel
              </Btn>
              <Btn onClick={() => onStart(confirm, week)}>Start</Btn>
            </div>
          </div>
        </Modal>
      ) : null}
    </Sheet>
  );
}
