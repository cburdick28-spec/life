import { describe, expect, it } from "vitest";
import { ageUp, createLife, step } from "@/engine/game";
import { autoResolve, currentEvent, eventText, resolveChoice, visibleChoices } from "@/engine/events";
import { fillText } from "@/engine/core";
import { ACHIEVEMENTS, EVENTS } from "@/engine/registry";
import type { GameState } from "@/engine/types";
import { startTrack } from "@/systems/career";
import { CLUTCH_EVENT, playClutch } from "@/systems/clutch";
import { retireAthlete } from "@/systems/fame";
import { coachSeason } from "@/systems/coaching";
import { LEAGUES, leagueById, unpackTable } from "@/systems/leagues";
import { leagueSeason } from "@/systems/proLeague";
import { ECHO_EVENT, PRESS_EVENT, SOUR_EVENT, decider, derbyOn, homeLeagueOf, rivalInfo, rivalOf, settleDerby, verdictOf } from "@/systems/rivalry";

const TEMPLATE = /\{\w+\}|undefined|NaN/;
const addFame = (s: GameState, d: number) => void (s.player.fame.fame = Math.max(0, Math.min(100, s.player.fame.fame + d)));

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
const SPORT_OF = (id: string) => (leagueById(id)!.sport === "soccer" ? "soccer" : leagueById(id)!.sport === "football" ? "football" : "basketball") as "soccer" | "football" | "basketball";

/** Every line a popup would show. */
function shownLines(s: GameState): string[] {
  const cur = currentEvent(s);
  if (!cur) return [];
  return [eventText(cur.def, cur.ctx), fillText(cur.def.title ?? "", cur.ctx), ...visibleChoices(cur.def, cur.ctx).map((c) => fillText(c.choice.label, cur.ctx))];
}

describe("rivalOf", () => {
  it("every club has a rival that isn't itself, in its own league, symmetric and deterministic", () => {
    for (const lg of LEAGUES) {
      for (const t of lg.teams) {
        const r = rivalOf(t, lg);
        expect(r).toBeTruthy();
        expect(r).not.toBe(t);
        expect(lg.teams).toContain(r);
        expect(rivalOf(t, lg)).toBe(r);
        expect(rivalOf(t)).toBe(r); // no hint: home league
        expect(rivalOf(r!, lg)).toBe(t); // all leagues have an even club count → perfect pairs
      }
    }
  });

  it("same-city clubs are each other's derby, and a club outside the hinted league uses its home league", () => {
    expect(rivalOf("Los Angeles Palms")).toBe("Los Angeles Hollywood Stars");
    const es1 = leagueById("es-1")!;
    const es2 = leagueById("es-2")!;
    const t = es2.teams[3];
    expect(rivalOf(t, es1)).toBe(rivalOf(t, es2));
    expect(homeLeagueOf(rivalOf(t, es1)!)?.id).toBe("es-2");
    expect(rivalOf("Nowhere Nobodies")).toBeNull();
  });

  it("verdicts: aggregate in soccer, series then the rematch in US leagues; deciders match the clutch result", () => {
    expect(verdictOf("soccer", [{ us: 2, them: 0, home: true }, { us: 0, them: 1, home: false }])).toBe("W");
    expect(verdictOf("soccer", [{ us: 1, them: 1, home: true }, { us: 0, them: 0, home: false }])).toBe("D");
    expect(verdictOf("football", [{ us: 30, them: 10, home: true }, { us: 20, them: 21, home: false }])).toBe("L");
    for (let seed = 1; seed < 400; seed += 7) {
      for (const sport of ["soccer", "football", "basketball"]) {
        for (const g1 of [[0, 3], [2, 2], [4, 1]]) {
          const v = { sport, seed, g1us: g1[0], g1them: g1[1] };
          const first = { us: g1[0], them: g1[1], home: true };
          for (const made of [true, false]) {
            const g2 = decider(v, made);
            expect(g2.us).toBeGreaterThanOrEqual(0);
            if (sport === "soccer" || g1[0] !== g1[1]) expect(verdictOf(sport as never, [first, g2])).toBe(made ? "W" : "L");
          }
        }
      }
    }
  });
});

