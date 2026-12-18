// National teams: good pros (by rating) get called up to their country's side. Every 4 years
// there's a tournament: the Global Cup for football (soccer), 16 nations, 4 groups → quarterfinals
// → semis → final; and the International Games for gridiron & hoops, 8 nations, 2 groups → semis →
// medal games. Matches are simulated with the seeded rng and logged. Runs at order 35 (after
// career). State lives in player.flags under "nt*" keys.
import { addStat, clamp, count, log } from "@/engine/core";
import { registerAchievements, registerYearly } from "@/engine/registry";
import { chance, int, nextRaw, shuffle } from "@/engine/rng";
import type { GameState } from "@/engine/types";
import { COUNTRIES, countryById } from "@/engine/world";
import { hash, leagueSportOf, type LeagueSport } from "./leagues";

export const GLOBAL_CUP = "Global Cup";
export const INTL_GAMES = "International Games";

const h01 = (str: string) => hash(str) / 4294967296;
const fame = (s: GameState, d: number) => (s.player.fame.fame = clamp(s.player.fame.fame + d));

/** Traditional powers get a boost; everyone else is a deterministic per-country level. */
const POWER: Record<LeagueSport, Record<string, number>> = {
  soccer: { br: 14, ar: 13, fr: 12, es: 12, de: 10, it: 9, pt: 9, uk: 8, nl: 8, mx: 3, ma: 4, jp: 3, ng: 3, kr: 2, us: 2 },
  football: { us: 32, ca: 14, mx: 7, uk: 3, de: 4, jp: 2, au: 3 },
  basketball: { us: 24, es: 9, fr: 9, ca: 7, de: 6, ar: 5, it: 4, br: 3, au: 6 },
};

export const tournamentName = (sport: LeagueSport) => (sport === "soccer" ? GLOBAL_CUP : INTL_GAMES);
export const isTournamentYear = (sport: LeagueSport, year: number) => (sport === "soccer" ? year % 4 === 2 : year % 4 === 0);
export function nextTournamentYear(sport: LeagueSport, year: number): number {
  let y = year;
  while (!isTournamentYear(sport, y)) y++;
  return y;
}

export function nationStrength(country: string, sport: LeagueSport, year: number): number {
  const base = 52 + (h01(`${country}:${sport}`) - 0.5) * 16 + (POWER[sport][country] ?? 0);
  const form = (h01(`${country}:${sport}:${year}`) - 0.5) * 8;
  return clamp(base + form, 20, 99);
}

/** Rating bar for a call-up: deeper nations are harder to get into. */
export function callUpBar(country: string, sport: LeagueSport): number {
  return Math.round(68 + (POWER[sport][country] ?? 0) * 0.5);
}
export function callUpOdds(country: string, sport: LeagueSport, rating: number): number {
  const bar = callUpBar(country, sport);
  if (rating < bar - 4) return 0;
  return clamp(0.25 + (rating - bar) / 12, 0.05, 0.97);
}

export interface Match {
  a: string;
  b: string;
  sa: number;
  sb: number;
  winner: string | null;
  note?: string;
}
export type Stage = "group" | "quarterfinal" | "semifinal" | "bronze" | "final" | "champion";
export interface TournamentResult {
  name: string;
  year: number;
  sport: LeagueSport;
  field: string[];
  groups: string[][];
  /** every match I played, in order */
  mine: Match[];
  reached: Stage;
  champion: string;
  medal?: "gold" | "silver" | "bronze";
  goals: number;
}

function poisson(s: GameState, lambda: number): number {
  const L = Math.exp(-lambda);
  let k = 0;
  let prod = nextRaw(s);
  while (prod > L && k < 10) {
    k++;
    prod *= nextRaw(s);
  }
  return k;
}

/** Simulate one match. Knockout matches always produce a winner. */
export function playMatch(s: GameState, sport: LeagueSport, a: string, b: string, A: number, B: number, knockout: boolean): Match {
  let sa: number;
  let sb: number;
  if (sport === "soccer") {
    sa = poisson(s, 1.3 * Math.exp((A - B) / 22));
    sb = poisson(s, 1.3 * Math.exp((B - A) / 22));
  } else if (sport === "football") {
    sa = Math.max(0, Math.round(21 + (A - B) * 0.45 + (nextRaw(s) - 0.5) * 24));
    sb = Math.max(0, Math.round(21 + (B - A) * 0.45 + (nextRaw(s) - 0.5) * 24));
  } else {
    sa = Math.round(82 + (A - B) * 0.5 + (nextRaw(s) - 0.5) * 26);
    sb = Math.round(82 + (B - A) * 0.5 + (nextRaw(s) - 0.5) * 26);
  }
  if (sa !== sb) return { a, b, sa, sb, winner: sa > sb ? a : b };
  if (!knockout) return { a, b, sa, sb, winner: null };
  const aWins = chance(s, 1 / (1 + Math.exp(-(A - B) / 15)));
  if (sport === "soccer") return { a, b, sa, sb, winner: aWins ? a : b, note: "on penalties" };
  const extra = sport === "football" ? 3 : int(s, 2, 9);
  return aWins ? { a, b, sa: sa + extra, sb, winner: a, note: "after overtime" } : { a, b, sa, sb: sb + extra, winner: b, note: "after overtime" };
}

