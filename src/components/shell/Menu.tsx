"use client";
import type { GameState } from "@/engine/types";
import { Row, Section, Sheet } from "@/components/ui";
import type { Overlay } from "@/lib/store";

export default function Menu({ s, onClose, onOpen }: { s: GameState; onClose: () => void; onOpen: (o: Overlay) => void }) {
  return (
    <Sheet title="Menu" emoji="☰" onClose={onClose}>
      <Section title="Powers (all free)">
        <Row emoji="✨" title="Creator Mode" subtitle="Edit yourself & anyone. Stats, looks, money, immortality." onClick={() => onOpen("creator")} />
        <Row emoji="⏪" title="Rewind" subtitle="Go back to any earlier birthday in this life" onClick={() => onOpen("rewind")} />
      </Section>
      <Section title="Your story">
        <Row emoji="🌳" title="Family Legacy" subtitle={`Generation ${s.legacy.generation} of the ${s.legacy.familyName} family`} onClick={() => onOpen("legacy")} />
        <Row emoji="🏆" title="Achievements" subtitle={`${s.achievements.length} unlocked`} onClick={() => onOpen("achievements")} />
      </Section>
      <Section>
        <Row emoji="⚙️" title="Settings" subtitle="Auto-resolve, content, save export" onClick={() => onOpen("settings")} />
      </Section>
    </Sheet>
  );
}
