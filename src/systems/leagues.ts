// Sports leagues: 5 soccer countries × 3 divisions (promotion & relegation), a gridiron league,
// and a pro basketball league + its development league. All league & team names are original
// (real cities, invented clubs). Standings are simulated from a deterministic hash, so any
// league's table for any year can be rendered without storing it.
import { clamp } from "@/engine/core";

export type LeagueSport = "soccer" | "football" | "basketball";

export interface League {
  id: string;
  name: string;
  short: string;
  sport: LeagueSport;
  country: string; // world.ts country id
  flag: string;
  tier: number; // 1 = top
  teams: string[];
  /** salary multiplier vs. the top tier */
  pay: number;
  /** promotion/relegation spots (soccer) */
  up?: string;
  down?: string;
  swap?: number;
  /** playoff teams (US-style leagues) */
  playoffs?: number;
  /** games per season, for the W-L line */
  games: number;
}

// ---------- deterministic helpers ----------
export function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
const h01 = (str: string) => hash(str) / 4294967296;

// ---------- soccer clubs ----------
interface SoccerCountry {
  id: string;
  flag: string;
  names: [string, string, string];
  shorts: [string, string, string];
  cities: string[];
  nicks: string[];
}

const SOCCER: SoccerCountry[] = [
  {
    id: "es",
    flag: "🇪🇸",
    names: ["Primera Liga", "Segunda Liga", "Tercera Liga"],
    shorts: ["PL1", "PL2", "PL3"],
    cities: ["Madrid", "Barcelona", "Sevilla", "Valencia", "Bilbao", "Málaga", "Zaragoza", "Vigo", "San Sebastián", "Granada", "Pamplona", "Palma", "Alicante", "Valladolid", "Oviedo", "Gijón", "Cádiz", "Almería", "Murcia", "Córdoba", "Santander", "Tenerife", "Las Palmas", "Huelva", "Elche", "Castellón", "Burgos", "León", "Salamanca", "Albacete", "Lugo", "Badajoz"],
    nicks: ["Toros", "Halcones", "Corsarios", "Lobos", "Águilas", "Linces", "Tiburones", "Leones", "Centauros", "Cóndores", "Piratas", "Galeones", "Jabalíes", "Panteras", "Gavilanes", "Toreros", "Faroleros", "Molineros", "Pescadores", "Mineros"],
  },
  {
    id: "uk",
    flag: "🏴",
    names: ["Crown League", "Crown League Two", "Crown League Three"],
    shorts: ["CL1", "CL2", "CL3"],
    cities: ["London", "Manchester", "Liverpool", "Birmingham", "Leeds", "Newcastle", "Sheffield", "Bristol", "Nottingham", "Southampton", "Brighton", "Leicester", "Norwich", "Portsmouth", "Plymouth", "Ipswich", "Derby", "Coventry", "Sunderland", "Stoke", "Reading", "Luton", "Swindon", "Hull", "Bradford", "Exeter", "Oxford", "Cambridge", "Blackpool", "Bolton", "Wigan", "Carlisle"],
    nicks: ["Lancers", "Kestrels", "Ironsides", "Herons", "Foxhounds", "Mariners", "Nightjars", "Harriers", "Dragoons", "Stags", "Bulldogs", "Ravens", "Grenadiers", "Pilgrims", "Corsairs", "Mavericks", "Saxons", "Clippers", "Smiths", "Thunderers"],
  },
  {
    id: "de",
    flag: "🇩🇪",
    names: ["Erste Liga", "Zweite Liga", "Dritte Liga"],
    shorts: ["EL1", "EL2", "EL3"],
    cities: ["Berlin", "Munich", "Hamburg", "Cologne", "Frankfurt", "Stuttgart", "Dortmund", "Düsseldorf", "Leipzig", "Bremen", "Hanover", "Nuremberg", "Freiburg", "Mainz", "Augsburg", "Bochum", "Kiel", "Rostock", "Dresden", "Karlsruhe", "Bielefeld", "Münster", "Kassel", "Magdeburg", "Paderborn", "Aachen", "Regensburg", "Ulm", "Essen", "Duisburg", "Jena", "Lübeck"],
    nicks: ["Falken", "Bären", "Greifen", "Hechte", "Luchse", "Raben", "Stiere", "Füchse", "Eber", "Kraniche", "Panther", "Drachen", "Ritter", "Knappen", "Seeadler", "Schwäne", "Hirsche", "Zebras", "Wikinger", "Kometen"],
  },
  {
    id: "it",
    flag: "🇮🇹",
    names: ["Serie Uno", "Serie Due", "Serie Tre"],
    shorts: ["SU1", "SU2", "SU3"],
    cities: ["Rome", "Milan", "Naples", "Turin", "Florence", "Genoa", "Bologna", "Palermo", "Bari", "Verona", "Venice", "Bergamo", "Parma", "Cagliari", "Lecce", "Udine", "Empoli", "Salerno", "Brescia", "Modena", "Perugia", "Pisa", "Catania", "Como", "Cremona", "Ferrara", "Pescara", "Reggio", "Siena", "Trieste", "Livorno", "Ancona"],
    nicks: ["Lupi", "Aquile", "Grifoni", "Leoni", "Falchi", "Tori", "Delfini", "Squali", "Orsi", "Corvi", "Cavalieri", "Gladiatori", "Draghi", "Pantere", "Velieri", "Fulmini", "Centauri", "Cinghiali", "Gabbiani", "Comete"],
  },
  {
    id: "fr",
    flag: "🇫🇷",
    names: ["Ligue Première", "Ligue Seconde", "Ligue Troisième"],
    shorts: ["LP1", "LP2", "LP3"],
    cities: ["Paris", "Marseille", "Lyon", "Toulouse", "Nice", "Nantes", "Strasbourg", "Montpellier", "Bordeaux", "Lille", "Rennes", "Reims", "Le Havre", "Toulon", "Grenoble", "Dijon", "Angers", "Brest", "Metz", "Nancy", "Caen", "Lorient", "Amiens", "Nîmes", "Ajaccio", "Clermont", "Rouen", "Tours", "Orléans", "Pau", "Annecy", "Bastia"],
    nicks: ["Faucons", "Loups", "Aigles", "Corsaires", "Dauphins", "Sangliers", "Lions", "Hiboux", "Mouettes", "Chevaliers", "Phénix", "Cerfs", "Requins", "Tigres", "Bisons", "Albatros", "Lynx", "Mistrals", "Voltigeurs", "Comètes"],
  },
];

