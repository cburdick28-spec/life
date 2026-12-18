// Rivalries & Derbies. Every league club has one sworn rival (pure, deterministic `rivalOf`). Each
// league season, athletes and coaches play the derby: 2 legs in soccer, a 2-game season series in
// gridiron & hoops. For a healthy athlete whose rival is in the same division, the deciding game is a
// GUARANTEED clutch moment (kind "derby", reusing the clutch-moment popup + minigames), optionally
// preceded by a press-conference popup. Head-to-head lives in career.meta; lifetime counters in flags.
//
// One clutch popup per season: the derby displaces a "hold"/"glory" moment, but a "flip" moment
// (the season itself is on the line) wins and the derby is then auto-simulated.
import { addStat, clamp, count, log } from "@/engine/core";
import { result } from "@/engine/effects";
import { queueEvent } from "@/engine/events";
import { registerAchievements, registerActions, registerEvents } from "@/engine/registry";
import { chance, int, nextRaw, pick } from "@/engine/rng";
import type { Career, Ctx, GameState } from "@/engine/types";
import { CLUTCH_EVENT, autoOdds, registerClutchKind, stillMine } from "./clutch";
import { addStress } from "./education";
import { LEAGUES, hash, leagueById, teamStrength, type League, type LeagueSport, type Standing } from "./leagues";

export const PRESS_EVENT = "derby-press";
export const SOUR_EVENT = "derby-transfer-request";
export const ECHO_EVENT = "derby-grudge-echo";
/** Chance the press-conference popup precedes a derby clutch moment (always before the first derby at a club). */
export const PRESS_ODDS = 0.5;
/** Derby-day losses in a row at one club before the fans turn. */
export const SOUR_RUN = 3;
/** Derby-day wins at one club for Derby Legend. */
export const LEGEND_WINS = 5;
/** Derby-day losses in a row for Derby Day Dread. */
export const DREAD_RUN = 5;

// ---------------------------------------------------------------------------
// Who hates whom (pure)
// ---------------------------------------------------------------------------
const cityOf = (team: string) => team.split(" ").slice(0, -1).join(" ");
/** Same city ("Los Angeles Palms" & "Los Angeles Hollywood Stars"). */
export function sameCity(a: string, b: string): boolean {
  const ca = cityOf(a);
  const cb = cityOf(b);
  if (!ca || !cb || a === b) return false;
  return ca === cb || ca.startsWith(`${cb} `) || cb.startsWith(`${ca} `);
}
/** Stable club level 0..1 (the same per-club component teamStrength uses). */
const clubLevel = (team: string) => hash(team) / 4294967296;

const PAIRS = new Map<string, Record<string, string>>();

/**
 * Rival pairs for one league (cached; pure). Same-city clubs pair first. Then US leagues pair
 * geographic neighbours (the team lists are ordered by region, like divisions), and soccer pairs
 * the most similar clubs by their stable level, ties broken by a hashed "history".
 */
export function rivalPairs(league: League): Record<string, string> {
  const hit = PAIRS.get(league.id);
  if (hit) return hit;
  const out: Record<string, string> = {};
  const teams = league.teams;
  for (let i = 0; i < teams.length; i++) {
    if (out[teams[i]]) continue;
    for (let j = i + 1; j < teams.length; j++) {
      if (!out[teams[j]] && sameCity(teams[i], teams[j])) {
        out[teams[i]] = teams[j];
        out[teams[j]] = teams[i];
        break;
      }
    }
  }
  const rest = teams.filter((t) => !out[t]);
  const order = league.sport === "soccer" ? [...rest].sort((a, b) => clubLevel(a) - clubLevel(b) || hash(`${a}~derby`) - hash(`${b}~derby`)) : rest;
  for (let i = 0; i + 1 < order.length; i += 2) {
    out[order[i]] = order[i + 1];
    out[order[i + 1]] = order[i];
  }
  if (order.length % 2 === 1) {
    // odd one out borrows the nearest club's rivalry (one-sided grudge)
    const odd = order[order.length - 1];
    const near = order[order.length - 2] ?? teams.find((t) => t !== odd);
    if (near) out[odd] = near;
  }
  PAIRS.set(league.id, out);
  return out;
}

/** The league a club belongs to in the static data (its "home" division). */
export function homeLeagueOf(team: string): League | undefined {
  return LEAGUES.find((l) => l.teams.includes(team));
}

