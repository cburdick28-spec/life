// Headless fuzz: play many full lives with random choices and assert the engine never breaks.
import { describe, expect, it } from "vitest";
import { ageUp, continueAsHeir, createLife, step } from "@/engine/game";
import { autoResolve } from "@/engine/events";
import { ACTIONS } from "@/engine/registry";
import { actionState, runAction } from "@/engine/actions";
import { int } from "@/engine/rng";
import { STAT_KEYS, type GameState } from "@/engine/types";

function assertSane(s: GameState) {
  for (const k of STAT_KEYS) {
    const v = s.player.stats[k];
    expect(Number.isFinite(v), `stat ${k}=${v}`).toBe(true);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThanOrEqual(100);
  }
  expect(Number.isFinite(s.player.money), `money=${s.player.money}`).toBe(true);
  for (const p of Object.values(s.people)) {
    expect(Number.isFinite(p.relationship)).toBe(true);
    expect(Number.isFinite(p.age)).toBe(true);
  }
  for (const y of s.log) for (const e of y.entries) {
    expect(e.text, "log text has unfilled template").not.toMatch(/\{(name|npc|role|he|him|his|He|His|city|country)\}/);
    expect(e.text).not.toMatch(/undefined|NaN/);
  }
}

/** Try a few random actions each year, then age up. */
function playYear(s: GameState): GameState {
  let st = s;
  const tries = int(st, 0, 4);
  for (let i = 0; i < tries; i++) {
    const a = ACTIONS[int(st, 0, Math.max(0, ACTIONS.length - 1))];
    if (!a) break;
    // pick an npc for per-person actions
    const npcs = Object.values(st.people).filter((p) => p.alive);
    const npc = npcs.length ? npcs[int(st, 0, npcs.length - 1)] : undefined;
    if (actionState(st, a.id, npc?.id).ok) st = step(st, (d) => runAction(d, a.id, npc?.id));
    st = step(st, (d) => autoResolve(d));
  }
  st = step(st, (d) => {
    autoResolve(d);
    d.notices = [];
    ageUp(d);
    autoResolve(d);
  });
  return st;
}

describe("engine fuzz", () => {
  it("plays 150 full lives without crashing", () => {
    let maxAge = 0;
    for (let i = 0; i < 150; i++) {
      let s = createLife({ seed: 1000 + i });
      let guard = 0;
      while (s.player.alive && guard++ < 140) {
        s = playYear(s);
        assertSane(s);
      }
      expect(s.player.alive, `life ${i} never ended`).toBe(false);
      expect(s.dead).toBeTruthy();
      maxAge = Math.max(maxAge, s.player.age);
      // serializable
      const round = JSON.parse(JSON.stringify(s));
      expect(round.player.first).toBe(s.player.first);
    }
    expect(maxAge).toBeLessThan(140);
  });

  it("continues through 4 generations", () => {
    let s = createLife({ seed: 42 });
    for (let gen = 0; gen < 4; gen++) {
      let guard = 0;
      while (s.player.alive && guard++ < 140) s = playYear(s);
      if (!s.dead || !s.dead.heirs.length) break;
      s = continueAsHeir(s, s.dead.heirs[0]);
      expect(s.player.alive).toBe(true);
      expect(s.legacy.generation).toBe(gen + 2);
      assertSane(s);
    }
  });
});