const PER_DIVISION = 16;

function soccerTeams(c: SoccerCountry): string[][] {
  const out: string[] = [];
  const used = new Set<string>();
  for (let i = 0; out.length < PER_DIVISION * 3; i++) {
    const city = c.cities[i % c.cities.length];
    let nick = c.nicks[(hash(c.id + city + Math.floor(i / c.cities.length)) % c.nicks.length)];
    let name = `${city} ${nick}`;
    let k = 1;
    while (used.has(name)) {
      nick = c.nicks[(hash(c.id + city) + k++) % c.nicks.length];
      name = `${city} ${nick}`;
    }
    used.add(name);
    out.push(name);
  }
  return [out.slice(0, 16), out.slice(16, 32), out.slice(32, 48)];
}

// ---------- gridiron ----------
const GRIDIRON = [
  "New England Harborhawks", "New York Skyliners", "Philadelphia Liberty Bells", "Washington Monuments", "Baltimore Crabcatchers", "Pittsburgh Ironmen",
  "Cleveland Thunder", "Detroit Gearheads", "Chicago Gale", "Green Bay Frostbite", "Minneapolis Snowshoes", "Milwaukee Brewhounds",
  "Indianapolis Pitstops", "Cincinnati Paddlewheels", "Buffalo Snowplows", "Miami Riptide", "Tampa Bay Manatees", "Orlando Moonshots",
  "Atlanta Firebirds", "Charlotte Hornets Nest", "Nashville Guitars", "New Orleans Krewe", "Houston Wildcatters", "Dallas Longhorns Ranch",
  "San Antonio Missions", "Kansas City Smokestacks", "Denver Avalanche Peaks", "Phoenix Scorchers", "Las Vegas Jackpots", "Los Angeles Starlights",
  "San Francisco Fog", "Seattle Rainmakers",
].map((n) => n.replace(/Hornets Nest/, "Stingers").replace(/Longhorns Ranch/, "Wranglers").replace(/Avalanche Peaks/, "Summits"));

/** The gridiron dynasty: always a top team, and the usual landing spot for draftees. */
export const DYNASTY_TEAM = "New England Harborhawks";
/** Chance a gridiron draftee lands on the dynasty team. */
export const DYNASTY_DRAFT_ODDS = 0.8;
/** Old saves used the previous name. */
export const LEGACY_TEAM_NAMES: Record<string, string> = { "Boston Harborhawks": DYNASTY_TEAM };

