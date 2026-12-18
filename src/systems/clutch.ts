// Clutch Moments: interactive big-game moments for pro athletes in league sports.
// After a season is simulated, proLeague calls clutchHook(). If the club was in a title race, a
// relegation scrap, a promotion push, a Continental Cup final or the playoffs, a manual popup is
// queued. The player either plays a minigame (penalty kick, fourth & goal, free throws) or lets the
// moment pass (auto-resolved by rating). The result rewrites the season: titles, survival, promotion.
//
// Everything here is pure or seeded. The minigame components call the same pure judge functions to
// animate the result, and send only the player's inputs into the engine via playClutch().
import { addStat, clamp, count } from "@/engine/core";
import { queueEvent, resolveChoice } from "@/engine/events";
import { registerAchievements, registerEvents } from "@/engine/registry";
import { chance, int, nextRaw, pick } from "@/engine/rng";
import type { Career, Ctx, GameState } from "@/engine/types";
import { LEAGUES, leagueById, packTable, teamStrength, unpackTable, type League, type LeagueSport, type Standing } from "./leagues";

export const CLUTCH_EVENT = "clutch-moment";
export const isClutchEvent = (id: string | undefined) => id === CLUTCH_EVENT;

export type ClutchKind = "title" | "relegation" | "promotion" | "cup" | "playoff" | "derby";
/** flip: the result is currently bad and a make turns it good. hold: currently good, a miss turns it bad. glory: already good, a make is extra. */
export type ClutchStake = "flip" | "hold" | "glory";

/** How close (points) a soccer race must be to become a clutch moment. */
export const CLOSE_RACE = 3;
/** Chance a qualifying season actually produces a popup. */
export const MOMENT_ODDS: Record<ClutchStake, number> = { flip: 0.8, hold: 0.8, glory: 0.5 };
export const PLAYOFF_FLIP_SHARE = 0.5;

/**
 * Extra moment kinds owned by other systems (e.g. rivalry.ts "derby"). A handler supplies the copy
 * and its own consequences; the generic make/miss bookkeeping (counters, fame, rating) still runs.
 * Registered at import time so this file never imports those systems (no cycles).
 */
export interface ClutchKindHandler {
  intro: (ctx: Ctx) => string;
  result: (ctx: Ctx, made: boolean) => string;
  apply: (s: GameState, v: Record<string, string | number>, made: boolean) => void;
}
const KIND_HANDLERS: Record<string, ClutchKindHandler> = {};
export function registerClutchKind(kind: ClutchKind, h: ClutchKindHandler) {
  KIND_HANDLERS[kind] = h;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));
/** Deterministic stream for one minigame (keeper dive, defense call, rim bounces). */
function stream(seed: number) {
  const st = { rng: seed | 0 };
  return () => nextRaw(st);
}

// ---------------------------------------------------------------------------
// Auto-resolve odds
// ---------------------------------------------------------------------------
const BASE: Record<LeagueSport, number> = { soccer: 0.74, football: 0.52, basketball: 0.6 };

/** Chance of coming through when the moment is auto-resolved (rating vs. the opponent, plus pressure). */
export function autoOdds(sport: LeagueSport, rating: number, opp: number, final: boolean): number {
  return clamp(BASE[sport] + (rating - opp) / 90 - (final ? 0.06 : 0.02), 0.12, 0.9);
}

// ---------------------------------------------------------------------------
// Penalty kick (soccer)
// ---------------------------------------------------------------------------
/** Where the power meter's sweet spot sits (0..1). */
export const PEN_SWEET = 0.72;
/** Half-width of the clean-strike band on the power meter. Better players get a wider band. */
export const penZone = (rating: number) => 0.06 + clamp(rating, 0, 100) * 0.0009;
/** Power meter speed in sweeps per second. Weaker players feel the nerves. */
export const penSpeed = (rating: number, final: boolean) => clamp(0.75 + (80 - rating) / 100, 0.6, 1.3) + (final ? 0.15 : 0);