interface Row {
  team: string;
  pts: number;
  gd: number;
  gf: number;
}

function playGroup(s: GameState, sport: LeagueSport, teams: string[], str: (t: string) => number, mine: Match[], me: string): Row[] {
  const rows: Record<string, Row> = Object.fromEntries(teams.map((t) => [t, { team: t, pts: 0, gd: 0, gf: 0 }]));
  for (let i = 0; i < teams.length; i++)
    for (let j = i + 1; j < teams.length; j++) {
      const m = playMatch(s, sport, teams[i], teams[j], str(teams[i]), str(teams[j]), false);
      const [ra, rb] = [rows[m.a], rows[m.b]];
      ra.gf += m.sa;
      rb.gf += m.sb;
      ra.gd += m.sa - m.sb;
      rb.gd += m.sb - m.sa;
      const win = sport === "soccer" ? 3 : 1;
      if (m.winner === m.a) ra.pts += win;
      else if (m.winner === m.b) rb.pts += win;
      else {
        ra.pts += 1;
        rb.pts += 1;
      }
      if (m.a === me || m.b === me) mine.push(m);
    }
  return Object.values(rows).sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || x.team.localeCompare(y.team));
}

/**
 * Run a full tournament for my nation. `boost` = how much I lift my nation's strength (0 if I'm
 * not in the squad). Pure simulation + rng; logging is done by the caller.
 */
export function runTournament(s: GameState, sport: LeagueSport, me: string, boost: number, myRating = 0): TournamentResult {
  const year = s.year;
  const size = sport === "soccer" ? 16 : 8;
  const str = (t: string) => nationStrength(t, sport, year) + (t === me ? boost : 0);
  const others = COUNTRIES.map((c) => c.id)
    .filter((c) => c !== me)
    .sort((x, y) => str(y) - str(x) || x.localeCompare(y));
  // the strongest qualify, with a couple of surprise qualifiers from further down
  const qualified = others.slice(0, size - 3);
  const rest = shuffle(s, others.slice(size - 3));
  const field = [me, ...qualified, ...rest.slice(0, 2)].sort((x, y) => str(y) - str(x) || x.localeCompare(y));
  const nGroups = size / 4;
  const groups: string[][] = Array.from({ length: nGroups }, () => []);
  field.forEach((t, k) => {
    const pot = Math.floor(k / nGroups);
    const g = pot % 2 === 0 ? k % nGroups : nGroups - 1 - (k % nGroups);
    groups[g].push(t);
  });
  const mine: Match[] = [];
  const tables = groups.map((g) => playGroup(s, sport, g, str, mine, me));
  const through: string[] = [];
  // pairings: A1-B2, B1-A2, C1-D2, D1-C2
  for (let g = 0; g < nGroups; g += 2) {
    through.push(tables[g][0].team, tables[g + 1][1].team, tables[g + 1][0].team, tables[g][1].team);
  }
  let reached: Stage = through.includes(me) ? (size === 16 ? "quarterfinal" : "semifinal") : "group";
  let alive = through;
  let medal: TournamentResult["medal"];
  const semiLosers: string[] = [];
  while (alive.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < alive.length; i += 2) {
      const m = playMatch(s, sport, alive[i], alive[i + 1], str(alive[i]), str(alive[i + 1]), true);
      if (m.a === me || m.b === me) mine.push(m);
      next.push(m.winner!);
      if (alive.length === 4) semiLosers.push(m.winner === m.a ? m.b : m.a);
    }
    alive = next;
    if (alive.includes(me)) reached = alive.length === 1 ? "champion" : alive.length === 2 ? "final" : "semifinal";
  }
  const champion = alive[0];
  if (reached === "champion") medal = "gold";
  else if (reached === "final") medal = "silver";
  // the International Games play a bronze medal game
  if (sport !== "soccer" && semiLosers.length === 2) {
    const [a, b] = semiLosers;
    const m = playMatch(s, sport, a, b, str(a), str(b), true);
    if (a === me || b === me) {
      mine.push(m);
      reached = "bronze";
      if (m.winner === me) medal = "bronze";
    }
  }
  let goals = 0;
  if (sport === "soccer" && myRating > 0) {
    for (let i = 0; i < mine.length; i++) if (chance(s, clamp((myRating - 58) / 55, 0.04, 0.55))) goals += chance(s, 0.15) ? 2 : 1;
  }
  return { name: tournamentName(sport), year, sport, field, groups, mine, reached, champion, medal, goals };
}

