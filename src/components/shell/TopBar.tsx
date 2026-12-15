"use client";
import { fullName } from "@/engine/core";
import type { GameState } from "@/engine/types";
import { countryById } from "@/engine/world";
import { Avatar, Money, Pill } from "@/components/ui";
import StatRings from "./StatRings";

const STAGE_LABEL: Record<string, string> = {
  preschool: "Preschool",
  elementary: "Elementary school",
  middle: "Middle school",
  high: "High school",
  university: "University",
  grad: "Grad school",
};

export function statusLine(s: GameState): string {
  const p = s.player;
  if (!p.alive) return "Deceased";
  if (p.prison) return `In prison · ${p.prison.yearsLeft}y left`;
  if (p.royalty?.onThrone) return `${p.royalty.title} (reigning)`;
  if (p.career) return p.career.title;
  const st = STAGE_LABEL[p.education.stage];
  if (st) return st;
  if (p.retired) return "Retired";
  if (p.age < 3) return "Baby";
  if (p.age < 18) return "Kid";
  return "Unemployed";
}

export function Seal({ s }: { s: GameState }) {
  const f = s.player.flags;
  if (!f.sealEdited && !f.sealRewound) return null;
  return <Pill tone="gold">{f.sealEdited ? "✨ Edited" : "⏪ Rewound"}</Pill>;
}

/** Mobile sticky header: identity + money + the four stat rings. */
export default function TopBar({ s, onMenu }: { s: GameState; onMenu: () => void }) {
  const p = s.player;
  const c = countryById(p.country);
  return (
    <header className="sticky top-0 z-20 border-b border-white/10 bg-[var(--bg)]/90 px-3 pb-2 pt-2.5 backdrop-blur">
      <div className="flex items-center gap-3">
        <Avatar gender={p.gender} age={p.age} skin={p.avatar.skin} dead={!p.alive} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-bold">{fullName(p)}</span>
            {p.royalty ? <span title="Royal">👑</span> : null}
            {p.fame.verified ? <span title="Verified">✔️</span> : null}
            <Seal s={s} />
          </div>
          <div className="truncate text-xs text-white/55">
            {c.flag} Age {p.age} · {statusLine(s)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-wider text-white/40">Bank</div>
          <Money n={p.money} className="font-bold text-emerald-300" />
        </div>
        <button onClick={onMenu} aria-label="Menu" className="ml-1 grid h-10 w-10 place-items-center rounded-xl bg-white/5 text-xl hover:bg-white/10">
          ☰
        </button>
      </div>
      <div className="mt-2">
        <StatRings s={s} size={42} />
      </div>
    </header>
  );
}