export interface PenaltyInput {
  /** 0 left, 1 middle, 2 right */
  col: number;
  /** 0 low, 1 high */
  row: number;
  /** where I stopped the power meter, 0..1 */
  power: number;
}
export type PenaltyOutcome = "goal" | "saved" | "over" | "post";
export interface PenaltyResult {
  goal: boolean;
  outcome: PenaltyOutcome;
  strike: "clean" | "scuffed" | "shank";
  keeperCol: number;
  /** keeper read my run-up */
  read: boolean;
}

export function penaltyResult(seed: number, rating: number, keeper: number, input: PenaltyInput): PenaltyResult {
  const r = stream(seed);
  const col = clamp(Math.round(Number(input.col) || 0), 0, 2);
  const row = clamp(Math.round(Number(input.row) || 0), 0, 1);
  const power = clamp01(input.power);
  const readP = clamp(0.28 + (keeper - rating) / 150, 0.12, 0.5);
  const read = r() < readP;
  const guess = r();
  const keeperCol = read ? col : guess < 0.42 ? 0 : guess < 0.84 ? 2 : 1;
  const frame = r() < 0.1;
  const dev = Math.abs(power - PEN_SWEET);
  const zone = penZone(rating);
  const strike = dev <= zone ? "clean" : dev <= zone * 2.2 ? "scuffed" : "shank";
  const high = row === 1;
  const side = col !== 1;
  const wrongWay = keeperCol !== col;
  let outcome: PenaltyOutcome;
  if (strike === "shank") outcome = power > PEN_SWEET ? "over" : "saved";
  else if (strike === "scuffed" && high && power > PEN_SWEET) outcome = "over";
  else if (high && side && frame) outcome = "post";
  else if (wrongWay) outcome = "goal";
  else if (strike === "clean" && high && side) outcome = "goal"; // top bin: the dive was right and it didn't matter
  else outcome = "saved";
  return { goal: outcome === "goal", outcome, strike, keeperCol, read };
}

// ---------------------------------------------------------------------------
// Fourth & goal (gridiron)
// ---------------------------------------------------------------------------
export const PLAYS = [
  { id: "run", label: "Power run", emoji: "🐂", blurb: "Hand it off and push the pile" },
  { id: "pass", label: "Play-action pass", emoji: "🎯", blurb: "Fake the run, hit the corner" },
  { id: "option", label: "Read option", emoji: "🔀", blurb: "Keep it or pitch it on the edge" },
  { id: "sneak", label: "QB sneak", emoji: "🐢", blurb: "Lean forward and pray" },
] as const;
export const DEFENSES = [
  { id: "blitz", label: "Goal-line blitz", blurb: "Everybody crashes the line" },
  { id: "zone", label: "Zone shell", blurb: "Bodies dropped deep into the end zone" },
  { id: "man", label: "Man coverage", blurb: "Every receiver has a shadow" },
  { id: "spy", label: "QB spy", blurb: "One guy just stares at the quarterback" },
] as const;
/** success base: MATCHUP[play][defense] */
const MATCHUP = [
  [0.3, 0.66, 0.6, 0.5], // run
  [0.72, 0.34, 0.45, 0.6], // pass
  [0.46, 0.55, 0.66, 0.3], // option
  [0.42, 0.62, 0.56, 0.6], // sneak
];
/** Half-width of the green band on the snap meter. */
export const fdZone = (rating: number) => 0.08 + clamp(rating, 0, 100) * 0.0012;
export const fdSpeed = (rating: number, final: boolean) => clamp(0.8 + (78 - rating) / 90, 0.65, 1.35) + (final ? 0.15 : 0);

