// Regression tests for bugs found in the independent review.
import { describe, expect, it } from "vitest";
import { continueAsHeir, createLife, queueEvent, resolveChoice, step } from "@/engine/game";
import { createPerson } from "@/engine/core";
import { actionState } from "@/engine/actions";
import { murderTargetReason } from "@/systems/crime";
import { hitmanReason } from "@/systems/mafia";
import type { GameState } from "@/engine/types";

function deadParentWithKid(): { s: GameState; kidId: string; exId: string; spouseId: string } {
  const s = createLife({ seed: 321, gender: "male" });
  s.player.age = 60;
  const ex = createPerson(s, { role: "exspouse", gender: "female", age: 58 });
  const spouse = createPerson(s, { role: "spouse", gender: "female", age: 50 });
  const kid = createPerson(s, { role: "son", gender: "male", age: 9, meta: { otherParentId: ex.id } });
  s.player.alive = false;
  s.player.causeOfDeath = "test";
  return { s, kidId: kid.id, exId: ex.id, spouseId: spouse.id };
}

describe("review regressions", () => {
  it("heir's real other parent becomes mother; the new spouse becomes stepmother", () => {
    const { s, kidId, exId, spouseId } = deadParentWithKid();
    const next = continueAsHeir(s, kidId);
    expect(next.people[exId].role).toBe("mother");
    expect(next.people[spouseId].role).toBe("stepmother");
  });

  it("a minor heir never inherits a mortgage", () => {
    const { s, kidId } = deadParentWithKid();
    s.player.money = 1_000;
    s.assets.push({ id: "h1", kind: "house", name: "House", emoji: "🏠", purchasePrice: 400_000, value: 420_000, condition: 80, yearBought: 2030, mortgage: { balance: 350_000, yearlyPayment: 20_000, yearsLeft: 20 }, meta: {} });
    const next = continueAsHeir(s, kidId);
    expect(next.assets.every((a) => !a.mortgage || a.mortgage.balance <= 0)).toBe(true);
    expect(next.player.money).toBeGreaterThanOrEqual(0);
  });

  it("continueAsHeir does not mutate the old state", () => {
    const { s, kidId } = deadParentWithKid();
    const rng = s.rng;
    continueAsHeir(s, kidId);
    expect(s.rng).toBe(rng);
  });

  it("children can never be murder or hitman targets", () => {
    const s = createLife({ seed: 9 });
    s.player.age = 30;
    s.player.money = 10_000_000;
    const kid = createPerson(s, { role: "son", age: 6 });
    expect(murderTargetReason(kid)).toBeTruthy();
    expect(hitmanReason(s.player, kid)).toBeTruthy();
  });

  it("actions hidden by `when` can't be run directly", () => {
    let s = createLife({ seed: 77 });
    s = step(s, (d) => {
      d.player.age = 30;
      d.player.prison = { yearsLeft: 3, totalSentence: 3, security: "medium", crime: "test", respect: 0, escapeAttemptedThisYear: false, appealed: false };
    });
    expect(actionState(s, "fin-move-out").ok).toBe(false);
  });
});

import { ageUp } from "@/engine/game";
import { runAction } from "@/engine/actions";
import { startHobby, skillOf } from "@/systems/hobbies";
import { addGoal } from "@/systems/goals";
import { GUARD_SPEED, generateMaze, startEscape, distract, escapeMove } from "@/systems/maze";

describe("new gameplay", () => {
  it("hobbies level up with practice and cap at 4 sessions a year", () => {
    let s = createLife({ seed: 404 });
    s = step(s, (d) => {
      d.player.age = 15;
      startHobby(d, "chess");
    });
    const before = skillOf(s.player, "chess");
    for (let i = 0; i < 6; i++) s = step(s, (d) => runAction(d, "hobby-practice", undefined, { hobby: "chess" }));
    expect(skillOf(s.player, "chess")).toBeGreaterThan(before);
    expect(s.yearCounters["hobby:chess"]).toBe(4);
  });

  it("goals complete and pay out happiness", () => {
    let s = createLife({ seed: 405 });
    s = step(s, (d) => {
      d.player.age = 20;
      d.player.stats.happiness = 50;
      addGoal(d, "homeowner");
      d.assets.push({ id: "h", kind: "house", name: "Hut", emoji: "🏠", purchasePrice: 1, value: 1, condition: 50, yearBought: 2040, meta: {} });
    });
    expect(s.player.goals?.done).toContain("homeowner");
    expect(s.player.stats.happiness).toBeGreaterThanOrEqual(65);
  });

  it("goal prompt fires at 16 with filled labels", () => {
    let s = createLife({ seed: 406 });
    s = step(s, (d) => {
      d.player.age = 15;
      d.queue = [];
    });
    s = step(s, (d) => ageUp(d));
    const q = s.queue.find((x) => x.eventId === "goals-coming-of-age");
    expect(q).toBeTruthy();
    expect(String(q!.vars.goal0)).not.toMatch(/\{/);
  });

  it("escape: distraction freezes the guard for 3 moves; min security guard is slow", () => {
    const m = generateMaze(7, 5, false);
    let st = startEscape(m, GUARD_SPEED.minimum, 1);
    st = distract(st);
    const g = st.guard;
    st = escapeMove(st, null);
    st = escapeMove(st, null);
    st = escapeMove(st, null);
    expect(st.guard).toEqual(g);
    expect(st.distractions).toBe(0);
  });
});

import { readFileSync } from "node:fs";
import { EVENTS } from "@/engine/registry";
import { activeArcs } from "@/content/events/arcs";

describe("story arcs", () => {
  it("every chapter an arc schedules exists", () => {
    const src = readFileSync("src/content/events/arcs.ts", "utf8");
    const refs = [...src.matchAll(/next\("(\w+)", "(\w+)"/g)].map((m) => `arc-${m[1]}-${m[2]}`);
    expect(refs.length).toBeGreaterThan(15);
    for (const id of refs) expect(EVENTS[id], id).toBeTruthy();
  });

  it("an arc plays through from start to ending", () => {
    let s = createLife({ seed: 999 });
    s = step(s, (d) => {
      d.player.age = 25;
      d.player.money = 50_000;
    });
    // force-start the startup arc and always pick the first visible choice
    s = step(s, (d) => {
      queueEvent(d, "arc-startup-start");
    });
    expect(s.queue[0]?.eventId).toBe("arc-startup-start");
    let guard = 0;
    while (guard++ < 30 && s.player.flags["arcDone:startup"] === undefined) {
      if (s.queue.length) s = step(s, (d) => resolveChoice(d, 0));
      else s = step(s, (d) => {
        d.notices = [];
        d.queue = d.queue.filter((q) => q.eventId.startsWith("arc-"));
        ageUp(d);
        d.queue = d.queue.filter((q) => q.eventId.startsWith("arc-"));
      });
    }
    expect(s.player.flags["arcDone:startup"]).toBeTruthy();
    expect(activeArcs(s.player)).not.toContain("startup");
    for (const y of s.log) for (const e of y.entries) expect(e.text).not.toMatch(/\{\w+\}/);
  });
});