/** A club's sworn rival. `league` is a hint; a club outside it (promoted/relegated in) uses its home league. */
export function rivalOf(team: string, league?: League): string | null {
  const home = league && league.teams.includes(team) ? league : homeLeagueOf(team);
  if (!home) return null;
  return rivalPairs(home)[team] ?? null;
}

const derbyWord = (sport: LeagueSport) => (sport === "soccer" ? "derby" : "rivalry game");

// ---------------------------------------------------------------------------
// Game simulation (seeded)
// ---------------------------------------------------------------------------
export interface DerbyGame {
  us: number;
  them: number;
  home: boolean;
}
type Verdict = "W" | "D" | "L";
const gameResult = (g: DerbyGame): Verdict => (g.us > g.them ? "W" : g.us < g.them ? "L" : "D");

function poisson(s: GameState, lambda: number): number {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= nextRaw(s);
  } while (p > L && k < 9);
  return k - 1;
}

export function simGame(s: GameState, sport: LeagueSport, mine: number, opp: number, home: boolean): DerbyGame {
  if (sport === "soccer") {
    const edge = (mine - opp) / 28 + (home ? 0.12 : -0.12);
    return { us: poisson(s, clamp(1.3 + edge, 0.25, 3.2)), them: poisson(s, clamp(1.3 - edge, 0.25, 3.2)), home };
  }
  const p = 1 / (1 + Math.exp(-(mine - opp + (home ? 2.5 : -2.5)) / 8));
  const win = chance(s, p);
  const hi = sport === "football" ? int(s, 17, 38) : int(s, 96, 124);
  const lo = Math.max(sport === "football" ? 0 : 70, hi - (sport === "football" ? int(s, 1, 17) : int(s, 1, 19)));
  return win ? { us: hi, them: lo, home } : { us: lo, them: hi, home };
}

/** Season verdict. Soccer: aggregate goals (level = honours even). US: series wins, a split goes to the rematch. */
export function verdictOf(sport: LeagueSport, games: DerbyGame[]): Verdict {
  if (!games.length) return "D";
  if (sport === "soccer") {
    const d = games.reduce((a, g) => a + g.us - g.them, 0);
    return d > 0 ? "W" : d < 0 ? "L" : "D";
  }
  const w = games.filter((g) => g.us > g.them).length;
  const l = games.filter((g) => g.us < g.them).length;
  return w > l ? "W" : l > w ? "L" : gameResult(games[games.length - 1]);
}

/** My goals in a soccer game (athletes only). */
function myGoals(s: GameState, teamGoals: number, rating: number): number {
  let n = 0;
  const p = clamp(0.1 + (rating - 60) / 160, 0.04, 0.35);
  for (let i = 0; i < teamGoals; i++) if (chance(s, p)) n++;
  return n;
}

// ---------------------------------------------------------------------------
// Bookkeeping
// ---------------------------------------------------------------------------
/** Start a fresh head-to-head book when the career is at a new club. */
function clubBook(c: Career) {
  if (c.meta.derbyClub === c.company) return;
  c.meta.derbyClub = c.company;
  c.meta.h2hW = 0;
  c.meta.h2hD = 0;
  c.meta.h2hL = 0;
  c.meta.derbyClubWins = 0;
  c.meta.derbyLossRun = 0;
  c.meta.fanLove = 50;
}

function recordGame(s: GameState, c: Career, g: DerbyGame, goals: number) {
  const r = gameResult(g);
  const key = r === "W" ? "h2hW" : r === "L" ? "h2hL" : "h2hD";
  c.meta[key] = (Number(c.meta[key]) || 0) + 1;
  count(s, r === "W" ? "derbyWins" : r === "L" ? "derbyLosses" : "derbyDraws");
  if (goals > 0) count(s, "derbyGoals", goals);
}

const GAME_FLAVOR: Record<Verdict, string[]> = {
  W: ["The away end went very quiet. Beautiful sound.", "Bragging rights secured, at least until the next one.", "Our fans sang until the stewards turned the lights off."],
  D: ["Nobody's happy. Everybody's hoarse.", "Honours even, tempers not.", "Both sets of fans claimed a moral victory."],
  L: ["I didn't check my phone for two days.", "Their fans did a conga line past our bus.", "The walk to the parking lot felt like a marathon."],
};

