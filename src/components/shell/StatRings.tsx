"use client";
import type { GameState } from "@/engine/types";
import { Bar, Ring } from "@/components/ui";

export default function StatRings({ s, size = 46, showStress = false }: { s: GameState; size?: number; showStress?: boolean }) {
  const st = s.player.stats;
  return (
    <div>
      <div className="flex items-start justify-around gap-2">
        <Ring value={st.happiness} emoji="😊" label="Happiness" size={size} />
        <Ring value={st.health} emoji="❤️" label="Health" size={size} />
        <Ring value={st.smarts} emoji="🧠" label="Smarts" size={size} />
        <Ring value={st.looks} emoji="✨" label="Looks" size={size} />
      </div>
      {showStress && s.player.age >= 6 ? (
        <div className="mt-3">
          <Bar label="Stress" emoji="😵" value={s.player.stress ?? 0} color={(s.player.stress ?? 0) >= 70 ? "bg-rose-500" : (s.player.stress ?? 0) >= 40 ? "bg-amber-400" : "bg-sky-400"} />
        </div>
      ) : null}
    </div>
  );
}