export interface FourthDownSetup {
  /** yards to the goal line */
  dist: number;
  /** index into DEFENSES (hidden until the snap) */
  defense: number;
  /** pre-snap look shown to the player (right ~2 times in 3) */
  hint: number;
}
export function fourthDownSetup(seed: number): FourthDownSetup {
  const r = stream(seed ^ 0x5eed);
  const dist = 1 + Math.floor(r() * 3);
  const defense = Math.floor(r() * 4);
  const honest = r() < 0.65;
  const other = (defense + 1 + Math.floor(r() * 3)) % 4;
  return { dist, defense, hint: honest ? defense : other };
}
export interface FourthDownResult {
  score: boolean;
  setup: FourthDownSetup;
  /** final success chance the roll was made against, 0..1 */
  odds: number;
  timing: "perfect" | "good" | "late";
}
export function fourthDownResult(seed: number, rating: number, opp: number, play: number, snap: number): FourthDownResult {
  const setup = fourthDownSetup(seed);
  const pl = clamp(Math.round(Number(play) || 0), 0, 3);
  const dev = Math.abs(clamp01(snap) - 0.5);
  const zone = fdZone(rating);
  const timing = dev <= zone ? "perfect" : dev <= zone * 2.2 ? "good" : "late";
  const timingBonus = timing === "perfect" ? 0.18 : timing === "good" ? 0.02 : -0.22;
  const distPenalty = (setup.dist - 1) * (pl === 3 ? 0.18 : 0.05);
  const odds = clamp(MATCHUP[pl][setup.defense] + timingBonus + (rating - opp) / 150 - distPenalty, 0.03, 0.97);
  const roll = stream(seed ^ 0x70d)();
  return { score: roll < odds, setup, odds, timing };
}

// ---------------------------------------------------------------------------
// Free throws (hoops)
// ---------------------------------------------------------------------------
/** Half-width of the green band on the shot arc. */
export const ftZone = (rating: number) => clamp(0.05 + (rating - 40) * 0.0018, 0.05, 0.16);
/** Arc sweeps per second. Pressure speeds it up when the rating is low; the second shot is worse. */
export const ftSpeed = (rating: number, shot: number, final: boolean) => 0.6 + Math.max(0, 75 - rating) * 0.02 + (final ? 0.15 : 0) + (shot ? 0.1 : 0);

export interface FreeThrowResult {
  makes: boolean[];
  /** shots that were off the green but rolled in */
  rolled: boolean[];
  /** came through overall (both made, or one made and won the coin-flip finish) */
  win: boolean;
  /** exactly one went in, so the finish was decided by a late scramble */
  scramble: boolean;
}
export function freeThrowResult(seed: number, rating: number, opp: number, xs: number[]): FreeThrowResult {
  const r = stream(seed ^ 0xf7);
  const zone = ftZone(rating);
  const makes: boolean[] = [];
  const rolled: boolean[] = [];
  for (let i = 0; i < 2; i++) {
    const dev = Math.abs(clamp01(xs[i] ?? 0) - 0.5);
    const bounce = r();
    const roll = dev > zone && dev <= zone * 1.6 && bounce < 0.45;
    makes.push(dev <= zone || roll);
    rolled.push(roll);
  }
  const made = makes.filter(Boolean).length;
  const scrambleRoll = r();
  const win = made === 2 || (made === 1 && scrambleRoll < clamp(0.5 + (rating - opp) / 100, 0.25, 0.75));
  return { makes, rolled, win, scramble: made === 1 };
}

// ---------------------------------------------------------------------------
// Judging a played moment
// ---------------------------------------------------------------------------
export interface ClutchSpec {
  sport: LeagueSport;
  seed: number;
  rating: number;
  opp: number;
  final: boolean;
}
export function specOf(vars: Record<string, string | number>): ClutchSpec {
  const sport = String(vars.sport) as LeagueSport;
  return {
    sport: sport === "football" || sport === "basketball" ? sport : "soccer",
    seed: Number(vars.seed) | 0,
    rating: Number(vars.rating) || 50,
    opp: Number(vars.skill) || 70,
    final: Number(vars.final) === 1,
  };
}
/**
 * Did the player come through? `input` is the raw minigame input:
 * soccer [col, row, power], football [play, snap], hoops [x1, x2].
 */
export function judgeClutch(spec: ClutchSpec, input: number[]): boolean {
  const n = (i: number) => Number(input[i]);
  if (spec.sport === "soccer") return penaltyResult(spec.seed, spec.rating, spec.opp, { col: n(0), row: n(1), power: n(2) }).goal;
  if (spec.sport === "football") return fourthDownResult(spec.seed, spec.rating, spec.opp, n(0), n(1)).score;
  return freeThrowResult(spec.seed, spec.rating, spec.opp, [n(0), n(1)]).win;
}