function logGame(s: GameState, sport: LeagueSport, team: string, rival: string, g: DerbyGame, label: string, goals: number) {
  const r = gameResult(g);
  const score = sport === "soccer" ? `${team} ${g.us}-${g.them} ${rival}` : `${r === "W" ? "W" : "L"} ${g.us}-${g.them} vs the ${rival}`;
  const me = goals > 0 ? ` I scored${goals > 1 ? ` ${goals}` : ""}!` : "";
  log(s, `⚔️ ${label} (${g.home ? "home" : "away"}): ${score}.${me} ${pick(s, GAME_FLAVOR[r])}`, r === "W" ? "good" : r === "L" ? "bad" : "neutral");
}
const gameLabel = (sport: LeagueSport, i: number) => (sport === "soccer" ? `Derby, ${i === 0 ? "first" : "second"} leg` : `Rivalry game ${i + 1}`);

export const CHANTS = [
  "♪ You had one job, one job, one job! ♪ (to the tune of a nursery rhyme, which made it worse)",
  "♪ Where's your ball gone? It's in the stands! ♪",
  "♪ Thank you for the points, we'll send a card! ♪",
  "♪ Is that a player or a lamppost? ♪",
  "♪ Same time next year? Bring a helmet for your ego! ♪",
  "♪ We'd like to thank the academy... for you! ♪",
];
const chantFor = (seed: number) => CHANTS[Math.abs(seed | 0) % CHANTS.length];

interface SettleOpts {
  rival: string;
  clutch: boolean;
  trash: boolean;
  titled: boolean;
  coach: boolean;
  /** athlete didn't play (injured) */
  sidelined?: boolean;
  seed?: number;
}

/** Apply a derby-day verdict: streaks, fans, mood, legend status and the fallout. Mutates s. */
export function settleDerby(s: GameState, c: Career, verdict: Verdict, o: SettleOpts) {
  const p = s.player;
  count(s, "derbyDays");
  const mult = (o.clutch ? 1 : o.sidelined ? 0.35 : 0.6) * (o.trash ? 1.6 : 1);
  const sc = (n: number) => Math.max(0, Math.round(n * mult));
  let fan = Number(c.meta.fanLove ?? 50);
  const who = o.coach ? "my" : "the";
  if (verdict === "W") {
    count(s, "derbyDaysWon");
    p.flags.derbyDreadRun = 0;
    c.meta.derbyLossRun = 0;
    const streak = count(s, "derbyHeroStreak");
    p.flags.derbyHeroBest = Math.max(Number(p.flags.derbyHeroBest) || 0, streak);
    const clubWins = (Number(c.meta.derbyClubWins) || 0) + 1;
    c.meta.derbyClubWins = clubWins;
    p.flags.derbyLegendBest = Math.max(Number(p.flags.derbyLegendBest) || 0, clubWins);
    fan += sc(int(s, 8, 14));
    addStat(s, "happiness", sc(int(s, 4, 8)));
    addStress(s, -3);
    p.fame.fame = clamp(p.fame.fame + sc(o.coach ? int(s, 1, 3) : int(s, 2, 5)));
    if (!o.clutch) log(s, `🏟️ Derby verdict: ${who} ${c.company} beat the ${o.rival}. The city is ours for another year.`, "good");
    if (streak >= 2) log(s, `🦸 Derby hero streak: ${streak} in a row over rivals. Kids in the street do my celebration. Badly. I love it.`, "good");
    if (clubWins === LEGEND_WINS) log(s, `🏛️ ${LEGEND_WINS} derby wins for the ${c.company}. They're painting a mural of me outside the ground. My nose is too big in it. I'm keeping quiet.`, "major");
    if (o.titled) {
      count(s, "braggingRights");
      log(s, `😎 Derby AND the title in the same season. I bought everyone in the ${o.rival} fans' favorite pub a round of lemonade. Petty? Yes. Delicious? Also yes.`, "major");
    }
  } else if (verdict === "L") {
    count(s, "derbyDaysLost");
    p.flags.derbyHeroStreak = 0;
    const dread = count(s, "derbyDreadRun");
    p.flags.derbyDreadBest = Math.max(Number(p.flags.derbyDreadBest) || 0, dread);
    const run = (Number(c.meta.derbyLossRun) || 0) + 1;
    c.meta.derbyLossRun = run;
    fan -= sc(int(s, 8, 14));
    addStat(s, "happiness", -sc(int(s, 4, 8)));
    addStress(s, sc(int(s, 3, 7)));
    if (o.trash) p.fame.fame = clamp(p.fame.fame - int(s, 1, 3));
    if (!o.clutch) log(s, `😩 Derby verdict: ${who} ${c.company} lost to the ${o.rival}. Their fans' new chant: ${chantFor(o.seed ?? int(s, 0, 99))}`, "bad");
    if (dread === DREAD_RUN) log(s, `🌧️ ${DREAD_RUN} derby defeats in a row. I now get a stomach ache whenever I see the color of their shirts. Even on fruit.`, "bad");
    if (run >= SOUR_RUN && run % SOUR_RUN === 0) {
      fan -= 15;
      if (o.coach) {
        c.performance = clamp(c.performance - 10);
        log(s, `📉 ${run} derby defeats in a row. The board "would like a word." The word is "rivals."`, "bad");
      } else {
        log(s, `🗑️ ${run} straight derby losses. The ${c.company} fans have turned. Someone wrote my name on a bin outside the stadium.`, "bad");
        if (!o.sidelined && chance(s, 0.7)) queueEvent(s, SOUR_EVENT, undefined, { team: c.company, rival: o.rival, run });
      }
    }
  } else {
    count(s, "derbyDaysDrawn");
    p.flags.derbyHeroStreak = 0;
    p.flags.derbyDreadRun = 0;
    c.meta.derbyLossRun = 0;
    addStat(s, "happiness", 1);
    if (!o.clutch) log(s, `🤝 Derby verdict: honours even with the ${o.rival}. Both sets of fans are furious about it.`, "neutral");
  }
  c.meta.fanLove = clamp(fan);
}

