// Effects: the declarative outcome language shared by events, JSON cards and actions.
// applyEffects() turns Effect[] into state changes; result() is the standard way to finish an action.
import { addMoney, addRel, addStat, clamp, createPerson, fillText, fmtMoney, hooks, log } from "./core";
import { roll } from "./rng";
import type { Ctx, Effect, GameState, LogEntry, Player, StatKey } from "./types";


export interface EffectReport {
  deltas: Partial<Record<StatKey, number>>;
  money: number;
}

export function applyEffects(ctx: Ctx, effects: Effect[] | undefined): EffectReport {
  const report: EffectReport = { deltas: {}, money: 0 };
  if (!effects) return report;
  const { s, npc } = ctx;
  const p: Player = s.player;
  for (const e of effects) {
    if ("stat" in e) {
      const real = addStat(s, e.stat, roll(s, e.d));
      report.deltas[e.stat] = (report.deltas[e.stat] ?? 0) + real;
    } else if ("hidden" in e) {
      p.hidden[e.hidden] = clamp(p.hidden[e.hidden] + roll(s, e.d));
    } else if ("money" in e) {
      const m = roll(s, e.money);
      addMoney(s, m);
      report.money += m;
    } else if ("rel" in e) {
      if (npc) addRel(npc, roll(s, e.rel));
    } else if ("npcStat" in e) {
      if (npc) npc.stats[e.npcStat] = clamp(npc.stats[e.npcStat] + roll(s, e.d));
    } else if ("flag" in e) {
      p.flags[e.flag] = e.value ?? true;
    } else if ("unflag" in e) {
      delete p.flags[e.unflag];
    } else if ("stress" in e) {
      p.stress = clamp((p.stress ?? 0) + roll(s, e.stress));
    } else if ("fame" in e) {
      p.fame.fame = clamp(p.fame.fame + roll(s, e.fame));
    } else if ("followers" in e) {
      p.fame.followers = Math.max(0, p.fame.followers + roll(s, e.followers));
    } else if ("prison" in e) {
      hooks.sendToPrison(s, roll(s, e.prison), e.crime);
    } else if ("record" in e) {
      p.criminalRecord.push({ crime: e.record, age: p.age, sentence: 0 });
    } else if ("disease" in e) {
      hooks.contract(s, e.disease);
    } else if ("cure" in e) {
      p.diseases = p.diseases.filter((d) => d.id !== e.cure);
    } else if ("die" in e) {
      hooks.kill(s, e.die);
    } else if ("npcDie" in e) {
      if (npc) hooks.killNpc(s, npc, e.npcDie);
    } else if ("schedule" in e) {
      s.scheduled.push({
        eventId: e.schedule,
        atAge: p.age + Math.max(1, roll(s, e.inYears)),
        npcId: e.keepNpc && npc ? npc.id : undefined,
      });
    } else if ("endRelationship" in e) {
      if (npc) hooks.endRelationship(s, npc);
    } else if ("addPerson" in e) {
      const np = createPerson(s, e.addPerson);
      ctx.vars.newPerson = np.first;
    } else if ("fn" in e) {
      e.fn(ctx);
    }
  }
  return report;
}

/**
 * The standard way for an action to finish: applies effects, writes the journal line,
 * and pops a result card. Text supports the same {templates} as events.
 */
export function result(
  ctx: Ctx,
  opts: { title: string; text: string; emoji?: string; effects?: Effect[]; tone?: LogEntry["tone"]; silent?: boolean },
): EffectReport {
  const text = fillText(opts.text, ctx);
  const report = applyEffects(ctx, opts.effects);
  log(ctx.s, text, opts.tone ?? "neutral", { deltas: report.deltas, money: report.money || undefined });
  if (!opts.silent) {
    ctx.s.notices.push({
      title: opts.title,
      text,
      emoji: opts.emoji,
      tone: opts.tone,
      deltas: report.deltas,
      money: report.money || undefined,
    });
  }
  return report;
}

/** Pop a result card without writing to the journal. */
export function notify(s: GameState, title: string, text: string, emoji?: string, tone?: LogEntry["tone"]) {
  s.notices.push({ title, text, emoji, tone });
}

export function describeDeltas(report: EffectReport): string {
  const parts: string[] = [];
  const emo: Record<StatKey, string> = { happiness: "😊", health: "❤️", smarts: "🧠", looks: "✨" };
  for (const [k, v] of Object.entries(report.deltas) as [StatKey, number][]) {
    if (!v) continue;
    parts.push(`${emo[k]} ${v > 0 ? "+" : ""}${v}`);
  }
  if (report.money) parts.push(`💵 ${report.money > 0 ? "+" : ""}${fmtMoney(report.money)}`);
  return parts.join("  ");
}

