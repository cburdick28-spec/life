// Content pack "moments" + story arcs 2 + heir job regression.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ageUp, continueAsHeir, createLife, step } from "@/engine/game";
import { createPerson, fillText } from "@/engine/core";
import { applyEffects } from "@/engine/effects";
import { bindEvent, currentEvent, queueEvent, resolveChoice } from "@/engine/events";
import { EVENTS } from "@/engine/registry";
import { promote, jobById } from "@/systems/career";
import { MOMENT_EVENTS } from "@/content/events/moments";
import { ARC2_ENDINGS, ARC2_EVENTS, ARC2_IDS, type Arc2Id } from "@/content/events/arcs2";
import { arcSlotsUsed } from "@/content/events/arcs";
import type { EventDef, GameState, OutcomeDef, Person, Role } from "@/engine/types";

const BAD_TEXT = /\{[^}]*\}|undefined|NaN|\[object/;

// ───────────────────────── heir job regression ─────────────────────────

function deadParentWithWorkingKid(): { s: GameState; kidId: string } {
  const s = createLife({ seed: 2468, gender: "female" });
  s.player.age = 70;
  const kid = createPerson(s, { role: "daughter", gender: "female", age: 40, jobTitle: "Nurse", salary: 72000 });
  s.player.alive = false;
  s.player.causeOfDeath = "test";
  return { s, kidId: kid.id };
}

describe("heir job regression", () => {
  it("an adult heir never inherits a placeholder job that can't be promoted", () => {
    const { s, kidId } = deadParentWithWorkingKid();
    const next = continueAsHeir(s, kidId);
    const c = next.player.career;
    // either no job (heir starts fresh and can apply) or a real ladder job
    if (c) {
      expect(jobById(c.jobId), `career ${c.jobId} must be a real job`).toBeTruthy();
      const st = step(next, (d) => {
        d.player.career!.yearsInRole = 3;
        expect(promote(d, true)).toBe(true);
      });
      expect(st.player.career!.level).toBeGreaterThan(0);
    }
    expect(next.player.career?.jobId).not.toBe("inherited");
    expect(next.log[0].entries.map((e) => e.text).join(" ")).toMatch(/left my job as a nurse/);
  });

  it("an old save with a placeholder job is migrated onto the real ladder on the next birthday", () => {
    for (const [title, jobId, rung] of [["Accountant", "accountant", "Accountant"], ["Nurse", "nurse", "Staff Nurse"]] as const) {
      let s = createLife({ seed: 1357 });
      s = step(s, (d) => {
        d.player.age = 30;
        d.player.flags.immortal = true;
        d.player.career = { jobId: "inherited", title, company: "Local Company", salary: 60000, level: 0, performance: 60, yearsInRole: 1, yearsTotal: 1, partTime: false, meta: {} };
      });
      s = step(s, (d) => {
        ageUp(d);
      });
      const c = s.player.career;
      if (!c) continue; // fired by a bad year roll is fine; it just must never stay a placeholder
      expect(c.jobId).toBe(jobId);
      expect(c.title).toBe(rung);
      const st = step(s, (d) => {
        d.player.career!.yearsInRole = 3;
        expect(promote(d, true)).toBe(true);
      });
      expect(st.player.career!.level).toBeGreaterThan(c.level);
    }
  });
});

// ───────────────────────── a rich state where most contexts make sense ─────────────────────────

function add(s: GameState, role: Role, age: number, extra: Partial<Person> = {}): Person {
  return createPerson(s, { role, age: Math.max(0, age), relationship: 60, money: 5000, ...extra });
}

function richState(age: number, seed: number, money: number, working: boolean): GameState {
  const s = createLife({ seed });
  s.people = {};
  s.log = [];
  s.scheduled = [];
  const p = s.player;
  p.age = age;
  p.money = money;
  p.driversLicense = age >= 18;
  p.career = working && age >= 16 ? { jobId: "cashier", title: "Cashier", company: "Testco", salary: 30000, level: 0, performance: 60, yearsInRole: 1, yearsTotal: 2, partTime: false, meta: {} } : null;
  add(s, "mother", age + 28, { gender: "female" });
  add(s, "father", age + 30, { gender: "male" });
  add(s, "brother", age + 2, { gender: "male" });
  add(s, "friend", age);
  add(s, "pet", 3, { species: "dog", gender: "male" });
  if (age >= 5 && age <= 18) add(s, "classmate", age);
  if (age >= 18 && money > 0) add(s, "spouse", age, { gender: p.gender === "male" ? "female" : "male" });
  if (age >= 18) for (const a of [4, 8, 11]) if (age - a >= 20) add(s, a % 2 ? "son" : "daughter", a);
  if (working && age >= 16) {
    add(s, "boss", age + 10);
    add(s, "coworker", age);
  }
  if (age >= 60) add(s, "grandson", 16, { gender: "male" });
  return s;
}

function variants(def: EventDef): GameState[] {
  const lo = def.minAge ?? (def.manual ? 35 : 6);
  const hi = def.maxAge ?? Math.min(95, lo + 30);
  const out: GameState[] = [];
  let seed = 11;
  for (const age of [...new Set([lo, Math.round((lo + hi) / 2), hi])])
    for (const [money, working] of [[500_000, true], [0, false], [3_000, true]] as const) out.push(richState(age, seed++, money, working));
  return out;
}

/** Queue the event in every variant where it binds (passives get logged straight away). */
function fire(def: EventDef): GameState[] {
  const hits: GameState[] = [];
  for (const base of variants(def)) {
    const ids: (string | undefined)[] = [undefined, ...Object.values(base.people).map((x) => x.id)];
    for (const id of ids) {
      const s = structuredClone(base);
      if (queueEvent(s, def.id, id)) {
        hits.push(s);
        break;
      }
    }
  }
  return hits;
}

/** Render + apply one specific outcome of the queued popup, like resolveChoice would. */
function checkOutcome(s0: GameState, o: OutcomeDef, where: string) {
  const s = structuredClone(s0);
  const cur = currentEvent(s)!;
  const text = fillText(typeof o.text === "function" ? o.text(cur.ctx) : o.text, cur.ctx);
  expect(text, `${where}: "${text}"`).not.toMatch(BAD_TEXT);
  applyEffects(cur.ctx, o.effects);
  expect(Number.isFinite(s.player.money), `${where} money`).toBe(true);
  for (const v of Object.values(s.player.stats)) expect(Number.isFinite(v), where).toBe(true);
}

const ECHO_VARS = { who: "Robin", who_full: "Robin Vale", who_he: "she", who_him: "her", who_his: "her", Who_he: "She", Who_his: "Her", at: 10, r: 50, hadNpc: 1 };

describe("moments pack", () => {
  const random = MOMENT_EVENTS.filter((e) => !e.manual);

  it("has 60+ random events across every life stage, ~40% with real choices", () => {
    expect(random.length).toBeGreaterThanOrEqual(60);
    const withChoices = random.filter((e) => e.choices?.length);
    expect(withChoices.length / random.length).toBeGreaterThanOrEqual(0.35);
    const stages: [number, number][] = [[0, 2], [3, 12], [13, 17], [18, 30], [31, 64], [65, 120]];
    for (const [lo, hi] of stages) expect(random.some((e) => (e.minAge ?? 0) <= hi && (e.maxAge ?? 200) >= lo), `stage ${lo}-${hi}`).toBe(true);
  });

  it("ids are unique and registered", () => {
    const ids = MOMENT_EVENTS.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of MOMENT_EVENTS) expect(EVENTS[e.id], e.id).toBe(e);
  });

  it("choices have plain labels and outcomes; every echo target is a manual event", () => {
    for (const e of MOMENT_EVENTS) {
      if (e.choices) expect(e.choices.length, e.id).toBeGreaterThanOrEqual(2);
      for (const ch of e.choices ?? []) {
        expect(ch.outcomes.length, e.id).toBeGreaterThan(0);
        for (const o of ch.outcomes) for (const fx of o.effects ?? []) if ("schedule" in fx) expect(EVENTS[fx.schedule]?.manual, `${e.id} -> ${fx.schedule}`).toBe(true);
      }
    }
    for (const id of ["mo-echo-tomato-neighbor", "mo-echo-expense-audit", "mo-echo-garage-painting", "mo-echo-clover", "mo-echo-recess-promise"]) expect(EVENTS[id]?.manual, id).toBe(true);
  });

  it("never uses forbidden brand words", () => {
    const blob = JSON.stringify([...MOMENT_EVENTS, ...ARC2_EVENTS], (_k, v) => (typeof v === "function" ? String(v) : v));
    expect(blob).not.toMatch(/bitlife|bitizen|candywriter|god mode|time machine|boss mode/i);
  });

  it("every random event binds in a sensible state and every outcome renders cleanly", () => {
    const unreachable: string[] = [];
    for (const def of random) {
      const hits = fire(def);
      if (!hits.length) {
        unreachable.push(def.id);
        continue;
      }
      for (const s of hits) {
        for (const y of s.log) for (const e of y.entries) expect(e.text, def.id).not.toMatch(BAD_TEXT);
        if (!def.choices) continue;
        expect(s.queue[0]?.eventId).toBe(def.id);
        def.choices.forEach((ch, i) => ch.outcomes.forEach((o, j) => checkOutcome(s, o, `${def.id}#${i}.${j}`)));
      }
    }
    expect(unreachable).toEqual([]);
  });

  it("events respect their contexts (age gates, jobs, npc roles)", () => {
    // the yearly draw checks age first, then bindEvent checks npc + `when`
    const can = (s: GameState, id: string) => {
      const d = EVENTS[id];
      return s.player.age >= (d.minAge ?? 0) && s.player.age <= (d.maxAge ?? 999) && !!bindEvent(s, d);
    };
    const baby = richState(1, 5, 0, false);
    for (const id of ["mo-work-printer", "mo-love-flatpack", "mo-ya-dating-app", "mo-elder-recliner", "mo-teen-playlist"]) expect(can(baby, id), id).toBe(false);
    expect(can(baby, "mo-baby-peekaboo")).toBe(true);
    const kid = richState(9, 6, 0, false);
    for (const id of ["mo-work-expenses", "mo-love-sweaters", "mo-ya-dating-app", "mo-fam-volcano"]) expect(can(kid, id), id).toBe(false);
    const jobless = richState(30, 8, 0, false);
    for (const id of ["mo-work-printer", "mo-work-dead-laptop", "mo-work-gift-exchange"]) expect(can(jobless, id), id).toBe(false);
    expect(can(jobless, "mo-ya-dating-app")).toBe(true);
    // romance only ever binds a romantic partner, and the dating app is for single adults
    const married = richState(30, 7, 1000, true);
    expect(bindEvent(married, EVENTS["mo-love-sweaters"])?.npc?.role).toBe("spouse");
    expect(can(married, "mo-ya-dating-app")).toBe(false);
  });

  it("echo events render with and without remembered people", () => {
    for (const def of MOMENT_EVENTS.filter((e) => e.manual)) {
      for (const vars of [{}, ECHO_VARS, { ...ECHO_VARS, path: "signed" }, { ...ECHO_VARS, path: "reported" }]) {
        const s = richState(40, 3, 10_000, true);
        expect(queueEvent(s, def.id, undefined, { ...vars }), def.id).toBe(true);
        for (const y of s.log) for (const e of y.entries) expect(e.text, def.id).not.toMatch(BAD_TEXT);
        if (def.choices) def.choices.forEach((ch, i) => ch.outcomes.forEach((o, j) => checkOutcome(s, o, `${def.id}#${i}.${j}`)));
      }
    }
  });

  it("a choice schedules its echo and the echo fires years later", () => {
    let s = richState(10, 21, 100, false);
    s.player.flags.immortal = true;
    expect(queueEvent(s, "mo-kid-tomato-sitting")).toBe(true);
    s = step(s, (d) => resolveChoice(d, 0));
    const echo = s.scheduled.find((x) => x.eventId === "mo-echo-tomato-neighbor");
    expect(echo).toBeTruthy();
    expect(echo!.atAge).toBeGreaterThanOrEqual(25);
    s = step(s, (d) => {
      d.player.age = echo!.atAge - 1;
      d.notices = [];
      d.queue = [];
      ageUp(d);
    });
    const q = s.queue.find((x) => x.eventId === "mo-echo-tomato-neighbor");
    expect(q, "echo queued on time").toBeTruthy();
    expect(String(q!.vars.who)).toMatch(/\w+/);
  });
});