// ---------------------------------------------------------------------------
// Season hooks
// ---------------------------------------------------------------------------
/** The rival isn't in our division this season (promotion/relegation): no derby, sometimes a pang. */
function missLine(s: GameState, team: string, rival: string) {
  const rh = homeLeagueOf(rival);
  if (!rh || !chance(s, 0.3)) return;
  log(s, pick(s, [
    `No derby this season: the ${rival} are in the ${rh.name}. I didn't think I'd miss hating them. I miss hating them.`,
    `Derby week came and went without the ${rival}. The ${team} fans booed a random team instead, just to stay in shape.`,
  ]));
}

/** Can a derby happen this season (rival in the same division and in the table)? */
export function derbyOn(team: string, league: League, table: Standing[]): string | null {
  const rival = rivalOf(team, league);
  if (!rival || rival === team) return null;
  const rh = homeLeagueOf(rival);
  if (!rh || rh.id !== league.id || !table.some((r) => r.team === rival && !r.mine)) return null;
  return rival;
}

/** Auto-simulate a whole derby season (coaches, injured athletes, or when a flip moment has priority). */
function autoDerby(s: GameState, c: Career, league: League, rival: string, mine: number, rating: number, titled: boolean, coach: boolean, sidelined: boolean) {
  const opp = teamStrength(rival, league, s.year);
  const games: DerbyGame[] = [];
  for (let i = 0; i < 2; i++) {
    const g = simGame(s, league.sport, mine, opp, i === 0);
    const goals = !coach && !sidelined && league.sport === "soccer" ? myGoals(s, g.us, rating) : 0;
    recordGame(s, c, g, goals);
    logGame(s, league.sport, c.company, rival, g, gameLabel(league.sport, i), goals);
    games.push(g);
  }
  settleDerby(s, c, verdictOf(league.sport, games), { rival, clutch: false, trash: false, titled, coach, sidelined });
}

