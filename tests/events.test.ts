// Content checks + fuzz for the life-event packs (childhood/teen/adult/elder/family/random/echoes).
import { describe, expect, it } from "vitest";
import { ageUp, createLife } from "@/engine/game";
import { createPerson, ctxOf, fillText, log } from "@/engine/core";
import { applyEffects } from "@/engine/effects";
import { autoResolve, currentEvent, eventText, queueEvent, resolveChoice, runScheduled, visibleChoices } from "@/engine/events";
import { EVENTS } from "@/engine/registry";
import type { Ctx, EventDef, GameState, OutcomeDef, Person, Role } from "@/engine/types";
import { CHILDHOOD_EVENTS } from "@/content/events/childhood";
import { TEEN_EVENTS } from "@/content/events/teen";
import { ADULT_EVENTS } from "@/content/events/adult";
import { ELDER_EVENTS } from "@/content/events/elder";
import { FAMILY_EVENTS } from "@/content/events/family";
import { RANDOM_EVENTS } from "@/content/events/random";
import { ECHO_EVENTS, ECHO_KEYS, ECHO_TARGETS } from "@/content/events/echoes";

const PACKS: Record<string, EventDef[]> = {
  childhood: CHILDHOOD_EVENTS,
  teen: TEEN_EVENTS,
  adult: ADULT_EVENTS,
  elder: ELDER_EVENTS,
  family: FAMILY_EVENTS,
  random: RANDOM_EVENTS,
  echoes: ECHO_EVENTS,
};
const MINE: EventDef[] = Object.values(PACKS).flat();
const MINE_IDS = new Set(MINE.map((e) => e.id));

const ENGINE_KEYS = ["name", "fullname", "last", "npc", "npcfull", "role", "he", "him", "his", "He", "His", "Him", "city", "country", "year", "age", "newPerson"];
const KNOWN_KEYS = new Set<string>([...ENGINE_KEYS, ...ECHO_KEYS]);
const NPC_KEYS = new Set(["npc", "npcfull", "role", "he", "him", "his", "He", "His", "Him"]);

