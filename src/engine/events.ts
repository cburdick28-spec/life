// Event engine: picking random yearly events, queueing popups, resolving choices.
import { ctxOf, fillText, log, nextId, pickNpc } from "./core";
import { applyEffects } from "./effects";
import { EVENTS } from "./registry";
import { int, pickWeighted } from "./rng";
import type { ChoiceDef, Ctx, EventDef, GameState, PendingEvent, Person } from "./types";

const DEFAULT_WEIGHT = 10;

function weightOf(def: { weight?: number | ((c: Ctx) => number) }, ctx: Ctx): number {
  if (def.weight === undefined) return DEFAULT_WEIGHT;
  return typeof def.weight === "number" ? def.weight : def.weight(ctx);
}

/** Static checks that don't need an NPC. */
function baseEligible(s: GameState, def: EventDef): boolean {
  const p = s.player;
  if (def.manual) return false;
  if (def.minAge !== undefined && p.age < def.minAge) return false;
  if (def.maxAge !== undefined && p.age > def.maxAge) return false;
  if (def.once && s.eventHistory[def.id] !== undefined) return false;
  if (def.cooldown !== undefined && s.eventHistory[def.id] !== undefined && p.age - s.eventHistory[def.id] < def.cooldown)
    return false;
  if (p.prison && !def.inPrison) return false;
  if (def.mature && !s.settings.matureEvents) return false;
  return true;
}

/** Binds an NPC (if the event needs one) and checks `when`. Returns ctx or null. */
export function bindEvent(s: GameState, def: EventDef, npcId?: string, vars: Record<string, string | number> = {}): Ctx | null {
  let npc: Person | undefined;
  if (npcId) {
    npc = s.people[npcId];
    if (!npc || !npc.alive) npc = undefined;
  }
  if (!npc && def.npc) {
    npc = pickNpc(s, def.npc);
    if (!npc) return null;
  }
  const ctx = ctxOf(s, npc, { ...vars });
  if (def.when) {
    try {
      if (!def.when(ctx)) return null;
    } catch {
      return null;
    }
  }
  return ctx;
}

export function queueEvent(s: GameState, eventId: string, npcId?: string, vars: Record<string, string | number> = {}): boolean {
  const def = EVENTS[eventId];
  if (!def) {
    console.warn(`queueEvent: unknown event ${eventId}`);
    return false;
  }
  const ctx = bindEvent(s, def, npcId, vars);
  if (!ctx) return false;
  s.eventHistory[def.id] = s.player.age;
  if (!def.choices || def.choices.length === 0) {
    firePassive(ctx, def);
    return true;
  }
  s.queue.push({ uid: nextId(s, "e"), eventId, npcId: ctx.npc?.id, vars: ctx.vars });
  return true;
}

function firePassive(ctx: Ctx, def: EventDef) {
  const text = fillText(typeof def.text === "function" ? def.text(ctx) : def.text, ctx);
  const report = applyEffects(ctx, def.effects);
  log(ctx.s, text, def.tone ?? "neutral", { deltas: report.deltas, money: report.money || undefined });
}

/** Called once per birthday after systems ran. */
export function rollYearEvents(s: GameState) {
  const all = Object.values(EVENTS).filter((d) => baseEligible(s, d));
  const popups = all.filter((d) => d.choices && d.choices.length);
  const passives = all.filter((d) => !d.choices || !d.choices.length);

  const popupCount = pickWeighted(s, [0, 1, 1, 2, 2, 3], () => 1) ?? 1;
  const passiveCount = int(s, 1, 3);

  const fire = (pool: EventDef[], count: number) => {
    const used = new Set<string>();
    let attempts = 0;
    let fired = 0;
    while (fired < count && attempts < count * 6) {
      attempts++;
      const ctxBase = ctxOf(s);
      const def = pickWeighted(
        s,
        pool.filter((d) => !used.has(d.id)),
        (d) => {
          try {
            return weightOf(d, ctxBase);
          } catch {
            return 0;
          }
        },
      );
      if (!def) break;
      used.add(def.id);
      if (queueEvent(s, def.id)) fired++;
    }
  };
  fire(popups, popupCount);
  fire(passives, passiveCount);
}

