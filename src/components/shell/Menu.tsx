"use client";
import type { GameState } from "@/engine/types";
import { secondWindReady, takeSecondWind } from "@/systems/health";
import { Row, Section, Sheet } from "@/components/ui";
import type { Overlay } from "@/lib/store";

export default function Menu({ s, onClose, onOpen, act }: { s: GameState; onClose: () => void; onOpen: (o: Overlay) => void; act: (fn: (s: GameState) => void) => void }) {
  const wait = secondWindReady(s);
  return (
    <Sheet title="Menu" emoji="☰" onClose={onClose}>
      <Section title="Powers (all free)">
        <Row emoji="✨" title="Creator Mode" subtitle="Edit yourself & anyone. Stats, looks, money, immortality." onClick={() => onOpen("creator")} />
        <Row emoji="⏪" title="Rewind" subtitle="Go back to any earlier birthday in this life" onClick={() => onOpen("rewind")} />
        <Row
          emoji="🌬️"
          title="Second Wind"
          subtitle="+15 happiness & health, −20 stress. Once every 5 years."
          disabled={wait > 0 || !s.player.alive}
          reason={wait > 0 ? `Ready in ${wait} ${wait === 1 ? "year" : "years"}` : undefined}
          onClick={() => {
            act((d) => takeSecondWind(d));
            onClose();
          }}
        />
      </Section>
      <Section title="Your story">
        <Row emoji="📖" title="Life Story" subtitle="Scrapbook timeline of this life" onClick={() => onOpen("timeline")} />
        <Row emoji="🏁" title="Life Goals" subtitle={`${s.player.goals?.active.length ?? 0} active · ${s.player.goals?.done.length ?? 0} achieved`} onClick={() => onOpen("goals")} />
        <Row emoji="🌳" title="Family Legacy" subtitle={`Generation ${s.legacy.generation} of the ${s.legacy.familyName} family`} onClick={() => onOpen("legacy")} />
        <Row emoji="🏆" title="Achievements" subtitle={`${s.achievements.length} unlocked`} onClick={() => onOpen("achievements")} />
        <Row emoji="🎯" title="Challenges" subtitle={s.challenge ? "Challenge in progress" : "Weekly seeded challenge + free archive"} onClick={() => onOpen("challenges")} />
      </Section>
      <Section>
        <Row emoji="⚙️" title="Settings" subtitle="Auto-resolve, content, save export" onClick={() => onOpen("settings")} />
      </Section>
    </Sheet>
  );
}
