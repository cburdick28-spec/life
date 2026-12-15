// Declarative conditions for JSON event cards (Reigns-style deck).
// Cards written as plain JSON compile into EventDefs, so event packs can be data, shared, and modded.
import { children, counter, partner, peopleByRole } from "./core";
import type { ChoiceDef, Ctx, Effect, EventDef, HiddenKey, LogEntry, NpcPick, OutcomeDef, StatKey } from "./types";

export type Stage = "infant" | "child" | "teen" | "adult" | "elder";
export const STAGE_AGES: Record<Stage, [number, number]> = {
  infant: [0, 2],
  child: [3, 12],
  teen: [13, 17],
  adult: [18, 64],
  elder: [65, 200],
};

export function stageOf(age: number): Stage {
  if (age <= 2) return "infant";
  if (age <= 12) return "child";
  if (age <= 17) return "teen";
  if (age <= 64) return "adult";
  return "elder";
}

interface Cmp {
  lt?: number;
  lte?: number;
  gt?: number;
  gte?: number;
  eq?: number;
}

/** One JSON condition. All listed keys in one object must pass. */
export interface Condition extends Cmp {
  stat?: StatKey;
  hidden?: HiddenKey;
  /** stress, money, fame, followers, karma-free numeric reads */
  value?: "stress" | "money" | "fame" | "followers" | "age";
  /** lifetime counter, e.g. "crimes" */
  counter?: string;
  flag?: string;
  notFlag?: string;
  has?: "partner" | "spouse" | "children" | "job" | "pet" | "degree" | "license" | "record" | "siblings";
  lacks?: "partner" | "spouse" | "children" | "job" | "pet" | "degree" | "license" | "record" | "siblings";
  school?: string;
  gender?: "male" | "female";
  country?: string;
  royal?: boolean;
  chance?: number;
}

function cmp(v: number, c: Cmp): boolean {
  if (c.lt !== undefined && !(v < c.lt)) return false;
  if (c.lte !== undefined && !(v <= c.lte)) return false;
  if (c.gt !== undefined && !(v > c.gt)) return false;
  if (c.gte !== undefined && !(v >= c.gte)) return false;
  if (c.eq !== undefined && v !== c.eq) return false;
  return true;
}

function has(ctx: Ctx, what: NonNullable<Condition["has"]>): boolean {
  const { s, p } = ctx;
  switch (what) {
    case "partner":
      return !!partner(s);
    case "spouse":
      return peopleByRole(s, "spouse").length > 0;
    case "children":
      return children(s).length > 0;
    case "job":
      return !!p.career;
    case "pet":
      return peopleByRole(s, "pet").length > 0;
    case "degree":
      return p.education.degrees.length > 0;
    case "license":
      return p.driversLicense;
    case "record":
      return p.criminalRecord.length > 0;
    case "siblings":
      return peopleByRole(s, ["brother", "sister"]).length > 0;
  }
}

export function checkCondition(ctx: Ctx, c: Condition): boolean {
  const { p, s } = ctx;
  if (c.stat && !cmp(p.stats[c.stat], c)) return false;
  if (c.hidden && !cmp(p.hidden[c.hidden], c)) return false;
  if (c.value) {
    const v = { stress: p.stress ?? 0, money: p.money, fame: p.fame.fame, followers: p.fame.followers, age: p.age }[c.value];
    if (!cmp(v, c)) return false;
  }
  if (c.counter && !cmp(counter(s, c.counter), c)) return false;
  if (c.flag && !p.flags[c.flag]) return false;
  if (c.notFlag && p.flags[c.notFlag]) return false;
  if (c.has && !has(ctx, c.has)) return false;
  if (c.lacks && has(ctx, c.lacks)) return false;
  if (c.school && p.education.stage !== c.school) return false;
  if (c.gender && p.gender !== c.gender) return false;
  if (c.country && p.country !== c.country) return false;
  if (c.royal !== undefined && !!p.royalty !== c.royal) return false;
  return true;
}

export function checkAll(ctx: Ctx, conds?: Condition[]): boolean {
  if (!conds || !conds.length) return true;
  return conds.every((c) => checkCondition(ctx, c));
}

// ---------- JSON card format ----------

export type JsonEffect = Exclude<Effect, { fn: unknown }>;

export interface JsonOutcome {
  weight?: number;
  /** add (stat / per) to the weight, e.g. { stat: "smarts", per: 25 } */
  weightBy?: { stat?: StatKey; hidden?: HiddenKey; per: number };
  text: string;
  tone?: LogEntry["tone"];
  effects?: JsonEffect[];
  then?: string;
}

export interface JsonChoice {
  label: string;
  emoji?: string;
  if?: Condition[];
  outcomes: JsonOutcome[];
}

export interface JsonCard {
  id: string;
  tag?: string;
  title?: string;
  emoji?: string;
  stage?: Stage;
  minAge?: number;
  maxAge?: number;
  weight?: number;
  once?: boolean;
  cooldown?: number;
  manual?: boolean;
  mature?: boolean;
  npc?: NpcPick;
  if?: Condition[];
  text: string;
  tone?: LogEntry["tone"];
  choices?: JsonChoice[];
  effects?: JsonEffect[];
}

function compileOutcome(o: JsonOutcome): OutcomeDef {
  const base = o.weight ?? 1;
  return {
    text: o.text,
    tone: o.tone,
    effects: o.effects,
    then: o.then,
    weight: o.weightBy
      ? (ctx: Ctx) => {
          const wb = o.weightBy!;
          const v = wb.stat ? ctx.p.stats[wb.stat] : wb.hidden ? ctx.p.hidden[wb.hidden] : 0;
          return base + v / Math.max(1, wb.per);
        }
      : base,
  };
}

function compileChoice(c: JsonChoice): ChoiceDef {
  return {
    label: c.label,
    emoji: c.emoji,
    when: c.if ? (ctx) => checkAll(ctx, c.if) : undefined,
    outcomes: c.outcomes.map(compileOutcome),
  };
}

/** Validate + compile a JSON card into an EventDef. Throws with a readable message on bad data. */
export function compileCard(card: JsonCard): EventDef {
  if (!card.id || typeof card.id !== "string") throw new Error("Card is missing an id");
  if (!card.text) throw new Error(`Card ${card.id} has no text`);
  if (card.choices) {
    for (const ch of card.choices) {
      if (!ch.outcomes?.length) throw new Error(`Card ${card.id}: choice "${ch.label}" has no outcomes`);
    }
  }
  const [lo, hi] = card.stage ? STAGE_AGES[card.stage] : [undefined, undefined];
  return {
    id: card.id,
    tag: card.tag,
    title: card.title,
    emoji: card.emoji,
    minAge: card.minAge ?? lo,
    maxAge: card.maxAge ?? hi,
    weight: card.weight,
    once: card.once,
    cooldown: card.cooldown,
    manual: card.manual,
    mature: card.mature,
    npc: card.npc,
    when: card.if ? (ctx) => checkAll(ctx, card.if) : undefined,
    text: card.text,
    tone: card.tone,
    choices: card.choices?.map(compileChoice),
    effects: card.effects,
  };
}
