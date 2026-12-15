// Crime, justice, prison, underworld and the two minigames: pure-logic and integration tests.
import { describe, expect, it } from "vitest";
import { ageUp, createLife } from "@/engine/game";
import { autoResolve, resolveChoice } from "@/engine/events";
import { actionState, runAction } from "@/engine/actions";
import { ACTIONS, EVENTS } from "@/engine/registry";
import { counter, createPerson, hooks } from "@/engine/core";
import { int } from "@/engine/rng";
import type { GameState } from "@/engine/types";
import {
  LIFE,
  escapeFailed,
  escapeSucceeded,
  releaseFromPrison,
  sendToPrison,
} from "@/engine/systems/prison";
import {
  adjustSentence,
  arrest,
  buildCase,
  convict,
  crimeOdds,
  crimeSeverity,
  expungeInfo,
  hasFelony,
  payFine,
  recapture,
  trialOdds,
} from "@/engine/systems/crime";
import { FAMILIES, enterWitsec, joinFamily, mobRank, promote, promotionReq } from "@/engine/systems/mafia";
import { E, N, S, W, escapeMove, generateMaze, guardStep, guardTurn, solveEscape, startEscape, type Maze } from "@/engine/systems/maze";
import { bfsGrid, burglaryStep, generateBurglary, tileAt, walkable } from "@/engine/systems/burglaryMap";

function adult(seed = 7, age = 25): GameState {
  const s = createLife({ seed });
  s.player.age = age;
  s.queue = [];
  s.notices = [];
  return s;
}

function logText(s: GameState) {
  return s.log.flatMap((y) => y.entries.map((e) => e.text));
}

function assertCleanLog(s: GameState) {
  for (const t of logText(s)) {
    expect(t).not.toMatch(/undefined|NaN/);
    expect(t).not.toMatch(/\{\w+\}/);
  }
  for (const n of s.notices) {
    expect(n.text).not.toMatch(/undefined|NaN/);
    expect(n.text).not.toMatch(/\{\w+\}/);
  }
  expect(Number.isFinite(s.player.money)).toBe(true);
  expect(Number.isFinite(s.player.wanted)).toBe(true);
}

/** pick the trial choice by label prefix */
function choose(s: GameState, prefix: string) {
  const ev = s.queue[0];
  expect(ev?.eventId).toBeDefined();
  const def = EVENTS[ev.eventId];
  const i = def.choices!.findIndex((c) => c.label.startsWith(prefix));
  expect(i, `choice ${prefix}`).toBeGreaterThanOrEqual(0);
  resolveChoice(s, i);
}

describe("crime odds", () => {
  it("rewards athleticism and smarts, punishes repetition, heat and bad karma", () => {
    const s = adult();
    const p = s.player;
    p.hidden.athleticism = 50;
    p.stats.smarts = 50;
    p.hidden.craziness = 50;
    p.hidden.karma = 50;
    p.wanted = 0;
    delete p.talent;
    const base = crimeOdds(s, "pickpocket").success;
    expect(base).toBeCloseTo(0.7, 5);
    p.hidden.athleticism = 100;
    p.stats.smarts = 100;
    expect(crimeOdds(s, "pickpocket").success).toBeGreaterThan(base);
    p.hidden.athleticism = 50;
    p.stats.smarts = 50;
    p.flags["crimeHeat:pickpocket"] = 3;
    expect(crimeOdds(s, "pickpocket").success).toBeCloseTo(base - 0.24, 5);
    delete p.flags["crimeHeat:pickpocket"];
    p.wanted = 100;
    expect(crimeOdds(s, "pickpocket").success).toBeCloseTo(base - 0.15, 5);
    p.wanted = 0;
    p.hidden.karma = 0;
    const low = crimeOdds(s, "pickpocket").success;
    p.hidden.karma = 100;
    const high = crimeOdds(s, "pickpocket").success;
    expect(high - low).toBeCloseTo(0.16, 5); // subtle: +/-8%
    const o = crimeOdds(s, "train");
    expect(o.arrest).toBeCloseTo((1 - o.success) * o.arrestIfFail, 10);
  });

  it("always stays within sane bounds", () => {
    const s = adult();
    for (let i = 0; i < 200; i++) {
      const p = s.player;
      p.hidden.athleticism = int(s, 0, 100);
      p.stats.smarts = int(s, 0, 100);
      p.hidden.craziness = int(s, 0, 100);
      p.hidden.karma = int(s, 0, 100);
      p.wanted = int(s, 0, 100);
      for (const id of ["pickpocket", "shoplift", "gta", "train", "arson", "extortion"]) {
        const o = crimeOdds(s, id);
        expect(o.success).toBeGreaterThanOrEqual(0.03);
        expect(o.success).toBeLessThanOrEqual(0.95);
        expect(o.arrest).toBeGreaterThanOrEqual(0);
        expect(o.arrest).toBeLessThanOrEqual(1);
      }
    }
  });

  it("classifies severity, including labels from other packs", () => {
    expect(crimeSeverity("shoplift")).toBe("petty");
    expect(crimeSeverity("burglary")).toBe("felony");
    expect(crimeSeverity("murder")).toBe("violent");
    expect(crimeSeverity("assault")).toBe("violent");
    expect(crimeSeverity("tax evasion")).toBe("felony");
    expect(crimeSeverity("jaywalking")).toBe("petty");
  });

  it("trial odds improve with better lawyers; sentences adjust by defense", () => {
    const o = trialOdds(0.6, 50, 50);
    expect(o.top).toBeGreaterThan(o.budget);
    expect(o.budget).toBeGreaterThan(o.pd);
    expect(adjustSentence(10, "plea")).toBe(5);
    expect(adjustSentence(10, "top")).toBe(7);
    expect(adjustSentence(10, "self")).toBe(12);
    expect(adjustSentence(0, "pd")).toBe(0);
    expect(adjustSentence(LIFE, "pd")).toBe(LIFE);
    expect(adjustSentence(LIFE, "plea")).toBe(25);
  });
});