// ---------- basketball ----------
const HOOPS_TOP = [
  "Boston Brownstones", "New York Subways", "Brooklyn Bridges", "Philadelphia Founders", "Toronto Moose", "Chicago Windchasers",
  "Detroit Motors", "Cleveland Rockers", "Milwaukee Lakeshore", "Indiana Hoosier Hawks", "Atlanta Peaches", "Miami Flamingos",
  "Orlando Gators", "Charlotte Queens", "Washington Statesmen", "Memphis Blues", "New Orleans Jazzmen", "Houston Orbiters",
  "Dallas Mustangs", "San Antonio Alamos", "Denver Altitude", "Utah Canyons", "Phoenix Sunbirds", "Portland Pines",
  "Sacramento Goldrush", "Golden State Sequoias", "Los Angeles Palms", "Los Angeles Hollywood Stars", "Minnesota Loons", "Oklahoma City Storm",
];
const HOOPS_DEV = [
  "Albany Capitals", "Hartford Charter", "Providence Friars Hall", "Newark Ironbound", "Richmond Rapids", "Raleigh Oaks",
  "Jacksonville Surf", "Birmingham Steel", "Louisville Bluegrass", "Columbus Arch", "Grand Rapids Rivermen", "Des Moines Cornhawks",
  "Omaha Plainsmen", "Tulsa Drillers Club", "Wichita Prairie", "Albuquerque Balloons", "El Paso Sundogs", "Boise Spuds",
  "Spokane Falls", "Reno Aces High", "Fresno Raisins", "Anchorage Glaciers", "Honolulu Waves", "Little Rock Travelers",
].map((n) => n.replace(/Friars Hall/, "Lanterns").replace(/Drillers Club/, "Roughnecks").replace(/Aces High/, "High Rollers"));

// ---------- build all leagues ----------
const PAY_SOCCER = [1, 0.32, 0.1];

export const LEAGUES: League[] = [
  ...SOCCER.flatMap((c) => {
    const tiers = soccerTeams(c);
    return tiers.map(
      (teams, i): League => ({
        id: `${c.id}-${i + 1}`,
        name: c.names[i],
        short: c.shorts[i],
        sport: "soccer",
        country: c.id,
        flag: c.flag,
        tier: i + 1,
        teams,
        pay: PAY_SOCCER[i],
        up: i > 0 ? `${c.id}-${i}` : undefined,
        down: i < 2 ? `${c.id}-${i + 2}` : undefined,
        swap: 3,
        games: 30,
      }),
    );
  }),
  { id: "ngl", name: "National Gridiron League", short: "NGL", sport: "football", country: "us", flag: "🇺🇸", tier: 1, teams: GRIDIRON, pay: 1, playoffs: 12, games: 17 },
  { id: "pha", name: "Premier Hoops Association", short: "PHA", sport: "basketball", country: "us", flag: "🇺🇸", tier: 1, teams: HOOPS_TOP, pay: 1, playoffs: 16, games: 82, down: "hdl" },
  { id: "hdl", name: "Hoops Development League", short: "HDL", sport: "basketball", country: "us", flag: "🇺🇸", tier: 2, teams: HOOPS_DEV, pay: 0.06, playoffs: 8, games: 50, up: "pha" },
];

export const leagueById = (id: unknown) => LEAGUES.find((l) => l.id === id);
export const leaguesFor = (sport: LeagueSport) => LEAGUES.filter((l) => l.sport === sport);
export const SOCCER_COUNTRIES = SOCCER.map((c) => c.id);

/** Which pro sports (fame.ts PRO_SPORTS ids) use real league tables. */
export function leagueSportOf(proSportId: unknown): LeagueSport | null {
  if (proSportId === "soccer") return "soccer";
  if (proSportId === "football") return "football";
  if (proSportId === "basketball") return "basketball";
  return null;
}

// ---------- strength & standings ----------

/** A club's baseline strength 0-100 (stable), by tier with a little club-specific spread. */
export function teamStrength(team: string, league: League, year: number): number {
  // the dynasty never has a down year: elite every season, only small ups & downs
  if (team === DYNASTY_TEAM && league.sport === "football") return clamp(92 + (h01(`${team}:${year}`) - 0.5) * 6, 5, 99);
  const base = league.sport === "soccer" ? [74, 58, 44][league.tier - 1] : league.tier === 1 ? 66 : 46;
  const club = (h01(team) - 0.5) * 24; // each club has its own level
  const form = (h01(`${team}:${year}`) - 0.5) * 14; // yearly ups & downs
  return clamp(base + club + form, 5, 99);
}

export interface Standing {
  team: string;
  /** points (soccer) or wins (US leagues) */
  pts: number;
  w: number;
  d: number;
  l: number;
  mine?: boolean;
}

