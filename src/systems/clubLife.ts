// Club life for league athletes: dynasty pressure (fan expectation at the dynasty team or the
// defending champions), the legacy streak, benching & being cut, captaincy, and the testimonial
// match for one-club servants. Called from the athlete track (fame.ts) after each league season
// and at retirement. Doesn't import fame.ts (fame.ts imports this file).
import { addStat, clamp, count, log } from "@/engine/core";
import { queueEvent } from "@/engine/events";
import { registerAchievements, registerEvents } from "@/engine/registry";
import { chance, int, nextRaw } from "@/engine/rng";
import type { Career, GameState } from "@/engine/types";
import { addStress } from "./education";
import { DYNASTY_TEAM, leagueById, pickTeam, teamStrength, type League } from "./leagues";

const fame = (s: GameState, d: number) => (s.player.fame.fame = clamp(s.player.fame.fame + d));

/** Is this club under "win it all or else" pressure this season? */
export function underPressure(c: Career, league: League | undefined): boolean {
  if (!league) return false;
  return (league.sport === "football" && c.company === DYNASTY_TEAM) || !!c.meta.defending;
}

/** Did the season meet the fans' bar? Dynasty: a title. Defending champs: top 4 (and playoffs). */
export function metExpectations(c: Career, league: League, pos: number, won: boolean): boolean {
  if (league.sport === "football" && c.company === DYNASTY_TEAM) return won;
  if (won) return true;
  if (pos > 4) return false;
  return league.playoffs ? pos <= league.playoffs : true;
}

/** Release the player to a weaker club (stays a pro; wages drop). */
export function cutToWeakerClub(s: GameState, c: Career, league: League): string {
  const old = c.company;
  let target = league;
  if (league.sport === "soccer" && league.down) target = leagueById(league.down) ?? league;
  else if (league.id === "pha") target = leagueById("hdl") ?? league;
  const pool = [...target.teams].filter((t) => t !== old && t !== DYNASTY_TEAM).sort((a, b) => teamStrength(a, target, s.year) - teamStrength(b, target, s.year));
  const team = pool.length ? pool[int(s, 0, Math.min(9, pool.length - 1))] : pickTeam(target, nextRaw(s), old);
  c.meta.league = target.id;
  c.company = team;
  c.salary = Math.max(30_000, Math.round(((c.salary || 0) * (target.pay / (league.pay || 1)) * 0.65) / 1000) * 1000);
  c.meta.benched = 0;
  c.meta.captain = false;
  c.meta.clubTeam = team;
  c.meta.clubTenure = 0;
  c.meta.defending = 0;
  c.meta.expect = 40;
  count(s, "timesCut");
  return `✂️ The ${old} cut me. I cleared my locker into a cardboard box while a camera crew filmed it. The ${team} picked me up on a cheaper deal.`;
}

/**
 * After a league season (athlete track). Handles tenure, fan expectation, legacy streak,
 * benching/cutting and captaincy. Returns the (possibly lowered) rating.
 */
export function clubAftermath(s: GameState, c: Career, rating: number, won: boolean): number {
  const p = s.player;
  const league = leagueById(c.meta.tableLeague ?? c.meta.league);
  if (!league) return rating;
  // tenure at this club
  if (c.meta.clubTeam !== c.company) {
    c.meta.clubTeam = c.company;
    c.meta.clubTenure = 0;
    c.meta.captain = false;
    c.meta.benched = 0;
    c.meta.expect = 40;
  }
  const tenure = (Number(c.meta.clubTenure) || 0) + 1;
  c.meta.clubTenure = tenure;
  p.flags.longestTenure = Math.max(Number(p.flags.longestTenure) || 0, tenure);
  const pos = Number(c.meta.pos) || 99;
  const pressure = underPressure(c, league);
  let expect = Number(c.meta.expect) || 40;
  expect = pressure ? clamp(expect + int(s, 8, 15), 0, 100) : Math.round(expect + (40 - expect) * 0.5);
  c.meta.expect = expect;

  // legacy streak (titles in a row)
  if (won) {
    const streak = count(s, "legacyStreak");
    p.flags.legacyBest = Math.max(Number(p.flags.legacyBest) || 0, streak);
    if (streak >= 2) log(s, `🔥 Legacy streak: ${streak} titles in a row. The fans have started saying "again" instead of "hello."`, "major");
  } else if (Number(p.flags.legacyStreak) > 0) {
    if (Number(p.flags.legacyStreak) >= 2) log(s, `The legacy streak ended at ${p.flags.legacyStreak}. Somewhere, a newspaper ran the headline "MORTAL."`, "bad");
    p.flags.legacyStreak = 0;
  }

  // dynasty / defending-champion pressure
  let benchedNow = false;
  if (pressure && !metExpectations(c, league, pos, won)) {
    count(s, "pressureFails");
    addStat(s, "happiness", -int(s, 4, 10));
    addStress(s, int(s, 5, 10));
    const poor = rating < (c.company === DYNASTY_TEAM ? 78 : 72);
    if (!poor) {
      log(s, `😤 The ${c.company} fell short and the fans want blood. Luckily it's mostly the coach's blood. I played well.`, "bad");
    } else if (Number(c.meta.benched) > 0 && chance(s, 0.5)) {
      log(s, cutToWeakerClub(s, c, league), "bad");
      fame(s, -int(s, 2, 5));
      addStat(s, "happiness", -int(s, 5, 10));
      c.meta.defending = 0;
      return clamp(rating - int(s, 0, 2));
    } else if (chance(s, 0.6)) {
      c.meta.benched = 1;
      benchedNow = true;
      count(s, "timesBenched");
      fame(s, -int(s, 1, 3));
      log(s, `🪑 After falling short of the ${c.company === DYNASTY_TEAM ? "dynasty's" : "champions'"} standards, I got benched. I now know every splinter on that bench by name.`, "bad");
      rating = clamp(rating - int(s, 1, 3));
    } else {
      log(s, `📰 Talk radio spent a week blaming me for the ${c.company}'s season. My mom called in to defend me. It made it worse.`, "bad");
    }
  } else if (pressure && won) {
    addStat(s, "happiness", int(s, 2, 5));
  }
  if (!benchedNow && Number(c.meta.benched) > 0 && (won || rating >= 72)) {
    c.meta.benched = 0;
    log(s, "I won my starting spot back. I walked out of the tunnel like it was a movie.", "good");
  }
  c.meta.defending = won ? 1 : 0;

  // captaincy
  if (!c.meta.captain && tenure >= 4 && rating >= 75 && p.age >= 23 && !(Number(c.meta.benched) > 0) && chance(s, 0.35)) {
    c.meta.captain = true;
    count(s, "captaincies");
    fame(s, int(s, 3, 6));
    addStat(s, "happiness", int(s, 6, 10));
    log(s, `©️ I was named captain of the ${c.company}! I practiced the coin toss in the mirror for an hour.`, "major");
  }
  return rating;
}