/** Resolve the queued clutch popup with the minigame's inputs. Returns whether I came through (null if no clutch popup is up). */
export function playClutch(s: GameState, input: number[]): boolean | null {
  const pending = s.queue[0];
  if (!pending || pending.eventId !== CLUTCH_EVENT) return null;
  const made = judgeClutch(specOf(pending.vars), input);
  pending.vars.played = 1;
  pending.vars.made = made ? 1 : 0;
  count(s, "clutchPlayed");
  resolveChoice(s, 0);
  return made;
}

// ---------------------------------------------------------------------------
// Choosing the moment (called by proLeague after each league season)
// ---------------------------------------------------------------------------
interface Moment {
  kind: ClutchKind;
  stake: ClutchStake;
  opp: string;
  gap: number;
  final?: boolean;
  /** a playoff win here carries the team all the way */
  deep?: boolean;
  toLeague?: string;
}

function soccerMoment(s: GameState, league: League, table: Standing[], pos: number, strength: number, champion: boolean): Moment | null {
  const mine = table[pos - 1];
  const L = table.length;
  const swap = league.swap ?? 3;
  // title race
  if (pos === 1 && table[1] && mine.pts - table[1].pts <= CLOSE_RACE) return { kind: "title", stake: "glory", opp: table[1].team, gap: mine.pts - table[1].pts };
  if (pos > 1 && pos <= 3 && table[0].pts - mine.pts <= CLOSE_RACE) return { kind: "title", stake: "flip", opp: table[0].team, gap: table[0].pts - mine.pts };
  // promotion push: first team outside the promotion places
  if (league.up && pos === swap + 1 && table[swap - 1].pts - mine.pts <= CLOSE_RACE) return { kind: "promotion", stake: "flip", opp: table[swap - 1].team, gap: table[swap - 1].pts - mine.pts, toLeague: league.up };
  // relegation scrap
  if (league.down && pos === L - swap + 1 && table[L - swap - 1].pts - mine.pts <= CLOSE_RACE) return { kind: "relegation", stake: "flip", opp: table[L - swap - 1].team, gap: table[L - swap - 1].pts - mine.pts, toLeague: league.down };
  if (league.down && pos === L - swap && mine.pts - table[L - swap].pts <= CLOSE_RACE) return { kind: "relegation", stake: "hold", opp: table[L - swap].team, gap: mine.pts - table[L - swap].pts, toLeague: league.down };
  // continental cup final (pos 1 is skipped: its title can't be told apart from a cup win)
  if (league.tier === 1 && pos >= 2 && pos <= 4) {
    const rivals = LEAGUES.filter((l) => l.sport === "soccer" && l.tier === 1 && l.id !== league.id);
    const rl = pick(s, rivals);
    const opp = [...rl.teams].sort((a, b) => teamStrength(b, rl, s.year) - teamStrength(a, rl, s.year))[int(s, 0, 3)];
    if (champion) return { kind: "cup", stake: "glory", opp, gap: 0, final: true };
    if (chance(s, clamp(0.18 + (strength - 70) / 150, 0.1, 0.4))) return { kind: "cup", stake: "flip", opp, gap: 0, final: true };
  }
  return null;
}

function usMoment(s: GameState, league: League, table: Standing[], pos: number, strength: number, champion: boolean): Moment | null {
  const seeds = league.playoffs ?? 8;
  if (pos > seeds) return null;
  const others = table.slice(0, seeds).filter((r) => !r.mine);
  const opp = others.length ? others[int(s, 0, Math.min(3, others.length - 1))].team : table[0].team;
  if (champion) return { kind: "playoff", stake: "glory", opp, gap: 0, final: true };
  return { kind: "playoff", stake: "flip", opp, gap: 0, deep: chance(s, clamp(0.3 + (strength - 75) / 100, 0.15, 0.6)) };
}

const TITLES: Record<string, string> = {
  title: "TITLE DECIDER",
  promotion: "PROMOTION PUSH",
  relegation: "RELEGATION SCRAP",
  cup: "CONTINENTAL CUP FINAL",
  playoffFlip: "WIN OR GO HOME",
  playoffGlory: "CHAMPIONSHIP GAME",
};
const STEP: Record<LeagueSport, string> = { soccer: "Take the penalty myself", football: "Call my own play", basketball: "Step to the line" };

/**
 * One hook call from proLeague.leagueSeason, after the table, titles and promotion/relegation were
 * applied. Queues at most one clutch popup for the season.
 */
