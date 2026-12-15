// Relationships, love, kids, pets: lifecycle + safety tests.
import { describe, expect, it } from "vitest";
import { continueAsHeir, createLife } from "@/engine/game";
import { actionState, runAction } from "@/engine/actions";
import { autoResolve, queueEvent, resolveChoice, runScheduled, visibleChoices, currentEvent } from "@/engine/events";
import { ACTIONS, YEARLY } from "@/engine/registry";
import { counter, createPerson, hooks, peopleByRole } from "@/engine/core";
import type { GameState, Person } from "@/engine/types";
import {
  conceptionOdds,
  createChild,
  currentPartner,
  makeCandidate,
  marry,
  partnerFromVars,
  romanceAgeOk,
  schedulePregnancy,
  splitUp,
} from "@/engine/systems/relationships";
import { giftPet, listingFor } from "@/engine/systems/pets";

function adult(seed = 7, age = 28): GameState {
  const s = createLife({ seed, gender: "male", sexuality: "straight" });
  s.player.age = age;
  s.player.money = 1_000_000;
  s.player.stats.health = 100;
  s.player.hidden.fertility = 90;
  s.queue = [];
  s.notices = [];
  s.yearCounters = {};
  return s;
}

const yearly = (id: string) => YEARLY.find((y) => y.id === id)!;
function newYear(s: GameState) {
  s.player.age += 1;
  s.year += 1;
  for (const n of Object.values(s.people)) if (n.alive) n.age += 1;
  s.yearCounters = {};
}

function allText(s: GameState): string[] {
  return [...s.log.flatMap((y) => y.entries.map((e) => e.text)), ...s.notices.map((n) => n.text)];
}