/** Info lines for the athlete career card. */
export function clubInfo(s: GameState): string[] {
  const c = s.player.career;
  if (!c || c.track !== "athlete" || !leagueById(c.meta.league)) return [];
  const out: string[] = [];
  const tenure = c.meta.clubTeam === c.company ? Number(c.meta.clubTenure) || 0 : 0;
  out.push(`${c.meta.captain ? "©️ Club captain · " : ""}${tenure} ${tenure === 1 ? "season" : "seasons"} at the ${c.company}${Number(c.meta.benched) > 0 ? " · 🪑 benched" : ""}`);
  const league = leagueById(c.meta.league);
  if (underPressure(c, league) || Number(c.meta.expect) > 50) out.push(`Fan expectation: ${Math.round(Number(c.meta.expect) || 40)}%${Number(s.player.flags.legacyStreak) > 0 ? ` · Legacy streak: ${s.player.flags.legacyStreak}` : ""}`);
  else if (Number(s.player.flags.legacyStreak) > 0) out.push(`Legacy streak: ${s.player.flags.legacyStreak}`);
  return out;
}

/** Called right before an athlete's career ends (retireAthlete). Records the ex-pro and queues a testimonial. */
export function onAthleteRetire(s: GameState, c: Career) {
  const p = s.player;
  p.flags.exSport = String(c.meta.sport ?? "");
  p.flags.exRating = Number(c.meta.rating) || 50;
  if (c.meta.league) p.flags.exLeague = String(c.meta.league);
  p.flags.exClub = c.company;
  const tenure = c.meta.clubTeam === c.company ? Number(c.meta.clubTenure) || 0 : 0;
  if (tenure >= 10) {
    count(s, "testimonials");
    queueEvent(s, "club-testimonial", undefined, { club: c.company, seasons: tenure });
  }
}

registerEvents([
  {
    id: "club-testimonial",
    tag: "Sports",
    title: "TESTIMONIAL MATCH",
    emoji: "🏟️",
    manual: true,
    text: "{seasons} seasons at the {club}. They're throwing me a testimonial match: a full stadium, my old teammates, and a mascot holding a sign with my face on it. The gate money is mine to decide.",
    choices: [
      {
        label: "Give it all to charity",
        emoji: "💝",
        outcomes: [{ text: "I gave every cent to a children's hospital. I scored a penalty the keeper very obviously let in. I cried on the pitch. So did the keeper.", tone: "major", effects: [{ stat: "happiness", d: [12, 20] }, { hidden: "karma", d: [5, 10] }, { fame: [4, 8] }] }],
      },
      {
        label: "Keep the gate money",
        emoji: "💰",
        outcomes: [{ text: "I kept the gate money. Lap of honor, standing ovation, one guy booing because he always boos. Perfect night.", tone: "good", effects: [{ money: [150_000, 900_000] }, { stat: "happiness", d: [8, 14] }, { fame: [2, 5] }] }],
      },
    ],
  },
]);

registerAchievements([
  { id: "club-captain", name: "Armband", emoji: "©️", description: "Be named captain of your club.", check: (s) => Number(s.player.flags.captaincies) >= 1 },
  { id: "legacy-streak", name: "Three-Peat", emoji: "🔥", description: "Win 3 league titles in a row.", check: (s) => Number(s.player.flags.legacyBest) >= 3 },
  { id: "one-club", name: "One-Club Legend", emoji: "🏟️", description: "Play 10+ seasons at one club and get a testimonial match.", check: (s) => Number(s.player.flags.testimonials) >= 1 },
]);
