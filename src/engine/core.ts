// Shared helpers used by every engine module and content file.
import { chance, int, pick, roll } from "./rng";
import {
  FAMILY_ROLES,
  ROMANTIC_ROLES,
  type Ctx,
  type Effect,
  type GameState,
  type Gender,
  type LogEntry,
  type NpcPick,
  type Person,
  type Player,
  type Role,
  type StatKey,
} from "./types";
import { NAMES, countryById, surnameFor } from "./world";

export const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

export function nextId(s: GameState, prefix = "p"): string {
  s.idCounter += 1;
  return `${prefix}${s.idCounter}`;
}

export function fmtMoney(n: number): string {
  const sign = n < 0 ? "-" : "";
  const a = Math.abs(Math.round(n));
  if (a >= 1_000_000_000) return `${sign}$${(a / 1_000_000_000).toFixed(a >= 10_000_000_000 ? 1 : 2)}B`;
  if (a >= 1_000_000) return `${sign}$${(a / 1_000_000).toFixed(a >= 10_000_000 ? 1 : 2)}M`;
  return `${sign}$${a.toLocaleString("en-US")}`;
}

export function fullName(x: { first: string; last: string }): string {
  return `${x.first} ${x.last}`;
}

// ---------- logging ----------

export function currentYearLog(s: GameState) {
  let y = s.log[s.log.length - 1];
  if (!y || y.age !== s.player.age) {
    y = { age: s.player.age, year: s.year, entries: [] };
    s.log.push(y);
  }
  return y;
}

export function log(s: GameState, text: string, tone: LogEntry["tone"] = "neutral", extra?: Partial<LogEntry>) {
  currentYearLog(s).entries.push({ text, tone, ...extra });
}

// ---------- stats ----------

export function addStat(s: GameState, key: StatKey, d: number): number {
  const before = s.player.stats[key];
  let delta = d;
  // depression-ish: when very unhappy, happiness gains are dampened
  if (key === "happiness" && d > 0 && before < 20) delta = Math.ceil(d * 0.6);
  s.player.stats[key] = clamp(before + delta);
  return s.player.stats[key] - before;
}

export function addMoney(s: GameState, amount: number) {
  s.player.money = Math.round(s.player.money + amount);
}

// ---------- people ----------

export function makeName(s: GameState, gender: Gender, countryId?: string): { first: string; last: string } {
  const c = countryById(countryId ?? s.player.country);
  const pool = NAMES[c.names];
  const first = pick(s, gender === "male" ? pool.male : pool.female);
  const last = surnameFor(c.names, pick(s, pool.last), gender);
  return { first, last };
}

export function createPerson(s: GameState, init: Partial<Person> & { role: Role }): Person {
  const gender: Gender = init.gender ?? (chance(s, 0.5) ? "male" : "female");
  const nm = makeName(s, gender);
  const p: Person = {
    id: nextId(s),
    first: init.first ?? nm.first,
    last: init.last ?? nm.last,
    gender,
    age: init.age ?? s.player.age,
    alive: true,
    role: init.role,
    relationship: init.relationship ?? int(s, 40, 80),
    stats: init.stats ?? {
      happiness: int(s, 30, 95),
      health: int(s, 50, 100),
      smarts: int(s, 10, 100),
      looks: int(s, 10, 100),
    },
    craziness: init.craziness ?? int(s, 0, 100),
    generosity: init.generosity ?? int(s, 0, 100),
    money: init.money ?? 0,
    jobTitle: init.jobTitle,
    salary: init.salary,
    species: init.species,
    meta: init.meta ?? {},
  };
  s.people[p.id] = p;
  return p;
}

export const living = (s: GameState) => Object.values(s.people).filter((p) => p.alive);

export function peopleByRole(s: GameState, roles: Role | Role[], aliveOnly = true): Person[] {
  const rs = Array.isArray(roles) ? roles : [roles];
  return Object.values(s.people).filter((p) => rs.includes(p.role) && (!aliveOnly || p.alive));
}

export const parents = (s: GameState) => peopleByRole(s, ["mother", "father", "stepmother", "stepfather"]);
export const siblings = (s: GameState) => peopleByRole(s, ["brother", "sister"]);
export const children = (s: GameState) => peopleByRole(s, ["son", "daughter"]);
export const partner = (s: GameState): Person | undefined => peopleByRole(s, ROMANTIC_ROLES)[0];
export const spouse = (s: GameState): Person | undefined => peopleByRole(s, "spouse")[0];
export const friends = (s: GameState) => peopleByRole(s, ["friend", "bestfriend"]).filter((p) => !p.meta.inlaw && !p.meta.drifted);
export const pets = (s: GameState) => peopleByRole(s, "pet");
export const isFamily = (p: Person) => FAMILY_ROLES.includes(p.role);