const BAD_TEXT = /\{[^}]*\}|undefined|NaN|\[object/;

function keysIn(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
}

function staticTexts(def: EventDef): string[] {
  const out: string[] = [];
  if (typeof def.text === "string") out.push(def.text);
  for (const ch of def.choices ?? []) for (const o of ch.outcomes) if (typeof o.text === "string") out.push(o.text);
  return out;
}

function scheduleTargets(def: EventDef): string[] {
  const out: string[] = [];
  const scan = (effects?: OutcomeDef["effects"]) => {
    for (const e of effects ?? []) if ("schedule" in e) out.push(e.schedule);
  };
  scan(def.effects);
  for (const ch of def.choices ?? []) for (const o of ch.outcomes) scan(o.effects);
  return out;
}

// ---------- a controlled, rich state for exercising every event ----------

interface Variant {
  age: number;
  money: number;
  married: boolean;
  working: boolean;
  separated: boolean;
  seed: number;
}

function add(s: GameState, role: Role, age: number, extra: Partial<Person> = {}): Person {
  return createPerson(s, { role, age: Math.max(0, age), relationship: 60, money: 20000, ...extra });
}

function makeState(v: Variant): GameState {
  const s = createLife({ seed: v.seed });
  s.people = {};
  s.log = [];
  const p = s.player;
  p.age = v.age;
  p.money = v.money;
  p.stats = { happiness: 60, health: 70, smarts: 60, looks: 55 };
  p.hidden.athleticism = 55;
  p.hidden.charisma = 50;
  p.retired = false;
  p.career = v.working
    ? { jobId: "test", title: "Analyst", company: "Testco", salary: 50000, level: 1, performance: 60, yearsInRole: 1, yearsTotal: 3, partTime: false, meta: {} }
    : null;
  s.eventHistory["kid-first-tooth"] = 6;
  add(s, "mother", v.age + 28, { gender: "female", meta: v.separated ? { separated: true } : {} });
  add(s, "father", v.age + 30, { gender: "male", meta: v.separated ? { separated: true } : {} });
  add(s, "grandmother", v.age + 58, { gender: "female" });
  const gp = add(s, "grandfather", v.age + 60, { gender: "male" });
  gp.alive = false;
  add(s, "brother", v.age + 3, { gender: "male", generosity: 80 });
  add(s, "sister", Math.max(2, v.age - 3), { gender: "female", generosity: 10 });
  if (v.married) add(s, "spouse", v.age, { gender: p.gender === "male" ? "female" : "male", meta: { yearsMarried: 5 } });
  if (v.age >= 20) for (const [i, a] of [1, 5, 10, 15, 18, 25].entries()) add(s, i % 2 ? "daughter" : "son", Math.min(a, v.age - 18));
  if (v.age >= 50) {
    add(s, "grandson", 8, { gender: "male" });
    add(s, "granddaughter", 20, { gender: "female" });
  }
  add(s, "friend", v.age);
  add(s, "bestfriend", v.age);
  add(s, "enemy", v.age);
  add(s, "pet", 3, { species: "dog" });
  return s;
}

function variantsFor(def: EventDef): Variant[] {
  const lo = def.minAge ?? (def.manual ? 30 : 6);
  const hi = def.maxAge ?? Math.max(lo, Math.min(95, lo + 30));
  const ages = [...new Set([lo, Math.round((lo + hi) / 2), hi])];
  const out: Variant[] = [];
  let seed = 7;
  for (const age of ages)
    for (const [married, working, separated, money] of [
      [true, true, false, 250000],
      [false, false, true, 0],
      [false, true, false, 1200],
    ] as const)
      out.push({ age, money, married, working, separated, seed: seed++ });
  return out;
}

/** Candidate npc ids for the event (all living people + "none"). */
function candidates(s: GameState): (string | undefined)[] {
  return [undefined, ...Object.values(s.people).filter((x) => x.alive).map((x) => x.id)];
}

const ECHO_VAR_SETS: Record<string, string | number>[] = [
  {},
  ...[0, 40, 60, 75, 99].flatMap((r) =>
    (["innocent", "guilty"] as const).map((vote) => ({ who: "Robin", who_full: "Robin Vale", who_he: "she", who_him: "her", who_his: "her", Who_he: "She", Who_his: "Her", at: 10, r, vote, hadNpc: 1 })),
  ),
];

function assertClean(text: string, where: string) {
  expect(text, `${where}: "${text}"`).not.toMatch(BAD_TEXT);
  expect(text.trim().length, `${where}: empty text`).toBeGreaterThan(0);
}

/** Run one outcome exactly like resolveChoice would (text, effects, log, then). */
function runOutcome(s: GameState, ctx: Ctx, o: OutcomeDef, where: string) {
  const text = fillText(typeof o.text === "function" ? o.text(ctx) : o.text, ctx);
  assertClean(text, where);
  const report = applyEffects(ctx, o.effects);
  log(s, text, o.tone ?? "neutral", { deltas: report.deltas, money: report.money || undefined });
  if (o.then) {
    expect(EVENTS[o.then], `${where}: then target`).toBeTruthy();
    queueEvent(s, o.then, ctx.npc?.id, ctx.vars);
  }
  for (const k of Object.keys(s.player.stats) as (keyof typeof s.player.stats)[]) {
    expect(Number.isFinite(s.player.stats[k])).toBe(true);
  }
  expect(Number.isFinite(s.player.money), `${where}: money`).toBe(true);
}

function assertLogClean(s: GameState, where: string) {
  for (const y of s.log) for (const e of y.entries) assertClean(e.text, `${where} log`);
  for (const n of s.notices) assertClean(n.text, `${where} notice`);
}

describe("event packs: structure", () => {
  it("has the target number of events per pack", () => {
    const min: Record<string, number> = { childhood: 45, teen: 45, adult: 60, elder: 30, family: 30, random: 35, echoes: 20 };
    for (const [k, list] of Object.entries(PACKS)) expect(list.length, k).toBeGreaterThanOrEqual(min[k]);
  });

  it("every event id is unique and registered", () => {
    expect(MINE_IDS.size).toBe(MINE.length);
    for (const e of MINE) expect(EVENTS[e.id], e.id).toBe(e);
  });

  it("every choice has a label and at least one outcome; labels have no templates", () => {
    for (const e of MINE) {
      if (e.choices) expect(e.choices.length, e.id).toBeGreaterThanOrEqual(2);
      for (const ch of e.choices ?? []) {
        expect(ch.label.length, e.id).toBeGreaterThan(0);
        expect(ch.label, `${e.id} label is not templated`).not.toMatch(/[{}]/);
        expect(ch.outcomes.length, `${e.id}/${ch.label}`).toBeGreaterThanOrEqual(1);
      }
      if (!e.choices) expect(e.effects ?? e.text, e.id).toBeTruthy();
    }
  });

  it("every schedule and then target exists", () => {
    for (const e of MINE) {
      for (const t of scheduleTargets(e)) expect(EVENTS[t], `${e.id} schedules ${t}`).toBeTruthy();
      for (const ch of e.choices ?? []) for (const o of ch.outcomes) if (o.then) expect(EVENTS[o.then], `${e.id} then ${o.then}`).toBeTruthy();
    }
    expect(ECHO_TARGETS.size).toBeGreaterThanOrEqual(20);
    for (const t of ECHO_TARGETS) {
      expect(EVENTS[t], `echo target ${t}`).toBeTruthy();
      expect(EVENTS[t].manual, `${t} is manual`).toBe(true);
    }
  });

  it("every echo event is scheduled by some source event (no orphans)", () => {
    const targeted = new Set([...ECHO_TARGETS, ...MINE.flatMap(scheduleTargets)]);
    for (const e of ECHO_EVENTS) expect(targeted.has(e.id), `${e.id} is never scheduled`).toBe(true);
  });

  it("static text templates use only known keys, and npc keys only when an npc is bound", () => {
    for (const e of MINE) {
      for (const t of staticTexts(e)) {
        for (const k of keysIn(t)) {
          expect(KNOWN_KEYS.has(k), `${e.id}: unknown template {${k}} in "${t}"`).toBe(true);
          if (NPC_KEYS.has(k)) expect(!!e.npc, `${e.id}: {${k}} used without an npc binding`).toBe(true);
        }
      }
    }
  });

  it("never mentions the forbidden brand", () => {
    const blob = JSON.stringify(MINE, (_k, v) => (typeof v === "function" ? String(v) : v));
    expect(blob).not.toMatch(/bitlife|bitizen|candywriter|god mode|time machine|boss mode/i);
  });
});

describe("event packs: every event fires and every outcome resolves cleanly", () => {
  it("each random event can bind in some realistic state", () => {
    const unreachable: string[] = [];
    for (const def of MINE) {
      if (def.manual) continue;
      let ok = false;
      for (const v of variantsFor(def)) {
        for (const id of candidates(makeState(v))) {
          const s = makeState(v);
          if (queueEvent(s, def.id, id)) {
            ok = true;
            break;
          }
        }
        if (ok) break;
      }
      if (!ok) unreachable.push(def.id);
    }
    expect(unreachable).toEqual([]);
  });

  it("runs every outcome of every event (with and without npcs / echo vars) without bad text", () => {
    let runs = 0;
    for (const def of MINE) {
      const varSets = def.manual ? ECHO_VAR_SETS : [{}];
      for (const v of variantsFor(def)) {
        for (const vars of varSets) {
          const base = makeState(v);
          // echoes: try with a living remembered npc, a dead one, and none
          const npcOptions: (string | undefined)[] = def.manual ? [undefined, Object.values(base.people).find((x) => x.role === "enemy")!.id, "dead"] : candidates(base);
          for (const npcOpt of npcOptions) {
            const s = structuredClone(base);
            let npcId = npcOpt;
            if (npcOpt === "dead") {
              const victim = Object.values(s.people).find((x) => x.role === "friend")!;
              victim.alive = false;
              npcId = victim.id;
            }
            if (!queueEvent(s, def.id, npcId, { ...vars })) continue;
            if (!def.choices) {
              runs++;
              assertLogClean(s, def.id);
              continue;
            }
            const cur = currentEvent(s);
            expect(cur, def.id).toBeTruthy();
            if (!cur) continue;
            assertClean(eventText(cur.def, cur.ctx), `${def.id} text`);
            const vis = visibleChoices(cur.def, cur.ctx);
            expect(vis.length, `${def.id}: no visible choices (vars ${JSON.stringify(vars)})`).toBeGreaterThan(0);
            for (const { choice } of vis) {
              for (const o of choice.outcomes) {
                const s2 = structuredClone(s);
                const c2 = currentEvent(s2)!;
                s2.queue.shift();
                runOutcome(s2, c2.ctx, o, `${def.id}/${choice.label}`);
                // a chained popup must also render cleanly
                const next = currentEvent(s2);
                if (next) {
                  assertClean(eventText(next.def, next.ctx), `${def.id} -> ${next.def.id}`);
                  expect(visibleChoices(next.def, next.ctx).length).toBeGreaterThan(0);
                }
                assertLogClean(s2, def.id);
                runs++;
              }
            }
            // and the real resolver path, once per visible choice
            for (const { index } of vis) {
              const s3 = structuredClone(s);
              resolveChoice(s3, index);
              autoResolve(s3);
              assertLogClean(s3, `${def.id} resolve`);
              expect(JSON.parse(JSON.stringify(s3)).player.first).toBe(s3.player.first);
            }
          }
        }
      }
    }
    expect(runs).toBeGreaterThan(1000);
  });
});

describe("echo chains", () => {
  it("the bully you stood up to comes back, by name, years later", () => {
    const s = makeState({ age: 8, money: 0, married: false, working: false, separated: false, seed: 3 });
    expect(queueEvent(s, "kid-bully")).toBe(true);
    const cur = currentEvent(s)!;
    const idx = cur.def.choices!.findIndex((c) => c.label.startsWith("Stand up"));
    resolveChoice(s, idx);
    const sch = s.scheduled.find((x) => x.eventId === "echo-bully-returns");
    expect(sch).toBeTruthy();
    expect(sch!.npcId && s.people[sch!.npcId].role).toBe("enemy");
    const bully = s.people[sch!.npcId!];
    expect(sch!.vars?.who).toBe(bully.first);
    expect(s.player.flags.stoodUpToBully).toBe(true);
    // jump ahead and fire it
    s.player.age = sch!.atAge;
    s.player.career = { jobId: "t", title: "Clerk", company: "Co", salary: 1, level: 1, performance: 50, yearsInRole: 1, yearsTotal: 1, partTime: false, meta: {} };
    runScheduled(s);
    const echo = currentEvent(s)!;
    expect(echo.def.id).toBe("echo-bully-returns");
    const text = eventText(echo.def, echo.ctx);
    expect(text).toContain(bully.first);
    expect(text).toMatch(/years ago/);
    resolveChoice(s, visibleChoices(echo.def, echo.ctx)[0].index);
    assertLogClean(s, "bully echo");
  });

  it("an echo whose person died still reads correctly", () => {
    const s = makeState({ age: 8, money: 0, married: false, working: false, separated: false, seed: 4 });
    queueEvent(s, "kid-bully");
    resolveChoice(s, 0);
    const sch = s.scheduled.find((x) => x.eventId === "echo-bully-returns")!;
    s.people[sch.npcId!].alive = false;
    s.player.age = sch.atAge;
    runScheduled(s);
    const echo = currentEvent(s)!;
    expect(eventText(echo.def, echo.ctx)).toMatch(/died/);
    const vis = visibleChoices(echo.def, echo.ctx);
    expect(vis.length).toBeGreaterThan(0);
    resolveChoice(s, vis[0].index);
    assertLogClean(s, "dead bully echo");
  });

  it("the sibling loan remembers the sibling", () => {
    const s = makeState({ age: 30, money: 5000, married: false, working: true, separated: false, seed: 5 });
    const bro = Object.values(s.people).find((x) => x.role === "brother")!;
    expect(queueEvent(s, "family-sibling-loan", bro.id)).toBe(true);
    resolveChoice(s, 0);
    const sch = s.scheduled.find((x) => x.eventId === "echo-sibling-loan")!;
    expect(sch.npcId).toBe(bro.id);
    s.player.age = sch.atAge;
    runScheduled(s);
    const echo = currentEvent(s)!;
    expect(eventText(echo.def, echo.ctx)).toContain(bro.first);
  });

  it("the same echo is never double-booked", () => {
    const s = makeState({ age: 30, money: 5000, married: false, working: true, separated: false, seed: 6 });
    for (let i = 0; i < 3; i++) {
      s.eventHistory = {};
      queueEvent(s, "adult-found-wallet");
      resolveChoice(s, 0);
    }
    expect(s.scheduled.filter((x) => x.eventId === "echo-wallet-reward").length).toBe(1);
  });
});

describe("event packs: fuzz", () => {
  it("plays 80 auto-resolved lives with clean journals, and the packs + echoes actually fire", () => {
    const fired = new Set<string>();
    for (let i = 0; i < 80; i++) {
      const s = createLife({ seed: 5000 + i });
      let guard = 0;
      while (s.player.alive && guard++ < 140) {
        ageUp(s);
        autoResolve(s);
        s.notices = [];
        s.queue = [];
      }
      expect(s.player.alive, `life ${i} never ended`).toBe(false);
      for (const id of Object.keys(s.eventHistory)) if (MINE_IDS.has(id)) fired.add(id);
      for (const y of s.log) for (const e of y.entries) expect(e.text, `life ${i}`).not.toMatch(BAD_TEXT);
    }
    expect(fired.size).toBeGreaterThan(150);
    expect([...fired].filter((id) => id.startsWith("echo-")).length).toBeGreaterThanOrEqual(5);
  });

  it("text functions are pure (same text on every render)", () => {
    const s = makeState({ age: 30, money: 1000, married: true, working: true, separated: false, seed: 9 });
    for (const def of MINE) {
      if (typeof def.text !== "function") continue;
      const ctx = ctxOf(s, Object.values(s.people).find((x) => x.role === "brother"), { who: "Sam", at: 20, r: 42 });
      const before = s.rng;
      const a = def.text(ctx);
      const b = def.text(ctx);
      expect(a, def.id).toBe(b);
      expect(s.rng, `${def.id} text consumed RNG`).toBe(before);
    }
  });
});