export function clutchHook(s: GameState, c: Career, league: League, table: Standing[], pos: number, strength: number, champion: boolean, injured: boolean) {
  if (injured || pos < 1 || !table[pos - 1]) return;
  if (s.queue.some((q) => q.eventId === CLUTCH_EVENT)) return;
  const m = league.sport === "soccer" ? soccerMoment(s, league, table, pos, strength, champion) : usMoment(s, league, table, pos, strength, champion);
  // US playoffs happen most years, so only some of those games become the moment
  if (!m || !chance(s, MOMENT_ODDS[m.stake] * (m.kind === "playoff" && m.stake === "flip" ? PLAYOFF_FLIP_SHARE : 1))) return;
  const rating = Math.round(Number(c.meta.rating) || 50);
  const oppLeague = LEAGUES.find((l) => l.teams.includes(m.opp)) ?? league;
  const skill = Math.round(clamp(teamStrength(m.opp, oppLeague, s.year) + int(s, -4, 4), 45, 97));
  const final = !!m.final;
  const to = m.toLeague ? leagueById(m.toLeague) : undefined;
  queueEvent(s, CLUTCH_EVENT, undefined, {
    kind: m.kind,
    stake: m.stake,
    sport: league.sport,
    team: c.company,
    league: league.id,
    leagueName: league.name,
    short: league.short,
    tier: league.tier,
    opp: m.opp,
    gap: m.gap,
    rating,
    skill,
    final: final ? 1 : 0,
    deep: m.deep ? 1 : 0,
    toLeague: to?.id ?? "",
    toName: to?.name ?? "",
    seed: int(s, 1, 2 ** 31 - 2),
    odds: Math.round(autoOdds(league.sport, rating, skill, final) * 100),
    momentTitle: m.kind === "playoff" ? TITLES[m.stake === "glory" ? "playoffGlory" : "playoffFlip"] : TITLES[m.kind],
    stepLabel: STEP[league.sport],
  });
}

// ---------------------------------------------------------------------------
// Applying the result
// ---------------------------------------------------------------------------
type Vars = Record<string, string | number>;
const pts = (n: number) => `${n} ${n === 1 ? "point" : "points"}`;

/** Is the player still at the club the moment was about? */
export function stillMine(s: GameState, v: Vars): Career | null {
  const c = s.player.career;
  return c && c.track === "athlete" && c.company === String(v.team) ? c : null;
}

/** Move my row in the stored soccer table to (at most) `targetPos`, keeping W/D/L consistent. */
function retable(c: Career, v: Vars, mode: "up" | "down") {
  if (c.meta.tableLeague !== v.league) return;
  const rows = unpackTable(c.meta.table);
  const i = rows.findIndex((r) => r.mine);
  if (i < 0) return;
  const me = rows[i];
  const other = rows[mode === "up" ? i - 1 : i + 1];
  if (!other) return;
  const target = mode === "up" ? other.pts + 1 : other.pts - 1;
  let guard = 0;
  while (me.pts < target && guard++ < 60) {
    if (me.d > 0) [me.d, me.w, me.pts] = [me.d - 1, me.w + 1, me.pts + 2];
    else if (me.l > 0) [me.l, me.d, me.pts] = [me.l - 1, me.d + 1, me.pts + 1];
    else break;
  }
  while (me.pts > target && guard++ < 60) {
    if (me.w > 0) [me.w, me.d, me.pts] = [me.w - 1, me.d + 1, me.pts - 2];
    else if (me.d > 0) [me.d, me.l, me.pts] = [me.d - 1, me.l + 1, me.pts - 1];
    else break;
  }
  if (mode === "up" && me.pts <= other.pts) me.pts = other.pts + 1;
  if (mode === "down" && me.pts >= other.pts) me.pts = Math.max(0, other.pts - 1);
  rows.sort((a, b) => b.pts - a.pts || b.w - a.w || a.team.localeCompare(b.team));
  c.meta.table = packTable(rows);
  c.meta.pos = rows.findIndex((r) => r.mine) + 1;
}

