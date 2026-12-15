"use client";
// Mind & Body: gym, walks, movies, marathons, meditation, martial arts, library, yoga, diets, spa, extreme sports.
import { Bar, Pill, type PanelProps } from "@/components/ui";
import { counter } from "@/engine/core";
import { BELTS, BELT_EMOJI, beltIndex } from "@/engine/systems/activities";
import { ActRows, Fx, Hero } from "./kit";

export default function MindBody({ s, act }: PanelProps) {
  const p = s.player;
  const started = p.flags.belt !== undefined;
  const belt = beltIndex(p);
  const progress = Number(p.flags.beltProgress) || 0;
  const stress = Number.isFinite(p.stress) ? p.stress : 0;
  return (
    <div>
      <Fx />
      <Hero emoji="🧘" title="Mind & Body">
        Repeat visits in the same year give smaller gains. Mix it up.
        <div className="mt-2 flex flex-wrap gap-1">
          <Pill>🏋️ {counter(s, "gymVisits")} gym visits</Pill>
          <Pill>🧘 {counter(s, "meditations")} meditations</Pill>
          {counter(s, "marathons") ? <Pill tone="good">🏅 {counter(s, "marathons")} marathons</Pill> : null}
          {p.flags.diet ? <Pill tone="good">🥗 On {String(p.flags.diet)}</Pill> : null}
        </div>
        <div className="mt-2">
          <Bar label="Stress" emoji="😵" value={stress} color={stress >= 70 ? "bg-rose-500" : stress >= 40 ? "bg-amber-400" : "bg-sky-400"} />
        </div>
      </Hero>
      {started ? (
        <div className="mb-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-bold">
              {BELT_EMOJI[belt]} {BELTS[belt]} belt{p.flags.beltDan ? ` · degree ${String(p.flags.beltDan)}` : ""}
            </span>
            <span className="text-white/50">{belt >= BELTS.length - 1 ? "Master track" : `Next: ${BELTS[belt + 1]}`}</span>
          </div>
          <div className="flex gap-1" aria-label="Belt progression">
            {BELTS.map((b, i) => (
              <span key={b} title={b} className={`h-2 flex-1 rounded-full ${i <= belt ? "bg-amber-400" : "bg-white/10"}`} />
            ))}
          </div>
          <div className="mt-2">
            <Bar label="Progress" value={progress} color="bg-amber-400" />
          </div>
        </div>
      ) : null}
      <ActRows s={s} act={act} group="mindbody" />
    </div>
  );
}
