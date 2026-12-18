import { describe, expect, it } from "vitest";
import { ageUp, createLife, step } from "@/engine/game";
import { runAction } from "@/engine/actions";
import { autoResolve, resolveChoice } from "@/engine/events";
import type { GameState } from "@/engine/types";
import { startTrack } from "@/systems/career";
import { academyFor, academyOf, signAcademyContract } from "@/systems/academy";
import { clubAftermath } from "@/systems/clubLife";
import { coachSeason } from "@/systems/coaching";
import { isTournamentYear, logTournament, runTournament } from "@/systems/nationalTeam";
import { DYNASTY_TEAM, leagueById } from "@/systems/leagues";

/** Age up one year, accepting any academy contract offer and auto-resolving everything else. */
function year(s: GameState, acceptOffers = true): GameState {
  return step(s, (d) => {
    d.notices = [];
    ageUp(d);
    let guard = 0;
    while (d.queue.length && guard++ < 30 && d.player.alive) {
      if (acceptOffers && d.queue[0].eventId === "acad-contract-offer") resolveChoice(d, 0);
      else autoResolve(d);
    }
    d.player.flags.immortal = true;
  });
}

function sane(s: GameState) {
  for (const yr of s.log) for (const e of yr.entries) expect(e.text).not.toMatch(/\{\w+\}|undefined|NaN/);
  const round = JSON.parse(JSON.stringify(s));
  expect(round.player.first).toBe(s.player.first);
}

describe("youth academy", () => {
  it("academy kid tries out, trains, and signs a first-team contract (skipping the draft)", () => {
    let signed = 0;
    for (let i = 0; i < 8; i++) {
      let s = createLife({ seed: 9100 + i, country: "es" });
      s = step(s, (d) => {
        d.player.age = 11;
        d.player.hidden.athleticism = 80;
        d.player.stats.health = 90;
        d.player.flags.immortal = true;
      });
      for (let k = 0; k < 8 && !academyOf(s.player); k++) {
        s = step(s, (d) => {
          d.yearCounters = {};
          delete d.player.flags["academyCut:soccer"];
          runAction(d, "acad-tryout", undefined, { sport: "soccer" });
        });
      }
      const a = academyOf(s.player);
      expect(a).toBeTruthy();
      expect(a!.kind).toBe("club");
      expect(a!.league).toMatch(/^es-[123]$/);
      const club = a!.club;
      s = step(s, (d) => void (d.player.flags.academyRating = 60));
      for (let y = 0; y < 9 && s.player.career?.track !== "athlete"; y++) {
        s = step(s, (d) => {
          d.yearCounters = {};
          if (academyOf(d.player)) {
            runAction(d, "acad-train");
            runAction(d, "acad-train");
          }
        });
        s = year(s);
      }
      sane(s);
      if (s.player.career?.track === "athlete") {
        signed++;
        expect(s.player.career.company).toBe(club);
        expect(s.player.career.meta.homegrown).toBe(true);
        expect(s.player.age).toBeGreaterThanOrEqual(16);
        expect(s.player.age).toBeLessThanOrEqual(19);
        expect(academyOf(s.player)).toBeNull();
        // the career then plays real league seasons while (maybe) still in school
        for (let y = 0; y < 3; y++) s = year(s);
        sane(s);
      }
    }
    expect(signed).toBeGreaterThanOrEqual(5);
  });

  it("low-rated academy players get released", () => {
    let released = 0;
    for (let i = 0; i < 10; i++) {
      let s = createLife({ seed: 9300 + i, country: "fr" });
      s = step(s, (d) => {
        d.player.age = 12;
        d.player.flags.immortal = true;
        Object.assign(d.player.flags, { academy: "Test Club", academySport: "soccer", academyKind: "youth", academyLeague: "", academyPartner: "", academyRating: 20, academyYears: 0 });
      });
      for (let y = 0; y < 4 && academyOf(s.player); y++) s = year(s);
      if (!academyOf(s.player)) released++;
    }
    expect(released).toBeGreaterThanOrEqual(7);
  });

  it("gridiron prep programs feed the dynasty team 80% of the time", () => {
    const s = createLife({ seed: 5, country: "us" });
    let dyn = 0;
    for (let r = 0; r < 1000; r++) if (academyFor(s, "football", r / 1000).partner === DYNASTY_TEAM) dyn++;
    expect(dyn).toBe(800);
  });

  it("a prep player signs straight into the pro league", () => {
    let s = createLife({ seed: 77, country: "us" });
    s = step(s, (d) => {
      d.player.age = 17;
      Object.assign(d.player.flags, { academy: "Boston Gridiron Prep", academySport: "football", academyKind: "prep", academyLeague: "ngl", academyPartner: DYNASTY_TEAM, academyRating: 70, academyYears: 4 });
      expect(signAcademyContract(d)).toBe(true);
    });
    expect(s.player.career?.track).toBe("athlete");
    expect(s.player.career?.company).toBe(DYNASTY_TEAM);
    expect(s.player.career?.meta.league).toBe("ngl");
  });
});