const nation = (id: string) => {
  const c = countryById(id);
  return `${c.flag} ${c.name}`;
};

function describe(m: Match, me: string): string {
  const mineA = m.a === me;
  const [us, them, opp] = mineA ? [m.sa, m.sb, m.b] : [m.sb, m.sa, m.a];
  const verb = m.winner === me ? "beat" : m.winner ? "lost to" : "drew with";
  return `${verb} ${nation(opp)} ${us}-${them}${m.note ? ` ${m.note}` : ""}`;
}

const STAGE_LABEL: Record<Stage, string> = {
  group: "out in the group stage",
  quarterfinal: "quarterfinalists",
  semifinal: "semifinalists",
  bronze: "fourth place",
  final: "runners-up",
  champion: "CHAMPIONS",
};

/** Log a tournament for the player and hand out fame, happiness and counters. */
export function logTournament(s: GameState, r: TournamentResult, me: string) {
  const p = s.player;
  const name = `${r.year} ${r.name}`;
  const groupMatches = r.mine.slice(0, 3);
  log(s, `🌍 The ${name}! Group stage: we ${groupMatches.map((m) => describe(m, me)).join(", ")}.`, "neutral");
  const ko = r.mine.slice(3);
  const roundNames = r.sport === "soccer" ? ["Quarterfinal", "Semifinal", "Final"] : ["Semifinal", "Final"];
  ko.forEach((m, i) => {
    const label = r.reached === "bronze" && i === ko.length - 1 ? "Bronze medal game" : roundNames[i] ?? "Knockout";
    log(s, `${label}: we ${describe(m, me)}.`, m.winner === me ? "good" : "bad");
  });
  if (r.goals > 0) {
    count(s, "ntGoals", r.goals);
    log(s, `⚽ I scored ${r.goals} ${r.goals === 1 ? "goal" : "goals"} at the ${r.name}. My grandma framed the newspaper.`, "good");
  }
  const stage = r.medal === "bronze" ? "bronze medalists" : STAGE_LABEL[r.reached];
  p.flags.ntLast = `${name}: ${stage}`;
  count(s, "ntTournaments");
  const reward: Record<Stage, [number, number]> = { group: [1, 3], quarterfinal: [3, 6], semifinal: [5, 9], bronze: [6, 10], final: [8, 12], champion: [15, 22] };
  const [lo, hi] = reward[r.reached];
  fame(s, int(s, lo, hi) + (r.medal === "bronze" ? 2 : 0));
  if (r.reached === "champion") {
    count(s, r.sport === "soccer" ? "globalCups" : "intlGolds");
    addStat(s, "happiness", int(s, 15, 25));
    p.fame.followers += int(s, 200_000, 2_000_000);
    log(s, r.sport === "soccer" ? `🏆🌍 WE WON THE GLOBAL CUP! ${nation(me)} are champions of the world and I will never pay for a drink at home again.` : `🥇 GOLD AT THE INTERNATIONAL GAMES! I bit the medal on the podium. It's real gold-plated, and now it has my teeth marks.`, "major");
  } else if (r.medal === "silver") {
    count(s, "intlMedals");
    addStat(s, "happiness", int(s, 2, 8));
    log(s, r.sport === "soccer" ? `🥈 We lost the ${r.name} final. I stood for the runners-up medals and stared into the middle distance.` : `🥈 Silver at the ${r.name}. Second-best on Earth. I'll take it (I won't sleep).`, "good");
  } else if (r.medal === "bronze") {
    count(s, "intlMedals");
    addStat(s, "happiness", int(s, 4, 9));
    log(s, `🥉 Bronze at the ${r.name}! The happiest people on any podium are always the bronze ones.`, "good");
  } else {
    addStat(s, "happiness", r.reached === "group" ? -int(s, 4, 9) : int(s, -3, 4));
    log(s, `${r.name} over: we were ${STAGE_LABEL[r.reached]}. ${nation(r.champion)} won it all.`, r.reached === "group" ? "bad" : "neutral");
  }
}

