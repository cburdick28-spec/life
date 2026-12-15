// Core engine contracts: death formula, JSON cards, Try Again determinism, pipeline order.
import { describe, expect, it } from "vitest";
import { ageUp, createLife, step } from "@/engine/game";
import { deathChance } from "@/engine/death";
import { compileCard, stageOf, type JsonCard } from "@/engine/conditions";
import { EVENTS, YEARLY } from "@/engine/registry";
import { ctxOf } from "@/engine/core";
import starter from "@/content/cards/starter.json";

describe("death formula (design doc)", () => {
  it("matches p = 0.0001·e^(0.085·age) at neutral health/karma", () => {
    // health 70 (no modifier), karma 50 → ×(1.2 − 0.2) = ×1.0, life expectancy 78 → no shift
    expect(deathChance(80, 70, 50, 78)).toBeCloseTo(0.0001 * Math.exp(0.085 * 80), 6);
  });
  it("applies the low-health modifier 1 + (50 − health)/25", () => {
    const base = deathChance(60, 50, 50, 78);
    expect(deathChance(60, 30, 50, 78)).toBeCloseTo(base * (1 + 20 / 25), 6);
  });
  it("applies the karma modifier 1.2 − karma/250", () => {
    const k0 = deathChance(70, 70, 0, 78);
    const k100 = deathChance(70, 70, 100, 78);
    expect(k0 / k100).toBeCloseTo(1.2 / 0.8, 5);
  });
  it("caps at 25% while health ≥ 90, and is certain at 125", () => {
    expect(deathChance(115, 95, 50, 78)).toBeLessThanOrEqual(0.25);
    expect(deathChance(115, 60, 50, 78)).toBeGreaterThan(0.25);
    expect(deathChance(125, 100, 100, 78)).toBe(1);
  });
});

describe("JSON event cards", () => {
  it("all starter cards compile and are registered", () => {
    const cards = starter as JsonCard[];
    expect(cards.length).toBeGreaterThanOrEqual(20);
    for (const c of cards) {
      expect(() => compileCard(c)).not.toThrow();
      expect(EVENTS[c.id]).toBeTruthy();
    }
    const stages = new Set(cards.map((c) => (c.stage ? c.stage : stageOf(c.minAge ?? 18))));
    for (const st of ["infant", "child", "teen", "adult", "elder"]) expect(stages.has(st as never)).toBe(true);
  });
  it("conditions filter by stats", () => {
    const def = compileCard({ id: "t-cond", text: "x", if: [{ stat: "smarts", gte: 90 }] });
    const s = createLife({ seed: 1, stats: { smarts: 95 } });
    expect(def.when!(ctxOf(s))).toBe(true);
    s.player.stats.smarts = 10;
    expect(def.when!(ctxOf(s))).toBe(false);
  });
});

describe("Try Again", () => {
  it("same seed + options gives the same birth", () => {
    const a = createLife({ seed: 777, country: "es" });
    const b = createLife({ ...(a.origin!.opts as object), seed: a.origin!.seed });
    expect(b.player.first).toBe(a.player.first);
    expect(b.player.stats).toEqual(a.player.stats);
    expect(Object.keys(b.people).length).toBe(Object.keys(a.people).length);
  });
});

describe("ageUp pipeline", () => {
  it("systems are registered and sorted by order", () => {
    expect(YEARLY.length).toBeGreaterThan(2);
    for (let i = 1; i < YEARLY.length; i++) expect(YEARLY[i].order).toBeGreaterThanOrEqual(YEARLY[i - 1].order);
  });
  it("advances exactly one year and refuses while a popup is pending", () => {
    let s = createLife({ seed: 5 });
    s = step(s, (d) => ageUp(d));
    expect(s.player.age).toBe(1);
    expect(s.year).toBe(2027);
    s = step(s, (d) => {
      d.queue.push({ uid: "x", eventId: "card-infant-bath", vars: {} });
    });
    s = step(s, (d) => ageUp(d));
    expect(s.player.age).toBe(1);
  });
  it("step() returns a new object and leaves the old state untouched", () => {
    const a = createLife({ seed: 9 });
    const b = step(a, (d) => ageUp(d));
    expect(a.player.age).toBe(0);
    expect(b.player.age).toBe(1);
  });
});