describe("arrest → trial → prison → release", () => {
  it("runs the full pipeline and counts prison years", () => {
    const s = adult(11, 30);
    const p = s.player;
    p.career = { jobId: "x", title: "Accountant", company: "Numbers Inc", salary: 50000, level: 1, performance: 50, yearsInRole: 1, yearsTotal: 1, partTime: false, meta: {} };
    arrest(s, "gta");
    expect(s.queue[0].eventId).toBe("crime-trial");
    s.queue[0].vars.sent = 4;
    choose(s, "Plead guilty");
    expect(p.prison).toBeTruthy();
    expect(p.prison!.yearsLeft).toBe(2);
    expect(p.career).toBeNull();
    expect(p.criminalRecord.at(-1)?.crime).toBe("grand theft auto");
    expect(logText(s).some((t) => t.includes("lost my job"))).toBe(true);
    let guard = 0;
    while (p.prison && guard++ < 5) {
      s.queue = [];
      ageUp(s);
    }
    expect(p.prison).toBeNull();
    expect(counter(s, "prisonYears")).toBeGreaterThanOrEqual(1);
    expect(logText(s).some((t) => /released|parole/.test(t))).toBe(true);
    assertCleanLog(s);
  });

  it("an acquittal leaves no record", () => {
    const s = adult(12);
    arrest(s, "shoplift");
    s.queue[0].vars.oPD = 100;
    choose(s, "Public defender");
    expect(s.player.prison).toBeNull();
    expect(s.player.criminalRecord.length).toBe(0);
  });

  it("probation convictions fine the player and can push adults into debt", () => {
    const s = adult(13);
    s.player.money = 100;
    const vars = buildCase(s, "shoplift");
    vars.sent = 0;
    vars.fine = 900;
    convict(s, vars, "pd");
    expect(s.player.prison).toBeNull();
    expect(s.player.money).toBe(-800);
    expect(s.player.criminalRecord.length).toBe(1);
    assertCleanLog(s);
  });

  it("kids: parents pay fines, or it's waived; never negative", () => {
    const s = adult(14, 15);
    for (const x of Object.values(s.people)) x.money = 0;
    const mom = createPerson(s, { role: "mother", age: 45, money: 5000 });
    s.player.money = 0;
    payFine(s, 1000);
    expect(mom.money).toBe(4000);
    expect(s.player.money).toBe(0);
    mom.money = 0;
    payFine(s, 1000);
    expect(s.player.money).toBe(0);
    assertCleanLog(s);
  });

  it("young kids caught for petty crimes are driven home, no trial", () => {
    const s = adult(15, 11);
    arrest(s, "shoplift");
    expect(s.queue.length).toBe(0);
    expect(s.player.prison).toBeNull();
    expect(logText(s).some((t) => t.includes("drove me home"))).toBe(true);
  });

  it("teens go to juvie with lighter sentences, then transfer at 18", () => {
    const s = adult(16, 16);
    const vars = buildCase(s, "arson");
    expect(Number(vars.juv)).toBe(1);
    expect(Number(vars.sent)).toBeLessThanOrEqual(4);
    s.player.education.stage = "high";
    sendToPrison(s, 3, "arson");
    expect(s.player.flags.juvie).toBe(true);
    expect(s.player.prison!.security).toBe("minimum");
    expect(s.player.education.stage).toBe("none");
    s.queue = [];
    ageUp(s); // 17
    s.queue = [];
    ageUp(s); // 18
    if (s.player.prison) expect(s.player.flags.juvie).toBeFalsy();
    releaseFromPrison(s, "served");
    expect(s.player.prison).toBeNull();
    assertCleanLog(s);
  });

  it("a life sentence never runs out, and the player can die inside", () => {
    const s = adult(17, 40);
    sendToPrison(s, LIFE, "murder");
    expect(s.player.prison!.totalSentence).toBe(LIFE);
    s.player.flags.prisonBehavior = 0; // no parole
    for (let i = 0; i < 10; i++) {
      s.queue = [];
      if (!s.player.alive) break;
      ageUp(s);
    }
    if (s.player.alive) expect(s.player.prison).toBeTruthy();
    hooks.kill(s, "old age");
    expect(s.player.alive).toBe(false);
    expect(s.player.prison).toBeTruthy();
    assertCleanLog(s);
  });

  it("stacks new time on an existing sentence", () => {
    const s = adult(18);
    sendToPrison(s, 3, "theft");
    sendToPrison(s, 2, "assault");
    expect(s.player.prison!.yearsLeft).toBe(5);
    expect(s.player.criminalRecord.length).toBe(2);
    sendToPrison(s, LIFE, "murder");
    expect(s.player.prison!.yearsLeft).toBe(LIFE);
  });
});

