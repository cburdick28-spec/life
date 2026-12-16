// Relationships: family, friends, love, marriage, kids, the will.
// Registers per-person interactions (groups "rel-*"), Love / Family Planning actions,
// manual popups used by those actions, and the yearly people systems (orders 12-19).
// All state lives in Person.meta / player.flags (pure JSON). No cloning: step() uses Immer drafts.
import { addMoney, addRel, addStat, bump, clamp, count, createPerson, fillText, fmtMoney, fullName, log, makeName, peopleByRole, roleLabel } from "@/engine/core";
import { notify, result } from "@/engine/effects";
import { queueEvent } from "@/engine/events";
import { petLifespan } from "@/engine/ageUp";
import { registerActions, registerEvents, registerYearly } from "@/engine/registry";
import { chance, int, pick } from "@/engine/rng";
import {
  ROMANTIC_ROLES,
  type ActionDef,
  type ChoiceDef,
  type Ctx,
  type Effect,
  type EventDef,
  type GameState,
  type Gender,
  type Person,
  type Player,
  type Role,
  type Sexuality,
} from "@/engine/types";

// Importing from life.ts guarantees its hooks are installed before this module runs.
export { petLifespan };

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

export const num = (v: unknown, d = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

/** Nudge the player's stress bar (0-100). Safe for old saves without the field. */
export function addStress(s: GameState, d: number) {
  const cur = num(s.player.stress, 0);
  s.player.stress = clamp(cur + d);
}

export const PARENT_ROLES: Role[] = ["mother", "father", "stepmother", "stepfather"];
export const GRANDPARENT_ROLES: Role[] = ["grandmother", "grandfather"];
export const ELDER_ROLES: Role[] = [...PARENT_ROLES, ...GRANDPARENT_ROLES];
export const CHILD_ROLES: Role[] = ["son", "daughter"];
export const GRANDKID_ROLES: Role[] = ["grandson", "granddaughter"];
export const SIBLING_ROLES: Role[] = ["brother", "sister"];
export const FRIEND_ROLES: Role[] = ["friend", "bestfriend"];
export const EX_ROLES: Role[] = ["ex", "exspouse"];
export const SCHOOL_WORK_ROLES: Role[] = ["classmate", "teacher", "coworker", "boss", "cellmate"];

export const isInLaw = (n: Person) => n.role === "friend" && !!n.meta.inlaw;
export const isRomantic = (n: Person) => ROMANTIC_ROLES.includes(n.role);

/** The one current partner / fiancé(e) / spouse (alive). */
export function currentPartner(s: GameState): Person | undefined {
  return peopleByRole(s, ROMANTIC_ROLES)[0];
}

export function myKids(s: GameState, aliveOnly = true): Person[] {
  return peopleByRole(s, CHILD_ROLES, aliveOnly);
}

/** Does the player's sexuality include this gender? */
export function attractedTo(p: Player, g: Gender): boolean {
  if (p.sexuality === "bi") return true;
  if (p.sexuality === "gay") return g === p.gender;
  return g !== p.gender;
}

/** Genders the player is looking for. */
export function lookingFor(p: Player): Gender[] {
  return (["male", "female"] as Gender[]).filter((g) => attractedTo(p, g));
}

export function lookingForLabel(p: Player): string {
  const g = lookingFor(p);
  if (g.length === 2) return "everyone";
  return g[0] === "male" ? "men" : "women";
}

/** Romance is only ever adult + adult, or two teens (13-17) at most a year apart. */
export function romanceAgeOk(a: number, b: number): boolean {
  if (a >= 18 && b >= 18) return true;
  if (a >= 13 && a < 18 && b >= 13 && b < 18) return Math.abs(a - b) <= 1;
  return false;
}

export const bothAdults = (p: Player, n: Person) => p.age >= 18 && n.age >= 18;

/** Base odds that a person reacts well, from the bar and their craziness. */
export function relOdds(n: Person, base = 0.75): number {
  return clamp(base + 0.006 * (n.relationship - 50) - (n.craziness - 50) * 0.002, 0.05, 0.95);
}

export const pct = (x: number) => `${Math.round(clamp(x, 0, 1) * 100)}%`;

/** Positive interaction gain with diminishing returns after 3 per person per year. */
function gain(s: GameState, n: Person, d: number): number {
  const times = bump(s, `relpos:${n.id}`);
  const v = times > 3 ? Math.ceil(d / 2) : d;
  addRel(n, v);
  n.meta.lastAttention = s.player.age;
  if (n.meta.drifted && n.relationship > 25) delete n.meta.drifted;
  return v;
}

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Stable skin tone index for an NPC avatar. Blood relatives share the player's. */
export function skinFor(s: GameState, n: Person): number {
  const blood: Role[] = ["mother", "father", "brother", "sister", "grandmother", "grandfather", "son", "daughter", "grandson", "granddaughter"];
  if (blood.includes(n.role) && !n.meta.adopted && !n.meta.step) return s.player.avatar.skin;
  return hash(n.id) % 5;
}

// ---------------------------------------------------------------------------
// Categories and labels (used by the panel)
// ---------------------------------------------------------------------------

export type RelCategory = "elders" | "siblings" | "romantic" | "kids" | "inlaws" | "friends" | "exes" | "pets" | "schoolwork" | "other";

export function relCategory(n: Person): RelCategory {
  if (n.role === "pet") return "pets";
  if (isInLaw(n)) return "inlaws";
  if (ELDER_ROLES.includes(n.role)) return "elders";
  if (SIBLING_ROLES.includes(n.role)) return "siblings";
  if (ROMANTIC_ROLES.includes(n.role)) return "romantic";
  if (CHILD_ROLES.includes(n.role) || GRANDKID_ROLES.includes(n.role)) return "kids";
  if (FRIEND_ROLES.includes(n.role)) return "friends";
  if (EX_ROLES.includes(n.role) || n.role === "enemy") return "exes";
  if (SCHOOL_WORK_ROLES.includes(n.role)) return "schoolwork";
  return "other";
}

/** Friendlier role label (step / half / in-law / estranged). */
export function relLabel(n: Person): string {
  if (n.role === "pet") return n.species ?? "pet";
  if (isInLaw(n)) return n.gender === "male" ? "son-in-law" : "daughter-in-law";
  if (n.meta.disowned) return n.gender === "male" ? "estranged son" : "estranged daughter";
  if (n.role === "exspouse") return n.gender === "male" ? "ex-husband" : "ex-wife";
  if (SIBLING_ROLES.includes(n.role) && n.meta.half) return `half-${n.role}`;
  if (SIBLING_ROLES.includes(n.role) && n.meta.step) return `step${n.role}`;
  if (CHILD_ROLES.includes(n.role) && n.meta.adopted) return `${n.role} (adopted)`;
  const base = roleLabel(n);
  return n.meta.drifted ? `${base} (lost touch)` : base;
}

/** Action groups for a person, most specific first. */
export function groupsFor(n: Person): string[] {
  if (n.role === "pet") return ["rel-pet"];
  const g: string[] = [];
  if (ELDER_ROLES.includes(n.role)) g.push("rel-parent");
  if (SIBLING_ROLES.includes(n.role)) g.push("rel-sibling");
  if (ROMANTIC_ROLES.includes(n.role)) g.push("rel-romantic");
  if (CHILD_ROLES.includes(n.role)) g.push("rel-child");
  if (GRANDKID_ROLES.includes(n.role)) g.push("rel-grandkid");
  if (FRIEND_ROLES.includes(n.role) && !isInLaw(n)) g.push("rel-friend");
  if (EX_ROLES.includes(n.role)) g.push("rel-ex");
  if (n.role === "enemy" && n.meta.disowned) g.push("rel-estranged");
  // Extension point: other builders can register e.g. "rel-boss" or "rel-teacher".
  const own = `rel-${n.role}`;
  if (!g.includes(own)) g.push(own);
  g.push("rel-any");
  return g;
}

// ---------------------------------------------------------------------------
// People factories
// ---------------------------------------------------------------------------

/** Pick an orientation for someone who is attracted to `towards`. */
function rollSexuality(s: GameState, towards: Gender, own: Gender): Sexuality {
  if (towards === own) return chance(s, 0.6) ? "gay" : "bi";
  return chance(s, 0.88) ? "straight" : "bi";
}

export function randomSexuality(s: GameState): Sexuality {
  return chance(s, 0.88) ? "straight" : chance(s, 0.5) ? "gay" : "bi";
}

/** Would an NPC be into this gender? Unknown orientation is rolled once and stored. */
export function npcInto(s: GameState, n: Person, g: Gender): boolean {
  let sx = n.meta.sexuality;
  if (sx !== "straight" && sx !== "gay" && sx !== "bi") {
    sx = randomSexuality(s);
    n.meta.sexuality = sx;
  }
  if (sx === "bi") return true;
  if (sx === "gay") return g === n.gender;
  return g !== n.gender;
}

export const ADULT_JOBS: [string, number][] = [
  ["Dental Hygienist", 62000],
  ["Barista", 24000],
  ["Software Developer", 115000],
  ["Firefighter", 58000],
  ["Nurse", 72000],
  ["Bartender", 31000],
  ["Accountant", 68000],
  ["Tattoo Artist", 45000],
  ["Paralegal", 50000],
  ["Marine Biologist", 61000],
  ["Yoga Instructor", 38000],
  ["Electrician", 60000],
  ["Line Cook", 30000],
  ["Real Estate Agent", 55000],
  ["Graphic Designer", 52000],
  ["Airline Pilot", 140000],
  ["Unemployed Poet", 0],
  ["Pharmacist", 120000],
  ["Personal Trainer", 42000],
  ["Veterinarian", 98000],
  ["Data Analyst", 80000],
  ["Plumber", 59000],
  ["Librarian", 47000],
  ["Stand-up Comic", 21000],
  ["Architect", 85000],
  ["Kindergarten Teacher", 46000],
  ["Mortician", 51000],
  ["Dog Groomer", 33000],
  ["Podcaster", 15000],
  ["Investment Banker", 210000],
  ["Surgeon", 310000],
  ["Beekeeper", 36000],
];

const TEEN_HOBBIES = [
  "is in the chess club",
  "skateboards badly but with total confidence",
  "draws comics in the margins of every test",
  "is on the debate team and wins every argument",
  "plays volleyball",
  "builds robots after school",
  "is a theater kid through and through",
  "collects weird bugs",
  "speedruns video games",
  "plays bass in a garage band with no name",
  "is the funniest person in homeroom",
  "knows every bird by its call",
];

const QUIRKS = [
  "collects vintage spoons",
  "talks to houseplants by name",
  "has very strong opinions about fonts",
  "has never seen the ocean",
  "can juggle (allegedly)",
  "owns four cats and one grudge",
  "laughs exactly like a dolphin",
  "is training for a marathon, apparently forever",
  "quotes old movies constantly",
  "bakes bread when stressed",
  "is a little too into true crime podcasts",
  "still sleeps with a stuffed walrus",
  "has a pet snake named Gerald",
  "rates every sandwich out of ten",
  "once won a hot-dog eating contest",
  "is learning the accordion",
  "keeps a spreadsheet of past dates",
  "is suspiciously good at karaoke",
  "believes in at least two conspiracy theories",
  "volunteers at an animal shelter every weekend",
];

const TRENDY_NAMES: Record<Gender, string[]> = {
  male: ["Kai", "Atlas", "Ezra", "Milo", "Rowan", "Silas", "Bodhi", "Cyrus", "Orion", "Jett", "Ronan", "Zane"],
  female: ["Luna", "Aurora", "Nova", "Wren", "Juniper", "Sage", "Isla", "Ember", "Margot", "Delphine", "Indie", "Clementine"],
};
const WILD_NAMES: Record<Gender, string[]> = {
  male: ["Thunder", "Danger", "Captain", "Moonbeam", "Tornado", "Blizzard", "Maverick", "Pickles", "Gravy", "Apollo-Rex"],
  female: ["Galaxy", "Tinsel", "Sparkle", "Lasagna", "Cinnamon", "Blizzard", "Rainbow", "Sundae", "Chaos", "Nebula"],
};

export type NameStyle = "classic" | "trendy" | "wild";

/** Pick a baby name. classic = the country's name pool. */
export function babyName(s: GameState, g: Gender, style: NameStyle = "classic"): string {
  if (style === "trendy") return pick(s, TRENDY_NAMES[g]);
  if (style === "wild") return pick(s, WILD_NAMES[g]);
  return makeName(s, g).first;
}

export type CandidateKind = "date" | "app" | "blind" | "matchmaker" | "teen" | "hookup";

/** A dating candidate as popup vars (pure JSON). Honors the player's sexuality and age. */
export function makeCandidate(s: GameState, kind: CandidateKind): Record<string, string | number> {
  const p = s.player;
  const g: Gender = pick(s, lookingFor(p));
  const nm = makeName(s, g);
  const teen = kind === "teen" || p.age < 18;
  const age = teen ? clamp(p.age, 13, 17) : clamp(p.age + int(s, -6, 6), 18, 95);
  const looks = kind === "matchmaker" ? int(s, 60, 100) : int(s, 15, 100);
  const smarts = kind === "matchmaker" ? int(s, 45, 100) : int(s, 10, 100);
  const job = pick(s, ADULT_JOBS);
  return {
    kind,
    cfirst: nm.first,
    clast: nm.last,
    cgender: g,
    cage: age,
    clooks: looks,
    csmarts: smarts,
    cjob: teen ? "" : job[0],
    csalary: teen ? 0 : job[1],
    cquirk: teen ? pick(s, TEEN_HOBBIES) : pick(s, QUIRKS),
    csex: rollSexuality(s, p.gender, g),
    ccrazy: int(s, 0, 100),
  };
}

/** Odds that a candidate says yes. */
export function candidateOdds(p: Player, v: Record<string, string | number>, bonus = 0): number {
  const looks = num(v.clooks, 50);
  let o = 0.55 + (p.stats.looks - looks) * 0.006 + (num(p.hidden.charisma, 50) - 50) * 0.004 + bonus;
  if (v.kind === "blind") o = 0.5 + (num(p.hidden.charisma, 50) - 50) * 0.005 + bonus;
  if (v.kind === "matchmaker") o += 0.2;
  if (v.kind === "teen") o = 0.5 + (p.stats.looks - looks) * 0.004 + (p.education.popularity - 50) * 0.004 + bonus;
  return clamp(o, 0.08, 0.92);
}

/** Turn a candidate (vars) into the player's new partner. Returns undefined if not allowed. */
export function partnerFromVars(s: GameState, v: Record<string, string | number>): Person | undefined {
  const p = s.player;
  if (currentPartner(s)) return undefined;
  const g: Gender = v.cgender === "male" ? "male" : "female";
  const age = num(v.cage, p.age);
  if (!romanceAgeOk(p.age, age) || !attractedTo(p, g)) return undefined;
  const salary = num(v.csalary);
  const fallback = makeName(s, g);
  return createPerson(s, {
    role: "partner",
    gender: g,
    first: String(v.cfirst || fallback.first),
    last: String(v.clast || fallback.last),
    age,
    relationship: int(s, 55, 75),
    stats: { happiness: int(s, 40, 90), health: int(s, 50, 100), smarts: num(v.csmarts, 50), looks: num(v.clooks, 50) },
    craziness: num(v.ccrazy, 50),
    money: age >= 18 ? Math.round(salary * Math.max(0, age - 20) * (0.05 + int(s, 0, 15) / 100) + int(s, 0, 5000)) : int(s, 0, 80),
    jobTitle: age >= 18 && v.cjob ? String(v.cjob) : undefined,
    salary: age >= 18 && salary > 0 ? salary : undefined,
    meta: {
      sexuality: v.csex === "gay" || v.csex === "bi" ? v.csex : "straight",
      yearsTogether: 0,
      lastAttention: p.age,
      fertility: int(s, 20, 100),
      metAt: p.age,
    },
  });
}

/** Make a brand-new friend near the player's age. */
export function makeFriend(s: GameState, ageNear?: number): Person {
  const p = s.player;
  const base = ageNear ?? p.age;
  const age = base < 18 ? clamp(base + int(s, -1, 1), 3, 17) : clamp(base + int(s, -8, 8), 18, 100);
  return createPerson(s, { role: "friend", age, relationship: int(s, 35, 65), meta: { metAt: p.age } });
}

// ---------------------------------------------------------------------------
// Pregnancy, births, adoption
// ---------------------------------------------------------------------------

export function babyOnTheWay(s: GameState): boolean {
  return s.scheduled.some((x) => x.eventId === "kids-birth") || s.queue.some((q) => q.eventId === "kids-birth");
}

function ageFactor(age: number): number {
  if (age < 18) return 0;
  if (age <= 30) return 1;
  if (age <= 35) return 0.85;
  if (age <= 40) return 0.6;
  if (age <= 44) return 0.3;
  if (age <= 50) return 0.06;
  return 0;
}

/** Natural conception odds per try with this partner, 0..1. Same-gender couples: 0 (use Family Planning). */
export function conceptionOdds(s: GameState, n?: Person): number {
  const p = s.player;
  if (!n || !n.alive || !bothAdults(p, n) || p.flags.sterile || p.gender === n.gender) return 0;
  const playerCarries = p.gender === "female";
  const cAge = playerCarries ? p.age : n.age;
  const otherAge = playerCarries ? n.age : p.age;
  const fert = (num(p.hidden.fertility, 50) + num(n.meta.fertility, 60)) / 120;
  let o = 0.38 * fert * ageFactor(cAge);
  if (otherAge > 60) o *= 0.7;
  return clamp(o, 0, 0.85);
}

/** IVF odds: needs someone to carry (the player, or a female adult partner). */
export function ivfOdds(s: GameState): number {
  const p = s.player;
  const n = currentPartner(s);
  let carrierAge: number | null = null;
  if (p.gender === "female") carrierAge = p.age;
  else if (n && n.gender === "female" && bothAdults(p, n)) carrierAge = n.age;
  if (carrierAge === null || carrierAge < 18) return 0;
  const f = carrierAge <= 35 ? 1 : carrierAge <= 40 ? 0.75 : carrierAge <= 44 ? 0.45 : carrierAge <= 50 ? 0.2 : carrierAge <= 55 ? 0.08 : 0;
  return clamp(0.55 * f + (num(p.hidden.fertility, 50) - 50) * 0.002, 0, 0.8);
}

export const SURROGACY_ODDS = 0.85;
export const FERT_COSTS = { checkup: 350, ivf: 12_000, surrogacy: 95_000, snip: 1_200, reverse: 7_500 };

export const ADOPTION_TIERS = [
  { id: "baby", label: "Baby", emoji: "👶", ages: [0, 1] as [number, number], cost: 30_000 },
  { id: "toddler", label: "Toddler", emoji: "🧸", ages: [2, 5] as [number, number], cost: 18_000 },
  { id: "kid", label: "Kid", emoji: "🎒", ages: [6, 12] as [number, number], cost: 9_000 },
  { id: "teen", label: "Teen", emoji: "🎧", ages: [13, 17] as [number, number], cost: 4_000 },
];

/** Schedule a birth 1 year from now. carrier = "player" | npc id | "surrogate". */
export function schedulePregnancy(s: GameState, carrier: string, otherParentId: string, twinsChance: number) {
  const twins = chance(s, twinsChance) ? 1 : 0;
  s.scheduled.push({
    eventId: "kids-birth",
    atAge: s.player.age + 1,
    npcId: carrier !== "player" && carrier !== "surrogate" ? carrier : undefined,
    vars: { carrier, other: otherParentId, twins, g1: chance(s, 0.5) ? "male" : "female", g2: chance(s, 0.5) ? "male" : "female" },
  });
  if (carrier === "player") s.player.flags.pregnant = true;
  else if (s.people[carrier]) s.people[carrier].meta.pregnant = true;
}

/** Create one of the player's children. */
export function createChild(
  s: GameState,
  opts: { gender?: Gender; first?: string; age?: number; otherParentId?: string; adopted?: boolean },
): Person {
  const p = s.player;
  const g: Gender = opts.gender ?? (chance(s, 0.5) ? "male" : "female");
  const other = opts.otherParentId ? s.people[opts.otherParentId] : undefined;
  const mix = (mine: number, theirs: number | undefined) =>
    opts.adopted ? int(s, 15, 95) : clamp(Math.round(((theirs ?? int(s, 20, 90)) + mine) / 2 + int(s, -15, 15)), 5, 100);
  const age = Math.max(0, opts.age ?? 0);
  const kid = createPerson(s, {
    role: g === "male" ? "son" : "daughter",
    gender: g,
    first: opts.first ?? babyName(s, g),
    last: p.last,
    age,
    relationship: opts.adopted && age > 5 ? int(s, 45, 75) : int(s, 80, 100),
    stats: {
      happiness: int(s, 60, 100),
      health: int(s, 70, 100),
      smarts: mix(p.stats.smarts, other?.stats.smarts),
      looks: mix(p.stats.looks, other?.stats.looks),
    },
    meta: {
      sexuality: randomSexuality(s),
      bornAt: p.age - age,
      ...(opts.otherParentId ? { otherParentId: opts.otherParentId } : {}),
      ...(opts.adopted ? { adopted: true } : {}),
    },
  });
  syncNotParent(s);
  return kid;
}

/** meta.notParent marks a spouse / ex-spouse who isn't a parent of the player's kids (continueAsHeir reads it). */
export function syncNotParent(s: GameState) {
  const kids = peopleByRole(s, CHILD_ROLES, false).concat(peopleByRole(s, "enemy", false).filter((k) => k.meta.disowned));
  if (!kids.length || kids.some((k) => k.meta.otherParentId === undefined)) return;
  for (const sp of peopleByRole(s, ["spouse", "exspouse"], false)) {
    if (kids.some((k) => k.meta.otherParentId === sp.id)) delete sp.meta.notParent;
    else sp.meta.notParent = true;
  }
}

// ---------------------------------------------------------------------------
// Marriage, breakups, divorce
// ---------------------------------------------------------------------------

export function marry(s: GameState, n: Person, opts: { prenup?: boolean } = {}) {
  n.role = "spouse";
  n.meta.yearsMarried = 0;
  n.meta.prenup = !!opts.prenup;
  n.meta.moneyAtMarriage = Math.max(0, s.player.money);
  n.meta.spouseMoneyAtMarriage = Math.max(0, n.money);
  n.meta.lastAttention = s.player.age;
  delete n.meta.engagedYears;
  delete n.meta.prenupPending;
  count(s, "marriages");
  syncNotParent(s);
}

/** Money split on divorce. Without a prenup each side hands over half of what they hold.
 *  With one, only what each gained during the marriage is split. Returns the player's net cash change. */
export function divorceSettlement(s: GameState, n: Person): number {
  const p = s.player;
  const prenup = !!n.meta.prenup;
  const mine = Math.max(0, p.money);
  const theirs = Math.max(0, n.money);
  const pay = Math.round(prenup ? Math.max(0, mine - num(n.meta.moneyAtMarriage)) * 0.5 : mine * 0.5);
  const receive = Math.round(prenup ? Math.max(0, theirs - num(n.meta.spouseMoneyAtMarriage)) * 0.5 : theirs * 0.5);
  addMoney(s, receive - pay);
  n.money = Math.max(0, Math.round(n.money - receive + pay));
  return receive - pay;
}

/** End a romance. Spouses divorce (with a settlement); partners/fiancé(e)s become exes. */
export function splitUp(s: GameState, n: Person, initiatedByMe: boolean): number {
  let settle = 0;
  if (n.role === "spouse") {
    settle = divorceSettlement(s, n);
    n.role = "exspouse";
    count(s, "divorces");
    addStress(s, int(s, 12, 25));
    for (const k of myKids(s)) if (k.meta.otherParentId === n.id && k.age < 18) addRel(k, -int(s, 3, 12));
  } else {
    n.role = "ex";
    count(s, "breakups");
    addStress(s, int(s, 4, 10));
  }
  n.relationship = Math.min(n.relationship, initiatedByMe ? 20 : 30);
  delete n.meta.prenupPending;
  delete n.meta.engagedYears;
  syncNotParent(s);
  return settle;
}

// ---------------------------------------------------------------------------
// Action helper: guards role / alive / prison / NPC age in both `when` and `disabled`.
// ---------------------------------------------------------------------------

type NpcCtx = Ctx & { npc: Person };

interface NpcActionOpts {
  id: string;
  label: string;
  emoji: string;
  group: string;
  description?: string;
  minAge?: number;
  maxAge?: number;
  perYear?: number;
  /** who this applies to */
  fits: (n: Person, ctx: Ctx) => boolean;
  /** usable while the player is in prison */
  prison?: boolean;
  /** youngest NPC this works on */
  npcMinAge?: number;
  /** extra gate: reason or false */
  check?: (ctx: NpcCtx) => string | false;
  /** extra menu filter on top of fits */
  show?: (ctx: NpcCtx) => boolean;
  run: (ctx: NpcCtx) => void;
}

function npcAction(o: NpcActionOpts): ActionDef {
  return {
    id: o.id,
    label: o.label,
    emoji: o.emoji,
    group: o.group,
    description: o.description,
    minAge: o.minAge,
    maxAge: o.maxAge,
    perYear: o.perYear,
    when: (ctx) => {
      const n = ctx.npc;
      if (!n || !n.alive || !o.fits(n, ctx)) return false;
      return o.show ? o.show(ctx as NpcCtx) : true;
    },
    disabled: (ctx) => {
      const n = ctx.npc;
      if (!n) return "Pick someone first";
      if (!n.alive) return "They're gone";
      if (!o.fits(n, ctx)) return "Not for them";
      if (ctx.p.prison && !o.prison) return "I'm locked up";
      if (o.npcMinAge !== undefined && n.age < o.npcMinAge) return n.age < 2 ? "They're a baby" : "They're too young";
      return o.check ? o.check(ctx as NpcCtx) : false;
    },
    run: (ctx) => {
      const n = ctx.npc;
      if (!n || !n.alive || !o.fits(n, ctx)) return;
      o.run(ctx as NpcCtx);
    },
  };
}

const notPet = (n: Person) => n.role !== "pet" && n.role !== "follower";
const isElder = (n: Person) => ELDER_ROLES.includes(n.role);
const isSibling = (n: Person) => SIBLING_ROLES.includes(n.role);
export const isKid = (n: Person) => CHILD_ROLES.includes(n.role);
const isGrandkid = (n: Person) => GRANDKID_ROLES.includes(n.role);
const isFriend = (n: Person) => FRIEND_ROLES.includes(n.role) && !isInLaw(n);
const isEx = (n: Person) => EX_ROLES.includes(n.role);

/** Short name for chatty text, e.g. "Mom", "Grandpa", or a first name. */
export function callName(n: Person): string {
  switch (n.role) {
    case "mother":
      return "Mom";
    case "father":
      return "Dad";
    case "grandmother":
      return "Grandma";
    case "grandfather":
      return "Grandpa";
    default:
      return n.first;
  }
}

const TOPICS = [
  "whether a hot dog counts as a sandwich",
  "the meaning of life",
  "our official cereal rankings",
  "the weather, for forty minutes",
  "who would survive a zombie outbreak",
  "the neighbor's suspicious new hot tub",
  "the correct pizza topping",
  "aliens, specifically the friendly ones",
  "old family drama nobody has forgiven",
  "whether pigeons are government drones",
  "the moon landing, again",
  "a TV show we both pretend to have finished",
];

type Fx = Effect[];

// ---------------------------------------------------------------------------
// Universal interactions (rel-any)
// ---------------------------------------------------------------------------

const ANY = "rel-any";

registerActions([
  npcAction({
    id: "rel-compliment",
    label: "Compliment",
    emoji: "🌷",
    group: ANY,
    minAge: 4,
    perYear: 3,
    npcMinAge: 2,
    fits: notPet,
    run: (ctx) => {
      const { s, npc } = ctx;
      if (chance(s, relOdds(npc))) {
        const mutual = chance(s, 0.3);
        gain(s, npc, mutual ? int(s, 5, 10) : int(s, 3, 7));
        result(ctx, {
          title: "Compliment",
          emoji: "🌷",
          tone: "good",
          text: mutual
            ? "I told {npc} {he} has great taste. {He} said the feeling was mutual. We both went red."
            : pick(s, [
                "I told {npc} {his} laugh is contagious. {He} pretended not to care and absolutely cared.",
                "I complimented {npc}'s haircut. {He} touched it for the rest of the day.",
                "I told {npc} {he} always knows what to say. {He} didn't know what to say.",
              ]),
          effects: [{ stat: "happiness", d: [1, 3] }],
        });
      } else {
        addRel(npc, -int(s, 1, 4));
        result(ctx, {
          title: "Compliment",
          emoji: "🌷",
          tone: "bad",
          text: pick(s, ["I complimented {npc}. {He} narrowed {his} eyes and asked what I wanted.", 'I told {npc} {he} looked nice. {He} said, "Nice? NICE?" and walked off.']),
        });
      }
    },
  }),
  npcAction({
    id: "rel-conversation",
    label: "Conversation",
    emoji: "💬",
    group: ANY,
    minAge: 4,
    perYear: 3,
    npcMinAge: 2,
    prison: true,
    fits: notPet,
    run: (ctx) => {
      const { s, npc, p } = ctx;
      ctx.vars.topic = pick(s, TOPICS);
      ctx.vars.phone = p.prison ? "on the prison phone " : "";
      if (chance(s, relOdds(npc, 0.8))) {
        gain(s, npc, int(s, 1, 5));
        result(ctx, { title: "Conversation", emoji: "💬", tone: "good", text: "I talked with {npc} {phone}about {topic}. Good chat.", effects: [{ stat: "happiness", d: [0, 2] }] });
      } else if (chance(s, 0.5)) {
        addRel(npc, -int(s, 2, 6));
        result(ctx, { title: "Conversation", emoji: "💬", tone: "bad", text: "I tried talking to {npc} {phone}about {topic}. It turned into a debate. I lost." });
      } else {
        result(ctx, { title: "Conversation", emoji: "💬", text: 'I talked to {npc} {phone}about {topic}. {He} said "cool" eleven times.' });
      }
    },
  }),
  npcAction({
    id: "rel-spend-time",
    label: "Spend time",
    emoji: "🕰️",
    group: ANY,
    minAge: 3,
    perYear: 2,
    fits: notPet,
    run: (ctx) => {
      const { s, npc, p } = ctx;
      const acts =
        npc.age < 4
          ? ["played peekaboo with {npc} until {he} giggled", "read {npc} a book about a very sad duck", "let {npc} chew on my keys"]
          : p.age < 13
            ? ["built a pillow fort with {npc}", "played board games with {npc} and only cheated twice", "watched cartoons with {npc}"]
            : [
                "went for a long walk with {npc}",
                "grabbed coffee with {npc}",
                "watched a terrible movie with {npc} and loved it",
                "cooked dinner with {npc} and only set off the smoke alarm once",
                "went thrift shopping with {npc}",
                "did a jigsaw puzzle with {npc}. We lost a piece. We blame each other",
              ];
      ctx.vars.activity = fillText(pick(s, acts), ctx);
      if (chance(s, relOdds(npc, 0.85))) {
        gain(s, npc, int(s, 5, 12));
        result(ctx, { title: "Quality time", emoji: "🕰️", tone: "good", text: "I {activity}.", effects: [{ stat: "happiness", d: [2, 5] }] });
        addStress(s, -int(s, 0, 2));
      } else {
        addRel(npc, -int(s, 1, 3));
        result(ctx, { title: "Quality time", emoji: "🕰️", tone: "bad", text: 'I tried to hang out with {npc}, but {he} was "busy". {He} was not busy.' });
      }
    },
  }),
  npcAction({
    id: "rel-gift",
    label: "Give a gift",
    emoji: "🎁",
    group: ANY,
    minAge: 5,
    perYear: 2,
    npcMinAge: 1,
    fits: notPet,
    check: ({ p }) => p.money < 15 && "Need $15",
    run: (ctx) => {
      queueEvent(ctx.s, "rel-gift-pop", ctx.npc.id);
    },
  }),
  npcAction({
    id: "rel-visit",
    label: "Ask for a visit",
    emoji: "🪑",
    group: ANY,
    perYear: 1,
    prison: true,
    npcMinAge: 6,
    fits: notPet,
    show: ({ p }) => !!p.prison,
    check: ({ p }) => !p.prison && "Only from behind bars",
    run: (ctx) => {
      const { s, npc } = ctx;
      if (!ctx.p.prison) return;
      if (chance(s, relOdds(npc, 0.6))) {
        gain(s, npc, int(s, 6, 14));
        result(ctx, {
          title: "Visiting hours",
          emoji: "🪑",
          tone: "good",
          text: "{npc} came to visit me through the glass. We put our hands up on it like in the movies. I held it together. Mostly.",
          effects: [{ stat: "happiness", d: [4, 9] }],
        });
      } else {
        addRel(npc, -int(s, 1, 4));
        result(ctx, { title: "Visiting hours", emoji: "🪑", tone: "bad", text: "I asked {npc} to visit. {He} never showed. I sat there in my jumpsuit like a lemon." });
      }
    },
  }),
  npcAction({
    id: "rel-insult",
    label: "Insult",
    emoji: "🗯️",
    group: ANY,
    minAge: 5,
    perYear: 3,
    npcMinAge: 3,
    fits: notPet,
    run: (ctx) => {
      const { s, npc } = ctx;
      ctx.vars.insult = pick(s, [
        "has the personality of a soggy cracker",
        "dresses like a lost tourist",
        "smells like a damp basement",
        "has the charisma of a parking cone",
        "laughs like a broken car alarm",
        "is the human version of a typo",
      ]);
      addRel(npc, -int(s, 5, 15));
      if (chance(s, 0.3)) {
        result(ctx, {
          title: "Insult",
          emoji: "🗯️",
          tone: "bad",
          text: "I told {npc} {he} {insult}. {He} fired back with something about my forehead that I will think about forever.",
          effects: [{ stat: "happiness", d: [-6, -2] }, { hidden: "karma", d: -1 }],
        });
      } else {
        result(ctx, { title: "Insult", emoji: "🗯️", text: "I told {npc} {he} {insult}. {He} looked genuinely wounded.", effects: [{ hidden: "karma", d: -1 }] });
      }
    },
  }),
  npcAction({
    id: "rel-argue",
    label: "Argue",
    emoji: "😤",
    group: ANY,
    minAge: 6,
    perYear: 2,
    npcMinAge: 5,
    fits: notPet,
    run: (ctx) => {
      queueEvent(ctx.s, "rel-argue-pop", ctx.npc.id, { topic: pick(ctx.s, TOPICS) });
    },
  }),
  npcAction({
    id: "rel-prank",
    label: "Prank",
    emoji: "🃏",
    group: ANY,
    minAge: 7,
    perYear: 2,
    npcMinAge: 6,
    fits: notPet,
    run: (ctx) => {
      const { s, npc } = ctx;
      ctx.vars.prank = fillText(pick(s, [
        "swapped the cream in {his} cookies for toothpaste",
        "put googly eyes on everything in {his} fridge",
        "set {his} phone to autocorrect every 'the' into 'my liege'",
        "wrapped {his} entire desk in aluminum foil",
        "hid a tiny speaker in {his} room that meows every ten minutes",
      ]), ctx);
      if (chance(s, 0.3 + npc.relationship * 0.004)) {
        gain(s, npc, int(s, 2, 8));
        result(ctx, { title: "Prank", emoji: "🃏", tone: "good", text: "I {prank}. {npc} laughed so hard {he} snorted. Legendary.", effects: [{ stat: "happiness", d: [3, 6] }] });
      } else {
        addRel(npc, -int(s, 5, 12));
        result(ctx, {
          title: "Prank",
          emoji: "🃏",
          tone: "bad",
          text: "I {prank}. {npc} did not laugh. {npc} is plotting revenge.",
          effects: [{ schedule: "rel-prank-revenge", inYears: 1, keepNpc: true }],
        });
      }
    },
  }),
  npcAction({
    id: "rel-rumor",
    label: "Spread a rumor",
    emoji: "🤫",
    group: ANY,
    minAge: 9,
    perYear: 1,
    npcMinAge: 8,
    fits: notPet,
    run: (ctx) => {
      const { s, npc } = ctx;
      ctx.vars.rumor = fillText(pick(s, [
        "{npc} is secretly terrified of geese",
        "{npc} once got stuck in a revolving door for an hour",
        "{npc} still sleeps with a night-light",
        "{npc} is a competitive yodeler",
        "{npc} got banned from a petting zoo",
      ]), ctx);
      if (chance(s, 0.5)) {
        addRel(npc, -int(s, 10, 25));
        result(ctx, { title: "Rumor mill", emoji: "🤫", tone: "bad", text: "I told everyone that {rumor}. It got back to {npc} by lunch. {He} knows it was me.", effects: [{ hidden: "karma", d: [-4, -2] }] });
      } else {
        result(ctx, {
          title: "Rumor mill",
          emoji: "🤫",
          text: "I whispered that {rumor}. It spread like wildfire and nobody traced it back to me. Yet.",
          effects: [{ stat: "happiness", d: [1, 4] }, { hidden: "karma", d: [-3, -1] }],
        });
      }
    },
  }),
  npcAction({
    id: "rel-assault",
    label: "Assault",
    emoji: "👊",
    group: ANY,
    description: "Bad idea. Real consequences.",
    minAge: 12,
    perYear: 1,
    npcMinAge: 14,
    fits: notPet,
    run: (ctx) => {
      const { s, npc, p } = ctx;
      npc.stats.health = clamp(npc.stats.health - int(s, 5, 20));
      addRel(npc, -int(s, 30, 50));
      const fightBack = chance(s, 0.4);
      const reported = chance(s, isRomantic(npc) || isElder(npc) || isKid(npc) ? 0.6 : 0.4);
      const effects: Fx = [{ hidden: "karma", d: [-10, -5] }];
      if (fightBack) effects.push({ stat: "health", d: [-12, -3] });
      let text = "I lost my temper and swung at {npc}. It was a short, clumsy scuffle that nobody won.";
      if (fightBack) text += " {He} got a few licks in too. My pride is bruised. So is my face.";
      if (reported) {
        if (p.age >= 18) {
          text += " {npc} called the police and I was arrested for assault.";
          effects.push(chance(s, 0.5) ? { prison: [1, 2], crime: "Assault" } : { record: "Assault" });
        } else {
          text += " {npc} reported me. Now I have a juvenile record.";
          effects.push({ record: "Juvenile assault" });
        }
      }
      result(ctx, { title: "Assault", emoji: "👊", tone: "bad", text, effects });
      if (isRomantic(npc) && npc.alive && chance(s, 0.6)) {
        const name = npc.first;
        const settle = splitUp(s, npc, false);
        log(s, `${name} left me after that. Fair.${settle ? ` Settlement: ${fmtMoney(settle)}.` : ""}`, "bad", settle ? { money: settle } : undefined);
      }
    },
  }),
]);

// ---------------------------------------------------------------------------
// Parents & grandparents
// ---------------------------------------------------------------------------

registerActions([
  npcAction({
    id: "rel-ask-money",
    label: "Ask for money",
    emoji: "💸",
    group: "rel-parent",
    minAge: 5,
    perYear: 1,
    fits: isElder,
    run: (ctx) => {
      const { s, npc, p } = ctx;
      if (npc.money < 50) {
        result(ctx, { title: "Ask for money", emoji: "💸", text: "I asked {npc} for money. {He} turned out {his} pockets. Lint. Just lint." });
        return;
      }
      const odds = clamp((npc.generosity / 100) * 0.6 + (npc.relationship - 50) * 0.008 + 0.15, 0.05, 0.9);
      if (chance(s, odds)) {
        const cap = p.age < 13 ? 40 : p.age < 18 ? 400 : 25_000;
        const amt = Math.max(1, Math.min(cap, Math.round(npc.money * (int(s, 1, 5) / 100))));
        npc.money -= amt;
        ctx.vars.amt = fmtMoney(amt);
        count(s, "moneyAsked");
        result(ctx, {
          title: "Ask for money",
          emoji: "💸",
          tone: "good",
          text: pick(s, ['{npc} sighed and handed me {amt}. "Don\'t tell your siblings."', "{npc} gave me {amt} and a lecture about compound interest."]),
          effects: [{ money: amt }],
        });
      } else {
        addRel(npc, -int(s, 2, 6));
        result(ctx, {
          title: "Ask for money",
          emoji: "💸",
          tone: "bad",
          text: pick(s, ["{npc} laughed for a full minute, then said no.", "{npc} said money doesn't grow on trees. I said neither do I, apparently."]),
        });
      }
    },
  }),
  npcAction({
    id: "rel-chores",
    label: "Do chores",
    emoji: "🧽",
    group: "rel-parent",
    minAge: 5,
    maxAge: 17,
    perYear: 1,
    fits: (n) => PARENT_ROLES.includes(n.role),
    run: (ctx) => {
      const { s } = ctx;
      const allowance = chance(s, 0.6) ? int(s, 5, 40) : 0;
      ctx.vars.amt = fmtMoney(allowance);
      gain(s, ctx.npc, int(s, 3, 8));
      result(ctx, {
        title: "Chores",
        emoji: "🧽",
        tone: "good",
        text: allowance ? "I did the dishes and folded the laundry for {npc}. {He} paid me {amt}. Capitalism works." : "I did all my chores without being asked. {npc} checked my temperature.",
        effects: [{ money: allowance }, { hidden: "discipline", d: [0, 2] }],
      });
    },
  }),
]);

// ---------------------------------------------------------------------------
// Siblings
// ---------------------------------------------------------------------------

registerActions([
  npcAction({
    id: "rel-sibling-game",
    label: "Play a game",
    emoji: "🎮",
    group: "rel-sibling",
    minAge: 3,
    perYear: 2,
    npcMinAge: 3,
    fits: isSibling,
    run: (ctx) => {
      const { s, npc } = ctx;
      ctx.vars.game = pick(s, ["a video game", "a board game", "cards", "tag in the backyard", "a trivia app"]);
      if (chance(s, 0.65)) {
        gain(s, npc, int(s, 4, 10));
        result(ctx, { title: "Game night", emoji: "🎮", tone: "good", text: "I played {game} with {npc}. We actually had fun. Weird.", effects: [{ stat: "happiness", d: [2, 5] }] });
      } else {
        addRel(npc, -int(s, 3, 8));
        result(ctx, { title: "Game night", emoji: "🎮", tone: "bad", text: "I played {game} with {npc}. Someone flipped the table. It might have been me." });
      }
    },
  }),
  npcAction({
    id: "rel-tattle",
    label: "Tattle on them",
    emoji: "📣",
    group: "rel-sibling",
    minAge: 4,
    maxAge: 15,
    perYear: 1,
    npcMinAge: 3,
    fits: isSibling,
    run: (ctx) => {
      const { s, npc } = ctx;
      addRel(npc, -int(s, 6, 14));
      result(ctx, {
        title: "Snitch",
        emoji: "📣",
        text: pick(s, ["I told on {npc} for eating the last cookie. {npc} got grounded. Justice.", "I ratted {npc} out for sneaking out. {He} hasn't spoken to me since."]),
        effects: [{ stat: "happiness", d: [1, 4] }, { hidden: "karma", d: -1 }],
      });
    },
  }),
]);

// ---------------------------------------------------------------------------
// Friends
// ---------------------------------------------------------------------------

registerActions([
  npcAction({
    id: "rel-hangout",
    label: "Hang out",
    emoji: "🍿",
    group: "rel-friend",
    minAge: 4,
    perYear: 2,
    fits: isFriend,
    run: (ctx) => {
      const { s, npc, p } = ctx;
      ctx.vars.plan = pick(
        s,
        p.age < 13
          ? ["built a fort out of couch cushions", "had a sleepover and didn't sleep", "rode bikes around the block forty times"]
          : p.age < 18
            ? ["went to the mall and bought nothing", "watched a horror movie and slept with the lights on", "made a terrible music video"]
            : ["went to a concert and lost our voices", "hit up a karaoke bar", "went to trivia night and came dead last", "went camping and got rained on"],
      );
      gain(s, npc, int(s, 5, 12));
      addStress(s, -int(s, 1, 3));
      result(ctx, { title: "Hang out", emoji: "🍿", tone: "good", text: "{npc} and I {plan}.", effects: [{ stat: "happiness", d: [3, 7] }] });
    },
  }),
  npcAction({
    id: "rel-bestfriend",
    label: "Ask to be best friends",
    emoji: "🫶",
    group: "rel-friend",
    minAge: 5,
    perYear: 1,
    fits: (n) => n.role === "friend" && !isInLaw(n),
    run: (ctx) => {
      const { s, npc } = ctx;
      if (chance(s, clamp((npc.relationship - 40) / 50, 0.05, 0.95))) {
        for (const old of peopleByRole(s, "bestfriend")) {
          old.role = "friend";
          addRel(old, -10);
        }
        npc.role = "bestfriend";
        gain(s, npc, int(s, 5, 10));
        result(ctx, {
          title: "Best friends",
          emoji: "🫶",
          tone: "good",
          text: 'I asked {npc} to be my best friend. {He} said "obviously" and we sealed it with a handshake nobody else knows.',
          effects: [{ stat: "happiness", d: [4, 8] }],
        });
      } else {
        addRel(npc, -int(s, 2, 6));
        result(ctx, { title: "Best friends", emoji: "🫶", tone: "bad", text: 'I asked {npc} to be my best friend. {He} said {he} doesn\'t "do labels". Ouch.' });
      }
    },
  }),
  npcAction({
    id: "rel-unfriend",
    label: "Unfriend",
    emoji: "✂️",
    group: "rel-friend",
    minAge: 4,
    fits: isFriend,
    run: (ctx) => {
      const { s, npc } = ctx;
      const enemy = chance(s, 0.2 + npc.craziness * 0.003);
      if (enemy) {
        npc.role = "enemy";
        npc.relationship = Math.min(npc.relationship, 5);
      } else {
        npc.role = "friend";
        npc.meta.drifted = true;
        npc.relationship = Math.min(npc.relationship, 10);
      }
      result(ctx, {
        title: "Unfriended",
        emoji: "✂️",
        tone: enemy ? "bad" : "neutral",
        text: enemy ? "I cut {npc} out of my life. {He} took it personally. Now we're enemies." : "I quietly stopped answering {npc}'s texts. We lost touch.",
      });
    },
  }),
  npcAction({
    id: "rel-ask-out",
    label: "Ask them out",
    emoji: "💌",
    group: "rel-friend",
    minAge: 13,
    perYear: 1,
    fits: isFriend,
    check: ({ s, p, npc }) => {
      if (currentPartner(s)) return "I'm already taken";
      if (!romanceAgeOk(p.age, npc.age)) return "Not appropriate";
      if (!attractedTo(p, npc.gender)) return "Not my type";
      return false;
    },
    run: (ctx) => {
      const { s, p, npc } = ctx;
      if (currentPartner(s) || !romanceAgeOk(p.age, npc.age) || !attractedTo(p, npc.gender)) return;
      const into = npcInto(s, npc, p.gender);
      if (into && chance(s, clamp(0.3 + (npc.relationship - 50) * 0.01 + (p.stats.looks - 50) * 0.004, 0.05, 0.9))) {
        npc.role = "partner";
        npc.meta.yearsTogether = 0;
        npc.meta.lastAttention = p.age;
        npc.meta.fertility = num(npc.meta.fertility, int(s, 20, 100));
        gain(s, npc, int(s, 5, 10));
        result(ctx, {
          title: "Asked out",
          emoji: "💌",
          tone: "good",
          text: p.age < 18 ? "I asked {npc} if {he} wanted to go out. {He} said yes and we both turned bright red." : 'I asked {npc} out. {He} said, "I thought you\'d never ask."',
          effects: [{ stat: "happiness", d: [6, 12] }],
        });
      } else {
        addRel(npc, -int(s, 4, 10));
        result(ctx, {
          title: "Asked out",
          emoji: "💌",
          tone: "bad",
          text: into ? 'I asked {npc} out. {He} said {he} likes me "as a friend". The four most dangerous words.' : "I asked {npc} out. Turns out I'm not {his} type. At all. Not even a little.",
          effects: [{ stat: "happiness", d: [-6, -2] }],
        });
      }
    },
  }),
]);

// ---------------------------------------------------------------------------
// Romance (partner / fiancé(e) / spouse)
// ---------------------------------------------------------------------------

const ROM = "rel-romantic";
const adultCheck = ({ p, npc }: NpcCtx): string | false => (!bothAdults(p, npc) ? "We both need to be 18+" : false);

registerActions([
  npcAction({
    id: "rel-date-night",
    label: "Date night",
    emoji: "🕯️",
    group: ROM,
    minAge: 13,
    perYear: 2,
    fits: isRomantic,
    run: (ctx) => {
      const { s, npc, p } = ctx;
      const teen = !bothAdults(p, npc);
      const cost = teen ? 0 : Math.min(Math.max(0, p.money), int(s, 40, 160));
      ctx.vars.date = pick(
        s,
        teen
          ? ["got milkshakes and split the fries", "went bowling and both got gutter balls", "watched the sunset from the top of the playground slide", "went to the arcade and won one sad plastic ring"]
          : [
              "went to a fancy restaurant and pretended to understand wine",
              "took a pottery class and made two lopsided bowls",
              "went stargazing and named a star after a sandwich",
              "cooked dinner together and ate it on the kitchen floor",
              "went dancing and stepped on each other's feet",
              "went to a drive-in movie and talked through all of it",
            ],
      );
      if (chance(s, relOdds(npc, 0.85))) {
        gain(s, npc, int(s, 6, 13));
        addStress(s, -int(s, 1, 3));
        result(ctx, { title: "Date night", emoji: "🕯️", tone: "good", text: "{npc} and I {date}.", effects: [{ stat: "happiness", d: [3, 8] }, { money: -cost }] });
      } else {
        addRel(npc, -int(s, 2, 6));
        result(ctx, { title: "Date night", emoji: "🕯️", tone: "bad", text: "{npc} and I {date}. Then we argued in the car about directions.", effects: [{ money: -cost }] });
      }
    },
  }),
  npcAction({
    id: "rel-propose",
    label: "Propose",
    emoji: "💍",
    group: ROM,
    minAge: 18,
    perYear: 1,
    fits: (n) => n.role === "partner",
    check: adultCheck,
    run: (ctx) => {
      if (adultCheck(ctx)) return;
      queueEvent(ctx.s, "love-propose-pop", ctx.npc.id);
    },
  }),
  npcAction({
    id: "rel-wedding",
    label: "Plan the wedding",
    emoji: "💒",
    group: ROM,
    minAge: 18,
    perYear: 1,
    fits: (n) => n.role === "fiance",
    check: adultCheck,
    run: (ctx) => {
      const { s, npc, p } = ctx;
      if (adultCheck(ctx)) return;
      if (Math.max(p.money, npc.money) >= 250_000) queueEvent(s, "love-prenup-pop", npc.id);
      else queueEvent(s, "love-wedding-pop", npc.id);
    },
  }),
  npcAction({
    id: "rel-elope",
    label: "Elope",
    emoji: "🚗",
    group: ROM,
    description: "Skip the guest list. $300.",
    minAge: 18,
    perYear: 1,
    fits: (n) => n.role === "partner" || n.role === "fiance",
    check: (ctx) => adultCheck(ctx) || (ctx.p.money < 300 && "Need $300"),
    run: (ctx) => {
      const { s, npc } = ctx;
      if (adultCheck(ctx)) return;
      const odds = npc.role === "fiance" ? 0.9 : relOdds(npc, 0.35 + Math.min(4, num(npc.meta.yearsTogether)) * 0.08);
      if (chance(s, odds)) {
        marry(s, npc);
        gain(s, npc, int(s, 5, 12));
        result(ctx, {
          title: "Eloped!",
          emoji: "🚗",
          tone: "major",
          text: "{npc} and I drove to a 24-hour chapel and got married by a man in a sequined vest. No regrets. Probably.",
          effects: [{ money: -300 }, { stat: "happiness", d: [8, 15] }],
        });
      } else {
        addRel(npc, -int(s, 5, 12));
        result(ctx, { title: "Elope?", emoji: "🚗", tone: "bad", text: 'I suggested we elope tonight. {npc} stared at me and said, "Are you okay?"' });
      }
    },
  }),
  npcAction({
    id: "rel-try-baby",
    label: "Try for a baby",
    emoji: "🍼",
    group: ROM,
    minAge: 18,
    perYear: 2,
    fits: isRomantic,
    check: (ctx) => {
      const { s, p, npc } = ctx;
      const a = adultCheck(ctx);
      if (a) return a;
      if (babyOnTheWay(s)) return "Baby already on the way";
      if (p.gender === npc.gender) return "Try Family Planning instead";
      if (p.flags.sterile) return "I got snipped";
      if ((p.gender === "female" ? p.age : npc.age) > 50) return "That ship has sailed";
      return false;
    },
    run: (ctx) => {
      const { s, npc, p } = ctx;
      if (adultCheck(ctx) || babyOnTheWay(s) || p.gender === npc.gender) return;
      const odds = conceptionOdds(s, npc);
      ctx.vars.odds = pct(odds);
      if (chance(s, odds)) {
        const carrier = p.gender === "female" ? "player" : npc.id;
        schedulePregnancy(s, carrier, npc.id, 0.03);
        gain(s, npc, int(s, 4, 10));
        result(ctx, {
          title: "Expecting!",
          emoji: "🤰",
          tone: "major",
          text:
            carrier === "player"
              ? "Two pink lines. I'm pregnant! {npc} fainted a little. The baby arrives next year."
              : '{npc} is pregnant! I\'m going to be a parent. I immediately searched "how to be a parent". The baby arrives next year.',
          effects: [{ stat: "happiness", d: [5, 12] }],
        });
      } else {
        gain(s, npc, int(s, 1, 4));
        result(ctx, { title: "Trying for a baby", emoji: "🍼", text: "{npc} and I tried for a baby. Nothing yet ({odds} odds per try). We'll keep at it." });
      }
    },
  }),
  npcAction({
    id: "rel-cheat",
    label: "Cheat",
    emoji: "🫣",
    group: ROM,
    description: "Have an affair. Risky.",
    minAge: 18,
    perYear: 1,
    fits: isRomantic,
    show: ({ s }) => s.settings.matureEvents,
    check: (ctx) => adultCheck(ctx) || (!ctx.s.settings.matureEvents && "Mature content is off"),
    run: (ctx) => {
      const { s, npc, p } = ctx;
      if (adultCheck(ctx) || !s.settings.matureEvents) return;
      const fling = makeName(s, pick(s, lookingFor(p)));
      ctx.vars.fling = fling.first;
      const caught = chance(s, clamp(0.3 + num(p.hidden.craziness, 30) * 0.002 + (npc.relationship > 70 ? 0.1 : 0), 0.1, 0.7));
      if (!caught) {
        result(ctx, {
          title: "Affair",
          emoji: "🫣",
          tone: "bad",
          text: "I had a secret fling with {fling} from the gym. {npc} has no idea. My stomach does, though.",
          effects: [{ stat: "happiness", d: [-2, 5] }, { hidden: "karma", d: [-6, -3] }],
        });
        addStress(s, int(s, 3, 8));
        if (chance(s, 0.5)) s.scheduled.push({ eventId: "love-affair-echo", atAge: p.age + int(s, 2, 6), npcId: npc.id, vars: { fling: fling.first } });
        return;
      }
      addRel(npc, -int(s, 35, 55));
      if (chance(s, 0.55)) {
        const settle = splitUp(s, npc, false);
        ctx.vars.settle = settle < 0 ? ` The divorce cost me ${fmtMoney(-settle)}.` : settle > 0 ? ` Somehow I walked away ${fmtMoney(settle)} richer.` : "";
        result(ctx, {
          title: "Caught!",
          emoji: "💥",
          tone: "bad",
          text: "{npc} found my texts with {fling}. My stuff was on the lawn within the hour. It's over.{settle}",
          effects: [{ stat: "happiness", d: [-15, -8] }, { hidden: "karma", d: [-8, -4] }],
        });
      } else {
        addStress(s, int(s, 5, 10));
        result(ctx, {
          title: "Caught!",
          emoji: "💥",
          tone: "bad",
          text: "{npc} caught me with {fling}. {He} didn't leave, but {he} has started saying my full name like a threat.",
          effects: [{ stat: "happiness", d: [-10, -5] }, { hidden: "karma", d: [-6, -3] }],
        });
      }
    },
  }),
  npcAction({
    id: "rel-counseling",
    label: "Couples counseling",
    emoji: "🛋️",
    group: ROM,
    description: "$400 a session",
    minAge: 18,
    perYear: 1,
    fits: isRomantic,
    check: (ctx) => adultCheck(ctx) || (ctx.p.money < 400 && "Need $400"),
    run: (ctx) => {
      const { s, npc } = ctx;
      if (adultCheck(ctx)) return;
      if (chance(s, 0.65)) {
        gain(s, npc, int(s, 10, 20));
        addStress(s, -int(s, 2, 5));
        result(ctx, {
          title: "Counseling",
          emoji: "🛋️",
          tone: "good",
          text: "Our therapist made {npc} and me hold eye contact for two full minutes. It was horrible. It worked.",
          effects: [{ money: -400 }, { stat: "happiness", d: [2, 6] }],
        });
      } else {
        addRel(npc, -int(s, 2, 8));
        result(ctx, { title: "Counseling", emoji: "🛋️", tone: "bad", text: "{npc} and I spent the whole counseling session arguing about who's paying for counseling.", effects: [{ money: -400 }] });
      }
    },
  }),
  npcAction({
    id: "rel-breakup",
    label: "Break up",
    emoji: "💔",
    group: ROM,
    minAge: 13,
    prison: true,
    fits: (n) => n.role === "partner" || n.role === "fiance",
    run: (ctx) => {
      const { s, npc, p } = ctx;
      const engaged = npc.role === "fiance";
      splitUp(s, npc, true);
      result(ctx, {
        title: engaged ? "Engagement off" : "Breakup",
        emoji: "💔",
        tone: "bad",
        text: p.prison
          ? "I wrote {npc} a breakup letter on prison stationery. Very official. Very sad."
          : engaged
            ? "I called off the engagement with {npc}. {He} kept the ring. {He} earned it."
            : p.age < 18
              ? "I told {npc} I just want to be friends. {He} changed {his} profile picture within the hour."
              : pick(s, ["I broke up with {npc}. {He} threw a shoe at me. It missed. Barely.", "I ended things with {npc}. We agreed to stay friends, which we both know is a lie."]),
        effects: [{ stat: "happiness", d: [-8, -2] }],
      });
    },
  }),
  npcAction({
    id: "rel-divorce",
    label: "Divorce",
    emoji: "⚖️",
    group: ROM,
    description: "Splits money 50/50 unless there's a prenup",
    minAge: 18,
    prison: true,
    fits: (n) => n.role === "spouse",
    run: (ctx) => {
      const { s, npc } = ctx;
      const prenup = !!npc.meta.prenup;
      const his = npc.gender === "male" ? "his" : "her";
      const settle = splitUp(s, npc, true);
      ctx.vars.how = settle < 0 ? `I paid out ${fmtMoney(-settle)}` : settle > 0 ? `I walked away with ${fmtMoney(settle)} of ${his} money` : "Neither of us had much to split";
      ctx.vars.pre = prenup ? " The prenup protected what we each had before the wedding." : "";
      result(ctx, {
        title: "Divorced",
        emoji: "⚖️",
        tone: "major",
        text: "{npc} and I are officially divorced. {how}.{pre} The lawyers bought new boats.",
        effects: [{ stat: "happiness", d: [-12, -3] }, { money: -Math.min(Math.max(0, s.player.money), int(s, 500, 3000)) }],
      });
    },
  }),
]);

// ---------------------------------------------------------------------------
// Children & grandchildren
// ---------------------------------------------------------------------------

registerActions([
  npcAction({
    id: "rel-read-story",
    label: "Read a bedtime story",
    emoji: "📖",
    group: "rel-child",
    minAge: 16,
    perYear: 2,
    fits: (n) => (isKid(n) || isGrandkid(n)) && n.age <= 10,
    run: (ctx) => {
      const { s, npc } = ctx;
      ctx.vars.story = pick(s, ["a dragon who was scared of the dark", "a potato who wanted to be an astronaut", "a sock who lost its pair", "three goats with anger issues"]);
      gain(s, npc, int(s, 5, 10));
      npc.stats.smarts = clamp(npc.stats.smarts + int(s, 0, 2));
      result(ctx, { title: "Story time", emoji: "📖", tone: "good", text: "I read {npc} a story about {story}. {He} demanded it again. And again.", effects: [{ stat: "happiness", d: [2, 5] }] });
    },
  }),
  npcAction({
    id: "rel-discipline",
    label: "Discipline",
    emoji: "📏",
    group: "rel-child",
    minAge: 16,
    perYear: 1,
    fits: (n) => isKid(n) && n.age >= 3 && n.age <= 17,
    run: (ctx) => {
      queueEvent(ctx.s, "kids-discipline-pop", ctx.npc.id);
    },
  }),
  npcAction({
    id: "rel-college",
    label: "Pay for college",
    emoji: "🎓",
    group: "rel-child",
    minAge: 30,
    perYear: 1,
    fits: (n) => isKid(n) && n.age >= 16 && n.age <= 26 && !n.meta.collegePaid && !n.meta.degree,
    check: ({ p }) => p.money < 15000 && "Need $15,000",
    run: (ctx) => {
      queueEvent(ctx.s, "kids-college-pop", ctx.npc.id);
    },
  }),
  npcAction({
    id: "rel-child-cash",
    label: "Give them money",
    emoji: "💵",
    group: "rel-child",
    minAge: 30,
    perYear: 1,
    fits: (n) => (isKid(n) || isGrandkid(n)) && n.age >= 16,
    check: ({ p }) => p.money < 500 && "Need $500",
    run: (ctx) => {
      const { s, npc, p } = ctx;
      if (p.money < 500) return;
      const amt = Math.max(500, Math.min(1_000_000, Math.round(p.money * 0.05)));
      npc.money += amt;
      ctx.vars.amt = fmtMoney(amt);
      gain(s, npc, int(s, 6, 14));
      result(ctx, { title: "Cash gift", emoji: "💵", tone: "good", text: "I gave {npc} {amt}. {He} said {he}'d invest it. {He} bought sneakers.", effects: [{ money: -amt }] });
    },
  }),
  npcAction({
    id: "rel-disown",
    label: "Disown",
    emoji: "🚪",
    group: "rel-child",
    description: "Cut them off. They won't inherit.",
    minAge: 36,
    fits: (n) => isKid(n) && n.age >= 18,
    run: (ctx) => {
      const { npc, p } = ctx;
      npc.meta.formerRole = npc.role;
      npc.meta.disowned = true;
      npc.role = "enemy";
      npc.relationship = Math.min(npc.relationship, 5);
      if (p.flags.willHeir === npc.id) delete p.flags.willHeir;
      result(ctx, { title: "Disowned", emoji: "🚪", tone: "bad", text: "I disowned {npc}. Holidays are going to be very quiet now.", effects: [{ hidden: "karma", d: [-6, -2] }, { stat: "happiness", d: [-6, 0] }] });
    },
  }),
  npcAction({
    id: "rel-spoil",
    label: "Spoil them",
    emoji: "🍭",
    group: "rel-grandkid",
    minAge: 30,
    perYear: 2,
    fits: isGrandkid,
    check: ({ p }) => p.money < 50 && "Need $50",
    run: (ctx) => {
      const { s, npc } = ctx;
      ctx.vars.treat = fillText(pick(s, ["a bag of candy the size of {his} head", "a toy drum (sorry, parents)", "ice cream before dinner", "a crisp bill folded into a tiny frog"]), ctx);
      gain(s, npc, int(s, 6, 12));
      result(ctx, { title: "Grandparent privileges", emoji: "🍭", tone: "good", text: "I gave {npc} {treat}. Being a grandparent means no consequences.", effects: [{ money: -50 }, { stat: "happiness", d: [3, 6] }] });
    },
  }),
]);

// ---------------------------------------------------------------------------
// Exes & estranged
// ---------------------------------------------------------------------------

registerActions([
  npcAction({
    id: "rel-text-ex",
    label: "Text them",
    emoji: "📱",
    group: "rel-ex",
    minAge: 13,
    perYear: 2,
    fits: isEx,
    run: (ctx) => {
      const { s, npc } = ctx;
      if (chance(s, relOdds(npc, 0.5))) {
        gain(s, npc, int(s, 3, 8));
        result(ctx, { title: "Hey stranger", emoji: "📱", text: 'I texted {npc} "hey stranger". We actually had a nice chat. Suspiciously nice.' });
      } else {
        addRel(npc, -int(s, 2, 6));
        result(ctx, { title: "Hey stranger", emoji: "📱", tone: "bad", text: "I texted {npc}. {He} left me on read. I watched the dots appear and disappear for an hour." });
      }
      const cur = currentPartner(s);
      if (cur && chance(s, 0.25)) {
        addRel(cur, -int(s, 5, 12));
        log(s, `${cur.first} saw me texting my ex. Things are frosty at home.`, "bad");
      }
    },
  }),
  npcAction({
    id: "rel-rekindle",
    label: "Rekindle",
    emoji: "🔥",
    group: "rel-ex",
    minAge: 13,
    perYear: 1,
    fits: isEx,
    check: ({ s, p, npc }) => {
      if (currentPartner(s)) return "I'm already taken";
      if (!romanceAgeOk(p.age, npc.age)) return "Not appropriate";
      if (!attractedTo(p, npc.gender)) return "Not my type anymore";
      if (npc.relationship < 60) return "They're not over it";
      return false;
    },
    run: (ctx) => {
      const { s, npc, p } = ctx;
      if (currentPartner(s) || !romanceAgeOk(p.age, npc.age)) return;
      if (chance(s, clamp((npc.relationship - 50) / 40, 0.1, 0.85))) {
        npc.role = "partner";
        npc.meta.yearsTogether = 0;
        npc.meta.lastAttention = p.age;
        gain(s, npc, int(s, 5, 10));
        result(ctx, { title: "Back together", emoji: "🔥", tone: "good", text: "{npc} and I are giving it another shot. Everyone we know groaned in unison.", effects: [{ stat: "happiness", d: [4, 10] }] });
      } else {
        addRel(npc, -int(s, 8, 15));
        result(ctx, { title: "Rekindle", emoji: "🔥", tone: "bad", text: "I asked {npc} if we could try again. {He} said there's a reason {he}'s called my ex." });
      }
    },
  }),
  npcAction({
    id: "rel-reconcile",
    label: "Reconcile",
    emoji: "🕊️",
    group: "rel-estranged",
    minAge: 30,
    perYear: 1,
    fits: (n) => n.role === "enemy" && !!n.meta.disowned,
    run: (ctx) => {
      const { s, npc } = ctx;
      if (chance(s, 0.45)) {
        npc.role = npc.meta.formerRole === "son" || npc.meta.formerRole === "daughter" ? npc.meta.formerRole : npc.gender === "male" ? "son" : "daughter";
        delete npc.meta.disowned;
        delete npc.meta.formerRole;
        npc.relationship = Math.max(npc.relationship, 35);
        result(ctx, { title: "Reconciled", emoji: "🕊️", tone: "good", text: "I apologized to {npc}. We both cried. We're family again, officially.", effects: [{ stat: "happiness", d: [6, 12] }, { hidden: "karma", d: [1, 3] }] });
      } else {
        result(ctx, { title: "Reconcile", emoji: "🕊️", tone: "bad", text: "I reached out to {npc}. {He} blocked my number. Fair, honestly." });
      }
    },
  }),
]);

// ---------------------------------------------------------------------------
// Bulk visit & the will
// ---------------------------------------------------------------------------

/** Close people for "Visit everyone". */
export function closePeople(s: GameState): Person[] {
  const roles: Role[] = [...ELDER_ROLES, ...SIBLING_ROLES, ...ROMANTIC_ROLES, ...CHILD_ROLES, ...GRANDKID_ROLES, ...FRIEND_ROLES];
  return peopleByRole(s, roles).filter((n) => !isInLaw(n) && !n.meta.drifted);
}

registerActions([
  {
    id: "rel-visit-all",
    label: "Visit everyone",
    emoji: "🚐",
    group: "rel-bulk",
    description: "Spend time with all close family and friends at once",
    minAge: 5,
    perYear: 1,
    disabled: ({ s, p }) => (p.prison ? "I'm locked up" : closePeople(s).length === 0 ? "Nobody to visit" : false),
    run: (ctx) => {
      const { s } = ctx;
      const list = closePeople(s);
      if (!list.length || s.player.prison) return;
      for (const n of list) {
        bump(s, `act:rel-spend-time:${n.id}`);
        if (chance(s, relOdds(n, 0.9))) gain(s, n, int(s, 3, 8));
      }
      const names = list.slice(0, 3).map(callName);
      const rest = list.length - names.length;
      ctx.vars.who =
        rest > 0 ? `${names.join(", ")} and ${rest} more` : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
      addStress(s, -int(s, 2, 5));
      result(ctx, {
        title: "The grand tour",
        emoji: "🚐",
        tone: "good",
        text: "I made the rounds and saw {who}. I ate four dinners and heard the same story three times.",
        effects: [{ stat: "happiness", d: [3, 7] }],
      });
    },
  },
  npcAction({
    id: "rel-will",
    label: "Leave everything to them",
    emoji: "📜",
    group: "rel-will",
    minAge: 18,
    prison: true,
    fits: isKid,
    run: (ctx) => {
      ctx.p.flags.willHeir = ctx.npc.id;
      result(ctx, {
        title: "My will",
        emoji: "📜",
        tone: "major",
        text: "I rewrote my will. {npc} gets everything. The other kids are going to be thrilled. (They are not going to be thrilled.)",
      });
    },
  }),
  {
    id: "rel-will-split",
    label: "Split it evenly",
    emoji: "⚖️",
    group: "rel-will",
    minAge: 18,
    disabled: ({ p }) => (!p.flags.willHeir ? "Already split evenly" : false),
    run: (ctx) => {
      if (!ctx.p.flags.willHeir) return;
      delete ctx.p.flags.willHeir;
      result(ctx, { title: "My will", emoji: "📜", text: "I changed my will back. Everything gets split evenly between my kids. Peace in our time." });
    },
  },
]);

// ---------------------------------------------------------------------------
// Love menu (Activities > Love)
// ---------------------------------------------------------------------------

const taken = (s: GameState): string | false => (currentPartner(s) ? "I'm already taken" : false);
const jailed = (s: GameState): string | false => (s.player.prison ? "I'm locked up" : false);

registerActions([
  {
    id: "love-crush",
    label: "Ask out my crush",
    emoji: "💌",
    group: "love",
    description: "Someone from my grade. Wholesome only.",
    minAge: 13,
    maxAge: 17,
    perYear: 2,
    when: ({ p }) => p.age < 18,
    disabled: ({ s }) => jailed(s) || taken(s),
    run: ({ s }) => {
      if (jailed(s) || taken(s)) return;
      queueEvent(s, "love-candidate-teen", undefined, makeCandidate(s, "teen"));
    },
  },
  {
    id: "love-find-date",
    label: "Find a date",
    emoji: "🌹",
    group: "love",
    description: "Meet someone the old-fashioned way",
    minAge: 18,
    perYear: 2,
    when: ({ p }) => p.age >= 18,
    disabled: ({ s }) => jailed(s) || taken(s),
    run: ({ s }) => {
      if (jailed(s) || taken(s)) return;
      queueEvent(s, "love-candidate-date", undefined, makeCandidate(s, "date"));
    },
  },
  {
    id: "love-app",
    label: "Dating app",
    emoji: "📲",
    group: "love",
    description: "Swipe through strangers",
    minAge: 18,
    perYear: 3,
    when: ({ p }) => p.age >= 18,
    disabled: ({ s }) => jailed(s) || taken(s),
    run: ({ s }) => {
      if (jailed(s) || taken(s)) return;
      queueEvent(s, "love-candidate-app", undefined, makeCandidate(s, "app"));
    },
  },
  {
    id: "love-blind",
    label: "Blind date",
    emoji: "🙈",
    group: "love",
    description: "A friend of a friend. Total mystery.",
    minAge: 18,
    perYear: 1,
    when: ({ p }) => p.age >= 18,
    disabled: ({ s }) => jailed(s) || taken(s),
    run: ({ s }) => {
      if (jailed(s) || taken(s)) return;
      queueEvent(s, "love-candidate-blind", undefined, makeCandidate(s, "blind"));
    },
  },
  {
    id: "love-matchmaker",
    label: "Hire a matchmaker",
    emoji: "🧐",
    group: "love",
    description: "$2,500. Hand-picked matches, +20% odds.",
    minAge: 21,
    perYear: 1,
    when: ({ p }) => p.age >= 18,
    disabled: ({ s, p }) => jailed(s) || taken(s) || (p.money < 2500 && "Need $2,500"),
    run: ({ s }) => {
      if (jailed(s) || taken(s) || s.player.money < 2500) return;
      addMoney(s, -2500);
      log(s, "I paid a matchmaker $2,500 to find me someone.", "neutral", { money: -2500 });
      queueEvent(s, "love-candidate-matchmaker", undefined, makeCandidate(s, "matchmaker"));
    },
  },
  {
    id: "love-hookup",
    label: "Hookup",
    emoji: "🌙",
    group: "love",
    description: "No strings. Some risk.",
    minAge: 18,
    perYear: 2,
    when: ({ s, p }) => p.age >= 18 && s.settings.matureEvents,
    disabled: ({ s }) => jailed(s) || (!s.settings.matureEvents && "Mature content is off"),
    run: (ctx) => {
      const { s, p } = ctx;
      if (jailed(s) || !s.settings.matureEvents || p.age < 18) return;
      const v = makeCandidate(s, "hookup");
      ctx.vars.who = String(v.cfirst);
      count(s, "hookups");
      const partnerNow = currentPartner(s);
      const r = int(s, 1, 100);
      if (r <= 55) {
        result(ctx, {
          title: "Hookup",
          emoji: "🌙",
          tone: "good",
          text: pick(s, [
            "I went home with {who}, who I met at a bar. Fun night. I slipped out before breakfast like a ninja.",
            "{who} and I hit it off at a party. One fun night, zero follow-up texts. Perfect.",
          ]),
          effects: [{ stat: "happiness", d: [4, 10] }],
        });
      } else if (r <= 80) {
        result(ctx, {
          title: "Hookup",
          emoji: "🌙",
          text: pick(s, ["I went home with {who}. {who} owned eleven ferrets and had opinions about each one. I left early.", "{who} and I hooked up. Then {who} called me by someone else's name. Twice."]),
          effects: [{ stat: "happiness", d: [-2, 3] }],
        });
      } else {
        result(ctx, {
          title: "Hookup",
          emoji: "🌙",
          tone: "bad",
          text: "I went home with {who}. I woke up alone, and so did my wallet.",
          effects: [{ money: -Math.min(Math.max(0, p.money), int(s, 50, 400)) }, { stat: "happiness", d: [-6, -2] }],
        });
      }
      if (v.cgender !== p.gender && chance(s, 0.02)) {
        s.scheduled.push({ eventId: "kids-surprise-kid", atAge: p.age + int(s, 6, 14), vars: { who: String(v.cfirst), born: p.age + 1 } });
      }
      if (partnerNow) {
        p.hidden.karma = clamp(p.hidden.karma - int(s, 2, 5));
        if (chance(s, 0.3)) {
          addRel(partnerNow, -int(s, 30, 50));
          const name = partnerNow.first;
          if (chance(s, 0.5)) {
            const settle = splitUp(s, partnerNow, false);
            log(s, `${name} found out about my night with ${String(v.cfirst)} and left me.${settle ? ` Settlement: ${fmtMoney(settle)}.` : ""}`, "bad", settle ? { money: settle } : undefined);
          } else {
            addStress(s, int(s, 5, 10));
            log(s, `${name} found out I cheated. I'm sleeping on the couch for the foreseeable future.`, "bad");
          }
        }
      }
    },
  },
]);

// ---------------------------------------------------------------------------
// Family planning (Activities > Family Planning)
// ---------------------------------------------------------------------------

const need = (p: Player, n: number): string | false => (p.money >= n ? false : `Need ${fmtMoney(n)}`);

registerActions([
  {
    id: "fert-checkup",
    label: "Fertility checkup",
    emoji: "🩺",
    group: "fertility",
    description: `${fmtMoney(FERT_COSTS.checkup)}`,
    minAge: 18,
    perYear: 1,
    disabled: ({ s, p }) => jailed(s) || need(p, FERT_COSTS.checkup),
    run: (ctx) => {
      const { p, s } = ctx;
      if (jailed(s) || p.money < FERT_COSTS.checkup) return;
      const f = Math.round(num(p.hidden.fertility, 50));
      ctx.vars.f = f;
      ctx.vars.verdict = p.flags.sterile
        ? "Well, I did get snipped, so that tracks."
        : f >= 75
          ? 'The doctor whistled. "You could repopulate a small town."'
          : f >= 45
            ? "The doctor said everything looks perfectly average. Thrilling."
            : f >= 25
              ? "The doctor said it might take a while. Patience and vitamins."
              : "The doctor gently slid an IVF brochure across the desk.";
      result(ctx, { title: "Fertility checkup", emoji: "🩺", text: "I got a fertility checkup. Score: {f}/100. {verdict}", effects: [{ money: -FERT_COSTS.checkup }] });
    },
  },
  {
    id: "fert-ivf",
    label: "IVF",
    emoji: "🧪",
    group: "fertility",
    minAge: 18,
    perYear: 1,
    disabled: ({ s, p }) => {
      if (jailed(s)) return jailed(s);
      if (babyOnTheWay(s)) return "Baby already on the way";
      if (ivfOdds(s) <= 0) return p.gender === "male" ? "Need a partner who can carry (or try surrogacy)" : "Not possible at my age";
      return need(p, FERT_COSTS.ivf);
    },
    run: (ctx) => {
      const { s, p } = ctx;
      const odds = ivfOdds(s);
      if (odds <= 0 || babyOnTheWay(s) || jailed(s) || p.money < FERT_COSTS.ivf) return;
      const n = currentPartner(s);
      const carrier = p.gender === "female" ? "player" : n && n.gender === "female" ? n.id : null;
      if (!carrier) return;
      ctx.vars.odds = pct(odds);
      if (chance(s, odds)) {
        schedulePregnancy(s, carrier, n && bothAdults(p, n) ? n.id : "donor", 0.18);
        result(ctx, {
          title: "IVF worked!",
          emoji: "🧪",
          tone: "major",
          text: "The IVF worked! A baby is on the way, arriving next year. Science is incredible and incredibly expensive.",
          effects: [{ money: -FERT_COSTS.ivf }, { stat: "happiness", d: [8, 15] }],
        });
      } else {
        addStress(s, int(s, 4, 9));
        result(ctx, {
          title: "IVF",
          emoji: "🧪",
          tone: "bad",
          text: "The IVF round didn't take ({odds} odds). That's a lot of money for a lot of sadness.",
          effects: [{ money: -FERT_COSTS.ivf }, { stat: "happiness", d: [-10, -4] }],
        });
      }
    },
  },
  {
    id: "fert-surrogacy",
    label: "Surrogacy",
    emoji: "🤰",
    group: "fertility",
    minAge: 21,
    perYear: 1,
    disabled: ({ s, p }) => {
      if (jailed(s)) return jailed(s);
      if (babyOnTheWay(s)) return "Baby already on the way";
      if (p.age > 65) return "The agency said no (age)";
      return need(p, FERT_COSTS.surrogacy);
    },
    run: (ctx) => {
      const { s, p } = ctx;
      if (jailed(s) || babyOnTheWay(s) || p.age > 65 || p.money < FERT_COSTS.surrogacy) return;
      const n = currentPartner(s);
      if (chance(s, SURROGACY_ODDS)) {
        schedulePregnancy(s, "surrogate", n && bothAdults(p, n) ? n.id : "donor", 0.08);
        result(ctx, {
          title: "Surrogacy",
          emoji: "🤰",
          tone: "major",
          text: "A wonderful surrogate named Odette is carrying my baby. Due next year. I've sent her a fruit basket every single week.",
          effects: [{ money: -FERT_COSTS.surrogacy }, { stat: "happiness", d: [8, 14] }],
        });
      } else {
        result(ctx, {
          title: "Surrogacy",
          emoji: "🤰",
          tone: "bad",
          text: "The surrogacy didn't work out this time. The agency was very kind about it. The invoice was less kind.",
          effects: [{ money: -FERT_COSTS.surrogacy }, { stat: "happiness", d: [-8, -3] }],
        });
      }
    },
  },
  {
    id: "fert-adopt",
    label: "Adoption agency",
    emoji: "🏡",
    group: "fertility",
    minAge: 21,
    perYear: 1,
    disabled: ({ s, p }) => {
      if (jailed(s)) return jailed(s);
      if (p.criminalRecord.length >= 2) return "Failed the background check";
      if (p.age > 70) return "The agency said no (age)";
      return need(p, ADOPTION_TIERS[ADOPTION_TIERS.length - 1].cost);
    },
    run: (ctx) => {
      const { s, p } = ctx;
      if (jailed(s) || p.criminalRecord.length >= 2 || p.age > 70) return;
      const tier = ADOPTION_TIERS.find((t) => t.id === ctx.vars.tier) ?? ADOPTION_TIERS[ADOPTION_TIERS.length - 1];
      if (p.money < tier.cost) {
        notify(s, "Adoption agency", `The ${tier.label.toLowerCase()} adoption fee is ${fmtMoney(tier.cost)}. I'm short.`, "🏡");
        return;
      }
      const n = currentPartner(s);
      const age = int(s, tier.ages[0], tier.ages[1]);
      const kid = createChild(s, { age, adopted: true, otherParentId: n && n.role === "spouse" ? n.id : undefined });
      count(s, "kidsAdopted");
      addStress(s, int(s, 3, 8));
      ctx.vars.kid = kid.first;
      ctx.vars.kage = age === 0 ? "a baby" : `${age} years old`;
      ctx.vars.kid2 = kid.gender === "male" ? "son" : "daughter";
      result(ctx, {
        title: "Adopted!",
        emoji: "🏡",
        tone: "major",
        text: "I adopted {kid}, {kage}. My new {kid2} looked at me like a stranger, then asked for snacks. We're going to be fine.",
        effects: [{ money: -tier.cost }, { stat: "happiness", d: [8, 16] }, { hidden: "karma", d: [3, 6] }],
      });
    },
  },
  {
    id: "fert-snip",
    label: "Permanent birth control",
    emoji: "✂️",
    group: "fertility",
    description: `${fmtMoney(FERT_COSTS.snip)}`,
    minAge: 21,
    perYear: 1,
    when: ({ p }) => !p.flags.sterile,
    disabled: ({ s, p }) => jailed(s) || (p.flags.sterile ? "Already done" : need(p, FERT_COSTS.snip)),
    run: (ctx) => {
      if (jailed(ctx.s) || ctx.p.flags.sterile || ctx.p.money < FERT_COSTS.snip) return;
      ctx.p.flags.sterile = true;
      result(ctx, {
        title: "Snip snip",
        emoji: "✂️",
        text: ctx.p.gender === "male" ? "I got a vasectomy. I iced it with a bag of frozen peas and a lot of reflection." : "I had my tubes tied. No surprises from here on out.",
        effects: [{ money: -FERT_COSTS.snip }],
      });
    },
  },
  {
    id: "fert-reverse",
    label: "Reverse it",
    emoji: "🔄",
    group: "fertility",
    description: `${fmtMoney(FERT_COSTS.reverse)} · 55% odds`,
    minAge: 21,
    perYear: 1,
    when: ({ p }) => !!p.flags.sterile,
    disabled: ({ s, p }) => jailed(s) || (!p.flags.sterile ? "Nothing to reverse" : need(p, FERT_COSTS.reverse)),
    run: (ctx) => {
      const { s } = ctx;
      if (jailed(s) || !ctx.p.flags.sterile || ctx.p.money < FERT_COSTS.reverse) return;
      if (chance(s, 0.55)) {
        delete ctx.p.flags.sterile;
        result(ctx, { title: "Reversal", emoji: "🔄", tone: "good", text: "The reversal worked. The baby door is open again.", effects: [{ money: -FERT_COSTS.reverse }] });
      } else {
        result(ctx, { title: "Reversal", emoji: "🔄", tone: "bad", text: "The reversal didn't work. The surgeon suggested adoption. A refund was not suggested.", effects: [{ money: -FERT_COSTS.reverse }] });
      }
    },
  },
]);

// ---------------------------------------------------------------------------
// Manual popups used by the actions above
// ---------------------------------------------------------------------------

const hasNpc = (ctx: Ctx) => !!ctx.npc && ctx.npc.alive;
const markAttention: Effect = { fn: (c) => void (c.npc && (c.npc.meta.lastAttention = c.p.age)) };

function candidateText(kind: CandidateKind) {
  return (ctx: Ctx): string => {
    const v = ctx.vars;
    const he = v.cgender === "male" ? "He" : "She";
    const odds = pct(candidateOdds(ctx.p, v));
    if (kind === "teen") return `There's ${v.cfirst} ${v.clast} from my grade. ${he} ${v.cquirk}. My odds: ${odds}.`;
    if (kind === "blind") return `A friend of a friend set me up on a blind date. All I know is ${he.toLowerCase()}'s ${v.cage} and ${v.cquirk}. My odds: ${odds}.`;
    const job = String(v.cjob || "Freelancer");
    const intro = kind === "app" ? "New match:" : kind === "matchmaker" ? "The matchmaker set me up with" : "I met";
    const article = /^[AEIOU]/i.test(job) ? "an" : "a";
    return `${intro} ${v.cfirst} ${v.clast}, ${v.cage}, ${article} ${job.toLowerCase()}. ${he} ${v.cquirk}. Looks ${v.clooks}% · Smarts ${v.csmarts}%. My odds: ${odds}.`;
  };
}

const TEEN_NO = ['"ew, no"', '"maybe in another life"', '"I like someone else"', '"who are you again?"'];

function candidateEvent(kind: CandidateKind, id: string, title: string, emoji: string, yes: string, no: string, bonusChoice?: { label: string; cost: number; bonus: number }): EventDef {
  const outcomes = (bonus: number, cost: number) => [
    {
      weight: (ctx: Ctx) => candidateOdds(ctx.p, ctx.vars, bonus),
      text: kind === "teen" ? "{cfirst} said yes! We're going out. Mostly we text and sit near each other at lunch." : "{cfirst} said yes! We're officially dating.",
      tone: "good" as const,
      effects: [
        ...(cost ? [{ money: -cost }] : []),
        { stat: "happiness" as const, d: [6, 12] as [number, number] },
        {
          fn: (ctx: Ctx) => {
            if (!partnerFromVars(ctx.s, ctx.vars)) log(ctx.s, "Then I remembered I'm already seeing someone. Awkward.", "neutral");
          },
        },
      ] as Effect[],
    },
    {
      weight: (ctx: Ctx) => 1 - candidateOdds(ctx.p, ctx.vars, bonus),
      text: kind === "teen" ? (ctx: Ctx) => `{cfirst} said ${pick(ctx.s, TEEN_NO)}. I'm moving to another lunch table. Possibly another country.` : "{cfirst} looked at me like I was a parking ticket. Rejected.",
      tone: "bad" as const,
      effects: [...(cost ? [{ money: -cost }] : []), { stat: "happiness" as const, d: [-6, -2] as [number, number] }] as Effect[],
    },
  ];
  const choices: ChoiceDef[] = [{ label: yes, emoji: "💘", when: (ctx) => !currentPartner(ctx.s), outcomes: outcomes(0, 0) }];
  if (bonusChoice) {
    choices.push({ label: bonusChoice.label, emoji: "⭐", when: (ctx) => !currentPartner(ctx.s) && ctx.p.money >= bonusChoice.cost, outcomes: outcomes(bonusChoice.bonus, bonusChoice.cost) });
  }
  choices.push({ label: no, emoji: "👋", outcomes: [{ text: kind === "teen" ? "I chickened out and stared at my shoes instead. Classic me." : "I passed. Not feeling it." }] });
  return { id, tag: "Love", title, emoji, manual: true, when: (ctx) => !!ctx.vars.cfirst, text: candidateText(kind), choices };
}

function proposeOdds(n: Person, ringBonus: number): number {
  return clamp(0.25 + (n.relationship - 50) * 0.012 + Math.min(num(n.meta.yearsTogether), 4) * 0.06 + ringBonus, 0.05, 0.95);
}

function ringChoice(label: string, emoji: string, cost: number, bonus: number): ChoiceDef {
  return {
    label,
    emoji,
    when: (ctx) => ctx.p.money >= cost,
    outcomes: [
      {
        weight: (ctx) => (ctx.npc ? proposeOdds(ctx.npc, bonus) : 0),
        text: cost >= 60000 ? "I got down on one knee with a rock the size of a grape. {npc} said YES before I finished the sentence!" : "I got down on one knee. {npc} said YES! We're engaged!",
        tone: "major",
        effects: [
          { money: -cost },
          { stat: "happiness", d: [8, 15] },
          { rel: [5, 12] },
          {
            fn: (ctx) => {
              if (!ctx.npc || ctx.npc.role !== "partner") return;
              ctx.npc.role = "fiance";
              ctx.npc.meta.engagedYears = 0;
              ctx.npc.meta.lastAttention = ctx.p.age;
              count(ctx.s, "engagements");
            },
          },
        ],
      },
      {
        weight: (ctx) => (ctx.npc ? 1 - proposeOdds(ctx.npc, bonus) : 1),
        text: 'I got down on one knee. {npc} said, "Oh. Oh no. Please get up." Rejected.',
        tone: "bad",
        effects: [{ stat: "happiness", d: [-12, -5] }, { rel: [-15, -6] }],
      },
    ],
  };
}

function weddingChoice(label: string, emoji: string, cost: number, text: string, happy: [number, number]): ChoiceDef {
  return {
    label,
    emoji,
    when: (ctx) => ctx.p.money >= cost,
    outcomes: [
      {
        text,
        tone: "major",
        effects: [
          { money: -cost },
          { stat: "happiness", d: happy },
          { rel: [5, 12] },
          {
            fn: (ctx) => {
              if (ctx.npc && ctx.npc.role === "fiance") marry(ctx.s, ctx.npc, { prenup: !!ctx.npc.meta.prenupPending });
            },
          },
        ],
      },
    ],
  };
}

function collegeChoice(label: string, emoji: string, cost: number, text: string): ChoiceDef {
  return {
    label,
    emoji,
    when: (ctx) => ctx.p.money >= cost,
    outcomes: [
      {
        text,
        tone: "good",
        effects: [
          { money: -cost },
          { rel: [10, 20] },
          {
            fn: (ctx) => {
              if (!ctx.npc) return;
              ctx.npc.meta.collegePaid = true;
              ctx.npc.meta.collegeTier = cost >= 240000 ? "elite" : cost >= 60000 ? "state" : "community";
            },
          },
        ],
      },
    ],
  };
}

registerEvents([
  candidateEvent("teen", "love-candidate-teen", "CRUSH", "💌", "Ask them out", "Chicken out"),
  candidateEvent("date", "love-candidate-date", "A DATE", "🌹", "Ask them out", "Pass"),
  candidateEvent("app", "love-candidate-app", "IT'S A MATCH", "📲", "Swipe right", "Swipe left", { label: "Super-like ($5, +10%)", cost: 5, bonus: 0.1 }),
  candidateEvent("blind", "love-candidate-blind", "BLIND DATE", "🙈", "Go on the date", "Fake an emergency"),
  candidateEvent("matchmaker", "love-candidate-matchmaker", "MATCHMADE", "🧐", "Ask them out", "Pass"),
  {
    id: "rel-gift-pop",
    tag: "People",
    title: "GIFT",
    emoji: "🎁",
    manual: true,
    when: hasNpc,
    text: "What should I get {npc}?",
    choices: [
      {
        label: "Something cheap ($15)",
        emoji: "🧦",
        when: ({ p }) => p.money >= 15,
        outcomes: [
          { weight: 2, text: "I gave {npc} a novelty mug. {He} said {he} loved it, then put it in the back of the cupboard.", tone: "good", effects: [{ money: -15 }, { rel: [1, 5] }, markAttention] },
          { weight: 1, text: "I gave {npc} a pack of socks. {He} looked at them like a gas bill.", effects: [{ money: -15 }, { rel: [-3, 1] }] },
        ],
      },
      {
        label: "Something nice ($150)",
        emoji: "🎀",
        when: ({ p }) => p.money >= 150,
        outcomes: [
          { weight: 4, text: "I gave {npc} a really thoughtful gift. {He} teared up a little. I'm great at this.", tone: "good", effects: [{ money: -150 }, { rel: [6, 12] }, { stat: "happiness", d: [1, 4] }, markAttention] },
          { weight: 1, text: 'I gave {npc} a candle that smells like "ocean breeze". {He} is allergic to ocean breeze.', tone: "bad", effects: [{ money: -150 }, { rel: [-4, 0] }] },
        ],
      },
      {
        label: "Something lavish ($5,000)",
        emoji: "💎",
        when: ({ p }) => p.money >= 5000,
        outcomes: [
          { weight: 5, text: "I gave {npc} something sparkly and outrageous. {He} screamed. In a good way.", tone: "good", effects: [{ money: -5000 }, { rel: [12, 22] }, { stat: "happiness", d: [2, 5] }, markAttention] },
          { weight: 1, text: "I gave {npc} a huge, expensive gift. {He} asked what I did wrong.", effects: [{ money: -5000 }, { rel: [2, 6] }] },
        ],
      },
      { label: "Never mind", emoji: "🙃", outcomes: [{ text: "I decided my presence is the gift." }] },
    ],
  },
  {
    id: "rel-argue-pop",
    tag: "People",
    title: "ARGUMENT",
    emoji: "😤",
    manual: true,
    when: hasNpc,
    text: (ctx) => `${ctx.npc?.first ?? "Someone"} and I got into it about ${ctx.vars.topic ?? "nothing in particular"}. Voices are rising.`,
    choices: [
      {
        label: "Apologize",
        emoji: "🙏",
        outcomes: [
          { weight: 3, text: "I apologized. {npc} accepted. We hugged it out, stiffly.", tone: "good", effects: [{ rel: [2, 6] }, { hidden: "karma", d: 1 }] },
          { weight: 1, text: 'I apologized. {npc} said "you should be". Infuriating.', effects: [{ rel: [-2, 1] }] },
        ],
      },
      { label: "Agree to disagree", emoji: "🤝", outcomes: [{ text: "We agreed to disagree. We'll both stay right about it in our heads forever.", effects: [{ rel: [-2, 2] }] }] },
      {
        label: "Double down",
        emoji: "📢",
        outcomes: [
          { weight: 1, text: "I doubled down and won the argument. {npc} hasn't spoken to me since. Worth it.", effects: [{ rel: [-12, -6] }, { stat: "happiness", d: [1, 4] }] },
          { weight: 1, text: "I doubled down. {npc} tripled down. Nobody won. The neighbors enjoyed it.", tone: "bad", effects: [{ rel: [-15, -8] }, { stat: "happiness", d: [-5, -1] }] },
        ],
      },
      { label: "Storm off", emoji: "🚪", outcomes: [{ text: "I stormed off and slammed a door. It was a sliding door. Less dramatic than planned.", effects: [{ rel: [-6, -2] }] }] },
    ],
  },
  {
    id: "rel-prank-revenge",
    tag: "People",
    title: "REVENGE",
    emoji: "🪤",
    manual: true,
    when: hasNpc,
    text: "{npc} finally got me back for that prank. I opened my closet and three hundred plastic ball-pit balls rained down on me.",
    choices: [
      { label: "Laugh it off", emoji: "😂", outcomes: [{ text: "I laughed. {npc} laughed. Truce declared.", tone: "good", effects: [{ rel: [5, 10] }, { stat: "happiness", d: [2, 5] }] }] },
      { label: "Plot round three", emoji: "😈", outcomes: [{ text: "I'm already planning my counterattack. This is war.", effects: [{ rel: [-5, 0] }, { stat: "happiness", d: [0, 3] }] }] },
    ],
  },
  {
    id: "love-propose-pop",
    tag: "Love",
    title: "THE QUESTION",
    emoji: "💍",
    manual: true,
    when: (ctx) => hasNpc(ctx) && ctx.npc!.role === "partner" && bothAdults(ctx.p, ctx.npc!),
    text: (ctx) => `I'm going to ask ${ctx.npc!.first} to marry me. Odds without a ring: ${pct(proposeOdds(ctx.npc!, 0))}. A better ring helps. What am I bringing?`,
    choices: [
      ringChoice("Just my heart ($0)", "🫀", 0, 0),
      ringChoice("A modest ring ($1,500, +6%)", "💍", 1500, 0.06),
      ringChoice("A sparkly ring ($8,000, +12%)", "💎", 8000, 0.12),
      ringChoice("A ridiculous rock ($60,000, +20%)", "👑", 60000, 0.2),
    ],
  },
  {
    id: "love-prenup-pop",
    tag: "Love",
    title: "PRENUP?",
    emoji: "📝",
    manual: true,
    when: (ctx) => hasNpc(ctx) && ctx.npc!.role === "fiance",
    text: (ctx) => `Before the wedding: I have ${fmtMoney(ctx.p.money)} and ${ctx.npc!.first} has ${fmtMoney(ctx.npc!.money)}. Do I ask for a prenup?`,
    choices: [
      {
        label: "Ask for a prenup",
        emoji: "📝",
        outcomes: [
          {
            weight: (c) => (c.npc ? relOdds(c.npc, 0.65) : 1),
            text: '{npc} signed the prenup without a fuss. "How romantic," {he} said, not romantically.',
            effects: [{ fn: (c) => void (c.npc && (c.npc.meta.prenupPending = true)) }],
            then: "love-wedding-pop",
          },
          {
            weight: (c) => (c.npc ? 1 - relOdds(c.npc, 0.65) : 0),
            text: "{npc} was hurt that I asked and refused to sign. We're getting married without one.",
            tone: "bad",
            effects: [{ rel: [-12, -5] }],
            then: "love-wedding-pop",
          },
        ],
      },
      { label: "No prenup, it's love", emoji: "💞", outcomes: [{ text: "No prenup. What's mine is ours. What could possibly go wrong?", effects: [{ rel: [2, 5] }], then: "love-wedding-pop" }] },
    ],
  },
  {
    id: "love-wedding-pop",
    tag: "Love",
    title: "WEDDING",
    emoji: "💒",
    manual: true,
    when: (ctx) => hasNpc(ctx) && ctx.npc!.role === "fiance" && bothAdults(ctx.p, ctx.npc!),
    text: "{npc} and I are finally doing it. What kind of wedding are we throwing?",
    choices: [
      weddingChoice("Courthouse ($200)", "🏛️", 200, "We got married at the courthouse between a parking dispute and a fishing-license appeal. Perfect.", [3, 8]),
      weddingChoice("Backyard party ($8,000)", "🌼", 8000, "We got married in the backyard. A distant uncle cried through the vows and then fell into the cake. Iconic.", [8, 14]),
      weddingChoice("Fancy ballroom ($40,000)", "🥂", 40000, "We had a ballroom wedding with a string quartet and an ice sculpture of us. It melted during the speeches. Still magical.", [12, 18]),
      weddingChoice("Destination wedding ($120,000)", "🏝️", 120000, "We got married on a cliff overlooking the sea. Half the guests got sunburned. Worth every penny.", [15, 22]),
      { label: "Not yet", emoji: "⏳", outcomes: [{ text: "We decided to wait a little longer. {npc} sighed loudly.", effects: [{ rel: [-5, -1] }] }] },
    ],
  },
  {
    id: "kids-discipline-pop",
    tag: "Parenting",
    title: "DISCIPLINE",
    emoji: "📏",
    manual: true,
    when: (ctx) => {
      if (!hasNpc(ctx) || !isKid(ctx.npc!)) return false;
      if (!ctx.vars.deed) ctx.vars.deed = pick(ctx.s, ["drew on the dog", "lied about homework", "was rude to the mail carrier", "flooded the bathroom on purpose", "tried to sell my stuff online", "repeated a word they learned from me"]);
      return true;
    },
    text: "{npc} {deed}. Time to parent. How?",
    choices: [
      {
        label: "Calm talk",
        emoji: "🗣️",
        outcomes: [
          { weight: 3, text: "I sat {npc} down for a calm talk. {He} actually listened. Who is this child?", tone: "good", effects: [{ rel: [2, 6] }, { npcStat: "smarts", d: [0, 2] }] },
          { weight: 1, text: "I tried a calm talk. {npc} stared through me like a cat.", effects: [{ rel: [-2, 1] }] },
        ],
      },
      { label: "Ground them", emoji: "🔒", outcomes: [{ text: "I grounded {npc} for a week. {He} said I'm ruining {his} life. So it's working.", effects: [{ rel: [-8, -3] }] }] },
      { label: "Take away screens", emoji: "📵", outcomes: [{ text: "I confiscated every screen in the house. {npc} discovered books out of pure desperation.", effects: [{ rel: [-6, -2] }, { npcStat: "smarts", d: [1, 3] }] }] },
      { label: "Let it slide", emoji: "🤷", outcomes: [{ text: "I let it slide. {npc} looked at me like I'd shown weakness. I had.", effects: [{ rel: [1, 4] }, { hidden: "discipline", d: -1 }] }] },
    ],
  },
  {
    id: "kids-college-pop",
    tag: "Parenting",
    title: "TUITION",
    emoji: "🎓",
    manual: true,
    when: (ctx) => hasNpc(ctx) && isKid(ctx.npc!),
    text: "{npc} got into college, and the tuition bill just landed on my kitchen table with a thud. What do I cover?",
    choices: [
      collegeChoice("Community college ($15,000)", "🏫", 15000, "I paid for {npc}'s community college. Smart, affordable, and {he} still lives close enough to do my laundry."),
      collegeChoice("State university ($60,000)", "🎓", 60000, "I paid for {npc}'s state university. {He} called me crying with gratitude. Then asked for pizza money."),
      collegeChoice("Elite university ($240,000)", "🏛️", 240000, 'I paid for {npc}\'s fancy university. {He} now starts sentences with "well, actually" at dinner.'),
      { label: "They can take loans", emoji: "🙅", outcomes: [{ text: "I told {npc} that student loans build character. {He} disagrees, loudly.", effects: [{ rel: [-10, -4] }] }] },
    ],
  },
]);

// ---------------------------------------------------------------------------
// Yearly systems (orders 12-19)
// ---------------------------------------------------------------------------

const KID_MAJORS = ["Biology", "Business", "Computer Science", "English", "Nursing", "Psychology", "Engineering", "History", "Art", "Economics", "Film", "Marine Biology"];

function romanceYear(s: GameState) {
  const p = s.player;
  for (const n of peopleByRole(s, ROMANTIC_ROLES)) {
    if (!romanceAgeOk(p.age, n.age)) {
      // never adult + minor: the relationship ends quietly
      n.role = "ex";
      n.relationship = Math.min(n.relationship, 40);
      log(s, `${n.first} and I went our separate ways. Different chapters of life.`, "neutral");
      continue;
    }
    n.meta.yearsTogether = num(n.meta.yearsTogether) + 1;
    if (n.role === "spouse") n.meta.yearsMarried = num(n.meta.yearsMarried) + 1;
    if (n.role === "fiance") n.meta.engagedYears = num(n.meta.engagedYears) + 1;
    const neglected = num(n.meta.lastAttention, p.age - 1) < p.age - 1;
    if (p.prison) addRel(n, -int(s, 3, 8));
    else if (neglected) addRel(n, -int(s, 4, 10));
    if (n.relationship >= 75) addStress(s, -int(s, 1, 4));

    if (p.age < 18) {
      if (chance(s, 0.35)) {
        n.role = "ex";
        n.relationship = Math.min(n.relationship, 45);
        log(s, pick(s, [`${n.first} broke up with me with a folded note in class. It had a sad face drawn on it.`, `${n.first} and I broke up. We're "still friends", which means we ignore each other at lunch.`]), "bad");
        addStat(s, "happiness", -int(s, 2, 8));
      }
      continue;
    }

    if (n.role === "fiance" && num(n.meta.engagedYears) > 3) {
      addRel(n, -int(s, 3, 8));
      if (num(n.meta.engagedYears) === 4) log(s, `${n.first} asked if we're ever actually getting married. Fair question.`, "neutral");
    }

    const leaveOdds = n.relationship < 25 ? (n.role === "spouse" ? 0.2 : 0.3) : p.prison && n.relationship < 50 ? 0.1 : 0;
    if (leaveOdds && chance(s, leaveOdds)) {
      const wasSpouse = n.role === "spouse";
      const name = n.first;
      const settle = splitUp(s, n, false);
      const extra = settle ? ` ${settle < 0 ? `It cost me ${fmtMoney(-settle)}.` : `I came out ${fmtMoney(settle)} ahead.`}` : "";
      log(
        s,
        wasSpouse ? `${name} filed for divorce. I didn't see it coming. Everyone else did.${extra}` : `${name} dumped me. Apparently I'm "emotionally unavailable". I don't want to talk about it.`,
        "bad",
        settle ? { money: settle } : undefined,
      );
      addStat(s, "happiness", -int(s, 5, 15));
    }
  }
}

function kidsYear(s: GameState) {
  for (const k of myKids(s)) {
    if (k.age >= 18 && !k.meta.movedOut) {
      k.meta.movedOut = true;
      log(s, `${k.first} moved out. The house is quiet. Suspiciously quiet. I miss the noise.`, "neutral");
      addStat(s, "happiness", -int(s, 0, 4));
    }
    if (k.age >= 18 && !k.jobTitle && !(k.meta.collegePaid && k.age < 22)) {
      const job = pick(s, ADULT_JOBS.filter((j) => j[1] > 0));
      k.jobTitle = job[0];
      k.salary = job[1];
    }
    if (k.meta.collegePaid && !k.meta.degree && k.age >= 22) {
      const major = pick(s, KID_MAJORS);
      k.meta.degree = `BA:${major}`;
      const job = pick(s, ADULT_JOBS.filter((j) => j[1] >= 50000));
      k.jobTitle = job[0];
      k.salary = Math.round(job[1] * (k.meta.collegeTier === "elite" ? 1.4 : 1.1));
      log(s, `${k.first} graduated with a degree in ${major}! I cried more than at my own wedding.`, "good");
      addStat(s, "happiness", int(s, 3, 8));
    }
    if (k.age >= 18 && k.salary) k.money = Math.round(k.money + k.salary * 0.08);

    // marriage (in-law kept out of the main friend list via meta.inlaw)
    const kidSpouse = Object.values(s.people).find((x) => x.alive && x.meta.spouseOf === k.id);
    if (!kidSpouse && k.age >= 22 && k.age <= 50 && chance(s, 0.07)) {
      const opposite: Gender = k.gender === "male" ? "female" : "male";
      const g: Gender = npcInto(s, k, opposite) ? opposite : k.gender;
      const nm = makeName(s, g);
      createPerson(s, {
        role: "friend",
        gender: g,
        first: nm.first,
        last: nm.last,
        age: clamp(k.age + int(s, -4, 4), 18, 90),
        relationship: int(s, 35, 70),
        money: int(s, 1000, 60000),
        jobTitle: pick(s, ADULT_JOBS)[0],
        meta: { inlaw: true, spouseOf: k.id, yearsMarried: 0, sexuality: g === k.gender ? "gay" : "straight" },
      });
      log(s, `${k.first} married ${nm.first}! I gave a speech. Nobody asked me to give a speech.`, "good");
      addStat(s, "happiness", int(s, 2, 6));
    }
    if (kidSpouse) kidSpouse.meta.yearsMarried = num(kidSpouse.meta.yearsMarried) + 1;

    // grandkids (meta.parentId = my child's id)
    const already = peopleByRole(s, GRANDKID_ROLES, false).filter((g) => g.meta.parentId === k.id).length;
    if (k.age >= 21 && k.age <= 44 && already < 4 && chance(s, kidSpouse ? 0.12 : 0.025)) {
      const g: Gender = chance(s, 0.5) ? "male" : "female";
      const gk = createPerson(s, {
        role: g === "male" ? "grandson" : "granddaughter",
        gender: g,
        first: babyName(s, g, chance(s, 0.3) ? "trendy" : "classic"),
        last: k.last,
        age: 0,
        relationship: int(s, 60, 95),
        meta: { parentId: k.id, sexuality: randomSexuality(s) },
      });
      log(s, `${k.first} had a baby: ${gk.first}! I'm a grandparent${already ? " again" : ""}. I immediately bought too many toys.`, "major");
      addStat(s, "happiness", int(s, 4, 10));
    }
  }
}

function parentsYear(s: GameState) {
  const p = s.player;
  const mom = peopleByRole(s, "mother")[0];
  const dad = peopleByRole(s, "father")[0];
  const together = !!mom && !!dad && !dad.meta.separated && !mom.meta.separated;

  // a new baby sibling while I'm young
  if (p.age <= 12 && mom && mom.age >= 20 && mom.age <= 43) {
    const step = peopleByRole(s, "stepfather").find((x) => x.meta.marriedTo === mom.id);
    if ((together || step) && chance(s, 0.06)) {
      const g: Gender = chance(s, 0.5) ? "male" : "female";
      const half = !together && !!step;
      const sib = createPerson(s, {
        role: g === "male" ? "brother" : "sister",
        gender: g,
        first: babyName(s, g),
        last: half && step ? step.last : p.last,
        age: 0,
        relationship: int(s, 60, 90),
        meta: { sexuality: randomSexuality(s), ...(half ? { half: true } : {}) },
      });
      const he = g === "male" ? "He" : "She";
      log(s, `Mom came home from the hospital with a surprise: my new baby ${g === "male" ? "brother" : "sister"}, ${sib.first}. ${he} screams at 3am. I respect the hustle.`, "major");
    }
  }

  // parents split up
  if (together && mom && dad && p.age < 30 && chance(s, 0.015)) {
    mom.meta.separated = true;
    dad.meta.separated = true;
    log(s, "My parents are getting divorced. They sat me down and said it's not my fault, which is exactly what you'd say if it were my fault.", "bad");
    addStat(s, "happiness", -int(s, 5, 15));
    if (p.age >= 6) addStress(s, int(s, 4, 10));
  }

  // a single (separated or widowed) parent remarries
  for (const par of [mom, dad]) {
    if (!par || par.age > 70) continue;
    const other = par === mom ? dad : mom;
    const available = !!par.meta.separated || !other || !other.alive;
    if (!available) continue;
    if (peopleByRole(s, ["stepfather", "stepmother"]).some((x) => x.meta.marriedTo === par.id)) continue;
    if (!chance(s, 0.05)) continue;
    const stepRole: Role = par.gender === "female" ? "stepfather" : "stepmother";
    const g: Gender = stepRole === "stepfather" ? "male" : "female";
    const nm = makeName(s, g);
    createPerson(s, {
      role: stepRole,
      gender: g,
      first: nm.first,
      last: nm.last,
      age: clamp(par.age + int(s, -6, 6), 22, 95),
      relationship: int(s, 25, 65),
      money: int(s, 2000, 150000),
      jobTitle: pick(s, ADULT_JOBS)[0],
      meta: { marriedTo: par.id, step: true },
    });
    const he = g === "male" ? "He" : "She";
    const him = g === "male" ? "him" : "her";
    log(s, `${callName(par)} got remarried to someone named ${nm.first}. I have a step${g === "male" ? "dad" : "mom"} now. ${he} keeps asking me to call ${him} "pal".`, "major");
    if (p.age < 18 && chance(s, 0.35)) {
      const sg: Gender = chance(s, 0.5) ? "male" : "female";
      createPerson(s, {
        role: sg === "male" ? "brother" : "sister",
        gender: sg,
        last: nm.last,
        age: clamp(p.age + int(s, -5, 5), 0, 30),
        relationship: int(s, 20, 60),
        meta: { step: true, sexuality: randomSexuality(s) },
      });
      log(s, "The package deal came with a stepsibling. We're circling each other like cats.", "neutral");
    }
  }
}

function friendsYear(s: GameState) {
  const p = s.player;
  if (p.prison) return;
  // classmates and coworkers who really like me become real friends
  for (const n of peopleByRole(s, ["classmate", "coworker"])) {
    if (n.relationship >= 75 && chance(s, 0.2)) {
      n.role = "friend";
      n.meta.metAt = p.age;
      log(s, `${n.first} and I went from "people who sit near each other" to actual friends.`, "good");
    }
  }
  // drifting apart
  for (const f of peopleByRole(s, FRIEND_ROLES)) {
    if (isInLaw(f)) continue;
    if (f.relationship <= 10 && !f.meta.drifted) {
      f.meta.drifted = true;
      if (f.role === "bestfriend") f.role = "friend";
      log(s, `${f.first} and I drifted apart. We still like each other's posts, though.`, "neutral");
    }
  }
  // new friends now and then
  const active = peopleByRole(s, FRIEND_ROLES).filter((f) => !isInLaw(f) && !f.meta.drifted).length;
  if (p.age >= 4 && p.age <= 80 && active < 3 && chance(s, active === 0 ? 0.3 : 0.12)) {
    const f = makeFriend(s);
    const where = p.age < 18 ? "at school" : p.age < 30 ? "at a party" : p.age < 65 ? "at the dog park" : "at the community center";
    log(s, `I made a new friend ${where}: ${f.first}.`, "good");
  }
  // a close circle keeps stress down
  const close = peopleByRole(s, FRIEND_ROLES).filter((f) => f.relationship >= 70).length;
  if (close >= 2) addStress(s, -int(s, 1, 3));
}

function housekeepingYear(s: GameState) {
  const p = s.player;
  const heirId = p.flags.willHeir;
  if (heirId !== undefined) {
    const heir = typeof heirId === "string" ? s.people[heirId] : undefined;
    if (!heir || !heir.alive || !isKid(heir)) {
      delete p.flags.willHeir;
      log(s, "My will needs updating: everything goes back to being split evenly.", "neutral");
    }
  }
  if (p.flags.pregnant && !babyOnTheWay(s)) delete p.flags.pregnant;
  for (const n of Object.values(s.people)) if (n.meta.pregnant && !s.scheduled.some((x) => x.eventId === "kids-birth" && x.npcId === n.id)) delete n.meta.pregnant;
  syncNotParent(s);
}

registerYearly({ id: "rel-romance", order: 12, run: romanceYear });
registerYearly({ id: "rel-kids", order: 13, run: kidsYear });
registerYearly({ id: "rel-parents", order: 14, run: parentsYear });
registerYearly({ id: "rel-friends", order: 16, run: friendsYear });
registerYearly({ id: "rel-housekeeping", order: 19, run: housekeepingYear });

/** Short "how we're doing" line for the person view. */
export function personBlurb(s: GameState, n: Person): string {
  if (!n.alive) {
    if (n.meta.ranAway) return `Ran away at age ${n.deathAge ?? n.age}.`;
    return `Died at ${n.deathAge ?? n.age}${n.deathCause ? ` from ${n.deathCause}` : ""}.`;
  }
  const yrs = (v: unknown) => `${num(v)} ${num(v) === 1 ? "year" : "years"}`;
  const bits: string[] = [];
  if (n.role === "spouse") bits.push(`Married ${yrs(n.meta.yearsMarried)}${n.meta.prenup ? " · prenup" : ""}`);
  else if (n.role === "fiance") bits.push(`Engaged ${yrs(n.meta.engagedYears)}`);
  else if (n.role === "partner") bits.push(`Together ${yrs(n.meta.yearsTogether)}`);
  if (n.meta.pregnant) bits.push("Expecting 🤰");
  if (n.jobTitle) bits.push(n.jobTitle);
  if (typeof n.meta.degree === "string") bits.push(n.meta.degree.replace(":", " in "));
  if (n.meta.movedOut && isKid(n)) bits.push("Moved out");
  const sp = Object.values(s.people).find((x) => x.alive && x.meta.spouseOf === n.id && x.role === "friend");
  if (sp) bits.push(`Married to ${fullName(sp)}`);
  return bits.join(" · ");
}