// ───────────────────────── story arcs 2 ─────────────────────────

/** label to pick for each chapter, per scripted path */
type Script = Record<string, string>;
const PATHS: Record<Arc2Id, Record<string, Script>> = {
  vault: {
    fortune: { "arc-vault-start": "Pay the back rent", "arc-vault-2": "Research the name first", "arc-vault-3": "Open the locker" },
    recipes: { "arc-vault-start": "Pay the back rent", "arc-vault-2": "Follow the map", "arc-vault-3": "Open the locker" },
    kind: { "arc-vault-start": "Ask them to waive the fees", "arc-vault-2": "Follow the map", "arc-vault-3": "Give the key to his sister" },
    police: { "arc-vault-start": "Pay the back rent", "arc-vault-2": "Hand it all to the police" },
    ignored: { "arc-vault-start": "Throw the letter away" },
  },
  truck: {
    sold: { "arc-truck-start": "Buy it", "arc-truck-2": "Comfort food, done perfectly", "arc-truck-3": "Cook exactly like always", "arc-truck-4": "Sell" },
    lifer: { "arc-truck-start": "Buy it", "arc-truck-2": "Wild fusion experiments", "arc-truck-3": "Make something special off-menu", "arc-truck-4": "Keep rolling" },
    empire: { "arc-truck-start": "Buy it", "arc-truck-2": "Comfort food, done perfectly", "arc-truck-3": "Cook exactly like always", "arc-truck-4": "Open a real restaurant" },
    bust: { "arc-truck-start": "Buy it", "arc-truck-2": "Whatever's cheapest", "arc-truck-3": "Cook exactly like always", "arc-truck-4": "Open a real restaurant" },
    passed: { "arc-truck-start": "Walk away" },
  },
  sibling: {
    family: { "arc-sibling-start": "Say hello", "arc-sibling-2": "Invite them to the holidays", "arc-sibling-3": "Lend the money" },
    burned: { "arc-sibling-start": "Say hello", "arc-sibling-2": "Take it slow", "arc-sibling-3": "Lend the money" },
    strangers: { "arc-sibling-start": "Say hello", "arc-sibling-2": "Take it slow", "arc-sibling-3": "Say no, but help another way" },
    unknown: { "arc-sibling-start": "Delete the app" },
  },
  lighthouse: {
    keeper: { "arc-lighthouse-start": "Buy the lighthouse", "arc-lighthouse-2": "Stake it out myself", "arc-lighthouse-3": "Make the keeper official" },
    tours: { "arc-lighthouse-start": "Buy the lighthouse", "arc-lighthouse-2": "Hire a ghost hunter", "arc-lighthouse-3": "Keep the legend alive: ghost tours" },
    sold: { "arc-lighthouse-start": "Buy the lighthouse", "arc-lighthouse-2": "Hire a ghost hunter", "arc-lighthouse-3": "Sell it" },
    skipped: { "arc-lighthouse-start": "Laugh it off" },
  },
};