export function roleLabel(p: Person): string {
  const labels: Partial<Record<Role, string>> = {
    bestfriend: "best friend",
    exspouse: "ex-spouse",
    fiance: p.gender === "male" ? "fiancé" : "fiancée",
    spouse: p.gender === "male" ? "husband" : "wife",
    partner: p.gender === "male" ? "boyfriend" : "girlfriend",
    pet: p.species ?? "pet",
  };
  return labels[p.role] ?? p.role;
}

export function pickNpc(s: GameState, sel: NpcPick): Person | undefined {
  let pool: Person[];
  switch (sel) {
    case "parent":
      pool = parents(s);
      break;
    case "sibling":
      pool = siblings(s);
      break;
    case "family":
      pool = living(s).filter(isFamily);
      break;
    case "romantic":
      pool = peopleByRole(s, ROMANTIC_ROLES);
      break;
    case "child":
      pool = children(s);
      break;
    case "anyfriend":
      pool = friends(s);
      break;
    case "anyone":
      pool = living(s).filter((p) => p.role !== "pet");
      break;
    default:
      pool = peopleByRole(s, sel);
      if (sel === "friend") pool = pool.filter((p) => !p.meta.inlaw && !p.meta.drifted);
  }
  if (!pool.length) return undefined;
  return pick(s, pool);
}

/** Apply a relationship change to an NPC, clamped. */
export function addRel(p: Person, d: number) {
  p.relationship = clamp(p.relationship + d);
}

// ---------- text ----------

const PRONOUNS = {
  male: { he: "he", him: "him", his: "his", He: "He", His: "His", Him: "Him" },
  female: { he: "she", him: "her", his: "her", He: "She", His: "Her", Him: "Her" },
} as const;

/**
 * Template vars:
 * {name} player first name, {fullname}, {last}
 * {npc} npc first name, {npcfull}, {role} npc relation label,
 * {he}/{him}/{his}/{He}/{His} npc pronouns,
 * {city} {country} {year} {age}, plus any custom vars.
 */
export function fillText(text: string, ctx: Ctx): string {
  const { p, npc, vars, s } = ctx;
  const c = countryById(p.country);
  const map: Record<string, string | number> = {
    name: p.first,
    fullname: fullName(p),
    last: p.last,
    city: p.city,
    country: c.name,
    year: s.year,
    age: p.age,
    ...(npc
      ? {
          npc: npc.first,
          npcfull: fullName(npc),
          role: roleLabel(npc),
          ...PRONOUNS[npc.gender],
        }
      : {}),
    ...vars,
  };
  const fill = (t: string) => t.replace(/\{(\w+)\}/g, (m, k) => (k in map ? String(map[k]) : m));
  // two passes so templates inside custom vars (e.g. a {rumor} that mentions {npc}) also resolve
  return fill(fill(text));
}

export function ctxOf(s: GameState, npc?: Person, vars: Record<string, string | number> = {}): Ctx {
  return { s, p: s.player, npc, vars };
}

// ---------- effects ----------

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
 * Late-bound hooks so core.ts doesn't import heavier modules (avoids import cycles).
 * Engine modules register real implementations at load time.
 */
export interface Hooks {
  sendToPrison: (s: GameState, years: number, crime: string) => void;
  contract: (s: GameState, disease: string) => void;
  kill: (s: GameState, cause: string) => void;
  killNpc: (s: GameState, npc: Person, cause: string) => void;
  endRelationship: (s: GameState, npc: Person) => void;
}
const noop = () => {};
export const hooks: Hooks = {
  sendToPrison: noop,
  contract: noop,
  kill: noop,
  killNpc: noop,
  endRelationship: noop,
};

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

export function isAdult(s: GameState) {
  return s.player.age >= 18;
}

export function netWorth(s: GameState): number {
  const assets = s.assets.reduce((a, x) => a + x.value - (x.mortgage?.balance ?? 0), 0);
  const stocks = s.holdings.reduce((a, h) => {
    const st = s.market.find((m) => m.symbol === h.symbol);
    return a + (st ? st.price * h.shares : 0);
  }, 0);
  const loan = Math.max(0, Number(s.player.flags.loanBalance) || 0);
  const total = s.player.money + assets + stocks - s.player.education.studentLoans - loan;
  return Number.isFinite(total) ? Math.round(total) : 0;
}

/**
 * Lifetime counters stored in player.flags (e.g. count(s, "gymVisits")).
 * Used by badges (ribbons) & achievements. See CLAUDE.md for the standard counter names.
 */
export function count(s: GameState, key: string, n = 1): number {
  const v = (Number(s.player.flags[key]) || 0) + n;
  s.player.flags[key] = v;
  return v;
}

export function counter(s: GameState, key: string): number {
  return Number(s.player.flags[key]) || 0;
}

export function bump(s: GameState, key: string): number {
  s.yearCounters[key] = (s.yearCounters[key] ?? 0) + 1;
  return s.yearCounters[key];
}

export function used(s: GameState, key: string): number {
  return s.yearCounters[key] ?? 0;
}