/** One call at the end of proLeague.leagueSeason (athletes). */
export function derbyHook(s: GameState, c: Career, league: League, table: Standing[], pos: number, strength: number, champion: boolean, injured: boolean, rating: number) {
  if (c.track !== "athlete") return;
  const team = c.company;
  const rival = derbyOn(team, league, table);
  if (!rival) {
    const r = rivalOf(team, league);
    if (r) missLine(s, team, r);
    return;
  }
  clubBook(c);
  const titled = league.sport === "soccer" ? pos === 1 : champion;
  const flipQueued = s.queue.some((q) => q.eventId === CLUTCH_EVENT && q.vars.stake === "flip");
  if (injured || flipQueued) {
    autoDerby(s, c, league, rival, strength, rating, titled, false, injured);
    return;
  }
  // the derby decides the season's one clutch popup: it displaces any hold/glory moment
  const firstAtClub = !(Number(c.meta.h2hW) || Number(c.meta.h2hD) || Number(c.meta.h2hL));
  s.queue = s.queue.filter((q) => q.eventId !== CLUTCH_EVENT);
  const opp = teamStrength(rival, league, s.year);
  const g1 = simGame(s, league.sport, strength, opp, true);
  const goals = league.sport === "soccer" ? myGoals(s, g1.us, rating) : 0;
  recordGame(s, c, g1, goals);
  logGame(s, league.sport, team, rival, g1, gameLabel(league.sport, 0), goals);
  const r = Math.round(rating);
  const skill = Math.round(clamp(opp + int(s, -4, 4), 45, 97));
  const seed = int(s, 1, 2 ** 31 - 2);
  const vars = {
    kind: "derby",
    stake: "glory",
    sport: league.sport,
    team,
    league: league.id,
    leagueName: league.name,
    short: league.short,
    tier: league.tier,
    opp: rival,
    gap: 0,
    rating: r,
    skill,
    final: 0,
    deep: 0,
    toLeague: "",
    toName: "",
    seed,
    odds: Math.round(autoOdds(league.sport, r, skill, false) * 100),
    momentTitle: "DERBY DAY",
    stepLabel: league.sport === "soccer" ? "Take the penalty myself" : league.sport === "football" ? "Call my own play" : "Step to the line",
    g1us: g1.us,
    g1them: g1.them,
    titled: titled ? 1 : 0,
    trash: 0,
    press: "",
  };
  if (firstAtClub || chance(s, PRESS_ODDS)) queueEvent(s, PRESS_EVENT, undefined, { team, rival, sport: league.sport, word: derbyWord(league.sport) });
  queueEvent(s, CLUTCH_EVENT, undefined, vars);
}

/** One call per coaching season (coaching.ts), after the table/playoffs. Always auto-simulated. */
export function coachDerby(s: GameState, c: Career, league: League, table: Standing[], strength: number, won: boolean) {
  const team = c.company;
  const rival = derbyOn(team, league, table);
  if (!rival) {
    const r = rivalOf(team, league);
    if (r) missLine(s, team, r);
    return;
  }
  clubBook(c);
  autoDerby(s, c, league, rival, strength, 0, won, true, false);
}

/** Retirement (or leaving the athlete track) drops pending derby popups. */
export function clearPendingDerby(s: GameState) {
  s.queue = s.queue.filter((e) => e.eventId !== PRESS_EVENT && e.eventId !== SOUR_EVENT);
}

// ---------------------------------------------------------------------------
// The derby clutch moment (kind "derby" in clutch.ts)
// ---------------------------------------------------------------------------
type Vars = Record<string, string | number>;

/** The deciding game's score, deterministic from the seed so the text and the effect agree. */
export function decider(v: Vars, made: boolean): DerbyGame {
  const seed = Math.abs(Number(v.seed) | 0);
  const sport = String(v.sport);
  if (sport === "soccer") {
    // second leg, aggregate level in stoppage time: the penalty settles it
    const d = (Number(v.g1us) || 0) - (Number(v.g1them) || 0);
    const b = seed % 2;
    const us = Math.max(0, -d) + b;
    const them = Math.max(0, d) + b;
    return made ? { us: us + 1, them, home: false } : { us, them: them + 1, home: false };
  }
  if (sport === "football") {
    const them = 17 + (seed % 15);
    return made ? { us: them + 3, them, home: false } : { us: them - 4, them, home: false };
  }
  const them = 98 + (seed % 20);
  return made ? { us: them + 1, them, home: false } : { us: them - 1, them, home: false };
}

function derbyIntro(ctx: Ctx): string {
  const v = ctx.vars;
  const sport = String(v.sport);
  const known = v.g1us !== undefined && v.g1them !== undefined;
  const g1 = known ? `${v.g1us}-${v.g1them}` : "";
  const trash = Number(v.trash) === 1 ? ` The ${v.opp} fans brought a banner about my quote from this week. It's huge. It's spelled wrong. It still hurts.` : "";
  if (sport === "soccer") {
    const first = !known ? "The first leg is history" : Number(v.g1us) > Number(v.g1them) ? `We won the first leg ${g1}` : Number(v.g1us) < Number(v.g1them) ? `We lost the first leg ${g1}` : `The first leg ended ${g1}`;
    return `DERBY DAY against the ${v.opp}. ${first}, and now the second leg is level on aggregate deep into stoppage time. Penalty to us. Bragging rights for a whole year ride on my right foot.${trash}`;
  }
  const g1w = Number(v.g1us) > Number(v.g1them);
  const series = known ? `${g1w ? "We won" : "We lost"} the first meeting ${g1}` : "The first meeting is history";
  if (sport === "football") return `Rivalry rematch against the ${v.opp}. ${series}, and this one settles the season series. Down 4, fourth & goal, the clock basically dead. Coach hands me the call sheet like it's a winning lottery ticket or a bomb.${trash}`;
  return `Rivalry rematch against the ${v.opp}. ${series}, and this one settles the season series. Down 1, a second left, I just got fouled. Two free throws. Their whole student section is wearing the same terrifying mask.${trash}`;
}