/** Play one arc with a script. Returns the ending reached (or undefined) and the final state. */
function playArc(arc: Arc2Id, script: Script, seed: number): { ending: string | undefined; s: GameState } {
  let s = createLife({ seed });
  s = step(s, (d) => {
    d.player.age = 35;
    d.player.money = 500_000;
    d.player.flags.immortal = true;
    d.queue = [];
    d.scheduled = [];
  });
  s = step(s, (d) => void queueEvent(d, `arc-${arc}-start`));
  expect(s.queue[0]?.eventId, `${arc} start binds`).toBe(`arc-${arc}-start`);
  let guard = 0;
  while (guard++ < 40 && s.player.flags[`arcDone:${arc}`] === undefined) {
    const head = s.queue[0];
    if (head && head.eventId.startsWith(`arc-${arc}-`)) {
      const label = script[head.eventId];
      if (!label) break;
      const idx = EVENTS[head.eventId].choices!.findIndex((c) => c.label === label);
      expect(idx, `${head.eventId}: "${label}"`).toBeGreaterThanOrEqual(0);
      s = step(s, (d) => resolveChoice(d, idx));
    } else {
      s = step(s, (d) => {
        d.notices = [];
        d.queue = d.queue.filter((q) => q.eventId.startsWith(`arc-${arc}-`));
        d.player.money = Math.max(d.player.money, 500_000);
        ageUp(d);
        d.queue = d.queue.filter((q) => q.eventId.startsWith(`arc-${arc}-`));
      });
    }
  }
  return { ending: s.player.flags[`arcDone:${arc}`] as string | undefined, s };
}