describe("escapes and fugitives", () => {
  it("success makes a fugitive; failure adds years and raises security", () => {
    const s = adult(21, 30);
    sendToPrison(s, 4, "burglary");
    expect(s.player.prison!.security).toBe("minimum");
    const f = escapeFailed(s);
    expect(f.add).toBeGreaterThanOrEqual(1);
    expect(f.moved).toBe(true);
    expect(s.player.prison!.security).toBe("medium");
    expect(s.player.prison!.yearsLeft).toBe(4 + f.add);
    escapeSucceeded(s);
    expect(s.player.prison).toBeNull();
    expect(s.player.flags.fugitive).toBe(true);
    expect(counter(s, "escapes")).toBe(1);
    // a fugitive eventually gets caught
    let caught = false;
    for (let i = 0; i < 40 && !caught; i++) {
      s.queue = [];
      ageUp(s);
      caught = s.queue.some((q) => q.eventId === "crime-fugitive-caught");
    }
    expect(caught).toBe(true);
    s.queue = [];
    recapture(s, 1);
    expect(s.player.prison).toBeTruthy();
    expect(s.player.flags.fugitive).toBeFalsy();
  });

  it("the escape action respects one attempt per year", () => {
    const s = adult(22, 30);
    sendToPrison(s, 5, "burglary");
    runAction(s, "prison-escape", undefined, { played: 1, won: 0 });
    expect(actionState(s, "prison-escape").ok).toBe(false);
  });
});

describe("expungement", () => {
  it("clears petty and felony records after clean years, never violent ones", () => {
    const s = adult(31, 40);
    s.player.criminalRecord = [
      { crime: "shoplift", age: 20, sentence: 0 },
      { crime: "burglary", age: 22, sentence: 2 },
      { crime: "assault", age: 23, sentence: 1 },
    ];
    s.player.money = 1_000_000;
    const info = expungeInfo(s);
    expect(info.cleanYears).toBe(16);
    expect(info.eligible).toEqual([0, 1]);
    expect(hasFelony(s.player)).toBe(true);
    s.player.age = 26;
    expect(expungeInfo(s).eligible.length).toBe(0);
  });
});

