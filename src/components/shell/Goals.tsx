"use client";
// Life Goals: pick up to 3 ambitions. Completing one is a big, happy moment.
import { GOALS, MAX_GOALS, addGoal, dropGoal, goalById } from "@/systems/goals";
import type { GameState } from "@/engine/types";
import { Empty, Pill, Row, Section, Sheet } from "@/components/ui";

export default function Goals({ s, onClose, act }: { s: GameState; onClose: () => void; act: (fn: (s: GameState) => void) => void }) {
  const g = s.player.goals ?? { active: [], done: [] };
  const full = g.active.length >= MAX_GOALS;
  const available = GOALS.filter((x) => !g.active.includes(x.id) && !g.done.includes(x.id));
  return (
    <Sheet title="Life Goals" emoji="🎯" onClose={onClose}>
      <p className="mb-3 px-1 text-sm text-white/60">Pick up to {MAX_GOALS} ambitions. Hitting one gives +15 happiness, a karma bump and a stress release.</p>
      <Section title={`Active (${g.active.length}/${MAX_GOALS})`}>
        {g.active.length ? (
          g.active.map((id) => {
            const d = goalById(id);
            return d ? <Row key={id} emoji={d.emoji} title={d.name} subtitle={d.hint} right={<Pill>Drop</Pill>} onClick={() => act((st) => dropGoal(st, id))} /> : null;
          })
        ) : (
          <Empty>No goals yet. Pick one below!</Empty>
        )}
      </Section>
      {g.done.length ? (
        <Section title={`Achieved (${g.done.length})`}>
          {g.done.map((id) => {
            const d = goalById(id);
            return d ? <Row key={id} emoji="✅" title={d.name} subtitle={d.hint} /> : null;
          })}
        </Section>
      ) : null}
      <Section title="Choose a goal">
        {!available.length ? <Empty>Every goal is either active or done. Overachiever.</Empty> : null}
        {available.map((d) => (
          <Row
            key={d.id}
            emoji={d.emoji}
            title={d.name}
            subtitle={d.hint}
            disabled={full || !s.player.alive}
            reason={full ? `You already have ${MAX_GOALS} goals` : undefined}
            onClick={() => act((st) => addGoal(st, d.id))}
          />
        ))}
      </Section>
    </Sheet>
  );
}