function switchLeague(c: Career, fromId: string, toId: string) {
  const from = leagueById(fromId);
  const to = leagueById(toId);
  if (!from || !to) return;
  c.meta.league = to.id;
  c.salary = Math.max(30_000, Math.round(((c.salary || 0) * (to.pay / from.pay)) / 1000) * 1000);
}

/** What the season consequence of this moment is, given made/missed. Pure: used by the text and the effect. */
export function consequence(s: GameState, v: Vars, made: boolean): "title" | "cup" | "survive" | "promote" | "relegate" | "playoffWin" | "deepRun" | "none" {
  const kind = String(v.kind);
  const stake = String(v.stake);
  if (stake === "glory") return "none";
  const c = stillMine(s, v);
  if (!c) return "none"; // retired, cut or transferred since the moment was queued
  if (kind === "title") return made ? "title" : "none";
  if (kind === "cup") return made ? "cup" : "none";
  if (kind === "playoff") return made ? (Number(v.deep) ? "deepRun" : "playoffWin") : "none";
  if (kind === "promotion") return made && c.meta.league === v.league ? "promote" : "none";
  if (kind === "relegation" && stake === "flip") return made && c.meta.league === v.toLeague ? "survive" : "none";
  if (kind === "relegation" && stake === "hold") return !made && c.meta.league === v.league ? "relegate" : "none";
  return "none";
}

/** Apply a clutch result: personal stats + the season rewrite. Mutates s. */
/** A clutch-won title counts for club life (judged earlier in the season): defending champs, legacy streak, off the bench. */
function creditClubTitle(s: GameState, c: Career | null) {
  if (!c) return;
  c.meta.defending = 1;
  c.meta.benched = 0;
  count(s, "legacyStreak");
}

