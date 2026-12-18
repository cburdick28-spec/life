// Youth Academy: kids 10-17 try out for a club academy (soccer clubs in their country's leagues),
// a generic youth academy (soccer anywhere else) or a prep program (gridiron / hoops) tied to a pro
// club. It's an activity that runs alongside school, not a job. Each year: training, youth
// tournaments, scouts, a chance of being released, and at 16-18 a first-team contract that skips
// the draft lottery entirely. State lives in player.flags under "academy*" keys.
import { addStat, clamp, count, fmtMoney, log } from "@/engine/core";
import { result } from "@/engine/effects";
import { queueEvent } from "@/engine/events";
import { registerAchievements, registerActions, registerEvents, registerYearly } from "@/engine/registry";
import { chance, int, nextRaw, pick } from "@/engine/rng";
import type { GameState, Player } from "@/engine/types";
import { startTrack } from "./career";
import { addStress, inK12, sportsOf } from "./education";
import { contractValue, proSportById } from "./fame";
import { DYNASTY_DRAFT_ODDS, DYNASTY_TEAM, LEAGUES, SOCCER_COUNTRIES, draftLeague, leagueById, pickTeam, teamStrength, type League, type LeagueSport } from "./leagues";

export type AcademySport = LeagueSport; // soccer | football (gridiron) | basketball (hoops)
export type AcademyKind = "club" | "youth" | "prep";

export const ACADEMY_SPORTS: { id: AcademySport; name: string; emoji: string }[] = [
  { id: "soccer", name: "Football (soccer)", emoji: "⚽" },
  { id: "football", name: "Gridiron", emoji: "🏈" },
  { id: "basketball", name: "Hoops", emoji: "🏀" },
];

export const ACADEMY_MIN_AGE = 10;
export const ACADEMY_MAX_AGE = 17;
export const ACADEMY_MIN_ATH = 45;
/** Contracts can be offered from this age (soccer) / this age (gridiron & hoops). */
export const CONTRACT_AGE: Record<AcademySport, number> = { soccer: 16, football: 17, basketball: 17 };

export interface AcademyInfo {
  club: string;
  sport: AcademySport;
  kind: AcademyKind;
  /** league id of the club (club academies) or of the partner pro club (prep) */
  league: string;
  /** pro club a prep program feeds into */
  partner: string;
  rating: number;
  years: number;
  scouted: boolean;
}

export function academyOf(p: Player): AcademyInfo | null {
  const club = p.flags.academy;
  if (typeof club !== "string" || !club) return null;
  const sport = String(p.flags.academySport) as AcademySport;
  return {
    club,
    sport: ACADEMY_SPORTS.some((x) => x.id === sport) ? sport : "soccer",
    kind: (String(p.flags.academyKind) as AcademyKind) || "youth",
    league: String(p.flags.academyLeague ?? ""),
    partner: String(p.flags.academyPartner ?? ""),
    rating: Number(p.flags.academyRating) || 40,
    years: Number(p.flags.academyYears) || 0,
    scouted: !!p.flags.academyScouted,
  };
}

function clearAcademy(p: Player) {
  for (const k of ["academy", "academySport", "academyKind", "academyLeague", "academyPartner", "academyRating", "academyYears", "academyScouted", "academyTrained", "academyOffered"]) delete p.flags[k];
}

const proSportName = (sport: AcademySport) => (sport === "soccer" ? "Soccer" : sport === "football" ? "Football" : "Basketball");

/** Why I can't try out right now (false = can). */
export function tryoutReason(s: GameState, sport?: AcademySport): string | false {
  const p = s.player;
  if (p.prison) return "Not from a cell";
  if (academyOf(p)) return "Already in an academy";
  if (p.age < ACADEMY_MIN_AGE) return `Age ${ACADEMY_MIN_AGE}+`;
  if (p.age > ACADEMY_MAX_AGE) return `Ages ${ACADEMY_MIN_AGE}-${ACADEMY_MAX_AGE} only`;
  if (p.career && !p.career.partTime) return "Already a pro";
  if (p.hidden.athleticism < ACADEMY_MIN_ATH) return `Athleticism ${ACADEMY_MIN_ATH}+ (play sports, hit the gym)`;
  if (p.stats.health < 40) return "Health 40+";
  if (sport && p.flags[`academyCut:${sport}`] === p.age) return "They just cut me. Try again next year";
  return false;
}

