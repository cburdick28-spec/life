import { describe, expect, it } from "vitest";
import { ageUp, createLife, step } from "@/engine/game";
import { autoResolve, currentEvent, eventText, resolveChoice, visibleChoices } from "@/engine/events";
import { fillText } from "@/engine/core";
import { ACHIEVEMENTS } from "@/engine/registry";
import type { GameState } from "@/engine/types";
import { startTrack } from "@/systems/career";
import { leagueById, simulateTable, unpackTable, packTable, type Standing } from "@/systems/leagues";
import {
  CLUTCH_EVENT,
  DEFENSES,
  PEN_SWEET,
  autoOdds,
  clutchHook,
  fourthDownResult,
  fourthDownSetup,
  freeThrowResult,
  judgeClutch,
  penaltyResult,
  playClutch,
  specOf,
} from "@/systems/clutch";

const SEEDS = Array.from({ length: 2000 }, (_, i) => (i * 2654435761) | 0);
const rate = (f: (seed: number) => boolean) => SEEDS.filter(f).length / SEEDS.length;

function athlete(seed: number, sport: "soccer" | "football" | "basketball", leagueId: string, team?: string, rating = 75): GameState {
  const s = createLife({ seed, country: sport === "soccer" ? "es" : "us" });
  return step(s, (d) => {
    d.player.age = 22;
    const lg = leagueById(leagueId)!;
    startTrack(d, "athlete", {
      title: "Starter",
      company: team ?? lg.teams[0],
      salary: 500_000,
      meta: { sport, rating, seasons: 1, contractYears: 3, injured: 0, titles: 0, statTotal: 0, best: 0, league: leagueId },
      performance: rating,
    });
  });
}

/** A table where my club sits at `pos` with my points set relative to a neighbor. */
function tableWithMe(leagueId: string, year: number, pos: number, pts?: (t: Standing[]) => number): { table: Standing[]; team: string } {
  const lg = leagueById(leagueId)!;
  const table = simulateTable(lg, year).map((r) => ({ ...r }));
  const me = table[pos - 1];
  me.mine = true;
  if (pts) me.pts = pts(table);
  return { table, team: me.team };
}

/** Queue a clutch moment by trying rng states until the gate lets one through. */
function queueMoment(s0: GameState, leagueId: string, pos: number, pts?: (t: Standing[]) => number, champion = false, leagueNow?: string): GameState {
  for (let k = 0; k < 50; k++) {
    const s = step(s0, (d) => {
      const lg = leagueById(leagueId)!;
      const { table, team } = tableWithMe(leagueId, d.year, pos, pts);
      const c = d.player.career!;
      c.company = team;
      c.meta.table = packTable(table);
      c.meta.pos = pos;
      c.meta.tableLeague = leagueId;
      c.meta.league = leagueNow ?? leagueId;
      d.rng = (d.rng + k * 7919) | 0;
      clutchHook(d, c, lg, table, pos, 80, champion, false);
    });
    if (s.queue[0]?.eventId === CLUTCH_EVENT) return s;
  }
  throw new Error("no clutch moment queued");
}

/** Find a minigame input that the engine will judge as made (or missed). */
function inputFor(s: GameState, want: boolean): number[] {
  const spec = specOf(s.queue[0].vars);
  const tries: number[][] = [];
  if (spec.sport === "soccer") for (const col of [0, 1, 2]) for (const row of [0, 1]) for (const power of [PEN_SWEET, 0.5, 0.99, 0]) tries.push([col, row, power]);
  else if (spec.sport === "football") for (let play = 0; play < 4; play++) for (const snap of [0.5, 0.35, 0, 1]) tries.push([play, snap]);
  else for (const a of [0.5, 0.42, 0, 1]) for (const b of [0.5, 0.42, 0, 1]) tries.push([a, b]);
  const hit = tries.find((t) => judgeClutch(spec, t) === want);
  if (!hit) throw new Error(`no input gives ${want}`);
  return hit;
}