function derbyResult(ctx: Ctx, made: boolean): string {
  const v = ctx.vars;
  const sport = String(v.sport);
  const g = decider(v, made);
  const lead = Number(v.played) === 1 ? "" : "I went on autopilot. ";
  if (!stillMine(ctx.s, v)) return `${lead}The ${v.opp} game came and went, but I'm not with the ${v.team} anymore.`;
  const trash = Number(v.trash) === 1;
  const us = sport === "soccer" ? g.us + (Number(v.g1us) || 0) : g.us;
  const them = sport === "soccer" ? g.them + (Number(v.g1them) || 0) : g.them;
  const agg = sport === "soccer" ? " on aggregate" : "";
  const score = made ? `${us}-${them}${agg}` : `${them}-${us}${agg}`;
  if (made) {
    const act = sport === "soccer" ? "I buried the penalty" : sport === "football" ? "I punched it into the end zone" : "I sank both free throws";
    return `${lead}${act}. We beat the ${v.opp} ${score}! Our fans will be unbearable for a year and I'm their king.${trash ? " I didn't say a word afterwards. I just pointed at the banner." : ""}`;
  }
  const act = sport === "soccer" ? "My penalty didn't go in" : sport === "football" ? "We came up a yard short" : "My free throws rattled out";
  return `${lead}${act}. The ${v.opp} won the ${derbyWord(sport as LeagueSport)} ${score}. Their end started a brand-new chant about me: ${chantFor(Number(v.seed))}${trash ? " After my trash talk this week, I had that coming. Every word of it." : ""}`;
}

function applyDerby(s: GameState, v: Vars, made: boolean) {
  const c = stillMine(s, v);
  if (!c) return; // retired, cut or transferred since the moment was queued: no rewards
  clubBook(c);
  const g = decider(v, made);
  recordGame(s, c, g, String(v.sport) === "soccer" && made ? 1 : 0);
  settleDerby(s, c, made ? "W" : "L", { rival: String(v.opp), clutch: true, trash: Number(v.trash) === 1, titled: Number(v.titled) === 1, coach: false, seed: Number(v.seed) });
  if (made && Number(v.trash) === 1) s.player.flags.derbyGrudgeWon = 1;
}

registerClutchKind("derby", { intro: derbyIntro, result: derbyResult, apply: applyDerby });

/** Info line for the athlete & coach career cards: "Rival: X · H2H 4-2-1". */
export function rivalInfo(s: GameState): string[] {
  const c = s.player.career;
  if (!c || (c.track !== "athlete" && c.track !== "coach")) return [];
  const lg = leagueById(c.meta.league);
  if (!lg) return [];
  const rival = rivalOf(c.company, lg);
  if (!rival) return [];
  const book = c.meta.derbyClub === c.company;
  const [w, d, l] = book ? [Number(c.meta.h2hW) || 0, Number(c.meta.h2hD) || 0, Number(c.meta.h2hL) || 0] : [0, 0, 0];
  const h2h = lg.sport === "soccer" ? `${w}-${d}-${l}` : `${w}-${l}`;
  const rh = homeLeagueOf(rival);
  const away = rh && rh.id !== lg.id ? ` (in the ${rh.name})` : "";
  const wins = book ? Number(c.meta.derbyClubWins) || 0 : 0;
  return [`⚔️ Rival: ${rival}${away} · H2H ${h2h}${wins ? ` · derby days won: ${wins}` : ""}`];
}

// ---------------------------------------------------------------------------
// Events: press conference, the fans turning, the grudge echo
// ---------------------------------------------------------------------------
/** Write the press choice onto this season's queued derby moment. */
function markPress(s: GameState, press: string) {
  const q = s.queue.find((e) => e.eventId === CLUTCH_EVENT && e.vars.kind === "derby");
  if (!q) return;
  q.vars.press = press;
  if (press === "trash") q.vars.trash = 1;
}