describe("story arcs 2", () => {
  it("every chapter an arc schedules exists and is manual", () => {
    const src = readFileSync("src/content/events/arcs2.ts", "utf8");
    const refs = [...src.matchAll(/next\("(\w+)", "(\w+)"/g)].map((m) => `arc-${m[1]}-${m[2]}`);
    expect(refs.length).toBeGreaterThanOrEqual(10);
    for (const id of refs) {
      expect(EVENTS[id], id).toBeTruthy();
      expect(EVENTS[id].manual, id).toBe(true);
    }
  });

  it("covers every declared ending", () => {
    for (const arc of ARC2_IDS) {
      const declared = [...ARC2_ENDINGS[arc].real, ARC2_ENDINGS[arc].skip].sort();
      expect(Object.keys(PATHS[arc]).sort(), arc).toEqual(declared);
    }
  });

  for (const arc of ARC2_IDS) {
    for (const [ending, script] of Object.entries(PATHS[arc])) {
      it(`${arc} can reach the "${ending}" ending`, () => {
        let got: string | undefined;
        let final: GameState | undefined;
        for (let seed = 1; seed <= 80 && got !== ending; seed++) {
          const r = playArc(arc, script, seed * 7919);
          got = r.ending;
          final = r.s;
        }
        expect(got).toBe(ending);
        const s = final!;
        expect(s.player.flags[`arc:${arc}`]).toBeUndefined();
        for (const y of s.log) for (const e of y.entries) expect(e.text).not.toMatch(BAD_TEXT);
        const ach = `arc2-${arc}`;
        if (ARC2_ENDINGS[arc].real.includes(ending)) expect(s.achievements).toContain(ach);
        else expect(s.achievements).not.toContain(ach);
        if (arc === "sibling" && ending === "family") expect(Object.values(s.people).some((x) => x.meta.halfSibling)).toBe(true);
      });
    }
  }

  it("max two active arcs across both arc packs", () => {
    const s = createLife({ seed: 31 });
    s.player.age = 40;
    s.player.money = 100_000;
    s.player.flags["arc:feud"] = "2";
    expect(bindEvent(s, EVENTS["arc-vault-start"])).toBeTruthy();
    s.player.flags["arc:truck"] = "2";
    expect(arcSlotsUsed(s.player)).toBe(2);
    for (const id of ["arc-vault-start", "arc-sibling-start", "arc-lighthouse-start", "arc-dog-start", "arc-startup-start"]) expect(bindEvent(s, EVENTS[id]), id).toBeNull();
  });
});
