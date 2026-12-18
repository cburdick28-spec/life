// Pro league seasons for athletes: your club's finish in a real table, promotion & relegation,
// playoffs, the continental cup, call-ups from the development league and transfer offers.
import { addStat, clamp, count, fmtMoney, log } from "@/engine/core";
import { queueEvent } from "@/engine/events";
import { registerAchievements, registerActions, registerEvents } from "@/engine/registry";
import { result } from "@/engine/effects";
import { chance, int, nextRaw, pick as pickOne } from "@/engine/rng";
import type { Career, GameState } from "@/engine/types";
import {
  LEAGUES,
  leagueById,
  ordinal,
  packTable,
  LEGACY_TEAM_NAMES,
  pickTeam,
  simulatePlayoffs,
  simulateTable,
  teamStrength,
  type League,
} from "./leagues";
import { clutchHook } from "./clutch";
import { derbyHook } from "./rivalry";

/** How much one player moves their team's level. */
const IMPACT: Record<League["sport"], number> = { soccer: 0.25, football: 0.2, basketball: 0.45 };

export function clubStrength(league: League, team: string, year: number, rating: number, injured: boolean): number {
  const base = teamStrength(team, league, year);
  if (injured) return base - 3;
  const w = IMPACT[league.sport];
  return clamp(base * (1 - w) + rating * w + (rating >= 85 ? 4 : 0), 5, 99);
}

function moveClub(c: Career, to: League, team: string, from?: League) {
  const fromPay = from?.pay ?? 1;
  c.meta.league = to.id;
  c.company = team;
  c.salary = Math.max(30_000, Math.round(((c.salary || 0) * (to.pay / fromPay)) / 1000) * 1000);
}

/** Run one season for an athlete in a league sport. Returns true if they won the league title. */
export function leagueSeason(s: GameState, c: Career, rating: number, injured: boolean, addFame: (s: GameState, d: number) => void): boolean {
  const league = leagueById(c.meta.league);
  if (!league) return false;
  if (LEGACY_TEAM_NAMES[c.company]) c.company = LEGACY_TEAM_NAMES[c.company];
  const team = c.company;
  const year = s.year;
  const strength = clubStrength(league, team, year, rating, injured);
  const table = simulateTable(league, year, { team, strength, noise: int(s, -7, 7) });
  const pos = table.findIndex((r) => r.mine) + 1;
  const row = table[pos - 1];
  c.meta.table = packTable(table);
  c.meta.pos = pos;
  c.meta.tableYear = year;
  c.meta.tableLeague = league.id;
  let champion = false;

  if (league.sport === "soccer") {
    log(s, `📊 ${team} finished ${ordinal(pos)} in the ${league.name} (${row.w}W ${row.d}D ${row.l}L, ${row.pts} pts).`, pos <= 3 ? "good" : pos > table.length - 3 ? "bad" : "neutral");
    if (pos === 1) {
      champion = true;
      count(s, "leagueTitles");
      addFame(s, league.tier === 1 ? int(s, 6, 12) : int(s, 2, 5));
      log(s, league.tier === 1 ? `🏆 ${team} are ${league.name} CHAMPIONS! The city threw a parade. I rode on the bus. I've never been happier.` : `🥇 ${team} won the ${league.name} title!`, "major");
      addStat(s, "happiness", int(s, 8, 15));
    }
    // continental cup for the top 4 of every first division
    if (league.tier === 1 && pos <= 4) {
      const cupOdds = clamp(0.06 + (strength - 70) / 120 + (pos === 1 ? 0.06 : 0), 0.03, 0.4);
      if (chance(s, cupOdds)) {
        count(s, "continentalCups");
        addFame(s, int(s, 6, 12));
        log(s, `🏆🌍 WE WON THE CONTINENTAL CUP! Best clubs on the continent, and we beat them all.`, "major");
        champion = true;
      } else log(s, `🌍 We qualified for the Continental Cup and went out in the knockout rounds.`);
    }
    // promotion / relegation
    const swap = league.swap ?? 3;
    if (league.up && pos <= swap) {
      const up = leagueById(league.up)!;
      moveClub(c, up, team, league);
      count(s, "clubPromotions");
      log(s, `⬆️ PROMOTED! ${team} are going up to the ${up.name}. My contract got a bump to ${fmtMoney(c.salary)}/yr.`, "major");
    } else if (league.down && pos > table.length - swap) {
      const down = leagueById(league.down)!;
      moveClub(c, down, team, league);
      count(s, "relegations");
      log(s, `⬇️ Relegated. ${team} drop to the ${down.name}. My wages dropped with us.`, "bad");
      addStat(s, "happiness", -int(s, 5, 10));
    }
  } else {
    const seeds = league.playoffs ?? 8;
    log(s, `📊 ${team} went ${row.w}-${row.l} (${ordinal(pos)} of ${table.length} in the ${league.short}).`, pos <= seeds ? "good" : "neutral");
    if (pos <= seeds) {
      const po = simulatePlayoffs(table, seeds % 2 ? seeds - 1 : seeds, year + int(s, 0, 999), (t) => (t === team ? strength : teamStrength(t, league, year)));
      if (po.champion === team) {
        champion = true;
        count(s, "leagueTitles");
        addFame(s, league.tier === 1 ? int(s, 7, 14) : int(s, 2, 4));
        addStat(s, "happiness", int(s, 8, 15));
        log(s, league.sport === "football" ? `🏆 WE WON THE ${league.short} CHAMPIONSHIP GAME! Confetti in my helmet for weeks.` : `🏆 ${league.short} CHAMPIONS! I cut down the net and kept a piece in my wallet forever.`, "major");
      } else log(s, `The playoff run ended in ${po.reached[team] ?? "Round 1"}.`);
    } else log(s, "We missed the playoffs. Long summer.");
  }
  clutchHook(s, c, league, table, pos, strength, champion, injured);
  derbyHook(s, c, league, table, pos, strength, champion, injured, rating);
  return champion;
}