const TRASH = [
  "I told reporters the {rival} play like they're trying not to wake a sleeping baby.",
  "I said the {rival}'s home ground smells like a gym bag left in a hot car since the 90s.",
  "I said the {rival}'s trophy cabinet doubles as a broom closet. Plenty of room for brooms.",
  "I said the {rival} defend like a screen door on a submarine.",
  "I said I'd seen better teamwork from a shopping cart with one bad wheel.",
];

const isAthleteAt = (s: GameState, team: unknown) => s.player.career?.track === "athlete" && s.player.career.company === String(team);

registerEvents([
  {
    id: PRESS_EVENT,
    tag: "Sports",
    title: "DERBY WEEK PRESSER",
    emoji: "🎤",
    manual: true,
    when: ({ p }) => p.career?.track === "athlete",
    text: "Derby week. The press wants a quote about the {rival}. A reporter is holding a microphone toward me like it's bait on a hook.",
    choices: [
      {
        label: "Classy",
        emoji: "🎩",
        outcomes: [
          {
            text: "I called the {rival} 'a proud club with wonderful fans.' The reporters visibly wilted. My mom texted me a gold star emoji.",
            tone: "good",
            effects: [{ hidden: "karma", d: [1, 2] }, { fn: ({ s }) => markPress(s, "classy") }],
          },
        ],
      },
      {
        label: "Trash talk",
        emoji: "🗣️",
        outcomes: [
          {
            text: (ctx) => `${TRASH[hash(`${ctx.vars.rival}|${ctx.s.year}`) % TRASH.length]} The clip went everywhere. Stakes: maximum.`,
            tone: "neutral",
            effects: [
              { fame: [1, 3] },
              { stress: 3 },
              {
                fn: ({ s, vars }) => {
                  markPress(s, "trash");
                  const p = s.player;
                  p.flags.derbyGrudge = String(vars.rival);
                  p.flags.derbyGrudgeWon = 0;
                  count(s, "trashTalks");
                  if (!s.scheduled.some((x) => x.eventId === ECHO_EVENT)) s.scheduled.push({ eventId: ECHO_EVENT, atAge: p.age + int(s, 2, 4), vars: { rival: String(vars.rival), grudgeYear: s.year } });
                },
              },
            ],
          },
        ],
      },
      {
        label: "No comment",
        emoji: "🤐",
        outcomes: [{ text: "I said 'no comment' so many times it became a chant. Somehow it's the most-shared clip of the week.", tone: "neutral", effects: [{ stress: -2 }, { fame: [0, 1] }, { fn: ({ s }) => markPress(s, "quiet") }] }],
      },
    ],
  },
  {
    id: SOUR_EVENT,
    tag: "Sports",
    title: "THE FANS HAVE TURNED",
    emoji: "🗑️",
    manual: true,
    when: ({ s, vars }) => isAthleteAt(s, vars.team),
    text: "{run} derby defeats in a row to the {rival}. Our own fans booed my warm-up. My agent says a transfer request would 'reset the narrative.'",
    choices: [
      {
        label: "Hand in a transfer request",
        emoji: "📝",
        outcomes: [
          {
            text: "I handed in a transfer request. The {team} accepted it before I'd finished the sentence.",
            tone: "bad",
            effects: [
              { stat: "happiness", d: [-3, 2] },
              {
                fn: ({ s, vars }) => {
                  const c = s.player.career;
                  if (!c || !isAthleteAt(s, vars.team)) return;
                  const lg = leagueById(c.meta.league);
                  if (!lg) return;
                  const pool = lg.teams.filter((t) => t !== c.company && t !== String(vars.rival));
                  if (!pool.length) return;
                  const to = pool[int(s, 0, pool.length - 1)];
                  c.company = to;
                  c.meta.contractYears = int(s, 2, 4);
                  count(s, "transfers");
                  count(s, "derbyTransferRequests");
                  log(s, `✍️ I signed with the ${to}. Fresh start, fresh rivals, same old nightmares about the ${vars.rival}.`, "neutral");
                },
              },
            ],
          },
        ],
      },
      {
        label: "Stay and win them back",
        emoji: "💪",
        outcomes: [
          {
            text: "I told the fans I'm not going anywhere. A few clapped. One threw a pie, but a nice-looking one.",
            tone: "good",
            effects: [
              { stat: "happiness", d: [-5, -2] },
              { hidden: "karma", d: 2 },
              { fn: ({ s, vars }) => void (isAthleteAt(s, vars.team) && s.player.career && (s.player.career.meta.fanLove = clamp(Number(s.player.career.meta.fanLove ?? 50) + 10))) },
            ],
          },
        ],
      },
    ],
  },
  {
    id: ECHO_EVENT,
    tag: "Sports",
    title: "THEY REMEMBER",
    emoji: "🐘",
    manual: true,
    text: (ctx) =>
      Number(ctx.p.flags.derbyGrudgeWon) === 1
        ? "The {rival} fans still haven't forgotten my trash talk from {grudgeYear}, or that I backed it up. Their new mascot is a cartoon of me crying. It looks nothing like me. It looks exactly like me."
        : "The {rival} fans still haven't forgotten my trash talk from {grudgeYear}, or that we lost anyway. Someone set my quote to music. It's catchy. That's the worst part.",
    choices: [
      { label: "Laugh it off", emoji: "😂", outcomes: [{ text: "I shared the clip myself and wrote 'fair.' The internet decided I'm a good sport. The {rival} fans are furious about that too.", tone: "good", effects: [{ stat: "happiness", d: [2, 5] }, { fame: [1, 2] }, { unflag: "derbyGrudge" }] }] },
      { label: "Apologize publicly", emoji: "🙏", outcomes: [{ text: "I apologized to the {rival}. Their mascot accepted with a hug that felt like a threat.", tone: "neutral", effects: [{ hidden: "karma", d: [2, 4] }, { fame: [-1, 0] }, { unflag: "derbyGrudge" }] }] },
      { label: "Double down", emoji: "🔥", outcomes: [{ text: "I said it all again, louder, with a thumbs-down. The {rival} printed it on a T-shirt and sold out. I want a cut.", tone: "neutral", effects: [{ fame: [2, 4] }, { stress: 3 }] }] },
    ],
  },
]);

