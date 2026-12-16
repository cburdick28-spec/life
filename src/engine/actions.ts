// Running menu actions with age / per-year limits.
import { bump, ctxOf, used } from "./core";
import { ACTIONS } from "./registry";
import type { Ctx, GameState } from "./types";

const keyOf = (id: string, npcId?: string) => (npcId ? `act:${id}:${npcId}` : `act:${id}`);

export function actionState(s: GameState, id: string, npcId?: string): { ok: boolean; reason?: string } {
  const a = ACTIONS.find((x) => x.id === id);
  if (!a) return { ok: false, reason: "Unknown action" };
  const npc = npcId ? s.people[npcId] : undefined;
  const ctx = ctxOf(s, npc);
  if (!s.player.alive) return { ok: false, reason: "You're dead" };
  if (a.minAge !== undefined && s.player.age < a.minAge) return { ok: false, reason: `Age ${a.minAge}+` };
  if (a.maxAge !== undefined && s.player.age > a.maxAge) return { ok: false, reason: "Too old" };
  if (a.perYear !== undefined && used(s, keyOf(id, npcId)) >= a.perYear) return { ok: false, reason: "Done for this year" };
  try {
    if (a.when && !a.when(ctx)) return { ok: false, reason: "Not available right now" };
  } catch {
    return { ok: false, reason: "Unavailable" };
  }
  let dis: string | false | undefined;
  try {
    dis = a.disabled?.(ctx);
  } catch {
    dis = "Unavailable";
  }
  if (dis) return { ok: false, reason: dis };
  return { ok: true };
}

/** Run an action by id. Mutates s (call inside step/act). */
export function runAction(s: GameState, id: string, npcId?: string, vars: Ctx["vars"] = {}) {
  const a = ACTIONS.find((x) => x.id === id);
  if (!a) return;
  const st = actionState(s, id, npcId);
  if (!st.ok) {
    s.notices.push({ title: a.label, text: st.reason ?? "Not available.", emoji: a.emoji, tone: "neutral" });
    return;
  }
  if (a.perYear !== undefined) bump(s, keyOf(id, npcId));
  const npc = npcId ? s.people[npcId] : undefined;
  a.run(ctxOf(s, npc, { ...vars }));
}