/** After the season: call-ups and transfer offers (queued as popups). */
export function offseasonOffers(s: GameState, c: Career, rating: number) {
  const league = leagueById(c.meta.league);
  if (!league) return;
  const team = c.company;
  let target: League | undefined;
  let odds = 0;
  if (league.id === "hdl" && rating >= 66) {
    target = leagueById("pha");
    odds = 0.5;
  } else if (league.sport === "soccer" && league.tier > 1 && rating >= (league.tier === 2 ? 74 : 60)) {
    target = leagueById(league.up);
    odds = 0.45;
  } else if (rating >= 82) {
    // a bigger club wants you: for soccer, possibly abroad
    const pool = LEAGUES.filter((l) => l.sport === league.sport && l.tier === 1);
    target = pool[Math.floor(nextRaw(s) * pool.length)];
    odds = league.sport === "soccer" ? 0.22 : 0.15;
  }
  if (!target || !chance(s, odds)) return;
  const strongest = [...target.teams].sort((a, b) => teamStrength(b, target!, s.year) - teamStrength(a, target!, s.year));
  const offerTeam = league.id === target.id ? strongest.find((t) => t !== team) ?? pickTeam(target, nextRaw(s), team) : rating >= 82 ? strongest[int(s, 0, 3)] : pickTeam(target, nextRaw(s), team);
  const raise = 1.25 + nextRaw(s) * 0.6;
  const offerSalary = Math.round(((c.salary || 50_000) * (target.pay / league.pay) * raise) / 1000) * 1000;
  queueEvent(s, "ath-transfer-offer", undefined, {
    offerTeam,
    offerLeague: target.id,
    offerLeagueName: target.name,
    offerSalary,
    offerSalaryText: fmtMoney(offerSalary),
    kind: league.id === "hdl" ? "call-up" : "transfer offer",
  });
}