// ---------------------------------------------------------------------------
// Fans
// ---------------------------------------------------------------------------
registerActions([
  {
    id: "fan-derby",
    label: "Go to a derby",
    emoji: "⚔️",
    group: "sportsfan",
    description: "Two clubs who hate each other, one stadium",
    minAge: 6,
    perYear: 1,
    disabled: ({ p }) => (p.prison ? "Not from a cell" : p.age >= 18 && p.money < 150 ? "Need $150" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const league = pick(s, LEAGUES);
      const a = pick(s, league.teams);
      const b = rivalOf(a, league) ?? a;
      const cost = p.age >= 18 ? int(s, 150, 450) : 0;
      const word = derbyWord(league.sport);
      result(ctx, {
        title: league.sport === "soccer" ? "Derby day" : "Rivalry night",
        emoji: "⚔️",
        tone: "good",
        text:
          pick(s, [
            `The ${a} vs ${b} ${word} in the ${league.name}. Two sets of fans, one stadium, zero chill. I learned four new songs and can repeat none of them to my grandma.`,
            `I went to the ${a}–${b} ${word}. A stranger in ${a} colors hugged me when they scored. A stranger in ${b} colors glared at me for the rest of the night.`,
            `${a} vs ${b}: the ${word} everyone circles on the calendar. Final whistle, both ends singing, and a seagull stole a hot dog right out of my hand. Best day of the year.`,
          ]) + (cost ? ` Damage: $${cost}.` : ""),
        effects: [{ money: -cost }, { stat: "happiness", d: [5, 11] }, { stress: -5 }, { fn: ({ s: st }) => void count(st, "derbiesWatched") }],
      });
    },
  },
]);

registerAchievements([
  { id: "derby-legend", name: "Derby Legend", emoji: "🏛️", description: `Win ${LEGEND_WINS} derby days at one club.`, check: (s) => Number(s.player.flags.derbyLegendBest) >= LEGEND_WINS },
  { id: "derby-bragging", name: "Bragging Rights", emoji: "😎", description: "Win the derby and the title in the same season.", check: (s) => Number(s.player.flags.braggingRights) >= 1 },
  { id: "derby-dread", name: "Derby Day Dread", emoji: "🌧️", description: `Lose ${DREAD_RUN} derby days in a row.`, check: (s) => Number(s.player.flags.derbyDreadBest) >= DREAD_RUN },
]);