export function applyClutch(s: GameState, v: Vars, made: boolean) {
  const p = s.player;
  const c = p.career && p.career.track === "athlete" ? p.career : null;
  const final = Number(v.final) === 1;
  const tier = Number(v.tier) || 1;
  const fx = consequence(s, v, made);
  if (made) {
    count(s, "clutchMade");
    const streak = count(s, "clutchStreak");
    if (streak > (Number(p.flags.clutchBestStreak) || 0)) p.flags.clutchBestStreak = streak;
    if (final) count(s, "clutchFinals");
    p.fame.fame = clamp(p.fame.fame + (final ? int(s, 4, 8) : int(s, 2, 5)));
    p.fame.followers += Math.round((Number(v.rating) || 50) * int(s, 150, 700));
  } else {
    count(s, "clutchMissed");
    p.flags.clutchStreak = 0;
    if (final) count(s, "clutchFinalMisses");
    p.fame.fame = clamp(p.fame.fame - int(s, 0, 2));
  }
  if (c) {
    const r = clamp((Number(c.meta.rating) || 50) + (made ? int(s, 1, final ? 3 : 2) : -int(s, 0, 2)));
    c.meta.rating = r;
    c.performance = r;
  }
  switch (fx) {
    case "title":
    case "deepRun":
      count(s, "leagueTitles");
      if (c) c.meta.titles = (Number(c.meta.titles) || 0) + 1;
      p.fame.fame = clamp(p.fame.fame + (tier === 1 ? int(s, 6, 12) : int(s, 2, 5)));
      addStat(s, "happiness", int(s, 4, 8));
      if (fx === "title") creditClubTitle(s, c);
      if (fx === "title" && c && stillMine(s, v)) {
        // climb to the top of the stored table
        for (let k = 0; k < 3 && Number(c.meta.pos) > 1; k++) retable(c, v, "up");
      }
      break;
    case "cup":
      count(s, "continentalCups");
      if (c) c.meta.titles = (Number(c.meta.titles) || 0) + 1;
      creditClubTitle(s, c);
      p.fame.fame = clamp(p.fame.fame + int(s, 6, 12));
      break;
    case "survive":
      if (c) {
        switchLeague(c, String(v.toLeague), String(v.league));
        p.flags.relegations = Math.max(0, (Number(p.flags.relegations) || 0) - 1);
        count(s, "clutchEscapes");
        retable(c, v, "up");
      }
      break;
    case "promote":
      if (c) {
        switchLeague(c, String(v.league), String(v.toLeague));
        count(s, "clubPromotions");
        retable(c, v, "up");
      }
      break;
    case "relegate":
      if (c) {
        switchLeague(c, String(v.league), String(v.toLeague));
        count(s, "relegations");
        retable(c, v, "down");
      }
      break;
    default:
      break;
  }
  KIND_HANDLERS[String(v.kind)]?.apply(s, v, made);
}

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------
function introText(ctx: Ctx): string {
  const v = ctx.vars;
  const kind = String(v.kind);
  if (KIND_HANDLERS[kind]) return KIND_HANDLERS[kind].intro(ctx);
  const stake = String(v.stake);
  const sport = String(v.sport);
  const gap = Number(v.gap) || 0;
  if (sport === "soccer") {
    if (kind === "title" && stake === "flip") return `Final day of the ${v.leagueName}. We sit ${gap ? `${pts(gap)} behind` : "level on points with"} the ${v.opp}, and they're wobbling elsewhere. 90th minute, the ref points to the spot. Every head in the stadium turns to me.`;
    if (kind === "title") return `Final day of the ${v.leagueName}. We're ${gap ? `${pts(gap)} clear of` : "level with"} the ${v.opp}, it's 1-1 in stoppage time, and we just won a penalty. Score it and nobody can take the title off us.`;
    if (kind === "promotion") return `We're one place outside the promotion spots, ${pts(gap)} behind the ${v.opp}, with seconds left on the final day. Penalty to us. Score, and we're in the ${v.toName}.`;
    if (kind === "relegation" && stake === "flip") return `Final day. We're in the drop zone, ${gap ? pts(gap) : "goal difference"} below the ${v.opp}. 88th minute: penalty. If it goes in, we stay in the ${v.leagueName}.`;
    if (kind === "relegation") return `We're one spot above the drop zone, and the ${v.opp} are ${gap ? `only ${pts(gap)} behind` : "level with us"}. Late penalty. Score it and we're safe. Miss it and things get very bleak.`;
    if (stake === "glory") return `Continental Cup final against the ${v.opp}. Shootout. If my kick goes in, the trophy is ours. My legs have opinions about this.`;
    return `Continental Cup final against the ${v.opp}. 120 minutes, still level, shootout. Fifth kick. Mine. Score and we're kings of the continent.`;
  }
  if (sport === "football") {
    if (stake === "glory") return `The ${v.short} Championship Game against the ${v.opp}. We're up 3 with two minutes left and it's fourth & goal. Punch it in and the trophy is ours. Coach tosses me the call sheet.`;
    return `Playoffs against the ${v.opp}. We're down 4, fourth & goal, clock nearly dead. Coach looks at me: "Your call." No pressure. Only all of it.`;
  }
  if (stake === "glory") return `Game 7 of the ${v.short} Finals against the ${v.opp}. Up 1, four seconds left, I just got fouled. Two free throws to ice a championship.`;
  return `Elimination game against the ${v.opp}. Down 1, 0.8 seconds on the clock, and I got fouled on the last shot. Two free throws. The crowd is waving those inflatable noodles at me.`;
}