/**
 * Simulate a season table. `mine` (optional) swaps the player's club into the league with a
 * strength boosted by the player's rating, and `extra` adds pure randomness for that run.
 */
export function simulateTable(league: League, year: number, mine?: { team: string; strength: number; noise: number }): Standing[] {
  let teams = [...league.teams];
  if (mine && !teams.includes(mine.team)) {
    // the player's club replaces the weakest club this season (it got promoted/relegated in)
    const weakest = [...teams].sort((a, b) => teamStrength(a, league, year) - teamStrength(b, league, year))[0];
    teams = teams.map((t) => (t === weakest ? mine.team : t));
  }
  const g = league.games;
  const raw = teams.map((team) => {
    const isMine = mine?.team === team;
    const str = isMine ? mine!.strength : teamStrength(team, league, year);
    const luck = (h01(`${team}|${year}|${league.id}`) - 0.5) * 14 + (isMine ? mine!.noise : 0);
    return { team, isMine, v: str + luck };
  });
  // quality is relative to this league's average, so every division has a real title race and a real relegation fight
  const mean = raw.reduce((a, r) => a + r.v, 0) / raw.length;
  const rows: Standing[] = raw.map(({ team, isMine, v }) => {
    const q = clamp((v - mean) / 20, -1, 1);
    if (league.sport === "soccer") {
      const w = Math.round(clamp(g * (0.37 + q * 0.3), 1, g - 1));
      const d = Math.round(clamp(g * 0.26 * (1 - Math.abs(q) * 0.5), 0, g - w));
      const l = g - w - d;
      return { team, w, d, l, pts: w * 3 + d, mine: isMine };
    }
    const w = Math.round(clamp(g * (0.5 + q * 0.4), 1, g - 1));
    return { team, w, d: 0, l: g - w, pts: w, mine: isMine };
  });
  return rows.sort((a, b) => b.pts - a.pts || b.w - a.w || a.team.localeCompare(b.team));
}

/** Playoff bracket for US leagues: returns the champion and how far `team` got. */
export function simulatePlayoffs(table: Standing[], seeds: number, year: number, strengthOf: (t: string) => number): { champion: string; reached: Record<string, string> } {
  let alive = table.slice(0, seeds).map((r) => r.team);
  const reached: Record<string, string> = {};
  const roundNames = (n: number) => (n === 2 ? "the Finals" : n === 4 ? "the Semifinals" : n === 8 ? "the Quarterfinals" : "Round 1");
  let round = 0;
  while (alive.length > 1) {
    const name = roundNames(alive.length);
    for (const t of alive) reached[t] = name;
    const next: string[] = [];
    for (let i = 0; i < alive.length / 2; i++) {
      const a = alive[i];
      const b = alive[alive.length - 1 - i];
      const pa = 1 / (1 + Math.exp(-(strengthOf(a) - strengthOf(b)) / 8));
      next.push(h01(`${a}v${b}${year}${round}`) < pa ? a : b);
    }
    alive = next;
    round++;
  }
  reached[alive[0]] = "champion";
  return { champion: alive[0], reached };
}

/** Starting league for a newly drafted player. */
export function draftLeague(sport: LeagueSport, rating: number, country: string, roll: number): League {
  if (sport === "football") return leagueById("ngl")!;
  if (sport === "basketball") return leagueById(rating >= 68 ? "pha" : "hdl")!;
  const c = SOCCER_COUNTRIES.includes(country) ? country : SOCCER_COUNTRIES[Math.floor(roll * SOCCER_COUNTRIES.length)];
  const tier = rating >= 74 ? 1 : rating >= 58 ? 2 : 3;
  return leagueById(`${c}-${tier}`)!;
}

/** Pick a club in a league (deterministic from roll). */
export function pickTeam(league: League, roll: number, avoid?: string): string {
  const pool = league.teams.filter((t) => t !== avoid);
  return pool[Math.floor(roll * pool.length) % pool.length];
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** Compact table storage for career.meta (must be a string). */
export function packTable(rows: Standing[]): string {
  return JSON.stringify(rows.map((r) => [r.team, r.pts, r.w, r.d, r.l, r.mine ? 1 : 0]));
}
export function unpackTable(raw: unknown): Standing[] {
  if (typeof raw !== "string") return [];
  try {
    return (JSON.parse(raw) as [string, number, number, number, number, number][]).map(([team, pts, w, d, l, m]) => ({ team, pts, w, d, l, mine: m === 1 }));
  } catch {
    return [];
  }
}