describe("clutch odds", () => {
  it("auto odds are bounded and rise with rating", () => {
    for (const sport of ["soccer", "football", "basketball"] as const) {
      let prev = 0;
      for (let r = 30; r <= 99; r += 3) {
        const o = autoOdds(sport, r, 75, false);
        expect(o).toBeGreaterThanOrEqual(0.12);
        expect(o).toBeLessThanOrEqual(0.9);
        expect(o).toBeGreaterThanOrEqual(prev);
        prev = o;
      }
      expect(autoOdds(sport, 75, 75, true)).toBeLessThan(autoOdds(sport, 75, 75, false));
    }
  });

  it("penalties: deterministic, clean top corners mostly score, shanks don't", () => {
    expect(penaltyResult(123, 75, 75, { col: 0, row: 1, power: PEN_SWEET })).toEqual(penaltyResult(123, 75, 75, { col: 0, row: 1, power: PEN_SWEET }));
    const topBin = rate((sd) => penaltyResult(sd, 75, 75, { col: 2, row: 1, power: PEN_SWEET }).goal);
    const lowClean = rate((sd) => penaltyResult(sd, 75, 75, { col: 0, row: 0, power: PEN_SWEET }).goal);
    const shank = rate((sd) => penaltyResult(sd, 75, 75, { col: 0, row: 1, power: 0.05 }).goal);
    expect(topBin).toBeGreaterThan(0.8);
    expect(lowClean).toBeGreaterThan(0.4);
    expect(lowClean).toBeLessThan(0.8);
    expect(shank).toBe(0);
    // a great keeper reads a weak player more often
    const weak = rate((sd) => penaltyResult(sd, 45, 95, { col: 0, row: 0, power: PEN_SWEET }).read);
    const strong = rate((sd) => penaltyResult(sd, 95, 50, { col: 0, row: 0, power: PEN_SWEET }).read);
    expect(weak).toBeGreaterThan(strong + 0.2);
  });

  it("fourth & goal: the pre-snap look is honest about 2/3 of the time, and the right call + timing wins", () => {
    const honest = rate((sd) => {
      const st = fourthDownSetup(sd);
      expect(st.dist).toBeGreaterThanOrEqual(1);
      expect(st.dist).toBeLessThanOrEqual(3);
      expect(st.defense).toBeLessThan(DEFENSES.length);
      return st.hint === st.defense;
    });
    expect(honest).toBeGreaterThan(0.55);
    expect(honest).toBeLessThan(0.75);
    const best = rate((sd) => {
      const def = fourthDownSetup(sd).defense;
      const play = [1, 0, 2, 0][def]; // pass beats blitz, run beats zone, option beats man, run vs spy
      return fourthDownResult(sd, 75, 75, play, 0.5).score;
    });
    const worst = rate((sd) => fourthDownResult(sd, 75, 75, 3, 0).score);
    expect(best).toBeGreaterThan(0.7);
    expect(worst).toBeLessThan(0.45);
    expect(fourthDownResult(9, 80, 70, 2, 0.4)).toEqual(fourthDownResult(9, 80, 70, 2, 0.4));
  });

  it("free throws: perfect release wins, bricks lose, one make is a scramble", () => {
    expect(rate((sd) => freeThrowResult(sd, 60, 75, [0.5, 0.5]).win)).toBe(1);
    expect(rate((sd) => freeThrowResult(sd, 60, 75, [0, 1]).win)).toBe(0);
    const one = SEEDS.slice(0, 300).map((sd) => freeThrowResult(sd, 75, 75, [0.5, 0]));
    expect(one.every((r) => r.scramble)).toBe(true);
    const w = one.filter((r) => r.win).length / one.length;
    expect(w).toBeGreaterThan(0.3);
    expect(w).toBeLessThan(0.7);
  });
});

