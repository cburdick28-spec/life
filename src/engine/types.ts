// Core game types for Lifespan. Everything the engine touches lives here.

export type StatKey = "happiness" | "health" | "smarts" | "looks";
export const STAT_KEYS: StatKey[] = ["happiness", "health", "smarts", "looks"];

export type HiddenKey =
  | "karma"
  | "athleticism"
  | "discipline"
  | "fertility"
  | "willpower"
  | "craziness"
  | "charisma";
export const HIDDEN_KEYS: HiddenKey[] = [
  "karma",
  "athleticism",
  "discipline",
  "fertility",
  "willpower",
  "craziness",
  "charisma",
];

export type Gender = "male" | "female";
export type Sexuality = "straight" | "gay" | "bi";

export type Role =
  | "mother"
  | "father"
  | "stepmother"
  | "stepfather"
  | "brother"
  | "sister"
  | "grandmother"
  | "grandfather"
  | "son"
  | "daughter"
  | "grandson"
  | "granddaughter"
  | "friend"
  | "bestfriend"
  | "enemy"
  | "partner"
  | "fiance"
  | "spouse"
  | "ex"
  | "exspouse"
  | "classmate"
  | "teacher"
  | "coworker"
  | "boss"
  | "pet"
  | "cellmate"
  | "tenant"
  | "follower";

export const FAMILY_ROLES: Role[] = [
  "mother",
  "father",
  "stepmother",
  "stepfather",
  "brother",
  "sister",
  "grandmother",
  "grandfather",
  "son",
  "daughter",
  "grandson",
  "granddaughter",
];
export const ROMANTIC_ROLES: Role[] = ["partner", "fiance", "spouse"];

export interface Person {
  id: string;
  first: string;
  last: string;
  gender: Gender;
  age: number;
  alive: boolean;
  role: Role;
  /** 0-100, how they feel about the player */
  relationship: number;
  stats: Record<StatKey, number>;
  /** NPC personality: 0-100 */
  craziness: number;
  generosity: number;
  money: number;
  jobTitle?: string;
  salary?: number;
  deathAge?: number;
  deathCause?: string;
  /** Pets only */
  species?: string;
  /** free-form NPC data (e.g. school id, years together, custody) */
  meta: Record<string, number | string | boolean>;
}

export type SchoolStage =
  | "none"
  | "preschool"
  | "elementary"
  | "middle"
  | "high"
  | "university"
  | "grad"
  | "done";

export interface Education {
  stage: SchoolStage;
  /** 0-100 grade bar */
  grades: number;
  /** 0-100 popularity at school */
  popularity: number;
  yearsInStage: number;
  stageLength: number;
  highSchoolGrad: boolean;
  dropout: boolean;
  /** degrees earned, e.g. ["BS:Computer Science", "MD"] */
  degrees: string[];
  major?: string;
  gradProgram?: string;
  studentLoans: number;
  scholarship?: string;
  clubs: string[];
  clique?: string;
}

export interface Career {
  jobId: string;
  title: string;
  company: string;
  salary: number;
  level: number;
  /** 0-100 performance bar */
  performance: number;
  yearsInRole: number;
  yearsTotal: number;
  partTime: boolean;
  /** special career track id (fame, politics, mafia, ...) */
  track?: string;
  meta: Record<string, number | string | boolean>;
}

export interface Disease {
  id: string;
  name: string;
  severity: number; // 0-100
  years: number;
  contagious?: boolean;
}

export interface CrimeRecord {
  crime: string;
  age: number;
  sentence: number;
}

export interface PrisonState {
  yearsLeft: number;
  totalSentence: number;
  security: "minimum" | "medium" | "maximum";
  crime: string;
  gang?: string;
  respect: number;
  escapeAttemptedThisYear: boolean;
  appealed: boolean;
}

export interface Royalty {
  title: string;
  country: string;
  respect: number;
  onThrone: boolean;
  heirRank: number;
}

