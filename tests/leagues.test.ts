import { describe, expect, it } from "vitest";
import { ageUp, createLife, step } from "@/engine/game";
import { runAction } from "@/engine/actions";
import { autoResolve } from "@/engine/events";
import { LEAGUES, leagueById, simulateTable, simulatePlayoffs, teamStrength } from "@/systems/leagues";
import { startTrack } from "@/systems/career";

const REAL = /\b(Real Madrid|Barcelona FC|FC Barcelona|Manchester United|Manchester City|Liverpool FC|Arsenal|Chelsea|Bayern|Borussia|Juventus|Inter Milan|AC Milan|Paris Saint|Olympique|Lakers|Celtics|Knicks|Bulls|Warriors|Patriots|Cowboys|Packers|Steelers|Eagles|Giants|Chiefs|La Liga|Premier League|Bundesliga|Serie A|Ligue 1|NBA|NFL|G League)\b/;

describe("leagues", () => {
  it("has 5 soccer countries × 3 divisions, gridiron, and hoops + dev league", () => {
    expect(LEAGUES.filter((l) => l.sport === "soccer").length).toBe(15);
    expect(LEAGUES.find((l) => l.sport === "football")!.teams.length).toBe(32);
    expect(leagueById("pha")!.teams.length).toBe(30);
    expect(leagueById("hdl")!.teams.length).toBe(24);
  });
  it("all team names are unique and none are real trademarks", () => {
    const all = LEAGUES.flatMap((l) => l.teams);
    expect(new Set(all).size).toBe(all.length);
    for (const l of LEAGUES) {
      expect(l.name).not.toMatch(REAL);
      for (const t of l.teams) expect(t, t).not.toMatch(REAL);
    }
  });
  it("tables are sane and deterministic", () => {
    for (const l of LEAGUES) {
      const a = simulateTable(l, 2040);
      const b = simulateTable(l, 2040);
      expect(a).toEqual(b);
      expect(a.length).toBe(l.teams.length);
      for (const r of a) expect(r.w + r.d + r.l).toBe(l.games);
    }
    const nba = leagueById("pha")!;
    const po = simulatePlayoffs(simulateTable(nba, 2041), 16, 2041, (t) => teamStrength(t, nba, 2041));
    expect(nba.teams).toContain(po.champion);
  });
  it("a pro soccer career plays seasons with tables, moves between divisions, and never breaks", () => {
    let moved = 0;
    for (let i = 0; i < 25; i++) {
      let s = createLife({ seed: 7000 + i, country: "es" });
      s = step(s, (d) => {
        d.player.age = 19;
        startTrack(d, "athlete", { title: "Rookie Soccer Player", company: leagueById("es-2")!.teams[0], salary: 100000, meta: { sport: "soccer", rating: 70, seasons: 0, contractYears: 3, injured: 0, titles: 0, statTotal: 0, best: 0, league: "es-2" }, performance: 70 });
      });
      const leagues = new Set<string>();
      for (let y = 0; y < 15 && s.player.alive && s.player.career?.track === "athlete"; y++) {
        s = step(s, (d) => {
          autoResolve(d);
          d.notices = [];
          ageUp(d);
          autoResolve(d);
        });
        if (s.player.career?.meta.league) leagues.add(String(s.player.career.meta.league));
        if (s.player.career?.track === "athlete") expect(typeof s.player.career.meta.table).toBe("string");
      }
      if (leagues.size > 1) moved++;
      for (const yr of s.log) for (const e of yr.entries) expect(e.text).not.toMatch(/\{\w+\}|undefined|NaN/);
    }
    expect(moved).toBeGreaterThan(3);
  });
  it("draft into soccer assigns a league from the 5 countries", () => {
    let s = createLife({ seed: 31, country: "it" });
    s = step(s, (d) => {
      d.player.age = 19;
      d.player.hidden.athleticism = 99;
      d.player.flags.sportYears = 4;
      d.player.stats.health = 90;
    });
    for (let k = 0; k < 6 && s.player.career?.track !== "athlete"; k++) {
      s = step(s, (d) => {
        d.yearCounters = {};
        runAction(d, "fame-athlete-start", undefined, { sport: "soccer" });
      });
    }
    expect(s.player.career?.track).toBe("athlete");
    expect(String(s.player.career?.meta.league)).toMatch(/^it-[123]$/);
  });
});

describe("gridiron dynasty", () => {
  it("New England is always a top-4 team and wins it all often", async () => {
    const { DYNASTY_TEAM } = await import("@/systems/leagues");
    const ngl = leagueById("ngl")!;
    let titles = 0;
    for (let y = 2030; y < 2130; y++) {
      const table = simulateTable(ngl, y);
      const pos = table.findIndex((r) => r.team === DYNASTY_TEAM) + 1;
      expect(pos).toBeLessThanOrEqual(4);
      const po = simulatePlayoffs(table, 12, y, (t) => teamStrength(t, ngl, y));
      if (po.champion === DYNASTY_TEAM) titles++;
    }
    expect(titles).toBeGreaterThan(30);
  });
});
