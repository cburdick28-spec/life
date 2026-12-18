// Life after playing: the Coach track (run a club in a real league table, get promoted, sacked or
// poached) and the TV Pundit track (fame-ish studio job). Both are special careers registered with
// career.ts. Coach seasons reuse simulateTable with a coach-skill-based strength.
import { addStat, clamp, count, fmtMoney, log } from "@/engine/core";
import { result } from "@/engine/effects";
import { queueEvent } from "@/engine/events";
import { registerAchievements, registerActions, registerEvents } from "@/engine/registry";
import { chance, int, pick } from "@/engine/rng";
import type { Career, GameState, Player } from "@/engine/types";
import { endCareer, freeForTrack, payNet, registerTrack, starPay, startTrack } from "./career";
import { addStress } from "./education";
import { coachDerby, rivalInfo } from "./rivalry";
import {
  DYNASTY_TEAM,
  LEAGUES,
  SOCCER_COUNTRIES,
  leagueById,
  leagueSportOf,
  ordinal,
  packTable,
  simulatePlayoffs,
  simulateTable,
  teamStrength,
  type League,
  type LeagueSport,
} from "./leagues";

const fame = (s: GameState, d: number) => (s.player.fame.fame = clamp(s.player.fame.fame + d));

// ---------------------------------------------------------------------------
// Coach
// ---------------------------------------------------------------------------

export const COACH_SPORTS: { id: LeagueSport; name: string; emoji: string }[] = [
  { id: "soccer", name: "Football (soccer)", emoji: "⚽" },
  { id: "football", name: "Gridiron", emoji: "🏈" },
  { id: "basketball", name: "Hoops", emoji: "🏀" },
];
const COACH_TITLES = ["Rookie", "Established", "Respected", "Elite", "Legendary"];
export const coachTitle = (sport: LeagueSport, level: number) => `${COACH_TITLES[clamp(level, 0, 4)]} ${sport === "soccer" ? "Manager" : "Head Coach"}`;

const exSport = (p: Player): LeagueSport | null => leagueSportOf(p.flags.exSport);

export function coachReason(s: GameState): string | false {
  const p = s.player;
  const free = freeForTrack(s, "coach");
  if (free) return free;
  if (p.age < 26) return "Age 26+";
  if (p.age > 72) return "Age 72 or younger";
  if (!p.flags.retiredAthlete && !((Number(p.flags.sportYears) || 0) >= 6 && p.stats.smarts >= 55)) return "Retired pro athlete (or 6+ sports seasons and Smarts 55+)";
  return false;
}
export function coachOdds(s: GameState): number {
  const p = s.player;
  return clamp((p.flags.retiredAthlete ? 0.75 : 0.35) + p.stats.smarts / 400 + (Number(p.flags.exRating) || 0) / 500 - (Number(p.flags.coachSackings) || 0) * 0.08, 0.1, 0.95);
}

/** Initial coaching skill. */
export function startingSkill(p: Player): number {
  const ex = Number(p.flags.exRating) || 0;
  return clamp(Math.round(25 + ex * 0.25 + p.stats.smarts * 0.15 + p.hidden.charisma * 0.1 + (Number(p.flags.coachSeasons) || 0) * 0.5), 20, 70);
}

/** Pick a starting job: a weak club in a lower league (better ex-pros start higher). */
export function coachingJob(s: GameState, sport: LeagueSport, skill: number): { league: League; team: string } {
  const p = s.player;
  let league: League;
  if (sport === "soccer") {
    const exLg = leagueById(p.flags.exLeague);
    const country = SOCCER_COUNTRIES.includes(p.country) ? p.country : exLg?.sport === "soccer" ? exLg.country : pick(s, SOCCER_COUNTRIES);
    const tier = skill >= 62 ? 2 : 3;
    league = leagueById(`${country}-${tier}`)!;
  } else if (sport === "football") league = leagueById("ngl")!;
  else league = leagueById(skill >= 62 ? "pha" : "hdl")!;
  const pool = league.teams.filter((t) => t !== DYNASTY_TEAM).sort((a, b) => teamStrength(a, league, s.year) - teamStrength(b, league, s.year));
  return { league, team: pool[int(s, 0, Math.min(5, pool.length - 1))] };
}