describe("underworld", () => {
  it("climbs the ranks to boss and sets crimeBoss", () => {
    const s = adult(41, 30);
    joinFamily(s, FAMILIES[0]);
    expect(mobRank(s.player)).toBe(0);
    expect(promotionReq(s.player).ok).toBe(false);
    s.player.flags.mobLoyalty = 100;
    s.player.flags.mobContract = true;
    expect(promotionReq(s.player).ok).toBe(true);
    for (let i = 0; i < 4; i++) promote(s);
    expect(mobRank(s.player)).toBe(4);
    expect(s.player.flags.crimeBoss).toBe(true);
  });

  it("recruits a seasoned criminal with a deterministic invite", () => {
    const s = adult(42, 25);
    s.player.flags.crimeSuccess = 5;
    s.player.flags.notoriety = 30;
    ageUp(s);
    expect(s.queue.some((q) => q.eventId === "mob-recruit") || !!s.player.flags.mobInviteAge).toBe(true);
  });

  it("witness protection gives a new name and city", () => {
    const s = adult(43, 30);
    joinFamily(s, FAMILIES[2]);
    const before = `${s.player.first} ${s.player.last}|${s.player.city}`;
    enterWitsec(s);
    expect(`${s.player.first} ${s.player.last}|${s.player.city}`).not.toBe(before);
    expect(s.player.flags.mob).toBeUndefined();
    expect(s.player.flags.witsec).toBe(true);
    assertCleanLog(s);
  });
});

// ---------------- maze ----------------

function openMaze(w: number, h: number): Maze {
  const walls = new Array(w * h).fill(0);
  for (let c = 0; c < w; c++) {
    walls[c] |= N;
    walls[(h - 1) * w + c] |= S;
  }
  for (let r = 0; r < h; r++) {
    walls[r * w] |= W;
    walls[r * w + w - 1] |= E;
  }
  return { w, h, walls, exit: { r: 0, c: 0 }, exitSide: N, start: { r: 0, c: 0 }, guard: { r: 0, c: 0 } };
}

describe("escape maze", () => {
  it("guard closes the bigger gap first and is blocked by walls", () => {
    const m = openMaze(5, 5);
    expect(guardStep(m, { r: 0, c: 0 }, { r: 1, c: 4 })).toEqual({ r: 0, c: 1 }); // horizontal gap bigger
    expect(guardStep(m, { r: 0, c: 0 }, { r: 4, c: 1 })).toEqual({ r: 1, c: 0 }); // vertical gap bigger
    expect(guardStep(m, { r: 2, c: 2 }, { r: 2, c: 2 })).toEqual({ r: 2, c: 2 });
    // wall to the east: falls back to vertical
    m.walls[0] |= E;
    m.walls[1] |= W;
    expect(guardStep(m, { r: 0, c: 0 }, { r: 1, c: 4 })).toEqual({ r: 1, c: 0 });
    // boxed in: stays put (that's how you trap it)
    m.walls[0] |= S;
    m.walls[5] |= N;
    expect(guardStep(m, { r: 0, c: 0 }, { r: 3, c: 3 })).toEqual({ r: 0, c: 0 });
  });

  it("guard takes two steps and catches the player", () => {
    const m = openMaze(5, 5);
    const t = guardTurn(m, { r: 0, c: 0 }, { r: 0, c: 2 });
    expect(t.caught).toBe(true);
    const t2 = guardTurn(m, { r: 0, c: 0 }, { r: 0, c: 4 });
    expect(t2.caught).toBe(false);
    expect(t2.guard).toEqual({ r: 0, c: 2 });
    expect(t2.moved).toBe(2);
  });

  it("every generated maze is solvable, and replaying the solution wins", () => {
    for (const size of [5, 6, 7]) {
      for (let seed = 1; seed <= 60; seed++) {
        const m = generateMaze(seed * 977 + size, size);
        expect(m.w).toBe(size);
        const sol = solveEscape(m);
        expect(sol, `seed ${seed} size ${size}`).not.toBeNull();
        let st = startEscape(m);
        for (const mv of sol!) st = escapeMove(st, mv);
        expect(st.status).toBe("won");
      }
    }
  });

  it("is deterministic per seed and never starts on the guard or exit", () => {
    const a = generateMaze(1234, 6);
    const b = generateMaze(1234, 6);
    expect(a).toEqual(b);
    expect(a.start).not.toEqual(a.guard);
    expect(a.start).not.toEqual(a.exit);
  });
});

// ---------------- burglary ----------------