/** Narrates the result. Computed before the effects run, so it uses consequence() to see the future. */
function resultText(ctx: Ctx, made: boolean): string {
  const v = ctx.vars;
  if (KIND_HANDLERS[String(v.kind)]) return KIND_HANDLERS[String(v.kind)].result(ctx, made);
  const sport = String(v.sport);
  const stake = String(v.stake);
  const fx = consequence(ctx.s, v, made);
  const played = Number(v.played) === 1;
  const lead = played ? "" : "I went on autopilot. ";
  const act =
    sport === "soccer"
      ? made
        ? "I buried the penalty."
        : "My penalty didn't go in."
      : sport === "football"
        ? made
          ? "I got us into the end zone."
          : "We came up a yard short."
        : made
          ? "I sank the free throws."
          : "My free throws didn't fall.";
  const tail: Record<ReturnType<typeof consequence>, string> = {
    title: ` We won the ${v.leagueName} on the final day! I was carried off the pitch by people I've never met.`,
    cup: " CONTINENTAL CUP CHAMPIONS! I slid on my knees and ruined a perfectly good pair of shorts.",
    survive: ` We stayed up! The ${v.opp} went down instead. I've never hugged a groundskeeper before. Now I have.`,
    promote: ` We're going up to the ${v.toName}! My contract got a bump to match.`,
    relegate: ` We dropped into the ${v.toName}. I read every single comment about it. Do not recommend.`,
    playoffWin: " We survived that round, then got bounced the next one anyway. Still, that one's mine forever.",
    deepRun: ` We rode that moment all the way to the ${v.short} title! I sleep with the ring on.`,
    none: "",
  };
  let extra = tail[fx];
  if (!extra) {
    if (stake === "glory") extra = made ? " I'm the one on every highlight reel tonight. The trophy has my fingerprints all over it." : " My teammates bailed me out and we won it anyway. I celebrated with the energy of someone who got very lucky.";
    else if (made && String(v.kind) === "relegation") extra = " We're safe. I celebrated like we'd won the league, which tells you how this season went.";
    else if (made) extra = " The crowd chanted my name for a full minute.";
    else if (String(v.kind) === "title") extra = ` The ${v.opp} won the league instead. I stared at the grass for a long time.`;
    else if (String(v.kind) === "promotion") extra = " Another year in this division. The bus rides feel longer already.";
    else if (String(v.kind) === "relegation") extra = " We went down anyway. The silence on the team bus could have cut glass.";
    else if (String(v.kind) === "cup") extra = ` The ${v.opp} lifted the trophy. I had to stand there and watch.`;
    else extra = " Season over. The clip will haunt me in 4K.";
  }
  return lead + act + extra;
}

const madeW = (ctx: Ctx) => (Number(ctx.vars.played) === 1 ? (Number(ctx.vars.made) === 1 ? 1 : 0) : (Number(ctx.vars.odds) || 50) / 100);
const missW = (ctx: Ctx) => (Number(ctx.vars.played) === 1 ? (Number(ctx.vars.made) === 1 ? 0 : 1) : 1 - (Number(ctx.vars.odds) || 50) / 100);
const outcomes = (mw: (ctx: Ctx) => number, xw: (ctx: Ctx) => number) => [
  {
    weight: mw,
    tone: "good" as const,
    text: (ctx: Ctx) => resultText(ctx, true),
    effects: [{ stat: "happiness" as const, d: [6, 12] as [number, number] }, { stress: -6 }, { fn: (ctx: Ctx) => applyClutch(ctx.s, ctx.vars, true) }],
  },
  {
    weight: xw,
    tone: "bad" as const,
    text: (ctx: Ctx) => resultText(ctx, false),
    effects: [{ stat: "happiness" as const, d: [-9, -4] as [number, number] }, { stress: 6 }, { fn: (ctx: Ctx) => applyClutch(ctx.s, ctx.vars, false) }],
  },
];
const autoMade = (ctx: Ctx) => (Number(ctx.vars.odds) || 50) / 100;

registerEvents([
  {
    id: CLUTCH_EVENT,
    tag: "Clutch",
    title: "{momentTitle}",
    emoji: "⏱️",
    manual: true,
    when: ({ p }) => p.career?.track === "athlete",
    text: introText,
    choices: [
      { label: "{stepLabel}", emoji: "🎯", outcomes: outcomes(madeW, missW) },
      { label: "Let the moment pass ({odds}%)", emoji: "🎲", outcomes: outcomes(autoMade, (ctx) => 1 - autoMade(ctx)) },
    ],
  },
]);

registerAchievements([
  { id: "clutch-ice", name: "Ice in the Veins", emoji: "🧊", description: "Come through in 5 clutch moments.", check: (s) => Number(s.player.flags.clutchMade) >= 5 },
  { id: "clutch-final-hero", name: "Hero of the Final", emoji: "🦸", description: "Make the decisive play in a final.", check: (s) => Number(s.player.flags.clutchFinals) >= 1 },
  { id: "clutch-escape", name: "The Great Escape", emoji: "🪂", description: "Save your club from relegation with a last-gasp clutch play.", check: (s) => Number(s.player.flags.clutchEscapes) >= 1 },
  { id: "clutch-choke", name: "Choke Artist", emoji: "🫠", description: "Miss 3 clutch moments. The internet remembers.", check: (s) => Number(s.player.flags.clutchMissed) >= 3 },
]);