export function coachSalary(league: League, skill: number): number {
  return Math.round((league.pay * (250_000 + 7_000_000 * Math.pow(skill / 100, 3))) / 1000) * 1000 + 40_000;
}

/** The club's strength this season with me in the dugout. */
export function coachStrength(league: League, team: string, year: number, skill: number, boost = 0): number {
  return clamp(teamStrength(team, league, year) * 0.55 + skill * 0.45 + boost, 5, 99);
}

function coachLevel(skill: number, titles: number, seasons: number): number {
  if (skill >= 85 && titles >= 3) return 4;
  if (skill >= 75 || titles >= 2) return 3;
  if (skill >= 60 || titles >= 1) return 2;
  if (seasons >= 3) return 1;
  return 0;
}

function moveCoach(c: Career, league: League, team: string) {
  c.meta.league = league.id;
  c.company = team;
  c.salary = coachSalary(league, Number(c.meta.skill) || 40);
  c.meta.clubSeasons = 0;
}

/** One coaching season. Exported for tests. */
export function coachSeason(s: GameState) {
  const p = s.player;
  const c = p.career!;
  const sport = (leagueSportOf(c.meta.sport) ?? "soccer") as LeagueSport;
  let league = leagueById(c.meta.league);
  if (!league) {
    const job = coachingJob(s, sport, Number(c.meta.skill) || 40);
    moveCoach(c, job.league, job.team);
    league = job.league;
  }
  c.yearsInRole += 1;
  c.yearsTotal += 1;
  count(s, "yearsWorked");
  count(s, "coachSeasons");
  const seasons = (Number(c.meta.seasons) || 0) + 1;
  c.meta.seasons = seasons;
  c.meta.clubSeasons = (Number(c.meta.clubSeasons) || 0) + 1;
  let skill = Number(c.meta.skill) || 40;
  const boost = Number(c.meta.boost) || 0;
  c.meta.boost = 0;
  const team = c.company;
  const year = s.year;
  const strength = coachStrength(league, team, year, skill, boost);
  const table = simulateTable(league, year, { team, strength, noise: int(s, -6, 6) });
  const pos = table.findIndex((r) => r.mine) + 1;
  const row = table[pos - 1];
  c.meta.table = packTable(table);
  c.meta.pos = pos;
  c.meta.tableYear = year;
  c.meta.tableLeague = league.id;
  const n = table.length;
  let won = false;
  let good = false;
  let bad = false;
  if (league.sport === "soccer") {
    log(s, `📋 My ${team} finished ${ordinal(pos)} in the ${league.name} (${row.w}W ${row.d}D ${row.l}L).`, pos <= 3 ? "good" : pos > n - 3 ? "bad" : "neutral");
    won = pos === 1;
    good = pos <= 3;
    bad = pos > n - 3 || (league.tier === 1 && pos > n - 5 && teamStrength(team, league, year) > 75);
    const swap = league.swap ?? 3;
    if (league.up && pos <= swap) {
      const up = leagueById(league.up)!;
      c.meta.league = up.id;
      c.salary = coachSalary(up, skill);
      count(s, "coachPromotions");
      log(s, `⬆️ PROMOTED! I took the ${team} up to the ${up.name}. The players threw me in the team bath. I was wearing a suit.`, "major");
      bad = false;
    } else if (league.down && pos > n - swap) {
      const down = leagueById(league.down)!;
      c.meta.league = down.id;
      c.salary = coachSalary(down, skill);
      log(s, `⬇️ Relegated. The ${team} drop to the ${down.name} on my watch.`, "bad");
    }
  } else {
    const seeds = league.playoffs ?? 8;
    log(s, `📋 My ${team} went ${row.w}-${row.l} (${ordinal(pos)} in the ${league.short}).`, pos <= seeds ? "good" : "neutral");
    if (pos <= seeds) {
      const po = simulatePlayoffs(table, seeds % 2 ? seeds - 1 : seeds, year + int(s, 0, 999), (t) => (t === team ? strength : teamStrength(t, league!, year)));
      won = po.champion === team;
      if (!won) log(s, `Our playoff run ended in ${po.reached[team] ?? "Round 1"}.`);
    } else log(s, "We missed the playoffs. I watched them from a very quiet office.");
    good = pos <= Math.ceil(seeds / 2) || won;
    bad = pos > n - 6;
  }
  if (won) {
    count(s, "coachTitles");
    c.meta.titles = (Number(c.meta.titles) || 0) + 1;
    fame(s, int(s, 5, 10));
    addStat(s, "happiness", int(s, 8, 15));
    log(s, `🏆 CHAMPIONS! My ${team} won the ${league.name}. I did a very bad dance on live TV and it's now a meme.`, "major");
  }
  // learn on the job
  skill = clamp(skill + int(s, 0, 2) + (won ? 2 : good ? 1 : 0) + (p.stats.smarts >= 70 ? 1 : 0) - (p.age >= 68 ? int(s, 1, 3) : 0), 5, 99);
  c.meta.skill = skill;
  c.performance = clamp(Math.round(skill * 0.5 + (bad ? 10 : good ? 45 : 30)));
  const lvl = coachLevel(skill, Number(c.meta.titles) || 0, seasons);
  if (lvl > c.level) count(s, "promotions");
  c.level = lvl;
  c.title = coachTitle(sport, lvl);
  coachDerby(s, c, league, table, strength, won);
  addStress(s, int(s, 3, 8) + (bad ? 6 : 0));
  payNet(s, c.salary, (net) => `My coaching contract paid ${fmtMoney(net)} after taxes.`, "good");
  // sacked?
  const sackOdds = bad ? clamp(0.3 + (Number(c.meta.warned) ? 0.3 : 0) + (league.tier === 1 ? 0.1 : 0), 0, 0.85) : 0;
  if (bad && chance(s, sackOdds)) {
    count(s, "coachSackings");
    p.flags.coachSkill = skill;
    endCareer(s, "fired", `🧳 The ${team} sacked me. The chairman did it by voicemail. A short voicemail.`);
    addStat(s, "happiness", -int(s, 6, 12));
    return;
  }
  c.meta.warned = bad ? 1 : 0;
  if (bad) log(s, "The board gave me a 'vote of confidence.' Everyone knows what that means.", "bad");
  // offers from bigger clubs
  if ((good || won) && skill >= 55 && p.age < 75 && chance(s, 0.3)) {
    const target = offerLeague(league);
    const strongest = [...target.teams].filter((t) => t !== team).sort((a, b) => teamStrength(b, target, year) - teamStrength(a, target, year));
    const offerTeam = strongest[int(s, 0, Math.min(5, strongest.length - 1))];
    if (offerTeam) queueEvent(s, "coach-offer", undefined, { offerTeam, offerLeague: target.id, offerLeagueName: target.name, offerSalaryText: fmtMoney(coachSalary(target, skill) * 1.2) });
  }
  if (p.age >= 75) retireCoach(s, `🧢 At ${p.age} I finally retired from coaching. My whistle is going in a glass case.`);
}