describe("derby seasons", () => {
  it("the derby clutch is always queued when eligible (healthy, rival in the division, no flip moment)", () => {
    let derbies = 0;
    let flips = 0;
    const ids = ["es-1", "uk-2", "de-3", "it-1", "fr-2", "ngl", "pha", "hdl"];
    for (let i = 0; i < 160; i++) {
      const id = ids[i % ids.length];
      const lg = leagueById(id)!;
      const team = lg.teams[i % lg.teams.length];
      let s = athlete(900 + i, SPORT_OF(id), id, team, 55 + (i % 40));
      s = step(s, (d) => {
        const c = d.player.career!;
        leagueSeason(d, c, Number(c.meta.rating), false, addFame);
      });
      const c = s.player.career!;
      const table = unpackTable(c.meta.table);
      const rival = derbyOn(team, lg, table);
      const clutches = s.queue.filter((q) => q.eventId === CLUTCH_EVENT);
      expect(clutches.length).toBeLessThanOrEqual(1);
      if (!rival) continue;
      expect(clutches.length).toBe(1);
      if (clutches[0].vars.kind === "derby") {
        derbies++;
        expect(clutches[0].vars.opp).toBe(rival);
        // the press popup (if any) comes before the moment
        const press = s.queue.findIndex((q) => q.eventId === PRESS_EVENT);
        if (press >= 0) expect(press).toBeLessThan(s.queue.findIndex((q) => q.eventId === CLUTCH_EVENT));
        // first game already in the book
        expect((Number(c.meta.h2hW) || 0) + (Number(c.meta.h2hD) || 0) + (Number(c.meta.h2hL) || 0)).toBe(1);
      } else {
        flips++;
        expect(clutches[0].vars.stake).toBe("flip");
        expect((Number(c.meta.h2hW) || 0) + (Number(c.meta.h2hD) || 0) + (Number(c.meta.h2hL) || 0)).toBe(2);
      }
    }
    expect(derbies).toBeGreaterThan(80);
    expect(flips).toBeGreaterThan(0);
  });

  it("injured athletes don't get the popup; the derby is auto-simulated", () => {
    let s = athlete(77, "soccer", "es-1", leagueById("es-1")!.teams[2]);
    s = step(s, (d) => void leagueSeason(d, d.player.career!, 75, true, addFame));
    expect(s.queue.some((q) => q.eventId === CLUTCH_EVENT && q.vars.kind === "derby")).toBe(false);
    expect(s.queue.some((q) => q.eventId === PRESS_EVENT)).toBe(false);
    expect(Number(s.player.flags.derbyDays)).toBe(1);
  });

  it("resolving the derby updates H2H, counters and the info line; trash talk marks the moment and schedules an echo", () => {
    let s = athlete(31, "soccer", "uk-1", leagueById("uk-1")!.teams[5], 80);
    for (let k = 0; k < 40 && !(s.queue.some((q) => q.eventId === PRESS_EVENT) && s.queue.some((q) => q.vars.kind === "derby")); k++) {
      s = step(athlete(31 + k * 13, "soccer", "uk-1", leagueById("uk-1")!.teams[5], 80), (d) => void leagueSeason(d, d.player.career!, 80, false, addFame));
    }
    expect(s.queue[0].eventId).toBe(PRESS_EVENT);
    for (const l of shownLines(s)) expect(l).not.toMatch(TEMPLATE);
    s = step(s, (d) => resolveChoice(d, 1)); // trash talk
    expect(s.queue[0].eventId).toBe(CLUTCH_EVENT);
    expect(s.queue[0].vars.trash).toBe(1);
    expect(s.player.flags.derbyGrudge).toBe(s.queue[0].vars.opp);
    expect(s.scheduled.some((x) => x.eventId === ECHO_EVENT)).toBe(true);
    for (const l of shownLines(s)) expect(l).not.toMatch(TEMPLATE);
    const before = Number(s.player.flags.derbyDays) || 0;
    s = step(s, (d) => resolveChoice(d, 1));
    expect(Number(s.player.flags.derbyDays)).toBe(before + 1);
    const c = s.player.career!;
    expect((Number(c.meta.h2hW) || 0) + (Number(c.meta.h2hD) || 0) + (Number(c.meta.h2hL) || 0)).toBe(2);
    const info = rivalInfo(s);
    expect(info[0]).toMatch(/^⚔️ Rival: .+ · H2H \d+-\d+-\d+/);
    for (const yr of s.log) for (const e of yr.entries) expect(e.text).not.toMatch(TEMPLATE);
  });

  it("no derby rewards after retiring or leaving the club; retiring clears derby popups", () => {
    let s = athlete(5, "football", "ngl", "Chicago Gale", 80);
    for (let k = 0; k < 30 && !s.queue.some((q) => q.vars.kind === "derby"); k++) s = step(athlete(5 + k * 31, "football", "ngl", "Chicago Gale", 80), (d) => void leagueSeason(d, d.player.career!, 80, false, addFame));
    expect(s.queue.some((q) => q.vars.kind === "derby")).toBe(true);
    // left the club before the moment
    const moved = step(s, (d) => {
      d.player.career!.company = "Miami Riptide";
      d.queue = d.queue.filter((q) => q.eventId === CLUTCH_EVENT);
      const days = Number(d.player.flags.derbyDays) || 0;
      resolveChoice(d, 1);
      expect(Number(d.player.flags.derbyDays) || 0).toBe(days);
    });
    expect(moved.player.flags.derbyHeroStreak ?? 0).toBe(0);
    // retiring clears everything derby-related
    const r = step(s, (d) => {
      d.queue.push({ uid: "sour", eventId: SOUR_EVENT, vars: { team: "Chicago Gale", rival: "x", run: 3 } });
      retireAthlete(d);
    });
    expect(r.queue.some((q) => q.eventId === CLUTCH_EVENT || q.eventId === PRESS_EVENT || q.eventId === SOUR_EVENT)).toBe(false);
  });

  it("three straight derby losses sour the fans and can bring a transfer request", () => {
    let seen = 0;
    for (let i = 0; i < 20; i++) {
      let s = athlete(400 + i, "soccer", "fr-1", leagueById("fr-1")!.teams[1], 70);
      s = step(s, (d) => {
        const c = d.player.career!;
        for (let k = 0; k < 3; k++) settleDerby(d, c, "L", { rival: rivalOf(c.company)!, clutch: true, trash: false, titled: false, coach: false });
      });
      expect(Number(s.player.career!.meta.derbyLossRun)).toBe(3);
      if (s.queue[0]?.eventId === SOUR_EVENT) {
        seen++;
        for (const l of shownLines(s)) expect(l).not.toMatch(TEMPLATE);
        const old = s.player.career!.company;
        s = step(s, (d) => resolveChoice(d, 0));
        expect(s.player.career!.company).not.toBe(old);
        expect(s.player.career!.company).not.toBe(rivalOf(old));
      }
    }
    expect(seen).toBeGreaterThan(5);
  });

  it("coaches play derbies too (auto-simulated, H2H on the coach career)", () => {
    let s = createLife({ seed: 88, country: "es" });
    s = step(s, (d) => {
      d.player.age = 40;
      startTrack(d, "coach", { title: "Manager", company: leagueById("es-2")!.teams[4], salary: 100_000, meta: { sport: "soccer", league: "es-2", skill: 60, seasons: 0, titles: 0, clubSeasons: 0 }, performance: 50 });
    });
    for (let y = 0; y < 6 && s.player.career?.track === "coach"; y++) s = step(s, (d) => coachSeason(d));
    expect(Number(s.player.flags.derbyWins || 0) + Number(s.player.flags.derbyDraws || 0) + Number(s.player.flags.derbyLosses || 0)).toBeGreaterThan(0);
    expect(s.queue.some((q) => q.eventId === CLUTCH_EVENT || q.eventId === PRESS_EVENT)).toBe(false);
  });
});