describe("burglary minigame", () => {
  it("every generated house has reachable loot and no overlaps", () => {
    for (const tier of [1, 2, 3] as const) {
      for (let seed = 1; seed <= 40; seed++) {
        const st = generateBurglary(seed * 31 + tier, tier, { dog: seed % 2 === 0, ownerHome: seed % 3 === 0 });
        const lv = st.level;
        const dist = bfsGrid(lv, lv.door);
        const spots = [...lv.loot.map((l) => l.pos), ...lv.cameras.map((c) => c.pos), ...(st.dog ? [st.dog] : []), ...(st.owner ? [st.owner.pos] : [])];
        const keys = spots.map((p) => p.r * lv.w + p.c);
        expect(new Set(keys).size).toBe(keys.length);
        for (const l of lv.loot) {
          expect(walkable(lv, l.pos)).toBe(true);
          expect(dist[l.pos.r * lv.w + l.pos.c]).toBeGreaterThan(0);
        }
        expect(tileAt(lv, lv.door)).toBe("D");
        expect(lv.loot.length).toBeGreaterThan(0);
      }
    }
  });

  it("walls block, loot is collected, and the door ends the run", () => {
    const st0 = generateBurglary(99, 1);
    const lv = st0.level;
    // the door is on the bottom wall: moving down is blocked
    expect(burglaryStep(st0, "down")).toBe(st0);
    const st1 = burglaryStep(st0, "up");
    expect(st1.turns).toBe(1);
    expect(st1.status).toBe("playing");
    const back = burglaryStep(st1, "down");
    expect(back.status).toBe("escaped");
    expect(back.loot).toBe(0);
    // walk to a loot item along BFS and grab it
    const target = lv.loot[0].pos;
    let st = st0;
    for (let i = 0; i < 60 && st.status === "playing" && !st.level.loot[0].taken; i++) {
      const dist = bfsGrid(lv, target);
      const here = dist[st.player.r * lv.w + st.player.c];
      const dirs = ["up", "right", "down", "left"] as const;
      const d = dirs.find((dd) => {
        const nx = { r: st.player.r + (dd === "up" ? -1 : dd === "down" ? 1 : 0), c: st.player.c + (dd === "left" ? -1 : dd === "right" ? 1 : 0) };
        return nx.r >= 0 && nx.c >= 0 && nx.r < lv.h && nx.c < lv.w && dist[nx.r * lv.w + nx.c] === here - 1;
      });
      if (!d) break;
      st = burglaryStep(st, d);
    }
    if (st.status === "playing") {
      expect(st.level.loot[0].taken).toBe(true);
      expect(st.loot).toBe(lv.loot[0].value);
    }
  });
});

// ---------------- focused fuzz ----------------

describe("crime actions fuzz", () => {
  it("never throws or writes broken text across many random states", () => {
    const ids = ACTIONS.filter((a) => /^(crime|prison|mob)-/.test(a.id)).map((a) => a.id);
    expect(ids.length).toBeGreaterThan(30);
    for (let life = 0; life < 40; life++) {
      const s = adult(500 + life, int({ rng: life + 1 }, 10, 60));
      createPerson(s, { role: "friend", age: s.player.age });
      createPerson(s, { role: "mother", age: s.player.age + 25, money: 20000 });
      s.player.money = int(s, -5000, 400000);
      if (life % 3 === 0) sendToPrison(s, int(s, 1, 12), "theft");
      if (life % 4 === 0 && s.player.age >= 18 && !s.player.prison) joinFamily(s, FAMILIES[life % FAMILIES.length]);
      if (life % 5 === 0) s.player.flags.mobRank = 2;
      for (let year = 0; year < 15 && s.player.alive; year++) {
        for (let i = 0; i < 12; i++) {
          const id = ids[int(s, 0, ids.length - 1)];
          const people = Object.values(s.people).filter((x) => x.alive);
          const npc = people.length ? people[int(s, 0, people.length - 1)] : undefined;
          if (actionState(s, id, npc?.id).ok) runAction(s, id, npc?.id);
          autoResolve(s);
          if (!s.player.alive) break;
        }
        s.notices = [];
        autoResolve(s);
        if (!s.player.alive) break;
        ageUp(s);
        autoResolve(s);
        assertCleanLog(s);
        expect(JSON.parse(JSON.stringify(s)).player.first).toBe(s.player.first);
      }
    }
  });
});