function assertCleanText(s: GameState) {
  for (const t of allText(s)) {
    expect(t, `unfilled template: ${t}`).not.toMatch(/\{\w+\}/);
    expect(t, `bad text: ${t}`).not.toMatch(/undefined|NaN|\[object/);
  }
}

function makePartner(s: GameState, age = s.player.age): Person {
  const v = makeCandidate(s, "date");
  v.cage = age;
  v.cgender = "female";
  const n = partnerFromVars(s, v);
  if (!n) throw new Error("no partner");
  n.relationship = 100;
  n.meta.fertility = 90;
  return n;
}

describe("relationships lifecycle", () => {
  it("dating → engaged → married → baby → grandkids → continue as heir", () => {
    const s = adult(11);
    const n = makePartner(s, 27);
    expect(n.role).toBe("partner");
    expect(currentPartner(s)?.id).toBe(n.id);

    // propose through the popup until accepted
    let guard = 0;
    while (n.role === "partner" && guard++ < 60) {
      s.yearCounters = {};
      n.relationship = 100;
      runAction(s, "rel-propose", n.id);
      const cur = currentEvent(s);
      expect(cur?.def.id).toBe("love-propose-pop");
      resolveChoice(s, 3); // biggest ring
    }
    expect(n.role).toBe("fiance");

    // wedding (rich player → prenup popup first, which chains into the wedding popup)
    s.yearCounters = {};
    runAction(s, "rel-wedding", n.id);
    guard = 0;
    while (s.queue.length && guard++ < 5) {
      const cur = currentEvent(s)!;
      resolveChoice(s, cur.def.id === "love-prenup-pop" ? 1 : 0);
    }
    expect(n.role).toBe("spouse");
    expect(counter(s, "marriages")).toBe(1);

    // pregnancy → birth one year later via the scheduled manual event
    expect(conceptionOdds(s, n)).toBeGreaterThan(0);
    schedulePregnancy(s, n.id, n.id, 0);
    newYear(s);
    runScheduled(s);
    expect(currentEvent(s)?.def.id).toBe("kids-birth");
    resolveChoice(s, 1);
    const kids = peopleByRole(s, ["son", "daughter"]);
    expect(kids.length).toBe(1);
    const kid = kids[0];
    expect(kid.age).toBe(0);
    expect(kid.meta.otherParentId).toBe(n.id);
    expect(n.meta.notParent).toBeUndefined();

    // grow the kid up; they marry and have kids (grandkids carry parentId)
    kid.age = 24;
    guard = 0;
    while (!peopleByRole(s, ["grandson", "granddaughter"]).length && guard++ < 400) yearly("rel-kids").run(s);
    const grand = peopleByRole(s, ["grandson", "granddaughter"]);
    expect(grand.length).toBeGreaterThan(0);
    expect(grand[0].meta.parentId).toBe(kid.id);
    const inlaw = Object.values(s.people).find((x) => x.meta.spouseOf === kid.id);
    expect(kid.meta.movedOut).toBe(true);
    expect(kid.jobTitle).toBeTruthy();

    // die and continue as the kid
    hooks.kill(s, "testing");
    expect(s.dead?.heirs).toContain(kid.id);
    const next = continueAsHeir(s, kid.id);
    expect(next.player.first).toBe(kid.first);
    const people = Object.values(next.people);
    expect(people.some((x) => x.id === grand[0].id && (x.role === "son" || x.role === "daughter"))).toBe(true);
    expect(people.some((x) => x.id === n.id && x.role === "mother")).toBe(true);
    if (inlaw) expect(people.some((x) => x.id === inlaw.id && x.role === "spouse")).toBe(true);
    assertCleanText(s);
  });

  it("divorce splits money 50/50, prenup protects pre-marriage money", () => {
    const s = adult(21);
    const n = makePartner(s, 30);
    s.player.money = 100_000;
    n.money = 20_000;
    marry(s, n);
    const delta = splitUp(s, n, true);
    expect(delta).toBe(-40_000); // pay 50k, receive 10k
    expect(s.player.money).toBe(60_000);
    expect(n.money).toBe(60_000);
    expect(n.role).toBe("exspouse");
    expect(counter(s, "divorces")).toBe(1);

    const s2 = adult(22);
    const m = makePartner(s2, 30);
    s2.player.money = 100_000;
    m.money = 0;
    marry(s2, m, { prenup: true });
    s2.player.money = 150_000; // gained 50k during the marriage
    splitUp(s2, m, true);
    expect(s2.player.money).toBe(125_000);

    // through the action too
    const s3 = adult(23);
    const q = makePartner(s3, 30);
    marry(s3, q);
    s3.player.money = 10_000;
    q.money = 0;
    runAction(s3, "rel-divorce", q.id);
    expect(q.role).toBe("exspouse");
    expect(s3.player.money).toBeLessThanOrEqual(5_000);
    assertCleanText(s3);
  });

  it("pets age and die; shop stock is deterministic", () => {
    const s = adult(31);
    expect(listingFor(s, "exotic")).toEqual(listingFor(s, "exotic"));
    const before = counter(s, "petsOwned");
    runAction(s, "pet-buy", undefined, { shop: "exotic", idx: 0 });
    expect(counter(s, "petsOwned")).toBe(before + 1);
    // same listing can't be bought twice in a year
    runAction(s, "pet-buy", undefined, { shop: "exotic", idx: 0 });
    expect(counter(s, "petsOwned")).toBe(before + 1);

    const ham = giftPet(s, "hamster")!;
    expect(ham.role).toBe("pet");
    expect(ham.meta.lifespan).toBe(3);
    let guard = 0;
    while (ham.alive && guard++ < 40) {
      s.player.age += 1;
      s.yearCounters = {};
      yearly("npcs").run(s); // ages every NPC, pets die by lifespan
      yearly("pets").run(s);
    }
    expect(ham.age).toBeLessThan(10);
    expect(ham.alive).toBe(false);
    assertCleanText(s);
  });

  it("adoption adds a child of the chosen age", () => {
    const s = adult(41, 35);
    const n = makePartner(s, 35);
    marry(s, n);
    runAction(s, "fert-adopt", undefined, { tier: "teen" });
    const kids = peopleByRole(s, ["son", "daughter"]);
    expect(kids.length).toBe(1);
    expect(kids[0].age).toBeGreaterThanOrEqual(13);
    expect(kids[0].age).toBeLessThanOrEqual(17);
    expect(kids[0].meta.adopted).toBe(true);
    expect(kids[0].meta.otherParentId).toBe(n.id);
    expect(counter(s, "kidsAdopted")).toBe(1);
    // once per year
    expect(actionState(s, "fert-adopt").ok).toBe(false);
  });
});

describe("safety rails", () => {
  it("never pairs an adult with a minor", () => {
    expect(romanceAgeOk(18, 17)).toBe(false);
    expect(romanceAgeOk(15, 15)).toBe(true);
    expect(romanceAgeOk(15, 17)).toBe(false);
    expect(romanceAgeOk(12, 12)).toBe(false);
    const s = adult(51, 15);
    for (let i = 0; i < 50; i++) {
      const v = makeCandidate(s, "teen");
      expect(v.cage).toBe(15);
    }
    const v = makeCandidate(s, "date");
    v.cage = 30;
    expect(partnerFromVars(s, v)).toBeUndefined();
    // adult-only actions are locked for teens even with a teen partner
    const teen = makePartner(s, 15);
    expect(actionState(s, "rel-try-baby", teen.id).ok).toBe(false);
    expect(actionState(s, "rel-propose", teen.id).ok).toBe(false);
    expect(actionState(s, "rel-cheat", teen.id).ok).toBe(false);
    expect(actionState(s, "love-hookup").ok).toBe(false);
    // when one crosses 18 and the other doesn't, it ends
    teen.age = 17;
    s.player.age = 18;
    yearly("rel-romance").run(s);
    expect(teen.role).toBe("ex");
  });

  it("honors sexuality when generating dates", () => {
    const s = adult(61);
    s.player.sexuality = "gay";
    for (let i = 0; i < 60; i++) expect(makeCandidate(s, "app").cgender).toBe("male");
    s.player.sexuality = "straight";
    for (let i = 0; i < 60; i++) expect(makeCandidate(s, "app").cgender).toBe("female");
  });

  it("prison allows only calls, visits and letters", () => {
    const s = adult(71);
    const mom = peopleByRole(s, "mother")[0] ?? createPerson(s, { role: "mother", gender: "female", age: 55 });
    s.player.prison = { yearsLeft: 3, totalSentence: 3, security: "medium", crime: "Test", respect: 0, escapeAttemptedThisYear: false, appealed: false };
    expect(actionState(s, "rel-spend-time", mom.id).ok).toBe(false);
    expect(actionState(s, "rel-conversation", mom.id).ok).toBe(true);
    expect(actionState(s, "rel-visit", mom.id).ok).toBe(true);
    expect(actionState(s, "love-find-date").ok).toBe(false);
    expect(actionState(s, "rel-visit-all").ok).toBe(false);
  });

  it("dead NPCs and wrong roles are refused", () => {
    const s = adult(81);
    const pet = giftPet(s, "mutt")!;
    expect(actionState(s, "rel-compliment", pet.id).ok).toBe(false);
    expect(actionState(s, "pet-play", pet.id).ok).toBe(true);
    pet.alive = false;
    expect(actionState(s, "pet-play", pet.id).ok).toBe(false);
    expect(actionState(s, "rel-propose").ok).toBe(false);
  });
});

describe("template sweep", () => {
  it("every relationship action on every role leaves clean text", () => {
    for (const seed of [101, 202, 303]) {
      const s = adult(seed, 40);
      const sp = makePartner(s, 40);
      marry(s, sp);
      const kid = createChild(s, { age: 8, otherParentId: sp.id });
      createChild(s, { age: 20, otherParentId: sp.id });
      createPerson(s, { role: "grandson", gender: "male", age: 3, meta: { parentId: kid.id } });
      createPerson(s, { role: "friend", age: 40 });
      createPerson(s, { role: "ex", gender: "female", age: 41, relationship: 80 });
      createPerson(s, { role: "coworker", age: 33 });
      createPerson(s, { role: "brother", gender: "male", age: 37 });
      giftPet(s, "tiger");
      giftPet(s, "horse");
      const mine = ACTIONS.filter((a) => /^(rel-|love-|fert-|pet-)/.test(a.id));
      expect(mine.length).toBeGreaterThanOrEqual(40);
      for (let round = 0; round < 3; round++) {
        s.yearCounters = {};
        for (const a of mine) {
          for (const n of [undefined, ...Object.values(s.people)]) {
            if (!s.player.alive) break;
            if (actionState(s, a.id, n?.id).ok) runAction(s, a.id, n?.id, { shop: "breeder", idx: 1, tier: "kid" });
            // walk every visible choice of whatever popped up
            let g = 0;
            while (s.queue.length && g++ < 10) {
              const cur = currentEvent(s);
              if (!cur) {
                s.queue.shift();
                continue;
              }
              const vis = visibleChoices(cur.def, cur.ctx);
              resolveChoice(s, vis[(g + round) % Math.max(1, vis.length)]?.index ?? 0);
            }
          }
        }
        s.player.stats.health = 100;
        for (const sys of YEARLY.filter((y) => y.id.startsWith("rel-") || y.id === "pets")) sys.run(s);
      }
      assertCleanText(s);
      expect(Number.isFinite(s.player.money)).toBe(true);
      expect(JSON.parse(JSON.stringify(s)).player.first).toBe(s.player.first);
    }
  });

  it("all love and kids events render and resolve cleanly", async () => {
    const { EVENTS } = await import("@/engine/registry");
    const ids = Object.keys(EVENTS).filter((id) => /^(love-|kids-|rel-|pets-)/.test(id));
    expect(ids.filter((i) => i.startsWith("love-")).length).toBeGreaterThanOrEqual(30);
    expect(ids.filter((i) => i.startsWith("kids-")).length).toBeGreaterThanOrEqual(30);
    for (const id of ids) {
      for (let k = 0; k < 4; k++) {
        const s = adult(500 + k, id.includes("teen") && id.startsWith("love") ? 15 : 45);
        const sp = makePartner(s, s.player.age);
        if (s.player.age >= 18) marry(s, sp);
        const kid = createChild(s, { age: [1, 6, 15, 30][k], otherParentId: sp.id });
        createPerson(s, { role: "granddaughter", gender: "female", age: 5, meta: { parentId: kid.id } });
        createPerson(s, { role: "grandson", gender: "male", age: 15, meta: { parentId: kid.id } });
        createPerson(s, { role: "ex", gender: "female", age: s.player.age, relationship: 70 });
        giftPet(s, "tiger");
        const vars = { carrier: "player", other: sp.id, twins: k % 2, g1: "male", g2: "female", fling: "Rory", who: "Sam", born: s.player.age - 6 };
        queueEvent(s, id, id.startsWith("kids-") && !id.includes("grand") ? kid.id : undefined, vars);
        let g = 0;
        while (s.queue.length && g++ < 6) {
          const cur = currentEvent(s);
          if (!cur) {
            s.queue.shift();
            continue;
          }
          const vis = visibleChoices(cur.def, cur.ctx);
          resolveChoice(s, vis[k % Math.max(1, vis.length)]?.index ?? 0);
        }
        autoResolve(s);
        assertCleanText(s);
      }
    }
  });
});