describe("national team", () => {
  it("tournaments run a full bracket and log results", () => {
    let s = createLife({ seed: 404, country: "br" });
    let won = 0;
    for (let k = 0; k < 40; k++) {
      s = step(s, (d) => {
        const r = runTournament(d, "soccer", "br", 6, 85);
        expect(r.field.length).toBe(16);
        expect(new Set(r.field).size).toBe(16);
        expect(r.groups.every((g) => g.length === 4)).toBe(true);
        expect(r.mine.length).toBeGreaterThanOrEqual(3);
        if (r.reached === "champion") {
          won++;
          expect(r.champion).toBe("br");
          expect(r.mine.length).toBe(6);
        }
        logTournament(d, r, "br");
        const g = runTournament(d, "basketball", "us", 3, 80);
        expect(g.field.length).toBe(8);
        logTournament(d, g, "us");
      });
    }
    expect(won).toBeGreaterThan(0);
    expect(Number(s.player.flags.ntTournaments)).toBe(80);
    sane(s);
  });

  it("a star pro gets called up and plays the 4-yearly tournament", () => {
    let s = createLife({ seed: 1234, country: "de" });
    s = step(s, (d) => {
      d.player.age = 22;
      d.player.flags.immortal = true;
      startTrack(d, "athlete", { title: "Rookie Soccer Player", company: leagueById("de-1")!.teams[0], salary: 1_000_000, meta: { sport: "soccer", rating: 88, seasons: 0, contractYears: 5, injured: 0, titles: 0, statTotal: 0, best: 0, league: "de-1" }, performance: 88 });
    });
    let tourneys = 0;
    for (let y = 0; y < 9 && s.player.career?.track === "athlete"; y++) {
      s = step(s, (d) => {
        if (d.player.career) {
          d.player.career.meta.rating = 88;
          d.player.career.meta.injured = 0;
          d.player.career.meta.contractYears = 3;
        }
      });
      const before = Number(s.player.flags.ntTournaments) || 0;
      s = year(s);
      if ((Number(s.player.flags.ntTournaments) || 0) > before) {
        tourneys++;
        expect(isTournamentYear("soccer", s.year)).toBe(true);
      }
    }
    expect(Number(s.player.flags.ntCaps)).toBeGreaterThan(10);
    expect(tourneys).toBeGreaterThanOrEqual(1);
    expect(String(s.player.flags.ntLast)).toMatch(/Global Cup/);
    sane(s);
  });
});