/** Fire due scheduled (consequence) events. */
export function runScheduled(s: GameState) {
  const due = s.scheduled.filter((x) => x.atAge <= s.player.age);
  s.scheduled = s.scheduled.filter((x) => x.atAge > s.player.age);
  for (const d of due) {
    const def = EVENTS[d.eventId];
    if (!def) continue;
    if (s.player.prison && !def.inPrison) {
      // try again after release
      s.scheduled.push({ ...d, atAge: s.player.age + 1 });
      continue;
    }
    if (queueEvent(s, d.eventId, d.npcId, d.vars ?? {})) s.player.flags.echoSeen = true;
  }
}

export function currentEvent(s: GameState): { pending: PendingEvent; def: EventDef; ctx: Ctx } | null {
  const pending = s.queue[0];
  if (!pending) return null;
  const def = EVENTS[pending.eventId];
  if (!def) return null;
  const npc = pending.npcId ? s.people[pending.npcId] : undefined;
  return { pending, def, ctx: ctxOf(s, npc, { ...pending.vars }) };
}

export function visibleChoices(def: EventDef, ctx: Ctx): { choice: ChoiceDef; index: number }[] {
  return (def.choices ?? [])
    .map((choice, index) => ({ choice, index }))
    .filter(({ choice }) => {
      try {
        return !choice.when || choice.when(ctx);
      } catch {
        return false;
      }
    });
}

export function eventText(def: EventDef, ctx: Ctx): string {
  return fillText(typeof def.text === "function" ? def.text(ctx) : def.text, ctx);
}

/**
 * Karma quietly bends fate: high karma makes "good" outcomes likelier and "bad" ones rarer.
 * karma 100 → good ×1.35, bad ×0.7. karma 0 → good ×0.7, bad ×1.35.
 */
export function karmaTilt(s: GameState, tone?: string): number {
  const k = (s.player.hidden.karma - 50) / 50; // -1..1
  if (tone === "good") return 1 + k * (k > 0 ? 0.35 : 0.3);
  if (tone === "bad") return 1 - k * (k > 0 ? 0.3 : 0.35);
  return 1;
}

/** Resolve the first queued popup with the given choice index. Mutates s. */
export function resolveChoice(s: GameState, choiceIndex: number) {
  const cur = currentEvent(s);
  if (!cur) {
    s.queue.shift();
    return;
  }
  const { def, ctx } = cur;
  s.queue.shift();
  const choice = def.choices?.[choiceIndex];
  if (!choice) return;
  const outcome = pickWeighted(s, choice.outcomes, (o) => {
    let w: number;
    if (o.weight === undefined) w = 1;
    else {
      try {
        w = typeof o.weight === "number" ? o.weight : o.weight(ctx);
      } catch {
        w = 0;
      }
    }
    return w * karmaTilt(s, o.tone);
  });
  if (!outcome) return;
  const text = fillText(typeof outcome.text === "function" ? outcome.text(ctx) : outcome.text, ctx);
  const report = applyEffects(ctx, outcome.effects);
  log(s, text, outcome.tone ?? "neutral", { deltas: report.deltas, money: report.money || undefined });
  s.notices.push({
    title: fillText(def.title ?? def.tag ?? "Result", ctx),
    text,
    emoji: def.emoji,
    tone: outcome.tone,
    deltas: report.deltas,
    money: report.money || undefined,
  });
  if (outcome.then) queueEvent(s, outcome.then, ctx.npc?.id, ctx.vars);
}

/** Auto-pick a random visible choice (used by auto-resolve setting). */
export function autoResolve(s: GameState) {
  let guard = 0;
  while (s.queue.length && guard++ < 20 && s.player.alive) {
    const cur = currentEvent(s);
    if (!cur) {
      s.queue.shift();
      continue;
    }
    const vis = visibleChoices(cur.def, cur.ctx);
    if (!vis.length) {
      s.queue.shift();
      continue;
    }
    const pickIdx = vis[int(s, 0, vis.length - 1)].index;
    resolveChoice(s, pickIdx);
  }
}