registerEvents([
  {
    id: "ath-transfer-offer",
    tag: "Sports",
    title: "THE PHONE RINGS",
    emoji: "📞",
    manual: true,
    when: ({ p }) => p.career?.track === "athlete",
    text: "My agent called, out of breath: a {kind} from the {offerTeam} in the {offerLeagueName}. {offerSalaryText} a year. They need an answer by morning.",
    choices: [
      {
        label: "Sign with the {offerTeam}",
        emoji: "✍️",
        outcomes: [
          {
            text: "I signed with the {offerTeam}! New city, new jersey, much bigger paycheck.",
            tone: "major",
            effects: [
              { stat: "happiness", d: [8, 14] },
              { stress: 5 },
              {
                fn: ({ s, vars }) => {
                  const c = s.player.career;
                  const to = leagueById(vars.offerLeague);
                  if (!c || c.track !== "athlete" || !to) return;
                  c.meta.league = to.id;
                  c.company = String(vars.offerTeam);
                  c.salary = Number(vars.offerSalary) || c.salary;
                  c.meta.contractYears = int(s, 2, 5);
                  count(s, "transfers");
                },
              },
            ],
          },
        ],
      },
      {
        label: "Stay loyal",
        emoji: "❤️",
        outcomes: [
          {
            text: "I turned it down. The fans made a banner with my face on it that says 'ONE OF US.' It's slightly terrifying. I love it.",
            tone: "good",
            effects: [{ stat: "happiness", d: [2, 5] }, { hidden: "karma", d: 2 }, { fame: [0, 2] }],
          },
        ],
      },
    ],
  },
]);


registerAchievements([
  { id: "league-title", name: "Champions!", emoji: "🏆", description: "Win a league title as a pro athlete.", check: (s) => Number(s.player.flags.leagueTitles) >= 1 },
  { id: "dynasty-titles", name: "Dynasty", emoji: "💍", description: "Win 3 league titles.", check: (s) => Number(s.player.flags.leagueTitles) >= 3 },
  { id: "continental", name: "Kings of the Continent", emoji: "🌍", description: "Win the Continental Cup.", check: (s) => Number(s.player.flags.continentalCups) >= 1 },
  { id: "promoted-club", name: "Going Up!", emoji: "⬆️", description: "Get your club promoted.", check: (s) => Number(s.player.flags.clubPromotions) >= 1 },
  { id: "journeyman", name: "Journeyman", emoji: "🧳", description: "Transfer to 3 different clubs.", check: (s) => Number(s.player.flags.transfers) >= 3 },
]);

// ---------- fans ----------
registerActions([
  {
    id: "fan-game",
    label: "Go to a game",
    emoji: "🏟️",
    group: "sportsfan",
    description: "Tickets, overpriced snacks, screaming",
    minAge: 5,
    perYear: 4,
    disabled: ({ p }) => (p.prison ? "Not from a cell" : p.age >= 18 && p.money < 60 ? "Need $60" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const league = pickOne(s, LEAGUES.filter((l) => l.tier === 1));
      const [a, b] = [pickOne(s, league.teams), pickOne(s, league.teams)];
      const cost = p.age >= 18 ? int(s, 60, 220) : 0;
      result(ctx, {
        title: "Game day",
        emoji: "🏟️",
        tone: "good",
        text: pickOne(s, [
          `I watched ${a} play ${b === a ? "their rivals" : b} in the ${league.name}. I screamed so much I lost my voice.`,
          `${a} vs ${b === a ? "a team I've already forgotten" : b}. I caught a free T-shirt from the cannon. Peak.`,
          `I went to a ${league.short} game and got on the big screen eating nachos. My mouth was very full.`,
        ]) + (cost ? ` Damage: $${cost}.` : ""),
        effects: [{ money: -cost }, { stat: "happiness", d: [4, 9] }, { stress: -4 }],
      });
    },
  },
]);
