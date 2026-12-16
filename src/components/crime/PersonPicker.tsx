"use client";
// Pick a living person from my relationships (murder, hitman). Pets are never targets.
import { roleLabel } from "@/engine/core";
import type { GameState, Person } from "@/engine/types";
import { Avatar, Empty, Row, Section } from "@/components/ui";

export function targetsOf(s: GameState): Person[] {
  return Object.values(s.people)
    .filter((p) => p.alive && p.role !== "pet" && p.age >= 16)
    .sort((a, b) => a.role.localeCompare(b.role) || a.first.localeCompare(b.first));
}

export default function PersonPicker({ s, title, onPick, reason }: { s: GameState; title: string; onPick: (p: Person) => void; reason?: (p: Person) => string | false }) {
  const list = targetsOf(s);
  if (!list.length) {
    return (
      <Section title={title}>
        <Empty>Nobody in my life right now.</Empty>
      </Section>
    );
  }
  return (
    <Section title={title}>
      {list.map((p) => {
        const why = reason?.(p) || false;
        return (
          <Row
            key={p.id}
            emoji={<Avatar gender={p.gender} age={p.age} size={36} />}
            title={`${p.first} ${p.last}`}
            subtitle={`${roleLabel(p)} · age ${p.age} · ❤️ ${Math.round(p.relationship)}%`}
            disabled={!!why}
            reason={why || undefined}
            onClick={() => onPick(p)}
          />
        );
      })}
    </Section>
  );
}