/** Tryout success odds (shown in the UI). */
export function tryoutOdds(s: GameState, sport: AcademySport): number {
  const p = s.player;
  const onTeam = sportsOf(p).includes(sport);
  const c = 0.12 + (p.hidden.athleticism - ACADEMY_MIN_ATH) / 45 + (Number(p.flags.sportYears) || 0) * 0.03 + (onTeam ? 0.1 : 0) + (p.talent === "Athletic" ? 0.15 : 0) - (p.age >= 15 ? (p.age - 14) * 0.05 : 0);
  return clamp(c, 0.05, 0.92);
}

/** Which academy a tryout leads to (deterministic given the rng roll). */
export function academyFor(s: GameState, sport: AcademySport, roll: number): Omit<AcademyInfo, "rating" | "years" | "scouted"> {
  const p = s.player;
  if (sport === "soccer") {
    if (SOCCER_COUNTRIES.includes(p.country)) {
      const ath = p.hidden.athleticism;
      const tier = ath >= 75 ? 1 : ath >= 60 ? 2 : 3;
      const league = leagueById(`${p.country}-${tier}`)!;
      const club = pickTeam(league, roll);
      return { club, sport, kind: "club", league: league.id, partner: club };
    }
    return { club: `${p.city} Youth Football Academy`, sport, kind: "youth", league: "", partner: "" };
  }
  if (sport === "football") {
    const ngl = leagueById("ngl")!;
    const partner = roll < DYNASTY_DRAFT_ODDS ? DYNASTY_TEAM : pickTeam(ngl, (roll - DYNASTY_DRAFT_ODDS) / (1 - DYNASTY_DRAFT_ODDS), DYNASTY_TEAM);
    return { club: `${p.city} Gridiron Prep`, sport, kind: "prep", league: ngl.id, partner };
  }
  const pha = leagueById("pha")!;
  return { club: `${p.city} Hoops Academy`, sport, kind: "prep", league: pha.id, partner: pickTeam(pha, roll) };
}

export const academyLabel = (a: AcademyInfo) => (a.kind === "club" ? `${a.club} Academy` : a.club);

/** Rating a youth player "should" have at this age to keep their place. */
export const expectedRating = (age: number) => 38 + (age - 10) * 4;

/** Rating needed for a first-team offer at this age. */
export function contractBar(sport: AcademySport, age: number): number {
  const base = sport === "soccer" ? 64 : 66;
  return base - Math.max(0, age - CONTRACT_AGE[sport]) * 2;
}

/** Contract odds this year (0 if not eligible). */
export function contractOdds(p: Player, a: AcademyInfo): number {
  if (p.age < CONTRACT_AGE[a.sport] || p.age > 18) return 0;
  const bar = contractBar(a.sport, p.age);
  if (a.rating < bar) return 0;
  return clamp(0.4 + (a.rating - bar) / 30 + (a.scouted ? 0.15 : 0) + (p.age >= 18 ? 0.2 : 0), 0, 0.95);
}

