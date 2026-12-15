"use client";
// Nightlife (18+): clubs, bars, house parties, karaoke, bar crawls. New friends possible.
import { Pill, type PanelProps } from "@/components/ui";
import { counter } from "@/engine/core";
import { ActRows, Fx, Hero } from "./kit";

export default function Nightlife({ s, act }: PanelProps) {
  const nights = counter(s, "nightsOut");
  return (
    <div>
      <Fx />
      <Hero emoji="🪩" title="Nightlife">
        Big nights, bad decisions, new friends. Clubs have a bouncer: better looks, better odds.
        <div className="mt-2 flex flex-wrap gap-1">
          <Pill>🌙 {nights} night{nights === 1 ? "" : "s"} out</Pill>
          {s.player.flags.karaokeStar ? <Pill tone="gold">🎤 Karaoke legend</Pill> : null}
          {!s.settings.matureEvents ? <Pill>Mature content off</Pill> : null}
        </div>
      </Hero>
      <ActRows s={s} act={act} group="nightlife" />
    </div>
  );
}
