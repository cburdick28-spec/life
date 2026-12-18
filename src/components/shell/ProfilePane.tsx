"use client";
// Desktop left pane: who you are, your bars, quick facts, and the menu.
import { children as kids, fullName, netWorth, partner, roleLabel } from "@/engine/core";
import type { GameState } from "@/engine/types";
import { countryById } from "@/engine/world";
import type { Overlay } from "@/lib/store";
import { Avatar, Money, Pill, Row, Section } from "@/components/ui";
import StatRings from "./StatRings";
import { Seal, statusLine } from "./TopBar";

export default function ProfilePane({ s, onOpen }: { s: GameState; onOpen: (o: Overlay) => void }) {
  const p = s.player;
  const c = countryById(p.country);
  const pt = partner(s);
  const k = kids(s);
  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-4">
      <div className="rounded-3xl border border-white/10 bg-[var(--panel)] p-4">
        <div className="flex items-center gap-3">
          <Avatar gender={p.gender} age={p.age} skin={p.avatar.skin} size={56} dead={!p.alive} />
          <div className="min-w-0">
            <div className="truncate text-lg font-black">
              {fullName(p)} {p.royalty ? "👑" : ""}
            </div>
            <div className="truncate text-sm text-white/55">
              {c.flag} {p.city} · Age {p.age}
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              <Pill>{statusLine(s)}</Pill>
              <Seal s={s} />
            </div>
          </div>
        </div>
        <div className="mt-4">
          <StatRings s={s} size={54} showStress />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-2xl bg-white/5 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-white/40">Bank</div>
            <Money n={p.money} className="font-bold text-emerald-300" />
          </div>
          <div className="rounded-2xl bg-white/5 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-white/40">Net worth</div>
            <Money n={netWorth(s)} className="font-bold" />
          </div>
        </div>
      </div>
      <Section title="At a glance">
        <Row emoji="💞" title={pt ? `${pt.first} (${roleLabel(pt)})` : "Single"} />
        <Row emoji="🍼" title={k.length ? `${k.length} ${k.length === 1 ? "kid" : "kids"}` : "No kids"} />
        <Row emoji="🩺" title={p.diseases.length ? p.diseases.map((d) => d.name).join(", ") : "No conditions"} />
        <Row emoji="🌳" title={`Generation ${s.legacy.generation}`} subtitle={`${s.legacy.familyName} family`} />
      </Section>
      <Section title="Powers & story">
        <Row emoji="✨" title="Creator Mode" onClick={() => onOpen("creator")} />
        <Row emoji="⏪" title="Rewind" onClick={() => onOpen("rewind")} />
        <Row emoji="📖" title="Life Story" onClick={() => onOpen("timeline")} />
        <Row emoji="🌳" title="Family Legacy" onClick={() => onOpen("legacy")} />
        <Row emoji="🏆" title="Achievements" right={`${s.achievements.length}`} onClick={() => onOpen("achievements")} />
        <Row emoji="🏁" title="Life Goals" right={`${s.player.goals?.done.length ?? 0}✓`} onClick={() => onOpen("goals")} />
        <Row emoji="🎯" title="Challenges" onClick={() => onOpen("challenges")} />
        <Row emoji="⚙️" title="Settings" onClick={() => onOpen("settings")} />
      </Section>
    </div>
  );
}