/** The pro league + club a contract lands in. */
function contractTarget(s: GameState, a: AcademyInfo): { league: League; team: string } {
  if (a.kind === "club") {
    const league = LEAGUES.find((l) => l.teams.includes(a.club)) ?? leagueById(a.league)!;
    return { league, team: a.club };
  }
  if (a.kind === "prep") {
    if (a.sport === "basketball" && a.rating < 68) {
      const hdl = leagueById("hdl")!;
      return { league: hdl, team: pickTeam(hdl, nextRaw(s)) };
    }
    const league = leagueById(a.league) ?? leagueById(a.sport === "football" ? "ngl" : "pha")!;
    return { league, team: a.partner && league.teams.includes(a.partner) ? a.partner : pickTeam(league, nextRaw(s)) };
  }
  // generic youth academy: a trial abroad (or at home), division by rating
  const league = draftLeague(a.sport, a.rating, s.player.country, nextRaw(s));
  const sorted = [...league.teams].sort((x, y) => teamStrength(x, league, s.year) - teamStrength(y, league, s.year));
  return { league, team: sorted[int(s, 0, Math.min(7, sorted.length - 1))] };
}

/** Sign the first-team contract: starts the athlete track directly (no draft lottery). */
export function signAcademyContract(s: GameState): boolean {
  const p = s.player;
  const a = academyOf(p);
  if (!a || p.prison || (p.career && !p.career.partTime)) return false;
  const sport = proSportById(a.sport);
  if (!sport) return false;
  const { league, team } = contractTarget(s, a);
  const rating = clamp(Math.round(a.rating));
  const salary = Math.max(30_000, Math.round((contractValue(s, sport, rating) * league.pay * 0.7) / 1000) * 1000);
  const years = int(s, 2, 4);
  startTrack(s, "athlete", {
    title: `Rookie ${proSportName(a.sport)} Player`,
    company: team,
    salary,
    meta: { sport: sport.id, rating, seasons: 0, contractYears: years, injured: 0, titles: 0, statTotal: 0, best: 0, league: league.id, homegrown: true },
    performance: rating,
  });
  clearAcademy(p);
  p.flags.academyGrad = true;
  count(s, "academyContracts");
  p.fame.fame = clamp(p.fame.fame + int(s, 2, 6));
  addStat(s, "happiness", int(s, 12, 20));
  log(s, `✍️ I signed my first professional contract with the ${team} (${league.name})! ${years} years, ${fmtMoney(salary)} a year. No draft, no lottery: they grew me themselves.`, "major");
  return true;
}

function releaseFromAcademy(s: GameState, line: string) {
  const p = s.player;
  const a = academyOf(p);
  if (a) p.flags[`academyCut:${a.sport}`] = p.age;
  clearAcademy(p);
  count(s, "academyReleases");
  addStat(s, "happiness", -int(s, 6, 12));
  log(s, line, "bad");
}

const TOURNEY = ["the Spring Showcase", "an under-age cup in the next town over", "a regional youth festival", "the Easter Youth Classic", "a tournament with a trophy taller than me"];