export interface Fame {
  /** 0-100 fame bar */
  fame: number;
  followers: number;
  verified: boolean;
}

export type AssetKind =
  | "house"
  | "car"
  | "boat"
  | "aircraft"
  | "jewelry"
  | "instrument"
  | "heirloom"
  | "business"
  | "collectible";

export interface Asset {
  id: string;
  kind: AssetKind;
  name: string;
  emoji: string;
  purchasePrice: number;
  value: number;
  condition: number; // 0-100
  yearBought: number;
  mortgage?: { balance: number; yearlyPayment: number; yearsLeft: number };
  /** landlord: rented out */
  rental?: { tenantId?: string; rent: number; vacant: boolean };
  rarity?: "common" | "uncommon" | "rare" | "legendary";
  meta: Record<string, number | string | boolean>;
}

export interface Holding {
  symbol: string;
  shares: number;
  avgCost: number;
}

export interface Stock {
  symbol: string;
  name: string;
  price: number;
  history: number[];
  volatility: number;
  drift: number;
}

export interface Player {
  id: string;
  first: string;
  last: string;
  gender: Gender;
  sexuality: Sexuality;
  age: number;
  birthYear: number;
  alive: boolean;
  country: string;
  city: string;
  avatar: { skin: number; hair: number };
  stats: Record<StatKey, number>;
  hidden: Record<HiddenKey, number>;
  /** context bar 0-100: work/school/money pressure. High stress hurts happiness & health. */
  stress: number;
  money: number;
  education: Education;
  career: Career | null;
  retired: boolean;
  pension: number;
  prison: PrisonState | null;
  criminalRecord: CrimeRecord[];
  wanted: number; // heat from unsolved crimes
  fame: Fame;
  diseases: Disease[];
  royalty: Royalty | null;
  driversLicense: boolean;
  /** misc state switches. Content uses these heavily. */
  flags: Record<string, number | string | boolean>;
  talent?: string;
  /** hobby skill levels 0-100 keyed by hobby id */
  hobbies?: Record<string, number>;
  /** life goals: picked (active) and completed */
  goals?: { active: string[]; done: string[] };
  causeOfDeath?: string;
}

export interface LogEntry {
  text: string;
  /** visual tone of the entry */
  tone?: "good" | "bad" | "neutral" | "major";
  deltas?: Partial<Record<StatKey, number>>;
  money?: number;
}

export interface LogYear {
  age: number;
  year: number;
  entries: LogEntry[];
}

/** An event waiting for the player's decision (popup). */
export interface PendingEvent {
  uid: string;
  eventId: string;
  npcId?: string;
  vars: Record<string, string | number>;
}

/** A future consequence the engine will fire later. */
export interface Scheduled {
  eventId: string;
  atAge: number;
  npcId?: string;
  vars?: Record<string, string | number>;
}

export interface AncestorSummary {
  name: string;
  gender: Gender;
  born: number;
  died: number;
  age: number;
  cause: string;
  netWorth: number;
  ribbon: string;
  jobTitle?: string;
  generation: number;
}

export interface Legacy {
  familyName: string;
  generation: number;
  ancestors: AncestorSummary[];
  familyFortune: number;
}

export interface DeathSummary {
  age: number;
  year: number;
  cause: string;
  netWorth: number;
  ribbon: string;
  ribbonEmoji: string;
  ribbonText: string;
  epitaph: string;
  heirs: string[]; // person ids eligible to continue as
  highlights: string[];
}

/** A result card the UI shows after an action (dismissable). */
export interface Notice {
  title: string;
  text: string;
  emoji?: string;
  tone?: LogEntry["tone"];
  deltas?: Partial<Record<StatKey, number>>;
  money?: number;
}

export interface Settings {
  autoResolve: boolean;
  darkMode: boolean;
  sound: boolean;
  matureEvents: boolean;
  /** birthday "Year in review" banner in the journal (undefined = on) */
  yearRecap?: boolean;
}