describe("dynasty pressure & club life", () => {
  it("falling short at the dynasty team costs happiness and benches a struggling player", () => {
    let benched = 0;
    let cut = 0;
    for (let i = 0; i < 20; i++) {
      let s = createLife({ seed: 600 + i, country: "us" });
      s = step(s, (d) => {
        d.player.age = 25;
        d.player.stats.happiness = 80;
        startTrack(d, "athlete", { title: "Rookie Football Player", company: DYNASTY_TEAM, salary: 2_000_000, meta: { sport: "football", rating: 60, seasons: 0, contractYears: 3, injured: 0, titles: 0, statTotal: 0, best: 0, league: "ngl", pos: 3, tableLeague: "ngl" }, performance: 60 });
        const c = d.player.career!;
        const h = d.player.stats.happiness;
        clubAftermath(d, c, 60, false);
        expect(d.player.stats.happiness).toBeLessThan(h);
        expect(Number(c.meta.expect)).toBeGreaterThan(40);
        expect(Number(d.player.flags.pressureFails)).toBe(1);
        if (Number(c.meta.benched) > 0) benched++;
        // second failed season while benched: may get cut to a weaker club
        clubAftermath(d, c, 58, false);
        if (c.company !== DYNASTY_TEAM) cut++;
      });
    }
    expect(benched).toBeGreaterThan(5);
    expect(cut).toBeGreaterThan(0);
  });

  it("winning keeps the legacy streak, and long service brings the armband", () => {
    let s = createLife({ seed: 88, country: "us" });
    s = step(s, (d) => {
      d.player.age = 26;
      startTrack(d, "athlete", { title: "Star", company: DYNASTY_TEAM, salary: 2_000_000, meta: { sport: "football", rating: 90, seasons: 0, contractYears: 3, injured: 0, titles: 0, statTotal: 0, best: 0, league: "ngl", pos: 1, tableLeague: "ngl" }, performance: 90 });
      const c = d.player.career!;
      for (let k = 0; k < 10; k++) clubAftermath(d, c, 90, true);
      expect(Number(d.player.flags.legacyStreak)).toBe(10);
      expect(c.meta.captain).toBe(true);
      expect(Number(c.meta.clubTenure)).toBe(10);
      clubAftermath(d, c, 90, false);
      expect(Number(d.player.flags.legacyStreak)).toBe(0);
    });
    // testimonial at retirement after 10+ seasons
    s = step(s, (d) => runAction(d, "ath-retire"));
    expect(s.queue.some((q) => q.eventId === "club-testimonial")).toBe(true);
    expect(s.player.flags.exSport).toBe("football");
  });
});

describe("after retirement", () => {
  it("a coach career runs many seasons without crashing", () => {
    for (let i = 0; i < 6; i++) {
      let s = createLife({ seed: 3300 + i, country: i % 2 ? "it" : "us" });
      const sport = (["soccer", "football", "basketball"] as const)[i % 3];
      s = step(s, (d) => {
        d.player.age = 36;
        d.player.flags.immortal = true;
        d.player.flags.retiredAthlete = true;
        d.player.flags.exSport = sport;
        d.player.flags.exRating = 80;
        d.player.stats.smarts = 70;
      });
      for (let k = 0; k < 10 && s.player.career?.track !== "coach"; k++) {
        s = step(s, (d) => {
          d.yearCounters = {};
          runAction(d, "coach-start", undefined, { sport });
        });
      }
      expect(s.player.career?.track).toBe("coach");
      let seasons = 0;
      for (let y = 0; y < 30 && s.player.alive; y++) {
        if (s.player.career?.track !== "coach") {
          s = step(s, (d) => {
            d.yearCounters = {};
            runAction(d, "coach-start", undefined, { sport });
          });
        }
        s = step(s, (d) => {
          d.yearCounters = {};
          if (d.player.career?.track === "coach") runAction(d, "coach-tactics");
        });
        const was = s.player.career?.track === "coach";
        s = year(s);
        if (was) seasons++;
        if (s.player.career?.track === "coach") {
          expect(leagueById(s.player.career.meta.league)?.sport).toBe(sport);
          expect(typeof s.player.career.meta.table).toBe("string");
        }
      }
      expect(seasons).toBeGreaterThan(15);
      expect(Number(s.player.flags.coachSeasons)).toBeGreaterThan(15);
      sane(s);
    }
  });

  it("coachSeason works headless and a pundit gig can start", () => {
    let s = createLife({ seed: 2, country: "es" });
    s = step(s, (d) => {
      d.player.age = 40;
      d.player.flags.retiredAthlete = true;
      d.player.fame.fame = 60;
      startTrack(d, "coach", { title: "Rookie Manager", company: leagueById("es-3")!.teams[0], salary: 100000, meta: { sport: "soccer", league: "es-3", skill: 60, seasons: 0, titles: 0 } });
      for (let k = 0; k < 5 && d.player.career?.track === "coach"; k++) coachSeason(d);
    });
    sane(s);
    s = step(s, (d) => {
      d.player.career = null;
      const track = () => (d.player.career as { track?: string } | null)?.track;
      for (let k = 0; k < 8 && track() !== "pundit"; k++) {
        d.yearCounters = {};
        runAction(d, "pundit-start");
      }
    });
    expect(s.player.career?.track).toBe("pundit");
    for (let y = 0; y < 5; y++) s = year(s);
    sane(s);
  });
});