function offerLeague(league: League): League {
  if (league.sport === "soccer" && league.up) return leagueById(league.up) ?? league;
  if (league.id === "hdl") return leagueById("pha")!;
  if (league.sport === "soccer") {
    const tops = LEAGUES.filter((l) => l.sport === "soccer" && l.tier === 1);
    return tops[(league.teams.length + league.country.length) % tops.length] ?? league;
  }
  return league;
}

export function retireCoach(s: GameState, line?: string) {
  const p = s.player;
  const c = p.career;
  if (!c || c.track !== "coach") return;
  p.flags.exCoach = true;
  p.flags.coachSkill = Number(c.meta.skill) || 0;
  endCareer(s, "retired");
  p.retired = true;
  addStress(s, -12);
  log(s, line ?? `🧢 I retired from coaching after ${Number(c.meta.seasons) || 0} seasons and ${Number(c.meta.titles) || 0} titles.`, "major");
}

registerTrack({
  id: "coach",
  name: "Coach",
  emoji: "📋",
  blurb: "Run a club from the dugout: tables, promotions, the sack",
  hint: "26+. Retired pro athlete (or 6+ sports seasons and Smarts 55+).",
  startReason: coachReason,
  startOdds: coachOdds,
  startAction: "coach-start",
  startLabel: "Find a coaching job",
  group: "track:coach",
  yearly: coachSeason,
  bars: (s) => [
    { label: "Coaching skill", value: Number(s.player.career?.meta.skill) || 0, emoji: "🧠" },
    { label: "Board confidence", value: s.player.career?.performance ?? 0, emoji: "📈" },
  ],
  info: (s) => {
    const c = s.player.career;
    if (!c) return [];
    const lg = leagueById(c.meta.league);
    return [
      `${lg ? `${lg.flag} ${lg.name}` : "League"} · ${c.company}${Number(c.meta.pos) ? ` · last season: ${ordinal(Number(c.meta.pos))}` : ""}`,
      `Seasons: ${Number(c.meta.seasons) || 0} · Titles: ${Number(c.meta.titles) || 0}${Number(c.meta.warned) ? " · ⚠️ on thin ice" : ""}`,
      ...rivalInfo(s),
    ];
  },
  order: 5,
});