describe("rivalry over whole careers", () => {
  it("Derby Legend, Bragging Rights and Derby Day Dread are all reachable", () => {
    const got = new Set<string>();
    const ach = ACHIEVEMENTS.filter((a) => a.id.startsWith("derby-"));
    expect(ach.map((a) => a.id).sort()).toEqual(["derby-bragging", "derby-dread", "derby-legend"]);
    const ids = ["es-1", "uk-1", "ngl", "pha", "de-2"];
    for (let i = 0; i < 120 && got.size < ach.length; i++) {
      const id = ids[i % ids.length];
      const lg = leagueById(id)!;
      const rating = i % 2 ? 92 : 42;
      let s = athlete(7000 + i, SPORT_OF(id), id, lg.teams[(i * 5) % lg.teams.length], rating);
      for (let y = 0; y < 16; y++) {
        s = step(s, (d) => {
          d.year++;
          const c = d.player.career!;
          leagueSeason(d, c, rating, false, addFame);
          autoResolve(d);
          d.notices = [];
        });
        if (s.player.career?.track !== "athlete") break;
      }
      for (const a of ach) if (a.check(s)) got.add(a.id);
    }
    expect([...got].sort()).toEqual(["derby-bragging", "derby-dread", "derby-legend"]);
  });

  it("300 athlete careers never crash and never show unfilled templates", () => {
    const cases = [["soccer", "es-1"], ["soccer", "uk-3"], ["soccer", "it-2"], ["football", "ngl"], ["basketball", "pha"], ["basketball", "hdl"]] as const;
    let derbyPopups = 0;
    let presses = 0;
    for (let i = 0; i < 300; i++) {
      const [sport, id] = cases[i % cases.length];
      let s = athlete(20_000 + i, sport, id, undefined, 50 + (i % 45));
      s = step(s, (d) => void (d.player.career!.company = leagueById(id)!.teams[i % leagueById(id)!.teams.length]));
      for (let y = 0; y < 12 && s.player.alive && s.player.career?.track === "athlete"; y++) {
        s = step(s, (d) => {
          d.notices = [];
          ageUp(d);
          let guard = 0;
          while (d.queue.length && guard++ < 20) {
            const id0 = d.queue[0].eventId;
            if ([CLUTCH_EVENT, PRESS_EVENT, SOUR_EVENT, ECHO_EVENT].includes(id0)) for (const l of shownLines(d)) expect(l).not.toMatch(TEMPLATE);
            if (id0 === CLUTCH_EVENT && d.queue[0].vars.kind === "derby") {
              derbyPopups++;
              if (y % 2 === 0) {
                playClutch(d, [y % 3, 1, 0.7]);
                continue;
              }
            }
            if (id0 === PRESS_EVENT) {
              presses++;
              resolveChoice(d, (i + y) % 3);
              continue;
            }
            autoResolve(d);
            break;
          }
        });
      }
      for (const yr of s.log) for (const e of yr.entries) expect(e.text).not.toMatch(TEMPLATE);
    }
    expect(derbyPopups).toBeGreaterThan(300);
    expect(presses).toBeGreaterThan(100);
  });

  it("all rivalry events render without templates", () => {
    const s = athlete(3, "soccer", "es-1");
    for (const id of [PRESS_EVENT, SOUR_EVENT, ECHO_EVENT]) expect(EVENTS[id]).toBeTruthy();
    const e = step(s, (d) => {
      d.player.flags.derbyGrudgeWon = 1;
      d.queue.push({ uid: "e1", eventId: ECHO_EVENT, vars: { rival: "Sevilla Lobos", grudgeYear: 2020 } });
    });
    for (const l of shownLines(e)) expect(l).not.toMatch(TEMPLATE);
    const after = step(e, (d) => resolveChoice(d, 2));
    for (const yr of after.log) for (const en of yr.entries) expect(en.text).not.toMatch(TEMPLATE);
  });
});