function academyYear(s: GameState) {
  const p = s.player;
  const a = academyOf(p);
  if (!a) return;
  if (p.prison) {
    releaseFromAcademy(s, `The ${academyLabel(a)} released me. Turns out they don't do away games at the detention center.`);
    return;
  }
  if (p.career && !p.career.partTime) {
    clearAcademy(p);
    return;
  }
  if (p.age > 18) {
    releaseFromAcademy(s, `I aged out of the ${academyLabel(a)} without a contract. They gave me a handshake and a framed team photo.`);
    p.flags.academyGrad = true;
    return;
  }
  const trained = Number(p.flags.academyTrained) || 0;
  delete p.flags.academyTrained;
  const years = a.years + 1;
  p.flags.academyYears = years;
  p.flags.sportYears = (Number(p.flags.sportYears) || 0) + 1;
  let rating = a.rating + int(s, 1, 4) + trained * 2 + (p.talent === "Athletic" ? 1 : 0) + (p.hidden.discipline >= 65 ? 1 : 0) + (p.stats.health < 40 ? -3 : 0);
  rating = clamp(rating, 0, 90);
  p.hidden.athleticism = clamp(p.hidden.athleticism + int(s, 1, 3));
  addStat(s, "health", int(s, 0, 2));
  addStress(s, int(s, 2, 5));
  if (inK12(p) && chance(s, 0.35)) {
    p.education.grades = clamp(p.education.grades - int(s, 1, 3));
    log(s, "Academy training ate my homework time. My grades noticed.", "neutral");
  }
  // youth tournament
  if (chance(s, 0.6)) {
    const q = rating + int(s, -15, 15);
    const where = pick(s, TOURNEY);
    if (q >= 70) {
      rating = clamp(rating + 2, 0, 90);
      count(s, "youthTrophies");
      log(s, `🏆 We won ${where}! I scored in the final and did a knee slide I'd been rehearsing for years.`, "good");
    } else if (q >= 55) log(s, `🥈 We reached the final of ${where} and lost. I'm still mad about the referee.`, "neutral");
    else log(s, `We went out early at ${where}. Coach made us run laps on the bus ride home, somehow.`, "neutral");
  }
  // scouts
  if (rating >= 62 && !a.scouted && chance(s, 0.35)) {
    p.flags.academyScouted = true;
    log(s, "👀 A scout in a very serious coat watched our match and wrote my name down. Twice.", "good");
  }
  p.flags.academyRating = rating;
  log(s, `${a.sport === "soccer" ? "⚽" : a.sport === "football" ? "🏈" : "🏀"} Year ${years} at the ${academyLabel(a)}. Academy rating: ${rating}.`, "neutral");
  // release
  const gap = expectedRating(p.age) - rating;
  if (gap > 4 && chance(s, gap > 12 ? 0.6 : 0.3)) {
    releaseFromAcademy(s, `💔 The ${academyLabel(a)} released me. The coach said "it's a numbers game." My numbers were not the numbers.`);
    return;
  }
  // first-team contract
  const odds = contractOdds(p, { ...a, rating, years });
  if (odds > 0 && p.flags.academyOffered !== p.age && chance(s, odds)) {
    p.flags.academyOffered = p.age;
    const target = a.kind === "club" ? a.club : a.kind === "prep" ? a.partner : "a pro club";
    queueEvent(s, "acad-contract-offer", undefined, { club: academyLabel(a), target });
  } else if (p.age >= 18) {
    releaseFromAcademy(s, `No first-team contract came. At 18 the ${academyLabel(a)} let me go. The draft is still out there.`);
    p.flags.academyGrad = true;
  }
}

registerYearly({ id: "academy", order: 25, run: academyYear });