// ---------------------------------------------------------------------------
// TV Pundit
// ---------------------------------------------------------------------------

const PUNDIT_TITLES = ["Guest Analyst", "Studio Pundit", "Lead Analyst", "Voice of the Game"];
const NETWORKS = ["Touchline TV", "The Sports Desk Network", "Halftime Channel", "Overtime Live"];

export function punditReason(s: GameState): string | false {
  const p = s.player;
  const free = freeForTrack(s, "pundit");
  if (free) return free;
  if (p.age < 24) return "Age 24+";
  if (!p.flags.retiredAthlete && !p.flags.exCoach) return "Retired pro athlete or coach";
  if (p.fame.fame < 10) return "Fame 10+";
  return false;
}
export const punditOdds = (s: GameState) => clamp(0.3 + s.player.fame.fame / 100 + s.player.hidden.charisma / 300, 0.1, 0.95);
const punditLevel = (fameV: number) => (fameV >= 75 ? 3 : fameV >= 50 ? 2 : fameV >= 25 ? 1 : 0);

function punditYear(s: GameState) {
  const p = s.player;
  const c = p.career!;
  c.yearsInRole += 1;
  c.yearsTotal += 1;
  count(s, "yearsWorked");
  const prepped = Number(c.meta.prepped) || 0;
  c.meta.prepped = 0;
  c.performance = clamp(c.performance + int(s, -8, 6) + prepped * 6 + Math.round((p.hidden.charisma - 50) / 20));
  fame(s, int(s, 0, 2));
  if (chance(s, 0.15)) {
    if (chance(s, 0.5)) {
      fame(s, int(s, 2, 5));
      log(s, "📺 One of my on-air rants went viral. Strangers quote it at me in the supermarket.", "good");
    } else {
      c.performance = clamp(c.performance - int(s, 8, 15));
      log(s, "📺 I mispronounced a player's name on live TV, three times, with confidence. The clip has more views than the match.", "bad");
    }
  }
  const lvl = punditLevel(p.fame.fame);
  if (lvl > c.level) count(s, "promotions");
  c.level = lvl;
  c.title = PUNDIT_TITLES[lvl];
  c.salary = Math.round(starPay(s, 70_000, 4_000_000) / 1000) * 1000;
  payNet(s, c.salary, (net) => `TV punditry paid ${fmtMoney(net)} after taxes.`, "good");
  if (c.performance <= 15 && chance(s, 0.5)) {
    endCareer(s, "fired", `${c.company} dropped me from the panel. They replaced me with a younger ex-player with better teeth.`);
    return;
  }
  if (p.age >= 80) {
    endCareer(s, "retired", "I signed off from my last broadcast. The studio crew gave me a cake shaped like a microphone.");
    p.retired = true;
  }
}

