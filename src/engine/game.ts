// Public engine facade used by the UI. Every mutation goes through `step`:
// Immer draft → mutate → finalize. Unchanged branches are shared (fast), changed ones are new.
import { produce, setAutoFreeze } from "immer";
import "@/systems"; // registers all yearly systems, actions
import "../content"; // registers all events, achievements
import { checkAchievements } from "./ageUp";
import { buildDeathSummary } from "./death";
import { progressChallenge } from "../content/challenges";
import { checkGoals } from "@/systems/goals";
import type { GameState } from "./types";

// Saves are plain JSON and the engine only mutates inside `step`, so we skip deep-freezing for speed.
setAutoFreeze(false);

export { ageUp } from "./ageUp";
export { createLife } from "./state";
export { continueAsHeir } from "./death";
export { resolveChoice, currentEvent, visibleChoices, eventText, queueEvent } from "./events";

export function clone<T>(x: T): T {
  return structuredClone(x);
}

/** Run a mutation on a draft of the state and return the next state. Never throws. */
export function step(state: GameState, fn: (s: GameState) => void): GameState {
  try {
    return produce(state, (draft) => {
      fn(draft as GameState);
      finalize(draft as GameState);
    });
  } catch (e) {
    console.error("step failed", e);
    // fall back to the previous state plus an apology card
    return produce(state, (draft) => {
      draft.notices.push({ title: "Oops", text: "Something went wrong with that action. Your game is safe.", emoji: "⚠️", tone: "bad" });
    });
  }
}

export function finalize(s: GameState) {
  if (!s.player.alive && !s.dead) s.dead = buildDeathSummary(s);
  if (s.player.alive) checkAchievements(s);
  progressChallenge(s);
  checkGoals(s);
  // keep the notice stack small
  if (s.notices.length > 8) s.notices = s.notices.slice(-8);
}