registerActions([
  {
    id: "acad-tryout",
    label: "Academy tryout",
    emoji: "🥅",
    group: "academy",
    description: "Earn a place in a youth academy (runs alongside school)",
    minAge: ACADEMY_MIN_AGE,
    maxAge: ACADEMY_MAX_AGE,
    perYear: 1,
    disabled: ({ s, vars }) => tryoutReason(s, (vars.sport as AcademySport) || undefined),
    run: (ctx) => {
      const { s, p, vars } = ctx;
      const sport: AcademySport = ACADEMY_SPORTS.some((x) => x.id === vars.sport) ? (vars.sport as AcademySport) : sportsOf(p).find((x): x is AcademySport => ACADEMY_SPORTS.some((y) => y.id === x)) ?? "soccer";
      if (!chance(s, tryoutOdds(s, sport))) {
        p.flags[`academyCut:${sport}`] = p.age;
        result(ctx, { title: "Not this time", emoji: "📋", tone: "bad", text: "I didn't make the academy. A kid half my size did keepy-uppies for four minutes straight and I knew it was over.", effects: [{ stat: "happiness", d: [-8, -3] }] });
        return;
      }
      const info = academyFor(s, sport, nextRaw(s));
      const rating = clamp(Math.round(p.hidden.athleticism * 0.55 + int(s, 0, 12) + (p.age - 10)), 20, 75);
      p.flags.academy = info.club;
      p.flags.academySport = info.sport;
      p.flags.academyKind = info.kind;
      p.flags.academyLeague = info.league;
      p.flags.academyPartner = info.partner;
      p.flags.academyRating = rating;
      p.flags.academyYears = 0;
      count(s, "academiesJoined");
      const label = academyLabel({ ...info, rating, years: 0, scouted: false });
      const extra = info.kind === "prep" && info.partner ? ` It feeds straight into the ${info.partner}.` : "";
      result(ctx, { title: "I made it!", emoji: "🥅", tone: "major", text: `I got a place at the ${label}!${extra} Free kit, early mornings, and a coach who only speaks in whistles.`, effects: [{ stat: "happiness", d: [8, 14] }, { hidden: "athleticism", d: [1, 3] }] });
    },
  },
  {
    id: "acad-train",
    label: "Extra academy sessions",
    emoji: "🏃",
    group: "academy",
    description: "Raise my academy rating (small injury risk)",
    perYear: 2,
    when: ({ p }) => !!academyOf(p),
    disabled: ({ p }) => (p.prison ? "Not from a cell" : academyOf(p) ? false : "Not in an academy"),
    run: (ctx) => {
      const { s, p } = ctx;
      p.flags.academyTrained = (Number(p.flags.academyTrained) || 0) + 1;
      p.flags.academyRating = clamp((Number(p.flags.academyRating) || 40) + int(s, 1, 2), 0, 90);
      if (chance(s, 0.05)) {
        result(ctx, { title: "Tweaked something", emoji: "🩹", tone: "bad", text: "I did one sprint too many and tweaked my hamstring. The physio sighed in a very specific way.", effects: [{ stat: "health", d: [-6, -2] }] });
        return;
      }
      result(ctx, { title: "Extra sessions", emoji: "🏃", tone: "good", text: pick(s, ["I stayed after training to practice until the floodlights switched off on me.", "I did drills in the rain while my friends played video games. Worth it. Probably.", "I watched film of myself and took notes. I am my own harshest critic and also my only fan."]), effects: [{ hidden: "athleticism", d: [1, 2] }, { stress: 2 }] });
    },
  },
  {
    id: "acad-quit",
    label: "Leave the academy",
    emoji: "🚪",
    group: "academy",
    description: "Hang up the academy kit",
    when: ({ p }) => !!academyOf(p),
    disabled: ({ p }) => (academyOf(p) ? false : "Not in an academy"),
    run: (ctx) => {
      const { p } = ctx;
      const a = academyOf(p);
      clearAcademy(p);
      result(ctx, { title: "Left the academy", emoji: "🚪", text: `I left the ${a ? academyLabel(a) : "academy"}. My Saturdays are mine again. I have no idea what to do with them.`, effects: [{ stress: -6 }, { stat: "happiness", d: [-3, 3] }] });
    },
  },
]);

registerEvents([
  {
    id: "acad-contract-offer",
    tag: "Sports",
    title: "FIRST-TEAM OFFER",
    emoji: "✍️",
    manual: true,
    when: ({ p }) => !!academyOf(p),
    text: "The {club} director called me into an office with a framed jersey on every wall. The {target} want me on a professional contract. Right now. No draft.",
    choices: [
      {
        label: "Sign it",
        emoji: "✍️",
        outcomes: [{ text: "I signed with a borrowed pen and kept the pen.", tone: "major", effects: [{ fn: ({ s }) => void signAcademyContract(s) }] }],
      },
      {
        label: "Wait a year",
        emoji: "⏳",
        outcomes: [{ text: "I asked for time. The director said 'we'll see', which is the scariest phrase in sports.", effects: [{ stat: "happiness", d: [-2, 2] }] }],
      },
    ],
  },
]);

registerAchievements([
  { id: "academy-joined", name: "Academy Kid", emoji: "🥅", description: "Earn a place in a youth academy.", check: (s) => Number(s.player.flags.academiesJoined) >= 1 },
  { id: "academy-homegrown", name: "Homegrown", emoji: "🌱", description: "Sign a first-team contract straight out of a youth academy.", check: (s) => Number(s.player.flags.academyContracts) >= 1 },
]);
