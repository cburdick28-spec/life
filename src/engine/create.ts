// New life creation: player, family, starting log.
import { createPerson, fullName, log, makeName } from "./core";
import { chance, int, newSeed, pick } from "./rng";
import type { GameState, Gender, HiddenKey, Legacy, Settings, Sexuality, StatKey } from "./types";
import { COUNTRIES, NAMES, countryById, surnameFor } from "./world";

export type Wealth = "poor" | "average" | "rich" | "loaded";

export interface NewLifeOptions {
  first?: string;
  last?: string;
  gender?: Gender;
  country?: string;
  city?: string;
  seed?: number;
  royal?: boolean;
  wealth?: Wealth;
  stats?: Partial<Record<StatKey, number>>;
  hidden?: Partial<Record<HiddenKey, number>>;
  sexuality?: Sexuality;
  talent?: string;
  startYear?: number;
  legacy?: Legacy;
  settings?: Settings;
}

export const DEFAULT_SETTINGS: Settings = { autoResolve: false, darkMode: true, sound: false, matureEvents: true };

export const TALENTS = ["Athletic", "Musical", "Artistic", "Genius", "Charismatic", "Beautiful", "Comedic", "Entrepreneurial"];

export function emptyState(seed: number): GameState {
  return {
    version: 1,
    seed,
    rng: seed,
    year: 2026,
    player: undefined as never,
    people: {},
    assets: [],
    holdings: [],
    market: [],
    log: [],
    queue: [],
    notices: [],
    scheduled: [],
    eventHistory: {},
    yearCounters: {},
    legacy: { familyName: "", generation: 1, ancestors: [], familyFortune: 0 },
    achievements: [],
    dead: null,
    idCounter: 0,
    godMode: false,
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function createLife(opts: NewLifeOptions = {}): GameState {
  const seed = opts.seed ?? newSeed();
  const s = emptyState(seed);
  if (opts.settings) s.settings = { ...opts.settings };
  s.year = opts.startYear ?? 2026;

  let country = opts.country ? countryById(opts.country) : pick(s, COUNTRIES);
  if (opts.royal && !country.monarchy) country = pick(s, COUNTRIES.filter((c) => c.monarchy));
  const city = opts.city ?? pick(s, country.cities);
  const gender: Gender = opts.gender ?? (chance(s, 0.5) ? "male" : "female");
  const pool = NAMES[country.names];
  const familyName = opts.last ?? opts.legacy?.familyName ?? pick(s, pool.last);
  const first = opts.first ?? pick(s, gender === "male" ? pool.male : pool.female);

  const wealth: Wealth = opts.royal ? "loaded" : (opts.wealth ?? pick(s, ["poor", "average", "average", "average", "rich"] as Wealth[]));
  const parentMoney = { poor: [500, 8000], average: [10_000, 90_000], rich: [250_000, 2_000_000], loaded: [20_000_000, 400_000_000] }[wealth];

  const rollStat = (lo: number, hi: number) => int(s, lo, hi);
  s.player = {
    id: "player",
    first,
    last: surnameFor(country.names, familyName, gender),
    gender,
    sexuality: opts.sexuality ?? (chance(s, 0.88) ? "straight" : chance(s, 0.5) ? "gay" : "bi"),
    age: 0,
    birthYear: s.year,
    alive: true,
    country: country.id,
    city,
    avatar: { skin: int(s, 0, 4), hair: int(s, 0, 5) },
    stats: {
      happiness: opts.stats?.happiness ?? rollStat(70, 100),
      health: opts.stats?.health ?? rollStat(75, 100),
      smarts: opts.stats?.smarts ?? rollStat(5, 100),
      looks: opts.stats?.looks ?? rollStat(5, 100),
    },
    hidden: {
      karma: opts.hidden?.karma ?? rollStat(40, 80),
      athleticism: opts.hidden?.athleticism ?? rollStat(0, 100),
      discipline: opts.hidden?.discipline ?? rollStat(10, 90),
      fertility: opts.hidden?.fertility ?? rollStat(20, 100),
      willpower: opts.hidden?.willpower ?? rollStat(10, 90),
      craziness: opts.hidden?.craziness ?? rollStat(0, 60),
      charisma: opts.hidden?.charisma ?? rollStat(5, 95),
    },
    stress: 0,
    money: 0,
    education: {
      stage: "none",
      grades: 50,
      popularity: 50,
      yearsInStage: 0,
      stageLength: 0,
      highSchoolGrad: false,
      dropout: false,
      degrees: [],
      studentLoans: 0,
      clubs: [],
    },
    career: null,
    retired: false,
    pension: 0,
    prison: null,
    criminalRecord: [],
    wanted: 0,
    fame: { fame: 0, followers: 0, verified: false },
    diseases: [],
    royalty: null,
    driversLicense: false,
    flags: {},
    talent: opts.talent ?? (chance(s, 0.25) ? pick(s, TALENTS) : undefined),
  };

  if (!opts.legacy) {
    const { settings: _settings, ...rest } = opts;
    void _settings;
    s.origin = { seed, opts: JSON.parse(JSON.stringify(rest)) as Record<string, unknown> };
  }
  s.legacy = opts.legacy
    ? { ...opts.legacy, ancestors: [...opts.legacy.ancestors] }
    : { familyName, generation: 1, ancestors: [], familyFortune: 0 };

  if (opts.royal) {
    s.player.royalty = {
      title: gender === "male" ? "Prince" : "Princess",
      country: country.id,
      respect: 70,
      onThrone: false,
      heirRank: int(s, 1, 4),
    };
  }

  // Family (only for brand new lineages; continuing lives keep their real relatives)
  if (!opts.legacy) generateFamily(s, familyName, country.id, parentMoney as [number, number], !!opts.royal);

  const pronoun = gender === "male" ? "boy" : "girl";
  log(s, `I was born a ${pronoun} in ${city}, ${country.name} ${country.flag}.`, "major");
  if (s.player.royalty) log(s, `I was born into the royal family. My title is ${s.player.royalty.title}.`, "major");
  const mom = Object.values(s.people).find((p) => p.role === "mother");
  const dad = Object.values(s.people).find((p) => p.role === "father");
  if (mom) log(s, `My mother is ${fullName(mom)}, ${mom.jobTitle ? `a ${mom.age}-year-old ${mom.jobTitle.toLowerCase()}` : `${mom.age} years old`}.`);
  if (dad) log(s, `My father is ${fullName(dad)}, ${dad.jobTitle ? `a ${dad.age}-year-old ${dad.jobTitle.toLowerCase()}` : `${dad.age} years old`}.`);
  const sibs = Object.values(s.people).filter((p) => p.role === "brother" || p.role === "sister");
  if (sibs.length) log(s, `I have ${sibs.length} ${sibs.length === 1 ? "sibling" : "siblings"}: ${sibs.map((x) => x.first).join(", ")}.`);
  if (s.player.talent) log(s, `Something tells me I have a gift: ${s.player.talent.toLowerCase()}.`, "good");
  return s;
}

const PARENT_JOBS = ["Accountant", "Nurse", "Teacher", "Electrician", "Chef", "Software Engineer", "Mechanic", "Cashier", "Lawyer", "Police Officer", "Plumber", "Architect", "Barista", "Pharmacist", "Bus Driver", "Real Estate Agent", "Graphic Designer", "Dentist", "Construction Worker", "Journalist"];

function generateFamily(s: GameState, familyName: string, countryId: string, money: [number, number], royal: boolean) {
  const country = countryById(countryId);
  const momAge = int(s, 19, 42);
  const dadAge = Math.max(18, momAge + int(s, -4, 8));
  const together = chance(s, 0.8);
  const momName = makeName(s, "female", countryId);
  const mom = createPerson(s, {
    role: "mother",
    gender: "female",
    first: momName.first,
    last: chance(s, 0.6) ? surnameFor(country.names, familyName, "female") : momName.last,
    age: momAge,
    relationship: int(s, 55, 100),
    money: int(s, money[0], money[1]),
    jobTitle: royal ? (s.player.royalty ? "Queen" : undefined) : chance(s, 0.8) ? pick(s, PARENT_JOBS) : undefined,
  });
  createPerson(s, {
    role: "father",
    gender: "male",
    first: makeName(s, "male", countryId).first,
    last: surnameFor(country.names, familyName, "male"),
    age: dadAge,
    relationship: int(s, 45, 100),
    money: int(s, money[0], money[1]),
    jobTitle: royal ? "King" : chance(s, 0.85) ? pick(s, PARENT_JOBS) : undefined,
    meta: together ? {} : { separated: true },
  });
  if (royal) {
    // the reigning monarch is one of the parents
    mom.jobTitle = "Queen";
  }
  // older siblings
  const sibCount = pick(s, [0, 0, 1, 1, 1, 2, 2, 3]);
  for (let i = 0; i < sibCount; i++) {
    const g: Gender = chance(s, 0.5) ? "male" : "female";
    createPerson(s, {
      role: g === "male" ? "brother" : "sister",
      gender: g,
      last: surnameFor(country.names, familyName, g),
      age: int(s, 1, Math.max(1, Math.min(15, momAge - 18))),
      relationship: int(s, 40, 90),
      first: makeName(s, g, countryId).first,
    });
  }
  // grandparents
  for (const [role, g] of [["grandmother", "female"], ["grandfather", "male"]] as const) {
    if (chance(s, 0.75)) {
      createPerson(s, {
        role,
        gender: g,
        last: surnameFor(country.names, familyName, g),
        age: Math.min(95, dadAge + int(s, 20, 35)),
        relationship: int(s, 50, 100),
        money: int(s, money[0], money[1] * 2),
        first: makeName(s, g, countryId).first,
      });
    }
  }
}