registerTrack({
  id: "pundit",
  name: "TV Pundit",
  emoji: "🎙️",
  blurb: "Get paid to have opinions about sport on television",
  hint: "24+. Retired pro athlete or coach, Fame 10+.",
  startReason: punditReason,
  startOdds: punditOdds,
  startAction: "pundit-start",
  startLabel: "Audition for a panel",
  group: "track:pundit",
  yearly: punditYear,
  bars: (s) => [
    { label: "On-air form", value: s.player.career?.performance ?? 0, emoji: "🎙️" },
    { label: "Fame", value: s.player.fame.fame, emoji: "🌟" },
  ],
  info: (s) => [`${s.player.career?.company ?? "Network"} · ${s.player.career?.yearsTotal ?? 0} years on air`],
  order: 6,
});

// ---------------------------------------------------------------------------
// Actions & events
// ---------------------------------------------------------------------------

registerActions([
  {
    id: "coach-start",
    label: "Find a coaching job",
    emoji: "📋",
    group: "special",
    minAge: 26,
    perYear: 1,
    disabled: ({ s }) => coachReason(s),
    run: (ctx) => {
      const { s, p, vars } = ctx;
      const sport: LeagueSport = COACH_SPORTS.some((x) => x.id === vars.sport) ? (vars.sport as LeagueSport) : exSport(p) ?? "soccer";
      if (!chance(s, coachOdds(s))) {
        result(ctx, { title: "No openings", emoji: "📋", tone: "bad", text: "I sent my coaching CV to every club. One replied, asking if I could also drive the team bus.", effects: [{ stat: "happiness", d: [-6, -2] }] });
        return;
      }
      const skill = Number(p.flags.coachSkill) || startingSkill(p);
      const { league, team } = coachingJob(s, sport, skill);
      startTrack(s, "coach", { title: coachTitle(sport, 0), company: team, salary: coachSalary(league, skill), meta: { sport, league: league.id, skill, seasons: 0, titles: 0, clubSeasons: 0 }, performance: 50 });
      result(ctx, { title: "New coach!", emoji: "📋", tone: "major", text: `The ${team} (${league.name}) hired me as their new ${sport === "soccer" ? "manager" : "head coach"}. I bought a clipboard I will never write on.`, effects: [{ stat: "happiness", d: [8, 14] }, { fame: [1, 4] }] });
    },
  },
  {
    id: "coach-tactics",
    label: "Study tactics",
    emoji: "🧠",
    group: "track:coach",
    description: "Raise coaching skill",
    perYear: 2,
    when: ({ p }) => p.career?.track === "coach",
    disabled: ({ p }) => (p.career?.track === "coach" ? false : "Coaches only"),
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      c.meta.skill = clamp((Number(c.meta.skill) || 40) + int(s, 1, 3), 5, 99);
      result(ctx, { title: "Tactics", emoji: "🧠", tone: "good", text: pick(s, ["I rewatched every match from last season at 0.25x speed. I saw things. Terrible things.", "I drew so many arrows on a whiteboard the whiteboard needed a whiteboard.", "I invented a formation. My assistant says it's an existing formation, upside down."]), effects: [{ stress: 3 }] });
    },
  },
  {
    id: "coach-scout",
    label: "Sign a hidden gem",
    emoji: "🔭",
    group: "track:coach",
    description: "Boost next season's squad",
    perYear: 1,
    when: ({ p }) => p.career?.track === "coach",
    disabled: ({ p }) => (p.career?.track === "coach" ? false : "Coaches only"),
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      const hit = chance(s, 0.6);
      c.meta.boost = hit ? int(s, 2, 5) : -int(s, 0, 2);
      result(ctx, hit ? { title: "Hidden gem", emoji: "🔭", tone: "good", text: "I signed a kid nobody had heard of from a league nobody watches. He's brilliant. I'm a genius. Tell everyone." } : { title: "Expensive mistake", emoji: "🔭", tone: "bad", text: "I signed a 'hidden gem.' He's hidden mostly from the starting lineup, by injuries." });
    },
  },
  {
    id: "coach-presser",
    label: "Spicy press conference",
    emoji: "🎤",
    group: "track:coach",
    perYear: 1,
    when: ({ p }) => p.career?.track === "coach",
    disabled: ({ p }) => (p.career?.track === "coach" ? false : "Coaches only"),
    run: (ctx) => {
      const { s, p } = ctx;
      if (chance(s, 0.55)) {
        p.career!.performance = clamp(p.career!.performance + 5);
        result(ctx, { title: "Mind games", emoji: "🎤", tone: "good", text: "I said our rivals' coach 'has the tactical depth of a puddle.' My players loved it. The puddle line is on T-shirts.", effects: [{ fame: [1, 4] }] });
      } else {
        p.career!.performance = clamp(p.career!.performance - 6);
        result(ctx, { title: "Fined", emoji: "🎤", tone: "bad", text: "I criticized the referee for four minutes straight. The league fined me. I'd do it again.", effects: [{ money: [-30_000, -5_000] }, { fame: [0, 2] }] });
      }
    },
  },
  {
    id: "coach-retire",
    label: "Retire from coaching",
    emoji: "🧢",
    group: "track:coach",
    when: ({ p }) => p.career?.track === "coach",
    disabled: ({ p }) => (p.career?.track === "coach" ? false : "Coaches only"),
    run: (ctx) => {
      retireCoach(ctx.s);
      ctx.s.notices.push({ title: "Retired", emoji: "🧢", tone: "major", text: "I handed in my lanyard. The players gave me a signed ball and a hug that lasted slightly too long." });
    },
  },
  {
    id: "pundit-start",
    label: "Audition for a TV panel",
    emoji: "🎙️",
    group: "special",
    minAge: 24,
    perYear: 1,
    disabled: ({ s }) => punditReason(s),
    run: (ctx) => {
      const { s } = ctx;
      if (!chance(s, punditOdds(s))) {
        result(ctx, { title: "Didn't get it", emoji: "🎙️", tone: "bad", text: "My screen test went badly. I froze, then said 'it's a game of two halves' and nothing else for ninety seconds.", effects: [{ stat: "happiness", d: [-6, -2] }] });
        return;
      }
      const net = pick(s, NETWORKS);
      startTrack(s, "pundit", { title: PUNDIT_TITLES[punditLevel(s.player.fame.fame)], company: net, salary: 0, level: punditLevel(s.player.fame.fame), performance: 55 });
      result(ctx, { title: "On air!", emoji: "🎙️", tone: "major", text: `${net} signed me as a pundit! They gave me a tall chair and a very tight suit.`, effects: [{ fame: [2, 5] }, { stat: "happiness", d: [6, 12] }] });
    },
  },
  {
    id: "pundit-prep",
    label: "Do my homework",
    emoji: "📚",
    group: "track:pundit",
    description: "Better on-air form",
    perYear: 2,
    when: ({ p }) => p.career?.track === "pundit",
    disabled: ({ p }) => (p.career?.track === "pundit" ? false : "Pundits only"),
    run: (ctx) => {
      const c = ctx.p.career!;
      c.meta.prepped = (Number(c.meta.prepped) || 0) + 1;
      result(ctx, { title: "Prepared", emoji: "📚", tone: "good", text: "I actually watched the teams I'm talking about this week. Revolutionary." });
    },
  },
  {
    id: "pundit-hot-take",
    label: "Deliver a hot take",
    emoji: "🌶️",
    group: "track:pundit",
    description: "Risky: fame up or down",
    perYear: 2,
    when: ({ p }) => p.career?.track === "pundit",
    disabled: ({ p }) => (p.career?.track === "pundit" ? false : "Pundits only"),
    run: (ctx) => {
      const { s } = ctx;
      if (chance(s, 0.55)) result(ctx, { title: "Hot take", emoji: "🌶️", tone: "good", text: "I predicted a nobody would win the title. They did. I now speak like a prophet and nobody can stop me.", effects: [{ fame: [2, 6] }] });
      else result(ctx, { title: "Ice-cold take", emoji: "🌶️", tone: "bad", text: "I said a rookie would 'never make it.' He scored a hat trick that night and dedicated it to me.", effects: [{ fame: [-4, 0] }, { stat: "happiness", d: [-4, 0] }] });
    },
  },
  {
    id: "pundit-quit",
    label: "Leave the studio",
    emoji: "🚪",
    group: "track:pundit",
    when: ({ p }) => p.career?.track === "pundit",
    disabled: ({ p }) => (p.career?.track === "pundit" ? false : "Pundits only"),
    run: (ctx) => {
      endCareer(ctx.s, "quit");
      ctx.p.retired = true;
      result(ctx, { title: "Signed off", emoji: "🚪", text: "I took off the earpiece for the last time. The silence is incredible." });
    },
  },
]);