function nationalYear(s: GameState) {
  const p = s.player;
  const c = p.career;
  if (!c || c.track !== "athlete" || p.prison) return;
  const sport = leagueSportOf(c.meta.sport);
  if (!sport) return;
  const country = countryById(p.country).id;
  const rating = Number(c.meta.rating) || 0;
  const tourney = isTournamentYear(sport, s.year);
  if (Number(c.meta.injured) > 0) {
    if (tourney && p.flags.ntActive) log(s, `I missed the ${tournamentName(sport)} through injury and watched it on a hospital-grade couch.`, "bad");
    return;
  }
  if (!chance(s, callUpOdds(country, sport, rating))) {
    if (p.flags.ntActive) {
      p.flags.ntActive = false;
      p.flags.ntCaptain = false;
      log(s, `I was left out of the ${nation(country)} squad. I found out from a push notification.`, "bad");
    }
    return;
  }
  const first = !(Number(p.flags.ntCaps) > 0);
  p.flags.ntActive = true;
  const caps = sport === "soccer" ? int(s, 4, 8) : int(s, 2, 4);
  count(s, "ntCaps", caps);
  if (first) {
    fame(s, int(s, 3, 6));
    addStat(s, "happiness", int(s, 8, 14));
    log(s, `📞 I got my first call-up to the ${nation(country)} national team! I sang the anthem so loud a teammate moved away from me.`, "major");
  }
  if (!p.flags.ntCaptain && Number(p.flags.ntCaps) >= 30 && rating >= 82 && chance(s, 0.25)) {
    p.flags.ntCaptain = true;
    count(s, "ntCaptaincies");
    fame(s, int(s, 3, 6));
    log(s, `©️ I was named captain of ${nation(country)}. I now have to give speeches. I am not built for speeches.`, "major");
  }
  if (tourney) {
    const boost = (rating - 70) * 0.3 + (p.flags.ntCaptain ? 1 : 0);
    const r = runTournament(s, sport, country, boost, rating);
    count(s, "ntCaps", r.mine.length);
    logTournament(s, r, country);
  } else if (!first) {
    log(s, `🌍 I played ${caps} ${sport === "soccer" ? "qualifiers and friendlies" : "international warm-up games"} for ${nation(country)} (${p.flags.ntCaps} caps total).`, "neutral");
  }
}

registerYearly({ id: "national-team", order: 35, run: nationalYear });

/** For the UI. */
export function nationalInfo(s: GameState): { caps: number; active: boolean; captain: boolean; last: string; goals: number; cups: number; golds: number; nextName: string; nextYear: number; odds: number; bar: number } | null {
  const p = s.player;
  const sport = leagueSportOf(p.career?.track === "athlete" ? p.career.meta.sport : p.flags.exSport);
  if (!sport) return null;
  const country = countryById(p.country).id;
  const rating = p.career?.track === "athlete" ? Number(p.career.meta.rating) || 0 : 0;
  return {
    caps: Number(p.flags.ntCaps) || 0,
    active: !!p.flags.ntActive && p.career?.track === "athlete",
    captain: !!p.flags.ntCaptain,
    last: String(p.flags.ntLast ?? ""),
    goals: Number(p.flags.ntGoals) || 0,
    cups: Number(p.flags.globalCups) || 0,
    golds: Number(p.flags.intlGolds) || 0,
    nextName: tournamentName(sport),
    nextYear: nextTournamentYear(sport, s.year + 1),
    odds: p.career?.track === "athlete" ? callUpOdds(country, sport, rating) : 0,
    bar: callUpBar(country, sport),
  };
}

registerAchievements([
  { id: "nt-capped", name: "Called Up", emoji: "📞", description: "Play for your national team.", check: (s) => Number(s.player.flags.ntCaps) >= 1 },
  { id: "nt-centurion", name: "Centurion", emoji: "💯", description: "Earn 100 caps for your country.", check: (s) => Number(s.player.flags.ntCaps) >= 100 },
  { id: "global-cup", name: "On Top of the World", emoji: "🌍", description: "Win the Global Cup.", check: (s) => Number(s.player.flags.globalCups) >= 1 },
  { id: "intl-gold", name: "Podium Top Step", emoji: "🥇", description: "Win gold at the International Games.", check: (s) => Number(s.player.flags.intlGolds) >= 1 },
]);