export interface GameState {
  version: number;
  seed: number;
  rng: number;
  year: number;
  player: Player;
  people: Record<string, Person>;
  assets: Asset[];
  holdings: Holding[];
  market: Stock[];
  log: LogYear[];
  queue: PendingEvent[];
  notices: Notice[];
  scheduled: Scheduled[];
  /** eventId -> player age it last fired */
  eventHistory: Record<string, number>;
  /** per-year activity counters, reset each birthday */
  yearCounters: Record<string, number>;
  legacy: Legacy;
  achievements: string[];
  dead: DeathSummary | null;
  /** used by the attic search (heirloom) daily mini game */
  lastAtticDay?: string;
  idCounter: number;
  godMode: boolean;
  settings: Settings;
  /** how this life began, for "Try Again" (same seed, same options) */
  origin?: { seed: number; opts: Record<string, unknown> };
  /** weekly challenge progress keyed by challenge id */
  challenge?: { id: string; done: string[]; week?: number };
}

/** Context handed to every content callback. */
export interface Ctx {
  s: GameState;
  p: Player;
  npc?: Person;
  vars: Record<string, string | number>;
}

export type Range = number | [number, number];

export type Effect =
  | { stat: StatKey; d: Range }
  | { hidden: HiddenKey; d: Range }
  | { money: Range }
  | { rel: Range }
  | { npcStat: StatKey; d: Range }
  | { flag: string; value?: number | string | boolean }
  | { unflag: string }
  | { stress: Range }
  | { fame: Range }
  | { followers: Range }
  | { prison: Range; crime: string }
  | { record: string }
  | { disease: string }
  | { cure: string }
  | { die: string }
  | { npcDie: string }
  | { schedule: string; inYears: Range; keepNpc?: boolean }
  | { endRelationship: true }
  | { addPerson: Partial<Person> & { role: Role } }
  | { fn: (ctx: Ctx) => void };

export interface OutcomeDef {
  weight?: number | ((ctx: Ctx) => number);
  text: string | ((ctx: Ctx) => string);
  effects?: Effect[];
  tone?: LogEntry["tone"];
  /** immediately queue another event (chain) */
  then?: string;
}

export interface ChoiceDef {
  label: string;
  emoji?: string;
  when?: (ctx: Ctx) => boolean;
  outcomes: OutcomeDef[];
}

export type NpcPick =
  | Role
  | "parent"
  | "sibling"
  | "family"
  | "romantic"
  | "child"
  | "anyfriend"
  | "anyone";

export interface EventDef {
  id: string;
  /** small category tag shown on the popup */
  tag?: string;
  /** short header, e.g. "PLAYGROUND" */
  title?: string;
  emoji?: string;
  minAge?: number;
  maxAge?: number;
  weight?: number | ((ctx: Ctx) => number);
  once?: boolean;
  /** years before it can fire again */
  cooldown?: number;
  /** if true only fires via schedule / then / code, never randomly */
  manual?: boolean;
  /** fires even when the player is in prison (default false) */
  inPrison?: boolean;
  mature?: boolean;
  npc?: NpcPick;
  when?: (ctx: Ctx) => boolean;
  text: string | ((ctx: Ctx) => string);
  /** popup choices. If absent, event is passive and logged directly. */
  choices?: ChoiceDef[];
  /** passive effects (no choices) */
  effects?: Effect[];
  tone?: LogEntry["tone"];
}

/** An action in a menu (activities, relationship interactions, career menu...). */
export interface ActionDef {
  id: string;
  label: string;
  emoji: string;
  group: string;
  description?: string;
  minAge?: number;
  maxAge?: number;
  /** max uses per year (undefined = unlimited) */
  perYear?: number;
  /** show in menu */
  when?: (ctx: Ctx) => boolean;
  /** greyed out with reason */
  disabled?: (ctx: Ctx) => string | false;
  run: (ctx: Ctx) => void;
}