describe("clutch moments in a season", () => {
  it("a made title-decider penalty wins the league and climbs the table", () => {
    let s = athlete(101, "soccer", "es-1");
    s = queueMoment(s, "es-1", 2, (t) => t[0].pts - 2);
    expect(s.queue[0].vars.kind).toBe("title");
    expect(s.queue[0].vars.stake).toBe("flip");
    const before = { titles: Number(s.player.flags.leagueTitles) || 0, fame: s.player.fame.fame };
    const input = inputFor(s, true);
    s = step(s, (d) => {
      expect(playClutch(d, input)).toBe(true);
    });
    expect(s.queue.length).toBe(0);
    expect(Number(s.player.flags.leagueTitles)).toBe(before.titles + 1);
    expect(Number(s.player.flags.clutchMade)).toBe(1);
    expect(Number(s.player.flags.clutchPlayed)).toBe(1);
    expect(s.player.career!.meta.pos).toBe(1);
    expect(unpackTable(s.player.career!.meta.table)[0].mine).toBe(true);
    expect(s.player.fame.fame).toBeGreaterThan(before.fame);
    expect(s.notices.at(-1)?.text).toMatch(/won the/);
  });

  it("a missed title decider leaves the table alone and counts a miss", () => {
    let s = athlete(102, "soccer", "es-1");
    s = queueMoment(s, "es-1", 3, (t) => t[0].pts - 1);
    const input = inputFor(s, false);
    s = step(s, (d) => void playClutch(d, input));
    expect(Number(s.player.flags.leagueTitles) || 0).toBe(0);
    expect(Number(s.player.flags.clutchMissed)).toBe(1);
    expect(s.player.career!.meta.pos).toBe(3);
  });

  it("a relegation escape undoes the drop; a missed hold relegates", () => {
    // already relegated (es-2 → es-3) at 14th of 16, a make keeps us up
    let s = athlete(103, "soccer", "es-2");
    s = step(s, (d) => void (d.player.flags.relegations = 1));
    s = queueMoment(s, "es-2", 14, (t) => t[12].pts - 2, false, "es-3");
    expect(s.queue[0].vars.kind).toBe("relegation");
    expect(s.queue[0].vars.stake).toBe("flip");
    const sal = s.player.career!.salary;
    s = step(s, (d) => void playClutch(d, inputFor(d, true)));
    expect(s.player.career!.meta.league).toBe("es-2");
    expect(s.player.career!.salary).toBeGreaterThan(sal);
    expect(Number(s.player.flags.relegations)).toBe(0);
    expect(Number(s.player.flags.clutchEscapes)).toBe(1);
    expect(Number(s.player.career!.meta.pos)).toBeLessThanOrEqual(13);
    expect(ACHIEVEMENTS.find((a) => a.id === "clutch-escape")!.check(s)).toBe(true);

    // safe at 13th, a miss sends us down
    let h = athlete(104, "soccer", "es-2");
    h = queueMoment(h, "es-2", 13, (t) => t[13].pts + 1);
    expect(h.queue[0].vars.stake).toBe("hold");
    h = step(h, (d) => void playClutch(d, inputFor(d, false)));
    expect(h.player.career!.meta.league).toBe("es-3");
    expect(Number(h.player.career!.meta.pos)).toBeGreaterThanOrEqual(14);
  });

  it("promotion push: a make goes up", () => {
    let s = athlete(105, "soccer", "es-3");
    s = queueMoment(s, "es-3", 4, (t) => t[2].pts - 1);
    expect(s.queue[0].vars.kind).toBe("promotion");
    s = step(s, (d) => void playClutch(d, inputFor(d, true)));
    expect(s.player.career!.meta.league).toBe("es-2");
  });

  it("gridiron and hoops playoff moments resolve through their minigames", () => {
    for (const [sport, lg] of [["football", "ngl"], ["basketball", "pha"]] as const) {
      let s = athlete(106, sport, lg);
      s = queueMoment(s, lg, 3);
      expect(s.queue[0].vars.kind).toBe("playoff");
      expect(s.queue[0].vars.sport).toBe(sport);
      const r0 = Number(s.player.career!.meta.rating);
      s = step(s, (d) => void playClutch(d, inputFor(d, true)));
      expect(Number(s.player.flags.clutchMade)).toBe(1);
      expect(Number(s.player.career!.meta.rating)).toBeGreaterThan(r0);
      // champions already: a glory moment, the miss doesn't take the title away
      let g = athlete(107, sport, lg);
      g = queueMoment(g, lg, 1, undefined, true);
      expect(g.queue[0].vars.stake).toBe("glory");
      expect(g.queue[0].vars.final).toBe(1);
      const t0 = Number(g.player.flags.leagueTitles) || 0;
      g = step(g, (d) => void playClutch(d, inputFor(d, false)));
      expect(Number(g.player.flags.leagueTitles) || 0).toBe(t0);
      expect(Number(g.player.flags.clutchFinalMisses)).toBe(1);
    }
  });

  it("letting the moment pass auto-resolves by rating", () => {
    let made = 0;
    const N = 60;
    for (let i = 0; i < N; i++) {
      let s = athlete(200 + i, "soccer", "es-1", undefined, 85);
      s = queueMoment(s, "es-1", 2, (t) => t[0].pts - 1);
      const odds = Number(s.queue[0].vars.odds);
      expect(odds).toBeGreaterThan(10);
      expect(odds).toBeLessThanOrEqual(90);
      s = step(s, (d) => resolveChoice(d, 1));
      expect(s.queue.length).toBe(0);
      const m = Number(s.player.flags.clutchMade) || 0;
      const x = Number(s.player.flags.clutchMissed) || 0;
      expect(m + x).toBe(1);
      expect(Number(s.player.flags.clutchPlayed) || 0).toBe(0);
      made += m;
    }
    expect(made / N).toBeGreaterThan(0.45);
    expect(made / N).toBeLessThan(0.98);
  });

  it("whole careers in all three sports never crash and produce clutch moments", () => {
    let moments = 0;
    const cases = [
      ["soccer", "es-2"],
      ["soccer", "uk-1"],
      ["football", "ngl"],
      ["basketball", "hdl"],
    ] as const;
    for (let i = 0; i < 24; i++) {
      const [sport, lg] = cases[i % cases.length];
      if (!leagueById(lg)) continue;
      let s = athlete(5000 + i, sport, lg, undefined, 60 + (i % 5) * 7);
      for (let y = 0; y < 14 && s.player.alive && s.player.career?.track === "athlete"; y++) {
        s = step(s, (d) => {
          d.notices = [];
          ageUp(d);
          if (d.queue.some((q) => q.eventId === CLUTCH_EVENT)) moments++;
          const cur = d.queue[0]?.eventId === CLUTCH_EVENT ? currentEvent(d) : null;
          if (cur) {
            const shown = [eventText(cur.def, cur.ctx), fillText(cur.def.title ?? "", cur.ctx), ...visibleChoices(cur.def, cur.ctx).map((c) => fillText(c.choice.label, cur.ctx))];
            for (const line of shown) expect(line).not.toMatch(/\{\w+\}|undefined|NaN/);
            expect(visibleChoices(cur.def, cur.ctx).length).toBe(2);
          }
          // play half of them, let the rest auto-resolve
          if (d.queue[0]?.eventId === CLUTCH_EVENT && y % 2 === 0) playClutch(d, [y % 3, 1, 0.7]);
          autoResolve(d);
        });
        const c = s.player.career;
        if (c?.track === "athlete" && c.meta.league) expect(leagueById(c.meta.league)).toBeTruthy();
      }
      for (const yr of s.log) for (const e of yr.entries) expect(e.text).not.toMatch(/\{\w+\}|undefined|NaN/);
    }
    expect(moments).toBeGreaterThan(5);
  });
});
