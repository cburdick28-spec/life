"use client";
// League tables & a browser for every league (5 soccer countries × 3 divisions, gridiron, hoops + dev league).
import { useState } from "react";
import { LEAGUES, leagueById, simulateTable, unpackTable, type League, type LeagueSport, type Standing } from "@/systems/leagues";
import type { GameState } from "@/engine/types";
import { Section, Tabs, cx } from "@/components/ui";
import { rivalOf, rivalPairs } from "@/systems/rivalry";

export function Table({ league, rows, highlight, rival }: { league: League; rows: Standing[]; highlight?: string; rival?: string | null }) {
  const soccer = league.sport === "soccer";
  const n = rows.length;
  const swap = league.swap ?? 0;
  return (
    <div className="overflow-hidden rounded-2xl border border-white/5 bg-white/[0.03] text-xs">
      <div className="grid grid-cols-[24px_1fr_repeat(4,28px)] gap-1 border-b border-white/10 px-2 py-1.5 font-bold text-white/45">
        <span>#</span>
        <span>Club</span>
        <span className="text-right">W</span>
        <span className="text-right">{soccer ? "D" : ""}</span>
        <span className="text-right">L</span>
        <span className="text-right">{soccer ? "Pts" : "%"}</span>
      </div>
      {rows.map((r, i) => {
        const pos = i + 1;
        const zoneUp = soccer && league.up && pos <= swap;
        const zoneTitle = pos === 1;
        const zoneDown = soccer && league.down && pos > n - swap;
        const zonePlayoff = !soccer && league.playoffs && pos <= league.playoffs;
        const mine = r.mine || r.team === highlight;
        const foe = !mine && !!rival && r.team === rival;
        return (
          <div
            key={r.team}
            className={cx(
              "grid grid-cols-[24px_1fr_repeat(4,28px)] items-center gap-1 border-b border-white/5 px-2 py-1 last:border-b-0",
              mine && "bg-amber-400/15 font-bold text-amber-100",
              foe && "bg-rose-500/10 text-rose-100",
            )}
          >
            <span className={cx("tabular-nums", zoneTitle ? "text-amber-300" : zoneUp || zonePlayoff ? "text-emerald-300" : zoneDown ? "text-rose-300" : "text-white/50")}>{pos}</span>
            <span className="truncate">
              {r.team}
              {foe ? <span className="ml-1 text-[10px] font-bold text-rose-300">⚔️ rival</span> : null}
            </span>
            <span className="text-right tabular-nums text-white/70">{r.w}</span>
            <span className="text-right tabular-nums text-white/70">{soccer ? r.d : ""}</span>
            <span className="text-right tabular-nums text-white/70">{r.l}</span>
            <span className="text-right tabular-nums">{soccer ? r.pts : `${Math.round((r.w / (r.w + r.l)) * 100)}`}</span>
          </div>
        );
      })}
      <div className="flex flex-wrap gap-3 px-2 py-1.5 text-[10px] text-white/40">
        <span className="text-amber-300">● title</span>
        {soccer && league.up ? <span className="text-emerald-300">● promotion</span> : null}
        {soccer && league.down ? <span className="text-rose-300">● relegation</span> : null}
        {!soccer ? <span className="text-emerald-300">● playoffs</span> : null}
        {soccer && league.tier === 1 ? <span>top 4 → Continental Cup</span> : null}
        {rival ? <span className="text-rose-300">⚔️ my rival</span> : null}
      </div>
    </div>
  );
}

/** The athlete's own league table from last season. */
export function MyLeague({ s }: { s: GameState }) {
  const c = s.player.career;
  const league = leagueById(c?.meta.tableLeague ?? c?.meta.league);
  if (!c || !league) return null;
  const rows = unpackTable(c.meta.table);
  const rival = rivalOf(c.company, league);
  return (
    <Section title={rows.length ? `${league.flag} ${league.name} · ${c.meta.tableYear} final table` : `${league.flag} ${league.name}`}>
      <div className="p-2">
        {rows.length ? <Table league={league} rows={rows} rival={rival} /> : <p className="px-1 py-2 text-xs text-white/50">My first season with the {c.company} starts now. The table appears after my first birthday as a pro.</p>}
      </div>
    </Section>
  );
}

const SPORTS: { id: LeagueSport; label: string }[] = [
  { id: "soccer", label: "⚽ Football" },
  { id: "football", label: "🏈 Gridiron" },
  { id: "basketball", label: "🏀 Hoops" },
];

/** Browse every league and its current table (simulated for this year). */
export function LeagueBrowser({ s }: { s: GameState }) {
  const [sport, setSport] = useState<LeagueSport>("soccer");
  const list = LEAGUES.filter((l) => l.sport === sport);
  const [id, setId] = useState<string>(list[0].id);
  const league = list.find((l) => l.id === id) ?? list[0];
  const mine = s.player.career?.track === "athlete" ? s.player.career.company : undefined;
  const rows = simulateTable(league, s.year);
  return (
    <div>
      <Tabs
        tabs={SPORTS}
        value={sport}
        onChange={(x) => {
          setSport(x);
          setId(LEAGUES.find((l) => l.sport === x)!.id);
        }}
      />
      <div className="mb-2 flex flex-wrap gap-1.5">
        {list.map((l) => (
          <button
            key={l.id}
            onClick={() => setId(l.id)}
            className={cx("rounded-full px-2.5 py-1 text-xs font-semibold", l.id === league.id ? "bg-white/20 text-white" : "bg-white/5 text-white/60")}
          >
            {l.flag} {l.name}
          </button>
        ))}
      </div>
      <p className="mb-2 px-1 text-[11px] text-white/45">Projected {s.year} standings · {league.teams.length} clubs · {league.games}-game season</p>
      <Table league={league} rows={rows} highlight={mine} rival={mine ? rivalOf(mine) : null} />
      <Derbies league={league} />
    </div>
  );
}

/** Every club's sworn rival in this league. */
export function Derbies({ league }: { league: League }) {
  const pairs = rivalPairs(league);
  const seen = new Set<string>();
  const list: [string, string][] = [];
  for (const t of league.teams) {
    const r = pairs[t];
    if (!r || seen.has(t)) continue;
    seen.add(t);
    if (pairs[r] === t) seen.add(r);
    list.push([t, r]);
  }
  return (
    <div className="mt-3 rounded-2xl border border-white/5 bg-white/[0.03] p-2 text-xs">
      <p className="mb-1.5 px-1 font-bold text-white/60">⚔️ {league.sport === "soccer" ? "Derbies" : "Rivalries"}</p>
      <div className="grid gap-1">
        {list.map(([a, b]) => (
          <div key={a} className="flex items-center gap-1.5 rounded-lg bg-white/[0.03] px-2 py-1">
            <span className="flex-1 truncate text-right">{a}</span>
            <span className="text-rose-300">vs</span>
            <span className="flex-1 truncate">{b}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
