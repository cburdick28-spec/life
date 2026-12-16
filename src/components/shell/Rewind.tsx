"use client";
// Rewind: return to any earlier birthday of this life. Free and unlimited (adds a seal).
import { useState } from "react";
import type { GameState } from "@/engine/types";
import type { Snapshot } from "@/lib/save";
import { Btn, Empty, Modal, Row, Section, Sheet } from "@/components/ui";

export default function Rewind({ s, snaps, onClose, onRewind }: { s: GameState; snaps: Snapshot[]; onClose: () => void; onRewind: (snap: Snapshot) => void }) {
  const [pick, setPick] = useState<Snapshot | null>(null);
  const list = snaps.filter((x) => !x.start).filter((x) => x.age < s.player.age || (s.dead && x.age <= s.player.age)).slice().reverse();
  return (
    <>
      <Sheet title="Rewind" emoji="⏪" onClose={onClose}>
        <p className="mb-3 px-1 text-sm text-white/60">Jump back to the start of any year. Everything after it un-happens. Rewound lives get a ⏪ seal.</p>
        {list.length ? (
          <Section title="This life">
            {list.map((x) => (
              <Row key={`${x.age}-${x.year}`} emoji="🎂" title={`Age ${x.age}`} subtitle={`${x.year}`} onClick={() => setPick(x)} />
            ))}
          </Section>
        ) : (
          <Empty>No earlier birthdays to rewind to yet. Age up first!</Empty>
        )}
      </Sheet>
      {pick ? (
        <Modal onClose={() => setPick(null)}>
          <div className="p-5 text-center">
            <div className="text-4xl">⏪</div>
            <h2 className="mt-2 text-lg font-black">Go back to age {pick.age}?</h2>
            <p className="mt-1 text-sm text-white/60">You&apos;ll lose everything that happened after.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Btn variant="secondary" onClick={() => setPick(null)}>
                Cancel
              </Btn>
              <Btn
                onClick={() => onRewind(pick)}
              >
                Rewind
              </Btn>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
