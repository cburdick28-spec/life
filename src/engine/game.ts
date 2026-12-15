// Public engine facade used by the UI. Every mutation goes through `step` (clone -> mutate -> finalize).
import "./systems"; // registers all yearly systems, actions
import "../content"; // registers all events, achievements
import { checkAchievements } from "./life";
import { buildDeathSummary } from "./death";
import type { GameState } from "./types";

export { ageUp } from "./life";
export { createLife } from "./create";
export { continueAsHeir } from "./death";
export { resolveChoice, currentEvent, visibleChoices, eventText, queueEvent } from "./events";

export function clone<T>(x: T): T {
  return structuredClone(x);
}

/** Run a mutation on a copy of the state and return the new state. */
export function step(state: GameState, fn: (s: GameState) => void): GameState {
  const s = clone(state);
  try {
    fn(s);
  } catch (e) {
    console.error("step failed", e);
    s.notices.push({ title: "Oops", text: "Something went wrong with that action. Your game is safe.", emoji: "⚠️", tone: "bad" });
  }
  finalize(s);
  return s;
}

export function finalize(s: GameState) {
  if (!s.player.alive && !s.dead) s.dead = buildDeathSummary(s);
  if (s.player.alive) checkAchievements(s);
  // keep the notice stack small
  if (s.notices.length > 8) s.notices = s.notices.slice(-8);
}
