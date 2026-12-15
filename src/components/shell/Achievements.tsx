"use client";
import { ACHIEVEMENTS } from "@/engine/registry";
import { BADGES } from "@/engine/death";
import type { GameState } from "@/engine/types";
import { Empty, Pill, Section, Sheet, cx } from "@/components/ui";

export default function Achievements({ s, onClose }: { s: GameState; onClose: () => void }) {
  const done = new Set(s.achievements);
  const list = [...ACHIEVEMENTS].sort((a, b) => Number(done.has(b.id)) - Number(done.has(a.id)));
  return (
    <Sheet title="Achievements" emoji="🏆" onClose={onClose}>
      <p className="mb-3 px-1 text-sm text-white/60">
        {done.size} / {ACHIEVEMENTS.length} unlocked across your family line.
      </p>
      <Section>
        {list.length ? (
          list.map((a) => {
            const got = done.has(a.id);
            return (
              <div key={a.id} className={cx("flex items-center gap-3 border-b border-white/5 px-3 py-2.5 last:border-b-0", !got && "opacity-45")}>
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/5 text-xl">{got ? a.emoji : "🔒"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{a.name}</span>
                  <span className="block truncate text-xs text-white/50">{a.description}</span>
                </span>
                {got ? <Pill tone="good">Done</Pill> : null}
              </div>
            );
          })
        ) : (
          <Empty>No achievements yet.</Empty>
        )}
      </Section>
      <Section title="Death badges you can earn">
        <div className="flex flex-wrap gap-1.5 p-3">
          {BADGES.map((b) => (
            <span key={b.id} title={b.text} className="rounded-full bg-white/5 px-2.5 py-1 text-xs">
              {b.emoji} {b.name}
            </span>
          ))}
        </div>
      </Section>
    </Sheet>
  );
}
