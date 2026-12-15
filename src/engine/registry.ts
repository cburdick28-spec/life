// Central registries. Content and system modules register into these at import time.
import type { ActionDef, Ctx, EventDef, GameState } from "./types";

export const EVENTS: Record<string, EventDef> = {};
export const ACTIONS: ActionDef[] = [];

export interface YearlySystem {
  id: string;
  /** lower runs first. Core order: 10 npcs, 20 education, 30 career, 40 money/assets, 50 health, 60 prison, 70 fame, 80 misc */
  order: number;
  run: (s: GameState) => void;
}
export const YEARLY: YearlySystem[] = [];

export interface AchievementDef {
  id: string;
  name: string;
  emoji: string;
  description: string;
  check: (s: GameState) => boolean;
}
export const ACHIEVEMENTS: AchievementDef[] = [];

export function registerEvents(defs: EventDef[]) {
  for (const d of defs) {
    if (EVENTS[d.id]) {
      // Duplicate ids are a content bug. Fail loudly in dev/test.
      throw new Error(`Duplicate event id: ${d.id}`);
    }
    EVENTS[d.id] = d;
  }
}

export function registerActions(defs: ActionDef[]) {
  for (const d of defs) {
    if (ACTIONS.some((a) => a.id === d.id)) throw new Error(`Duplicate action id: ${d.id}`);
    ACTIONS.push(d);
  }
}

export function registerYearly(sys: YearlySystem) {
  if (YEARLY.some((y) => y.id === sys.id)) throw new Error(`Duplicate yearly system: ${sys.id}`);
  YEARLY.push(sys);
  YEARLY.sort((a, b) => a.order - b.order);
}

export function registerAchievements(defs: AchievementDef[]) {
  for (const d of defs) {
    if (ACHIEVEMENTS.some((a) => a.id === d.id)) throw new Error(`Duplicate achievement: ${d.id}`);
    ACHIEVEMENTS.push(d);
  }
}

/** Actions for a menu group, filtered by age / when. */
export function actionsFor(group: string, ctx: Ctx): ActionDef[] {
  const age = ctx.p.age;
  return ACTIONS.filter(
    (a) =>
      a.group === group &&
      (a.minAge === undefined || age >= a.minAge) &&
      (a.maxAge === undefined || age <= a.maxAge) &&
      (!a.when || a.when(ctx)),
  );
}