registerEvents([
  {
    id: "coach-offer",
    tag: "Sports",
    title: "THE BIG JOB",
    emoji: "📞",
    manual: true,
    when: ({ p }) => p.career?.track === "coach",
    text: "The {offerTeam} ({offerLeagueName}) want me as their new boss. Roughly {offerSalaryText} a year. My current chairman doesn't know yet.",
    choices: [
      {
        label: "Take the job",
        emoji: "🤝",
        outcomes: [
          {
            text: "I took the {offerTeam} job. My old club's fans burned a scarf. A cheap one, which hurt more.",
            tone: "major",
            effects: [
              { stat: "happiness", d: [6, 12] },
              {
                fn: ({ s, vars }) => {
                  const c = s.player.career;
                  const lg = leagueById(vars.offerLeague);
                  if (!c || c.track !== "coach" || !lg) return;
                  moveCoach(c, lg, String(vars.offerTeam));
                  c.salary = Math.round((c.salary * 1.2) / 1000) * 1000;
                  c.meta.warned = 0;
                  count(s, "coachMoves");
                },
              },
            ],
          },
        ],
      },
      {
        label: "Stay loyal",
        emoji: "❤️",
        outcomes: [{ text: "I stayed. The board gave me a new contract and a parking space with my name on it.", tone: "good", effects: [{ hidden: "karma", d: 2 }, { fn: ({ s }) => void (s.player.career && (s.player.career.performance = clamp(s.player.career.performance + 10))) }] }],
      },
    ],
  },
]);

registerAchievements([
  { id: "coach-title", name: "Gaffer Glory", emoji: "📋", description: "Win a league title as a coach.", check: (s) => Number(s.player.flags.coachTitles) >= 1 },
  { id: "coach-promotion", name: "Up From the Dugout", emoji: "⬆️", description: "Win promotion as a coach.", check: (s) => Number(s.player.flags.coachPromotions) >= 1 },
]);
