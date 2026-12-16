// Activities: Mind & Body, Doctor, Looks, Nightlife, Casino, Lottery, Travel, Licenses.
// Every action is registered here; the UI category components in components/activities/* render them.
// All names and text are original to Lifespan.
//
// Money policy: activities never put me into debt. If I can't cover the cost, the row is disabled ("Need $X").
// Kids: under 18 my parents cover the small stuff (gym, classes, haircuts, doctor visits).
import { endCareer } from "@/systems/career";
import { addMoney, bump, clamp, count, counter, createPerson, currentYearLog, fmtMoney, friends, hooks, log, used } from "@/engine/core";
import { notify, result } from "@/engine/effects";
import { registerActions, registerYearly } from "@/engine/registry";
import { chance, int, pick, rand } from "@/engine/rng";
import type { ActionDef, Ctx, Effect, GameState, HiddenKey, LogEntry, Player, StatKey } from "@/engine/types";
import { COUNTRIES, countryById } from "@/engine/world";
import { BJ_MIN_BET, bjDeal, bjDealBlocked, bjDouble, bjHit, bjStand, canDouble, handActive } from "./blackjack";
import { ROULETTE_BETS, type RouletteKind, SLOT_BETS, rouletteBlocked, slotsBlocked, spinRoulette, spinSlots } from "./casino";
import { DRIVING_RETAKE_FEE, activeTest, gradeDrivingTest, parseAnswers, pickTestQuestions } from "./drivingTest";
import { diseaseDef, treat, type TreatMethod } from "./health";
import { DRAW_PRICE, POOL_BUYIN, SCRATCH_PRICE, buyDrawTickets, buyScratchers, joinPool, payAnnuity, rollJackpot } from "./lottery";

// =====================================================================
// helpers
// =====================================================================

/** Diminishing returns for repeat visits in the same year: 1st = full, then 60%, 35%, 20%. */
export function diminish(n: number): number {
  const table = [1, 0.6, 0.35, 0.2];
  return table[Math.min(table.length - 1, Math.max(0, Math.floor(n) - 1))];
}

/** Gains shrink as a stat approaches the cap. */
export function ceilingMult(v: number): number {
  if (v >= 90) return 0.35;
  if (v >= 75) return 0.65;
  return 1;
}

/** Scaled stat gain: base roll x diminishing x ceiling. Never negative, may round to 0. */
function gain(p: Player, key: StatKey, base: number, mult: number): number {
  return Math.max(0, Math.round(base * mult * ceilingMult(p.stats[key])));
}
function hgain(p: Player, key: HiddenKey, base: number, mult: number): number {
  return Math.max(0, Math.round(base * mult * ceilingMult(p.hidden[key])));
}

const pay = (cost: number): Effect[] => (cost > 0 ? [{ money: -cost }] : []);
const freeHealth = (s: GameState) => !!countryById(s.player.country).freeHealth;
const mature = (s: GameState) => !!s.settings.matureEvents;

/** Lower stress (0-100). Safe on old saves without the field. */
export function relax(p: Player, amount: number) {
  const cur = Number.isFinite(p.stress) ? p.stress : 0;
  p.stress = clamp(cur - Math.max(0, Math.round(amount)));
}
const destress = (lo: number, hi: number): Effect => ({ fn: ({ s, p }) => relax(p, int(s, lo, hi)) });

/** Log text, THEN die (so the journal reads in order). */
function resultThenDeath(ctx: Ctx, opts: Parameters<typeof result>[1], deathCause: string) {
  result(ctx, opts);
  if (ctx.p.alive) hooks.kill(ctx.s, deathCause);
}

/** If something already killed me mid-action, slot my text in before the death line. */
function resultAround(ctx: Ctx, opts: Parameters<typeof result>[1]) {
  if (ctx.p.alive) {
    result(ctx, opts);
    return;
  }
  const y = currentYearLog(ctx.s);
  const deathLine = y.entries.pop();
  result(ctx, opts);
  if (deathLine) y.entries.push(deathLine);
}

/** Nightlife and travel can introduce new friends (romance is the relationships builder's job). */
export function meetFriend(s: GameState): string | null {
  if (friends(s).length >= 30) return null;
  const p = s.player;
  const np = createPerson(s, {
    role: "friend",
    age: clamp(p.age + int(s, -6, 6), 18, 95),
    relationship: int(s, 45, 72),
  });
  return np.first;
}

// =====================================================================
// action builder with cost / risk metadata the UI can read
// =====================================================================

export interface ActMeta {
  cost: (s: GameState) => number;
  /** static risk hint, e.g. "≈1% fatal" */
  risk?: string;
  /** dynamic odds hint, e.g. "62% finish" */
  odds?: (s: GameState) => string;
}
const META: Record<string, ActMeta> = {};
export const costOf = (s: GameState, id: string) => META[id]?.cost(s) ?? 0;
export const riskOf = (id: string) => META[id]?.risk;
export function oddsOf(s: GameState, id: string): string | undefined {
  try {
    return META[id]?.odds?.(s);
  } catch {
    return undefined;
  }
}

interface ActSpec {
  id: string;
  label: string;
  emoji: string;
  group: string;
  description?: string;
  minAge?: number;
  maxAge?: number;
  perYear?: number;
  cost?: number | ((s: GameState) => number);
  risk?: string;
  odds?: (s: GameState) => string;
  when?: (ctx: Ctx) => boolean;
  disabled?: (ctx: Ctx) => string | false;
  run: (ctx: Ctx, cost: number) => void;
}

function reg(specs: ActSpec[]) {
  const defs: ActionDef[] = specs.map((sp) => {
    const cost = (s: GameState) => {
      const c = typeof sp.cost === "function" ? sp.cost(s) : (sp.cost ?? 0);
      return Number.isFinite(c) ? Math.max(0, Math.round(c)) : 0;
    };
    META[sp.id] = { cost, risk: sp.risk, odds: sp.odds };
    return {
      id: sp.id,
      label: sp.label,
      emoji: sp.emoji,
      group: sp.group,
      description: sp.description,
      minAge: sp.minAge,
      maxAge: sp.maxAge,
      perYear: sp.perYear,
      when: sp.when,
      disabled: (ctx: Ctx) => {
        if (ctx.p.prison) return "Not while locked up";
        const extra = sp.disabled?.(ctx);
        if (extra) return extra;
        const c = cost(ctx.s);
        if (c > 0 && ctx.p.money < c) return `Need ${fmtMoney(c)}`;
        return false;
      },
      run: (ctx: Ctx) => {
        // defensive: runAction already checked, but direct callers might not have
        if (ctx.p.prison || !ctx.p.alive) return;
        sp.run(ctx, cost(ctx.s));
      },
    };
  });
  registerActions(defs);
}

/** Minors: parents pay. Adults: full price. */
const adultPrice = (base: number) => (s: GameState) => (s.player.age < 18 ? 0 : base);

// =====================================================================
// MIND & BODY
// =====================================================================

export const BELTS = ["White", "Yellow", "Orange", "Green", "Blue", "Purple", "Brown", "Black"];
export const BELT_EMOJI = ["🤍", "💛", "🧡", "💚", "💙", "💜", "🤎", "🖤"];
export const beltIndex = (p: Player) => clamp(Math.floor(Number(p.flags.belt) || 0), 0, BELTS.length - 1);

export const DIETS = [
  "the all-beige diet",
  "intermittent snacking",
  "the cabbage cleanse",
  "a mostly-Mediterranean plan",
  "the raw-everything challenge",
  "protein in every meal (including dessert)",
  "no sugar on weekdays",
  "the soup-only month",
];

const EXTREME = [
  { name: "skydiving", emoji: "🪂", death: "a skydiving accident", good: "I jumped out of a perfectly good plane and screamed the entire way down. Ten out of ten." },
  { name: "bungee jumping", emoji: "🪢", death: "a bungee cord that wasn't measured right", good: "I bungee jumped off a bridge. My soul left my body and came back stronger." },
  { name: "cliff diving", emoji: "🌊", death: "a cliff dive gone wrong", good: "I cliff dived into a turquoise cove. The locals clapped. I'll take it." },
  { name: "white-water rafting", emoji: "🛶", death: "a rafting accident", good: "I survived class-five rapids and only lost one shoe." },
];

export const MOVIES = [
  "a heist movie where the twist was obvious but I gasped anyway",
  "a three-hour space epic that needed an intermission",
  "a horror movie that made me check under my bed",
  "a rom-com about two rival bakers",
  "an animated movie about a sad lamp. I wept",
  "an action sequel with more explosions than plot",
  "an indie film where nobody talked for twenty minutes",
  "a superhero movie with fourteen post-credit scenes",
];

export function marathonOdds(p: Player): number {
  const runs = Math.min(5, Number(p.flags.marathons) || 0);
  return clamp(0.2 + p.hidden.athleticism / 180 + p.stats.health / 260 + runs * 0.04, 0.08, 0.95);
}

export function dietOdds(p: Player): number {
  return clamp(0.25 + (p.hidden.willpower + p.hidden.discipline) / 260, 0.15, 0.9);
}

reg([
  {
    id: "mb-gym",
    label: "Hit the gym",
    emoji: "🏋️",
    group: "mindbody",
    description: "Health, athleticism, a little looks",
    minAge: 12,
    perYear: 4,
    cost: adultPrice(25),
    risk: "4% tweak something",
    run: (ctx, cost) => {
      const { s, p } = ctx;
      const n = bump(s, "mb:gym");
      const m = diminish(n);
      count(s, "gymVisits");
      if (chance(s, 0.04)) {
        result(ctx, {
          title: "Gym",
          emoji: "🤕",
          tone: "bad",
          text: pick(s, [
            "I tried to deadlift my ego and pulled something in my back.",
            "I dropped a dumbbell on my own foot. In front of everyone.",
            "I fell off the treadmill. It kept going without me.",
          ]),
          effects: [...pay(cost), { stat: "health", d: [-6, -2] }, { stat: "happiness", d: [-4, -1] }],
        });
        return;
      }
      result(ctx, {
        title: "Gym",
        emoji: "🏋️",
        tone: "good",
        text:
          n > 2
            ? "Another gym session. My body is used to it now, so the gains are slowing down."
            : pick(s, [
                "I lifted heavy things and put them back down. Science.",
                "I did a full leg day. Stairs are now my enemy.",
                "I crushed a workout and drank a smoothie the color of a swamp.",
                "I spent 40 minutes on the rowing machine going nowhere, but faster.",
              ]),
        effects: [
          ...pay(cost),
          { stat: "health", d: gain(p, "health", int(s, 2, 5), m) },
          { stat: "looks", d: gain(p, "looks", int(s, 0, 2), m) },
          { stat: "happiness", d: gain(p, "happiness", int(s, 1, 3), m) },
          { hidden: "athleticism", d: hgain(p, "athleticism", int(s, 1, 3), m) },
          destress(2, 5),
        ],
      });
    },
  },
  {
    id: "mb-walk",
    label: "Go for a walk",
    emoji: "🚶",
    group: "mindbody",
    description: "Free. Fresh air for body and mood",
    minAge: 8,
    perYear: 6,
    run: (ctx) => {
      const { s, p } = ctx;
      const n = bump(s, "mb:walk");
      const m = diminish(n);
      if (chance(s, 0.03)) {
        result(ctx, {
          title: "Walk",
          emoji: "🪿",
          tone: "bad",
          text: pick(s, ["A goose chased me for two blocks. I have never run faster.", "I stepped in something. I'm not going to describe it."]),
          effects: [{ stat: "happiness", d: [-3, -1] }],
        });
        return;
      }
      result(ctx, {
        title: "Walk",
        emoji: "🚶",
        tone: "good",
        text: pick(s, [
          `I took a long walk around ${p.city} and actually noticed the trees.`,
          "I went for a walk and petted three dogs. Elite day.",
          "I walked until my podcast ended, then walked home in silence like a philosopher.",
          "I went for a sunset walk and felt like the main character.",
        ]),
        effects: [
          { stat: "health", d: gain(p, "health", int(s, 1, 2), m) },
          { stat: "happiness", d: gain(p, "happiness", int(s, 1, 3), m) },
          { hidden: "athleticism", d: hgain(p, "athleticism", int(s, 0, 1), m) },
          destress(2, 6),
        ],
      });
    },
  },
  {
    id: "mb-movies",
    label: "Go to the movies",
    emoji: "🍿",
    group: "mindbody",
    description: "Cheap, cozy, popcorn",
    minAge: 6,
    perYear: 4,
    cost: adultPrice(15),
    run: (ctx, cost) => {
      const { s, p } = ctx;
      const n = bump(s, "mb:movies");
      const m = diminish(n);
      count(s, "moviesSeen");
      if (chance(s, 0.05)) {
        result(ctx, {
          title: "Movies",
          emoji: "📱",
          tone: "bad",
          text: "The person behind me narrated the entire movie on the phone. I learned nothing about the plot and too much about her cousin.",
          effects: [...pay(cost), { stat: "happiness", d: [-2, 1] }],
        });
        return;
      }
      result(ctx, {
        title: "Movies",
        emoji: "🍿",
        tone: "good",
        text: `I went to the movies and saw ${pick(s, MOVIES)}.`,
        effects: [...pay(cost), { stat: "happiness", d: gain(p, "happiness", int(s, 2, 6), m) }, destress(3, 7)],
      });
    },
  },
  {
    id: "mb-marathon",
    label: "Run a marathon",
    emoji: "🏃",
    group: "mindbody",
    description: "42 km of questionable decisions",
    minAge: 16,
    perYear: 1,
    cost: 90,
    odds: (s) => `${Math.round(marathonOdds(s.player) * 100)}% finish`,
    disabled: ({ p }) => (p.stats.health < 30 ? "Health 30%+ to enter" : false),
    run: (ctx, cost) => {
      const { s, p } = ctx;
      if (chance(s, marathonOdds(p))) {
        const runs = count(s, "marathons");
        const time = `${int(s, 3, 5)}:${String(int(s, 0, 59)).padStart(2, "0")}`;
        result(ctx, {
          title: "Marathon",
          emoji: "🏅",
          tone: "good",
          text:
            runs === 1
              ? `I finished my first marathon in ${time}. I cried at the finish line and I'm not ashamed.`
              : `I finished marathon number ${runs} in ${time}. My toenails have filed a complaint.`,
          effects: [...pay(cost), { stat: "happiness", d: [8, 15] }, { stat: "health", d: [2, 4] }, { hidden: "athleticism", d: [2, 4] }, { hidden: "discipline", d: [1, 3] }],
        });
      } else {
        result(ctx, {
          title: "Marathon",
          emoji: "🥵",
          tone: "bad",
          text: pick(s, [
            "I hit the wall at kilometer 30 and sat on a curb next to a guy in a banana costume.",
            "I started way too fast and was walking by the halfway mark.",
            "A cramp took me out at kilometer 25. A kid handed me an orange slice. I'll never forget it.",
          ]),
          effects: [...pay(cost), { stat: "happiness", d: [-5, -2] }, { stat: "health", d: [-3, 0] }, { hidden: "athleticism", d: [0, 1] }],
        });
      }
    },
  },
  {
    id: "mb-meditate",
    label: "Meditate",
    emoji: "🧘",
    group: "mindbody",
    description: "Free. The best way to build good karma",
    minAge: 12,
    perYear: 3,
    run: (ctx) => {
      const { s, p } = ctx;
      const n = bump(s, "mb:meditate");
      const m = diminish(n);
      count(s, "meditations");
      const bonus: HiddenKey = pick(s, ["karma", "discipline", "willpower", "fertility", "karma"] as HiddenKey[]);
      const feel: Record<string, string> = {
        karma: "I feel weirdly at peace with everyone, even my enemies.",
        discipline: "I feel focused, like I could finally finish my to-do list.",
        willpower: "I feel like I could walk past a bakery without going in.",
        fertility: "I feel... vital? Hard to explain. Very earthy.",
      };
      result(ctx, {
        title: "Meditation",
        emoji: "🧘",
        tone: "good",
        text:
          n > 2
            ? `I meditated again. My mind wandered to snacks twice. ${feel[bonus]}`
            : `${pick(s, ["I sat in silence for 20 minutes and only thought about lunch once.", "I followed a guided meditation narrated by a very calm voice.", "I meditated on a hill at sunrise like a movie monk."])} ${feel[bonus]}`,
        effects: [
          { hidden: "karma", d: Math.max(1, Math.round(int(s, 2, 4) * m)) },
          { hidden: bonus, d: Math.max(1, Math.round(int(s, 2, 5) * m)) },
          { stat: "happiness", d: gain(p, "happiness", int(s, 1, 4), m) },
          { stat: "health", d: gain(p, "health", int(s, 0, 1), m) },
          destress(5, 12),
        ],
      });
    },
  },
  {
    id: "mb-martial",
    label: "Martial arts class",
    emoji: "🥋",
    group: "mindbody",
    description: "Train toward a black belt",
    minAge: 8,
    perYear: 2,
    cost: adultPrice(80),
    risk: "3% sparring injury",
    run: (ctx, cost) => {
      const { s, p } = ctx;
      if (p.flags.belt === undefined) p.flags.belt = 0;
      count(s, "martialClasses");
      if (chance(s, 0.03)) {
        result(ctx, {
          title: "Martial arts",
          emoji: "🤕",
          tone: "bad",
          text: "My sparring partner forgot the 'light contact' part of light contact. I saw stars.",
          effects: [...pay(cost), { stat: "health", d: [-6, -2] }, { hidden: "discipline", d: [0, 1] }],
        });
        return;
      }
      const belt = beltIndex(p);
      const progress = (Number(p.flags.beltProgress) || 0) + int(s, 20, 38) + Math.round(p.hidden.discipline / 12) + Math.round(p.hidden.athleticism / 20);
      const base: Effect[] = [...pay(cost), { hidden: "athleticism", d: [1, 3] }, { hidden: "discipline", d: [1, 2] }, { stat: "health", d: [1, 2] }];
      if (belt >= BELTS.length - 1) {
        const dan = Math.floor(progress / 100);
        p.flags.beltProgress = progress % 100;
        if (dan > 0) p.flags.beltDan = (Number(p.flags.beltDan) || 1) + dan;
        result(ctx, {
          title: "Martial arts",
          emoji: "🥋",
          tone: "good",
          text: dan > 0 ? "I earned another degree on my black belt. The kids in class bow when I walk in now." : "I trained with the black belts and helped the beginners with their kicks.",
          effects: base,
        });
        return;
      }
      if (progress >= 100) {
        const next = belt + 1;
        p.flags.belt = next;
        p.flags.beltProgress = 0;
        if (next === BELTS.length - 1) {
          p.flags.blackBelt = true;
          result(ctx, {
            title: "BLACK BELT",
            emoji: "🖤",
            tone: "major",
            text: "I passed my black belt test. Years of yelling at a punching bag, and it was all worth it.",
            effects: [...base, { stat: "happiness", d: [10, 18] }],
          });
        } else {
          result(ctx, {
            title: "Belt promotion",
            emoji: BELT_EMOJI[next],
            tone: "good",
            text: `I passed my test and earned my ${BELTS[next].toLowerCase()} belt!`,
            effects: [...base, { stat: "happiness", d: [4, 9] }],
          });
        }
        return;
      }
      p.flags.beltProgress = progress;
      result(ctx, {
        title: "Martial arts",
        emoji: "🥋",
        tone: "good",
        text: pick(s, [
          `I practiced my forms for an hour. ${BELTS[belt]} belt life.`,
          "I broke a board with my hand. It was a thin board, but still.",
          "My instructor said my stance was 'less embarrassing than last time.' Progress.",
        ]),
        effects: base,
      });
    },
  },
  {
    id: "mb-library",
    label: "Read at the library",
    emoji: "📚",
    group: "mindbody",
    description: "Free. Brain gains",
    minAge: 5,
    perYear: 4,
    run: (ctx) => {
      const { s, p } = ctx;
      const n = bump(s, "mb:library");
      const m = diminish(n);
      count(s, "booksRead");
      const book = pick(s, [
        "a mystery about a lighthouse keeper with a secret twin",
        "a history of the spoon",
        "a self-help book called 'Stop Apologizing, Sorry'",
        "a thick fantasy novel with a map in the front",
        "a biography of a pigeon who delivered war letters",
        "a guide to talking to houseplants",
        "a sci-fi saga about sentient vending machines",
        "a cookbook I'll never cook from",
      ]);
      result(ctx, {
        title: "Library",
        emoji: "📚",
        tone: "good",
        text: p.age < 10 ? `I went to the library and read ${book}. The librarian gave me a sticker.` : `I spent the afternoon at the library reading ${book}.`,
        effects: [{ stat: "smarts", d: gain(p, "smarts", int(s, 1, 4), m) }, { stat: "happiness", d: gain(p, "happiness", int(s, 0, 2), m) }, destress(1, 3)],
      });
    },
  },
  {
    id: "mb-yoga",
    label: "Yoga class",
    emoji: "🤸",
    group: "mindbody",
    description: "Bendy, calm, mildly smug",
    minAge: 12,
    perYear: 3,
    cost: adultPrice(20),
    risk: "3% pulled muscle",
    run: (ctx, cost) => {
      const { s, p } = ctx;
      const n = bump(s, "mb:yoga");
      const m = diminish(n);
      if (chance(s, 0.03)) {
        result(ctx, {
          title: "Yoga",
          emoji: "🤕",
          tone: "bad",
          text: "I tried a pose called 'the pretzel' and became one. Pulled a hamstring.",
          effects: [...pay(cost), { stat: "health", d: [-4, -1] }],
        });
        return;
      }
      result(ctx, {
        title: "Yoga",
        emoji: "🤸",
        tone: "good",
        text: pick(s, ["I held downward dog without collapsing. Growth.", "Goat yoga. A goat stood on my back. Life-changing.", "I went to hot yoga and sweated out several bad decisions."]),
        effects: [
          ...pay(cost),
          { stat: "health", d: gain(p, "health", int(s, 1, 3), m) },
          { stat: "happiness", d: gain(p, "happiness", int(s, 2, 4), m) },
          { hidden: "willpower", d: hgain(p, "willpower", int(s, 0, 2), m) },
          destress(4, 9),
        ],
      });
    },
  },
  {
    id: "mb-diet",
    label: "Go on a diet",
    emoji: "🥗",
    group: "mindbody",
    description: "Willpower decides if it sticks",
    minAge: 13,
    perYear: 1,
    odds: (s) => `${Math.round(dietOdds(s.player) * 100)}% sticks`,
    run: (ctx) => {
      const { s, p } = ctx;
      const diet = pick(s, DIETS);
      if (chance(s, dietOdds(p))) {
        p.flags.diet = diet;
        count(s, "dietsKept");
        result(ctx, {
          title: "Diet",
          emoji: "🥗",
          tone: "good",
          text: `I tried ${diet} and actually stuck with it. My clothes fit better and my mood is... fine.`,
          effects: [{ stat: "health", d: [3, 6] }, { stat: "looks", d: [1, 3] }, { stat: "happiness", d: [-1, 2] }, { hidden: "discipline", d: [1, 3] }],
        });
      } else {
        result(ctx, {
          title: "Diet",
          emoji: "🍩",
          tone: "bad",
          text: `I started ${diet}. I lasted ${int(s, 2, 9)} days before a pastry looked at me the wrong way.`,
          effects: [{ stat: "happiness", d: [-3, -1] }, { hidden: "willpower", d: [0, 1] }],
        });
      }
    },
  },
  {
    id: "mb-spa",
    label: "Spa day",
    emoji: "💆",
    group: "mindbody",
    description: "Robes, cucumbers, bliss",
    minAge: 16,
    perYear: 2,
    cost: 250,
    run: (ctx, cost) => {
      const { s, p } = ctx;
      const n = bump(s, "mb:spa");
      const m = diminish(n);
      if (chance(s, 0.04)) {
        result(ctx, {
          title: "Spa day",
          emoji: "😖",
          tone: "bad",
          text: "The face mask gave me a rash. I looked like a tomato for a week.",
          effects: [...pay(cost), { stat: "looks", d: [-3, -1] }, { stat: "happiness", d: [-2, 0] }],
        });
        return;
      }
      result(ctx, {
        title: "Spa day",
        emoji: "💆",
        tone: "good",
        text: pick(s, ["I got a hot stone massage and forgot my own name.", "I spent six hours in a robe. I've never been more at peace.", "Mud bath, sauna, nap. Perfect order."]),
        effects: [
          ...pay(cost),
          { stat: "happiness", d: gain(p, "happiness", int(s, 6, 12), m) },
          { stat: "health", d: gain(p, "health", int(s, 1, 3), m) },
          { stat: "looks", d: gain(p, "looks", int(s, 1, 2), m) },
          destress(10, 20),
        ],
      });
    },
  },
  {
    id: "mb-extreme",
    label: "Extreme sports",
    emoji: "🪂",
    group: "mindbody",
    description: "Skydiving, bungee, cliff diving, rapids",
    minAge: 18,
    perYear: 2,
    cost: 400,
    risk: "≈1% fatal · 5% injury",
    disabled: ({ p }) => (p.stats.health < 25 ? "Health 25%+ (doctor's orders)" : false),
    run: (ctx, cost) => {
      const { s } = ctx;
      const sport = pick(s, EXTREME);
      count(s, "extremeSports");
      const r = rand(s);
      if (r < 0.01) {
        resultThenDeath(ctx, { title: sport.name.toUpperCase(), emoji: sport.emoji, tone: "bad", text: `I went ${sport.name}. Something went very, very wrong.`, effects: pay(cost) }, sport.death);
        return;
      }
      if (r < 0.06) {
        result(ctx, {
          title: sport.name,
          emoji: "🚑",
          tone: "bad",
          text: `I went ${sport.name} and landed badly. Ambulance ride, embarrassing hospital gown, the works.`,
          effects: [...pay(cost), { stat: "health", d: [-12, -5] }, { disease: chance(s, 0.5) ? "brokenarm" : "concussion" }],
        });
        return;
      }
      result(ctx, {
        title: sport.name,
        emoji: sport.emoji,
        tone: "good",
        text: sport.good,
        effects: [...pay(cost), { stat: "happiness", d: [10, 18] }, { hidden: "athleticism", d: [0, 2] }, destress(4, 10)],
      });
    },
  },
]);

// =====================================================================
// DOCTOR
// =====================================================================

export interface Provider {
  id: string;
  method: TreatMethod;
  label: string;
  emoji: string;
  base: number;
  /** price in free-healthcare countries, as a fraction of base */
  covered: number;
  minAge: number;
  blurb: string;
}

export const PROVIDERS: Provider[] = [
  { id: "doc-family", method: "doctor", label: "Family doctor", emoji: "🩺", base: 300, covered: 0, minAge: 0, blurb: "Reliable, reasonable" },
  { id: "doc-specialist", method: "specialist", label: "Specialist", emoji: "👩‍⚕️", base: 3_000, covered: 0.1, minAge: 0, blurb: "Pricey, best odds" },
  { id: "doc-alt", method: "alternative", label: "Alternative medicine", emoji: "🌿", base: 150, covered: 1, minAge: 18, blurb: "Feels nice, rarely cures" },
  { id: "doc-witch", method: "witch", label: "Witch doctor", emoji: "🦴", base: 80, covered: 1, minAge: 18, blurb: "Cheap. Chaotic. Possibly cursed." },
];

/** What a visit costs me: kids go with their parents for free; free-healthcare countries cover most of it. */
export function doctorCost(s: GameState, base: number, covered = 0): number {
  if (s.player.age < 18) return 0;
  if (freeHealth(s)) return Math.round(base * covered);
  return base;
}

/** Cure chance shown in the UI (mirrors health.ts treat()). */
export function cureChance(diseaseId: string, method: TreatMethod): number {
  const def = diseaseDef(diseaseId);
  if (!def) return 0;
  if (method === "specialist") return Math.min(0.98, def.cure + 0.2);
  if (method === "alternative") return def.cure * 0.3;
  if (method === "witch") return 0.08;
  return def.cure;
}

export const isMental = (id: string) => !!diseaseDef(id)?.mental;

function targetDisease(ctx: Ctx, filter?: (id: string) => boolean): string | undefined {
  const want = String(ctx.vars.disease ?? "");
  const list = ctx.p.diseases.filter((d) => !filter || filter(d.id));
  return list.find((d) => d.id === want)?.id ?? list[0]?.id;
}

const ALT_FLAVOR = [
  "a chiropractor cracked my spine like a glow stick",
  "an acupuncturist turned me into a pincushion",
  "a man named Breeze aligned my crystals",
  "I drank a tea that tasted exactly like a lawn",
  "I got cupped and now have polka dots",
];

reg([
  ...PROVIDERS.map(
    (pr): ActSpec => ({
      id: pr.id,
      label: pr.label,
      emoji: pr.emoji,
      group: "doctor",
      description: pr.blurb,
      minAge: pr.minAge || undefined,
      perYear: pr.method === "witch" ? 2 : 4,
      cost: (s) => doctorCost(s, pr.base, pr.covered),
      risk: pr.method === "witch" ? "≈1% fatal · 40% worse" : undefined,
      disabled: ({ p }) => (p.diseases.length === 0 ? "Nothing to treat" : false),
      run: (ctx, cost) => {
        const { s, p } = ctx;
        const id = targetDisease(ctx);
        if (!id) return;
        const name = (diseaseDef(id)?.name ?? "illness").toLowerCase();
        count(s, "doctorVisits");
        if (pr.method === "witch") count(s, "witchVisits");
        const kid = p.age < 18;
        const intro =
          pr.method === "doctor"
            ? kid
              ? `My parents took me to the doctor about my ${name}.`
              : `I saw my family doctor about my ${name}.`
            : pr.method === "specialist"
              ? `${kid ? "My parents found" : "I booked"} a specialist for my ${name}.`
              : pr.method === "alternative"
                ? `I tried alternative medicine for my ${name}: ${pick(s, ALT_FLAVOR)}.`
                : `I visited a witch doctor about my ${name}. There were candles. So many candles.`;
        if (cost > 0) addMoney(s, -cost);
        const r = treat(s, id, pr.method);
        const extra: Effect[] = [];
        let tail = "";
        if (pr.method === "alternative") extra.push({ stat: "happiness", d: [1, 4] }, destress(2, 6));
        if (pr.method === "witch" && p.alive && chance(s, 0.12)) {
          tail = " Also, my skin is glowing now? Nobody can explain it.";
          extra.push({ stat: "looks", d: [4, 10] });
        }
        resultAround(ctx, {
          title: pr.label,
          emoji: pr.emoji,
          tone: r.cured ? "good" : "bad",
          text: `${intro} ${r.text}${tail}${cost > 0 ? ` (${fmtMoney(cost)})` : ""}`,
          effects: p.alive ? extra : [],
        });
      },
    }),
  ),
  {
    id: "doc-checkup",
    label: "Annual checkup",
    emoji: "📋",
    group: "doctor",
    description: "See my real health and catch things early",
    perYear: 1,
    cost: (s) => doctorCost(s, 150, 0),
    run: (ctx, cost) => {
      const { s, p } = ctx;
      count(s, "checkups");
      const caught: string[] = [];
      for (const dz of [...p.diseases]) {
        const def = diseaseDef(dz.id);
        if (!def) continue;
        if ((def.fatal || def.chronic) && dz.years <= 1 && chance(s, 0.45)) {
          if (!def.chronic && chance(s, 0.3)) {
            p.diseases = p.diseases.filter((d) => d.id !== dz.id);
            caught.push(`They caught my ${def.name.toLowerCase()} so early they handled it on the spot.`);
          } else {
            dz.severity = Math.max(5, dz.severity - int(s, 15, 30));
            caught.push(`They caught my ${def.name.toLowerCase()} early, which makes it a lot less scary.`);
          }
        }
      }
      const h = p.stats.health;
      const verdict = h >= 80 ? "basically a well-oiled machine" : h >= 55 ? "doing fine, but should eat a vegetable" : h >= 30 ? "worrying" : "in rough shape";
      const conds = p.diseases.length ? ` Current conditions: ${p.diseases.map((d) => d.name.toLowerCase()).join(", ")}.` : " No conditions found.";
      result(ctx, {
        title: "Checkup",
        emoji: "📋",
        tone: h >= 55 ? "good" : "neutral",
        text: `The doctor says my health is around ${h}%, ${verdict}.${conds}${caught.length ? ` ${caught.join(" ")}` : ""}`,
        effects: [...pay(cost), { stat: "health", d: [1, 2] }],
      });
    },
  },
  {
    id: "doc-therapist",
    label: "Therapist",
    emoji: "🛋️",
    group: "doctor",
    description: "Talk it out. Treats anxiety, depression, insomnia",
    minAge: 8,
    perYear: 4,
    cost: (s) => doctorCost(s, 200, 0.2),
    run: (ctx, cost) => {
      const { s } = ctx;
      count(s, "therapy");
      const id = targetDisease(ctx, isMental);
      if (cost > 0) addMoney(s, -cost);
      if (id) {
        const r = treat(s, id, "specialist");
        result(ctx, {
          title: "Therapy",
          emoji: "🛋️",
          tone: r.cured ? "good" : "neutral",
          text: `I opened up to my therapist. ${r.text}${cost > 0 ? ` (${fmtMoney(cost)})` : ""}`,
          effects: [{ stat: "happiness", d: [2, 6] }, destress(6, 14)],
        });
        return;
      }
      result(ctx, {
        title: "Therapy",
        emoji: "🛋️",
        tone: "good",
        text: `${pick(s, [
          "I talked about my childhood for an hour. My therapist took a LOT of notes.",
          "My therapist asked how that made me feel. I finally had an answer.",
          "I spent the session talking about my dreams. One involved a talking lasagna.",
        ])}${cost > 0 ? ` (${fmtMoney(cost)})` : ""}`,
        effects: [{ stat: "happiness", d: [3, 7] }, { hidden: "willpower", d: [0, 2] }, destress(6, 14)],
      });
    },
  },
  {
    id: "doc-er",
    label: "Emergency room",
    emoji: "🚑",
    group: "doctor",
    description: "When health is critical",
    perYear: 1,
    cost: (s) => doctorCost(s, 4_000, 0),
    disabled: ({ p }) => (p.stats.health >= 40 ? "Only for emergencies (health under 40%)" : false),
    run: (ctx, cost) => {
      result(ctx, {
        title: "Emergency room",
        emoji: "🚑",
        tone: "good",
        text: `I spent a night in the ER hooked up to beeping machines. They patched me up.${cost > 0 ? ` The bill was ${fmtMoney(cost)}.` : ""}`,
        effects: [...pay(cost), { stat: "health", d: [8, 18] }, { stat: "happiness", d: [-2, 2] }],
      });
    },
  },
  {
    id: "doc-blood",
    label: "Donate blood",
    emoji: "🩸",
    group: "doctor",
    description: "Free cookie included",
    minAge: 18,
    perYear: 1,
    disabled: ({ p }) => (p.diseases.length ? "Not while sick" : p.stats.health < 50 ? "Health 50%+" : false),
    run: (ctx) => {
      count(ctx.s, "bloodDonations");
      result(ctx, {
        title: "Blood drive",
        emoji: "🩸",
        tone: "good",
        text: pick(ctx.s, ["I donated blood and got a juice box and a sticker. Hero stuff.", "I gave blood. The nurse said I have 'very cooperative veins.'"]),
        effects: [{ hidden: "karma", d: [2, 4] }, { stat: "happiness", d: [2, 5] }, { stat: "health", d: -1 }],
      });
    },
  },
]);

// =====================================================================
// LOOKS
// =====================================================================

export const HAIR_STYLES = ["Buzz cut", "Bob", "Long waves", "Curly crown", "Undercut", "Braids", "Pixie cut", "Slicked back", "Mullet", "Top knot", "Afro", "Shaved", "Bangs", "Ponytail"];
export const HAIR_COLORS: { id: string; label: string; swatch: string }[] = [
  { id: "black", label: "Black", swatch: "#1d1a1a" },
  { id: "brown", label: "Brown", swatch: "#6b4226" },
  { id: "blonde", label: "Blonde", swatch: "#e8c872" },
  { id: "red", label: "Copper", swatch: "#b5502b" },
  { id: "gray", label: "Silver", swatch: "#b8bcc4" },
  { id: "white", label: "Platinum", swatch: "#f2efe6" },
  { id: "pink", label: "Pink", swatch: "#f472b6" },
  { id: "blue", label: "Blue", swatch: "#3b82f6" },
  { id: "green", label: "Green", swatch: "#22c55e" },
  { id: "purple", label: "Purple", swatch: "#a855f7" },
];

/** Current hair (render-safe: derives a default from avatar.hair when never edited). */
export function hairOf(p: Player): { style: string; color: string } {
  const h = Number.isFinite(p.avatar?.hair) ? Math.abs(Math.floor(p.avatar.hair)) : 0;
  const style = typeof p.flags.hairStyle === "string" && HAIR_STYLES.includes(p.flags.hairStyle) ? p.flags.hairStyle : HAIR_STYLES[(h * 3) % HAIR_STYLES.length];
  const colorId = typeof p.flags.hairColor === "string" ? p.flags.hairColor : HAIR_COLORS[h % 6].id;
  return { style, color: HAIR_COLORS.some((c) => c.id === colorId) ? colorId : "brown" };
}

/** Free appearance editing. Returns false if the choice is invalid. */
export function setLook(s: GameState, style: string, color: string): boolean {
  const c = HAIR_COLORS.findIndex((x) => x.id === color);
  if (!HAIR_STYLES.includes(style) || c < 0) return false;
  s.player.flags.hairStyle = style;
  s.player.flags.hairColor = color;
  s.player.avatar.hair = c;
  return true;
}

export interface Procedure {
  id: string;
  name: string;
  emoji: string;
  cost: number;
  gain: [number, number];
  botch: number;
  fatal?: number;
  minAge?: number;
}

export const PROCEDURES: Procedure[] = [
  { id: "freeze", name: "Wrinkle-freeze injections", emoji: "💉", cost: 800, gain: [2, 4], botch: 0.05, minAge: 21 },
  { id: "lips", name: "Lip filler", emoji: "👄", cost: 1_500, gain: [2, 5], botch: 0.08 },
  { id: "ears", name: "Ear pinning", emoji: "👂", cost: 3_500, gain: [2, 4], botch: 0.05 },
  { id: "eyelids", name: "Eyelid lift", emoji: "👁️", cost: 4_500, gain: [2, 6], botch: 0.08, minAge: 30 },
  { id: "chin", name: "Chin implant", emoji: "🗿", cost: 5_500, gain: [3, 6], botch: 0.1 },
  { id: "nose", name: "Nose job", emoji: "👃", cost: 7_000, gain: [4, 8], botch: 0.12 },
  { id: "lipo", name: "Liposuction", emoji: "🩻", cost: 8_000, gain: [3, 7], botch: 0.12, fatal: 0.005 },
  { id: "hair", name: "Hair transplant", emoji: "💇", cost: 9_000, gain: [3, 7], botch: 0.06, minAge: 25 },
  { id: "facelift", name: "Facelift", emoji: "🎭", cost: 14_000, gain: [5, 10], botch: 0.15, fatal: 0.005, minAge: 35 },
  { id: "reboot", name: "The Total Reboot (full-body package)", emoji: "🧬", cost: 60_000, gain: [10, 18], botch: 0.2, fatal: 0.015 },
];

/** Botch chance climbs 2% for every surgery I've already had (max +20%). */
export function botchChance(s: GameState, pr: Procedure): number {
  return Math.min(0.6, pr.botch + Math.min(0.2, counter(s, "surgeries") * 0.02));
}

/** One roll decides the surgery: fatal (rare, some procedures only), botched, or success. */
export function surgeryOutcome(s: GameState, pr: Procedure): "fatal" | "botched" | "success" {
  const r = rand(s);
  const fatal = pr.fatal ?? 0;
  if (r < fatal) return "fatal";
  if (r < fatal + botchChance(s, pr)) return "botched";
  return "success";
}

reg([
  {
    id: "looks-salon",
    label: "Salon haircut",
    emoji: "💇",
    group: "looks",
    description: "Fresh cut, fresh me",
    minAge: 4,
    perYear: 3,
    cost: adultPrice(45),
    risk: "5% bad haircut",
    run: (ctx, cost) => {
      const { s, p } = ctx;
      const n = bump(s, "looks:salon");
      const m = diminish(n);
      if (chance(s, 0.05)) {
        result(ctx, {
          title: "Salon",
          emoji: "😱",
          tone: "bad",
          text: "I asked for a trim. I got a haircut that can only be described as 'a cry for help.'",
          effects: [...pay(cost), { stat: "looks", d: [-3, -1] }, { stat: "happiness", d: [-4, -1] }],
        });
        return;
      }
      result(ctx, {
        title: "Salon",
        emoji: "💇",
        tone: "good",
        text: pick(s, ["I got a fresh haircut. I keep catching my reflection in windows.", "My stylist and I gossiped for an hour. Also my hair looks incredible.", "New cut. New energy. Same me, but shinier."]),
        effects: [...pay(cost), { stat: "looks", d: gain(p, "looks", int(s, 1, 3), m) }, { stat: "happiness", d: gain(p, "happiness", int(s, 1, 3), m) }],
      });
    },
  },
  {
    id: "looks-makeover",
    label: "Full makeover",
    emoji: "💄",
    group: "looks",
    description: "A stylist picks a whole new look",
    minAge: 14,
    perYear: 1,
    cost: 350,
    run: (ctx, cost) => {
      const { s, p } = ctx;
      const style = pick(s, HAIR_STYLES);
      const color = pick(s, HAIR_COLORS);
      setLook(s, style, color.id);
      result(ctx, {
        title: "Makeover",
        emoji: "💄",
        tone: "good",
        text: `A stylist gave me the full treatment: new wardrobe, new skincare and a ${color.label.toLowerCase()} ${style.toLowerCase()}. My own mother walked right past me.`,
        effects: [...pay(cost), { stat: "looks", d: gain(p, "looks", int(s, 3, 6), 1) }, { stat: "happiness", d: [3, 6] }],
      });
    },
  },
  {
    id: "looks-glowup",
    label: "Glow-up routine",
    emoji: "✨",
    group: "looks",
    description: "Skincare, sleep, workouts. Better with gym visits",
    minAge: 13,
    perYear: 1,
    cost: adultPrice(150),
    run: (ctx, cost) => {
      const { s, p } = ctx;
      const gymBonus = used(s, "mb:gym") >= 2;
      result(ctx, {
        title: "Glow-up",
        emoji: "✨",
        tone: "good",
        text: gymBonus
          ? "I committed to a full glow-up routine, and all those gym sessions made it hit twice as hard."
          : "I started a 12-step skincare routine and went to bed before midnight. Who even am I?",
        effects: [
          ...pay(cost),
          { stat: "looks", d: gain(p, "looks", int(s, 2, 4) + (gymBonus ? int(s, 1, 2) : 0), 1) },
          { stat: "health", d: [1, 3] },
          { hidden: "discipline", d: [1, 2] },
        ],
      });
    },
  },
  {
    id: "looks-restyle",
    label: "Change my hair",
    emoji: "🪮",
    group: "looks-style",
    description: "Any style, any color. Free",
    minAge: 4,
    perYear: 6,
    run: (ctx) => {
      const { s, p } = ctx;
      let style = String(ctx.vars.style ?? "");
      let color = String(ctx.vars.color ?? "");
      if (!HAIR_STYLES.includes(style)) style = pick(s, HAIR_STYLES);
      if (!HAIR_COLORS.some((c) => c.id === color)) color = pick(s, HAIR_COLORS).id;
      setLook(s, style, color);
      const label = HAIR_COLORS.find((c) => c.id === color)?.label ?? "new";
      count(s, "hairChanges");
      result(ctx, {
        title: "New look",
        emoji: "🪮",
        tone: "good",
        text: `I switched my hair to a ${label.toLowerCase()} ${style.toLowerCase()}.${p.age < 13 ? " My parents pretended to love it." : ""}`,
        effects: [{ stat: "happiness", d: [1, 3] }],
      });
    },
  },
  ...PROCEDURES.map(
    (pr): ActSpec => ({
      id: `surgery-${pr.id}`,
      label: pr.name,
      emoji: pr.emoji,
      group: "surgery",
      minAge: Math.max(18, pr.minAge ?? 18),
      perYear: 1,
      cost: pr.cost,
      risk: pr.fatal ? `${(pr.fatal * 100).toFixed(1)}% fatal` : undefined,
      odds: (s) => `${Math.round(botchChance(s, pr) * 100)}% botch`,
      run: (ctx, cost) => {
        const { s, p } = ctx;
        const outcome = surgeryOutcome(s, pr);
        const n = count(s, "surgeries");
        p.flags.lastSurgery = pr.name;
        if (outcome === "fatal") {
          resultThenDeath(ctx, { title: pr.name, emoji: "⚠️", tone: "bad", text: `I went under for a ${pr.name.toLowerCase()}. There were complications.`, effects: pay(cost) }, "complications from cosmetic surgery");
          return;
        }
        if (outcome === "botched") {
          p.flags.botchedSurgeries = (Number(p.flags.botchedSurgeries) || 0) + 1;
          result(ctx, {
            title: "Botched!",
            emoji: "😵",
            tone: "bad",
            text: pick(s, [
              `My ${pr.name.toLowerCase()} went wrong. I look like a melted candle of myself.`,
              `The surgeon sneezed during my ${pr.name.toLowerCase()}. I could tell.`,
              `I woke up from my ${pr.name.toLowerCase()}, looked in the mirror and screamed. Not the good kind.`,
            ]),
            effects: [...pay(cost), { stat: "looks", d: [-18, -5] }, { stat: "health", d: [-8, -3] }, { stat: "happiness", d: [-10, -4] }],
          });
          return;
        }
        const g = Math.max(1, Math.round(int(s, pr.gain[0], pr.gain[1]) * ceilingMult(p.stats.looks)));
        result(ctx, {
          title: pr.name,
          emoji: pr.emoji,
          tone: "good",
          text: n >= 5 ? `I got a ${pr.name.toLowerCase()}. My surgeon sent me a holiday card last year, so I think we're friends now.` : `My ${pr.name.toLowerCase()} went perfectly. I can't stop looking at myself.`,
          effects: [...pay(cost), { stat: "looks", d: g }, { stat: "happiness", d: [2, 6] }, { stat: "health", d: [-2, 0] }],
        });
      },
    }),
  ),
]);

// =====================================================================
// NIGHTLIFE (18+)
// =====================================================================

interface NightOutcome {
  w: number;
  text: string;
  tone: LogEntry["tone"];
  effects: Effect[];
  /** needs the mature setting (alcohol content) */
  mature?: boolean;
  /** text contains NEWFRIEND, replaced with a freshly created friend's name */
  friend?: boolean;
}

function nightOut(ctx: Ctx, cost: number, title: string, emoji: string, outcomes: NightOutcome[]) {
  const { s } = ctx;
  const pool = outcomes.filter((o) => !o.mature || mature(s));
  const total = pool.reduce((a, o) => a + o.w, 0);
  let r = rand(s) * total;
  let o = pool[pool.length - 1];
  for (const x of pool) {
    r -= x.w;
    if (r < 0) {
      o = x;
      break;
    }
  }
  count(s, "nightsOut");
  let text = o.text;
  if (o.friend) {
    const name = meetFriend(s);
    text = name ? text.replace("NEWFRIEND", name) : "I danced with strangers all night and loved every minute.";
  }
  result(ctx, { title, emoji, tone: o.tone, text, effects: [...pay(cost), ...o.effects, destress(2, 6)] });
}

/** Bouncer check: looks plus a random swing of -20..+20 must reach 30. */
export function doorOdds(p: Player): number {
  return clamp((p.stats.looks - 9) / 41, 0, 1);
}

reg([
  {
    id: "night-club",
    label: "Hit the club",
    emoji: "🪩",
    group: "nightlife",
    description: "Cover charge, loud music, bouncer at the door",
    minAge: 18,
    perYear: 4,
    cost: 60,
    odds: (s) => `${Math.round(doorOdds(s.player) * 100)}% get in`,
    run: (ctx, cost) => {
      const { s, p } = ctx;
      if (p.stats.looks + int(s, -20, 20) < 30) {
        result(ctx, {
          title: "Club",
          emoji: "🚫",
          tone: "bad",
          text: pick(s, ["The bouncer looked me up and down and said 'not tonight.' I went home and ate cereal.", "I waited in line for an hour and got turned away for my shoes."]),
          effects: [{ stat: "happiness", d: [-5, -2] }],
        });
        return;
      }
      nightOut(ctx, cost, "Club", "🪩", [
        { w: 5, text: "I danced until my legs stopped working. The DJ pointed at me once. Iconic.", tone: "good", effects: [{ stat: "happiness", d: [6, 12] }] },
        { w: 3, friend: true, text: "I met NEWFRIEND in the bathroom line and we became best friends for life (or at least for the night).", tone: "good", effects: [{ stat: "happiness", d: [4, 9] }] },
        { w: 2, mature: true, text: "I had way too many neon shots and woke up wearing someone else's jacket.", tone: "bad", effects: [{ stat: "health", d: [-5, -2] }, { stat: "happiness", d: [2, 6] }] },
        { w: 1, text: "Someone filmed my dance moves and they went semi-viral. Mostly for the wrong reasons.", tone: "neutral", effects: [{ followers: [40, 600] }, { stat: "happiness", d: [-2, 5] }] },
        { w: 1, text: "I lost my phone somewhere between the dance floor and the coat check. RIP.", tone: "bad", effects: [{ money: [-500, -150] }, { stat: "happiness", d: [-6, -2] }] },
      ]);
    },
  },
  {
    id: "night-bar",
    label: "Go to a bar",
    emoji: "🍻",
    group: "nightlife",
    description: "Low-key night, maybe a new friend",
    minAge: 18,
    perYear: 4,
    cost: 40,
    run: (ctx, cost) =>
      nightOut(ctx, cost, "Bar", "🍻", [
        { w: 4, text: "I grabbed a booth, ordered fries and people-watched. Underrated night.", tone: "good", effects: [{ stat: "happiness", d: [3, 7] }] },
        { w: 3, friend: true, text: "I got into a heated debate about pizza toppings with NEWFRIEND. We exchanged numbers.", tone: "good", effects: [{ stat: "happiness", d: [3, 8] }] },
        { w: 2, text: "I won bar trivia single-handedly. The prize was a coupon for more trivia.", tone: "good", effects: [{ stat: "happiness", d: [4, 8] }, { stat: "smarts", d: [0, 1] }] },
        { w: 2, mature: true, text: "I said 'just one drink' and then it was 2 a.m. and I was singing with strangers.", tone: "neutral", effects: [{ stat: "health", d: [-3, -1] }, { stat: "happiness", d: [2, 6] }] },
        { w: 1, text: "Someone spilled an entire drink down my back. They did not apologize.", tone: "bad", effects: [{ stat: "happiness", d: [-4, -1] }] },
      ]),
  },
  {
    id: "night-party",
    label: "House party",
    emoji: "🎉",
    group: "nightlife",
    description: "Free. Bring snacks, leave with stories",
    minAge: 18,
    perYear: 3,
    run: (ctx, cost) =>
      nightOut(ctx, cost, "House party", "🎉", [
        { w: 4, text: "I ended up in the kitchen all night, which is where the best conversations happen anyway.", tone: "good", effects: [{ stat: "happiness", d: [4, 9] }] },
        { w: 3, friend: true, text: "NEWFRIEND and I took over the playlist and became instant friends.", tone: "good", effects: [{ stat: "happiness", d: [4, 8] }] },
        { w: 2, text: "Someone's cat went missing mid-party and I led the search. Found it in a dryer. It was fine.", tone: "good", effects: [{ stat: "happiness", d: [3, 6] }, { hidden: "karma", d: [1, 2] }] },
        { w: 1, text: "The neighbors called the cops. I hid in a closet for twenty minutes with a bag of chips.", tone: "bad", effects: [{ stat: "happiness", d: [-3, 2] }] },
        { w: 1, mature: true, text: "I played a drinking game I definitely didn't understand and lost every round.", tone: "bad", effects: [{ stat: "health", d: [-4, -1] }, { stat: "happiness", d: [0, 4] }] },
      ]),
  },
  {
    id: "night-karaoke",
    label: "Karaoke night",
    emoji: "🎤",
    group: "nightlife",
    description: "Charisma helps. Talent optional",
    minAge: 18,
    perYear: 3,
    cost: 25,
    run: (ctx, cost) => {
      const { s, p } = ctx;
      count(s, "karaoke");
      const score = p.hidden.charisma / 2 + int(s, 0, 60);
      if (score >= 70) {
        p.flags.karaokeStar = true;
        nightOut(ctx, cost, "Karaoke", "🎤", [
          { w: 1, text: "I sang a power ballad and the room went silent, then exploded. Someone asked if I was famous.", tone: "good", effects: [{ stat: "happiness", d: [8, 14] }, { followers: [20, 300] }] },
        ]);
      } else if (score >= 40) {
        nightOut(ctx, cost, "Karaoke", "🎤", [
          { w: 1, text: "I sang a duet with a stranger. We were bad, but we were bad TOGETHER.", tone: "good", effects: [{ stat: "happiness", d: [4, 8] }] },
          { w: 1, friend: true, text: "NEWFRIEND and I did a rap-battle duet. Nobody won, but we're friends now.", tone: "good", effects: [{ stat: "happiness", d: [4, 8] }] },
        ]);
      } else {
        nightOut(ctx, cost, "Karaoke", "🎤", [
          { w: 1, text: "My voice cracked on the high note and a man in the back yelled 'NO.' Brave of me, though.", tone: "neutral", effects: [{ stat: "happiness", d: [-2, 4] }] },
        ]);
      }
    },
  },
  {
    id: "night-crawl",
    label: "Bar crawl",
    emoji: "🧭",
    group: "nightlife",
    description: "Five spots, one night, zero regrets (lie)",
    minAge: 18,
    perYear: 1,
    cost: 150,
    risk: "2% citation",
    run: (ctx, cost) => {
      const { s, p } = ctx;
      if (chance(s, 0.02)) {
        count(s, "nightsOut");
        const fine = Math.min(300, Math.max(0, p.money - cost));
        result(ctx, {
          title: "Bar crawl",
          emoji: "🚓",
          tone: "bad",
          text: "I tried to climb a statue at the fourth stop. A police officer wrote me up for disorderly conduct.",
          effects: [...pay(cost), ...pay(fine), { record: "Disorderly conduct" }, { stat: "happiness", d: [-6, -2] }],
        });
        return;
      }
      nightOut(ctx, cost, "Bar crawl", "🧭", [
        { w: 3, mature: true, text: "Five bars, one night. I made a speech at bar four that I'm told was 'moving.' I remember none of it.", tone: "neutral", effects: [{ stat: "happiness", d: [8, 14] }, { stat: "health", d: [-6, -2] }] },
        { w: 3, text: "We hit five spots in one night and ended with 3 a.m. tacos. The tacos were the highlight.", tone: "good", effects: [{ stat: "happiness", d: [7, 12] }, { stat: "health", d: [-3, -1] }] },
        { w: 2, friend: true, text: "Somewhere around stop three I adopted NEWFRIEND into our group. Permanently.", tone: "good", effects: [{ stat: "happiness", d: [6, 10] }, { stat: "health", d: [-3, -1] }] },
        { w: 1, mature: true, text: "I woke up with a tattoo of a dolphin on my ankle. I don't remember choosing a dolphin.", tone: "bad", effects: [{ flag: "mysteryTattoo" }, { stat: "happiness", d: [-4, 3] }, { stat: "health", d: [-4, -1] }] },
      ]);
    },
  },
]);

// =====================================================================
// CASINO + LOTTERY (internal groups, driven by the minigame UIs)
// =====================================================================

const num = (v: unknown, fallback: number) => {
  if (v === undefined || v === null || v === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

export const HORSES = [
  { name: "Thunder Biscuit", odds: 2 },
  { name: "Late Fee", odds: 3 },
  { name: "Mayonnaise Dream", odds: 5 },
  { name: "Turbo Grandma", odds: 8 },
  { name: "Clerical Error", odds: 12 },
  { name: "Sir Gallops-a-Lot", odds: 20 },
];
export const HORSE_MIN_BET = 20;
/** Win chance for a horse: fair odds minus a ~12% house edge. */
export const horseWinChance = (odds: number) => (1 / (odds + 1)) * 0.88;

reg([
  {
    id: "casino-slots",
    label: "Slots",
    emoji: "🎰",
    group: "casino-game",
    minAge: 18,
    perYear: 30,
    disabled: ({ p }) => (p.money < SLOT_BETS[0] ? `Need ${fmtMoney(SLOT_BETS[0])}` : false),
    run: (ctx) => {
      const bet = num(ctx.vars.bet, SLOT_BETS[0]);
      const why = slotsBlocked(ctx.s, bet);
      if (why) return notify(ctx.s, "Slots", why, "🎰");
      spinSlots(ctx.s, bet);
    },
  },
  {
    id: "casino-roulette",
    label: "Roulette",
    emoji: "🎡",
    group: "casino-game",
    minAge: 18,
    perYear: 20,
    disabled: ({ p }) => (p.money < ROULETTE_BETS[0] ? `Need ${fmtMoney(ROULETTE_BETS[0])}` : false),
    run: (ctx) => {
      const { s } = ctx;
      const bet = num(ctx.vars.bet, ROULETTE_BETS[0]);
      const kinds: RouletteKind[] = ["red", "black", "odd", "even", "low", "high", "number"];
      const kind = (kinds.includes(ctx.vars.kind as RouletteKind) ? ctx.vars.kind : pick(s, kinds)) as RouletteKind;
      const pickNum = kind === "number" ? num(ctx.vars.pick, int(s, 0, 36)) : undefined;
      const why = rouletteBlocked(s, bet, kind, pickNum);
      if (why) return notify(s, "Roulette", why, "🎡");
      spinRoulette(s, bet, kind, pickNum);
    },
  },
  {
    id: "casino-horses",
    label: "Bet on the horses",
    emoji: "🏇",
    group: "casino-game",
    minAge: 18,
    perYear: 5,
    disabled: ({ p }) => (p.money < HORSE_MIN_BET ? `Need ${fmtMoney(HORSE_MIN_BET)}` : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const idx = clamp(Math.floor(num(ctx.vars.horse, int(s, 0, HORSES.length - 1))), 0, HORSES.length - 1);
      const bet = Math.floor(num(ctx.vars.bet, HORSE_MIN_BET));
      if (bet < HORSE_MIN_BET || p.money < bet) return notify(s, "Racetrack", bet < HORSE_MIN_BET ? `Minimum bet is ${fmtMoney(HORSE_MIN_BET)}` : `Need ${fmtMoney(bet)}`, "🏇");
      const horse = HORSES[idx];
      count(s, "gambles");
      const won = chance(s, horseWinChance(horse.odds));
      const winner = won ? horse : pick(s, HORSES.filter((h) => h !== horse));
      if (won) count(s, "horseWins");
      result(ctx, {
        title: "Racetrack",
        emoji: "🏇",
        tone: won ? "good" : "bad",
        text: won
          ? `I bet ${fmtMoney(bet)} on ${horse.name} at ${horse.odds}-to-1 and that beautiful animal WON. I hugged a stranger.`
          : `I bet ${fmtMoney(bet)} on ${horse.name}. ${winner.name} won. My horse stopped to look at a bird.`,
        effects: [{ money: won ? bet * horse.odds : -bet }, { stat: "happiness", d: won ? [5, 10] : [-4, -1] }],
      });
    },
  },
  {
    id: "bj-deal",
    label: "Blackjack: deal",
    emoji: "🃏",
    group: "casino-bj",
    minAge: 18,
    disabled: ({ s }) => bjDealBlocked(s, BJ_MIN_BET),
    run: (ctx) => {
      const bet = num(ctx.vars.bet, BJ_MIN_BET);
      const why = bjDealBlocked(ctx.s, bet);
      if (why) return notify(ctx.s, "Blackjack", why, "🃏");
      bjDeal(ctx.s, bet);
    },
  },
  {
    id: "bj-hit",
    label: "Blackjack: hit",
    emoji: "👆",
    group: "casino-bj",
    minAge: 18,
    disabled: ({ s }) => (handActive(s) ? false : "No hand in play"),
    run: (ctx) => void bjHit(ctx.s),
  },
  {
    id: "bj-stand",
    label: "Blackjack: stand",
    emoji: "✋",
    group: "casino-bj",
    minAge: 18,
    disabled: ({ s }) => (handActive(s) ? false : "No hand in play"),
    run: (ctx) => void bjStand(ctx.s),
  },
  {
    id: "bj-double",
    label: "Blackjack: double",
    emoji: "✌️",
    group: "casino-bj",
    minAge: 18,
    disabled: ({ s }) => (!handActive(s) ? "No hand in play" : canDouble(s) ? false : "Can't double now"),
    run: (ctx) => void bjDouble(ctx.s),
  },
  {
    id: "lot-scratch",
    label: "Scratch-off",
    emoji: "🎟️",
    group: "lottery",
    minAge: 18,
    perYear: 12,
    cost: SCRATCH_PRICE,
    run: (ctx) => {
      const n = num(ctx.vars.n, 1) === 10 ? 10 : 1;
      const r = buyScratchers(ctx.s, n);
      if (!r) return notify(ctx.s, "Scratch-offs", `Need ${fmtMoney(SCRATCH_PRICE * n)}`, "🎟️");
      notify(ctx.s, "Scratch-offs", r.won > 0 ? `Scratched ${r.tickets}. Won ${fmtMoney(r.won)} (spent ${fmtMoney(r.spent)}).` : `Scratched ${r.tickets}. Nothing.`, "🎟️", r.won > r.spent ? "good" : "bad");
    },
  },
  {
    id: "lot-draw",
    label: "Weekly draw",
    emoji: "🎱",
    group: "lottery",
    minAge: 18,
    perYear: 12,
    cost: DRAW_PRICE,
    run: (ctx) => {
      const n = num(ctx.vars.n, 1) === 10 ? 10 : 1;
      const r = buyDrawTickets(ctx.s, n);
      if (!r) return notify(ctx.s, "Weekly draw", `Need ${fmtMoney(DRAW_PRICE * n)}`, "🎱");
      const t = `${r.tickets} ticket${r.tickets > 1 ? "s" : ""}`;
      if (!r.jackpot) notify(ctx.s, "Weekly draw", r.won > 0 ? `${t}. Won ${fmtMoney(r.won)}.` : `${t}. No luck this week.`, "🎱", r.won > r.spent ? "good" : "bad");
    },
  },
  {
    id: "lot-pool",
    label: "Join a lottery pool",
    emoji: "🤝",
    group: "lottery",
    minAge: 18,
    perYear: 1,
    cost: POOL_BUYIN,
    run: (ctx) => {
      const r = joinPool(ctx.s);
      if (r && !r.jackpot) notify(ctx.s, "Lottery pool", `${r.members} people chipped in. My share: ${fmtMoney(r.share)}.`, "🤝", r.share > POOL_BUYIN ? "good" : "neutral");
    },
  },
]);

// =====================================================================
// TRAVEL
// =====================================================================

export interface Destination {
  id: string;
  name: string;
  emoji: string;
  cost: number;
  joy: [number, number];
  good: string[];
  bad: { text: string; effects: Effect[] }[];
}

export const DESTINATIONS: Destination[] = [
  {
    id: "cabin", name: "Lakeside cabin", emoji: "🛶", cost: 600, joy: [5, 10],
    good: ["I spent a week at a lake cabin with no signal. I read two books and talked to a loon.", "Cabin week: campfires, canoes and the best sleep of my life."],
    bad: [{ text: "Mosquitoes ate me alive at the cabin. I looked like a connect-the-dots puzzle.", effects: [{ stat: "looks", d: [-2, -1] }] }],
  },
  {
    id: "vegas", name: "Las Vegas", emoji: "🎲", cost: 2_000, joy: [6, 12],
    good: ["Vegas! I saw a show with acrobats, a magician and, somehow, a tiger.", "I spent a weekend in Vegas and left with exactly the money I came with. A miracle."],
    bad: [{ text: "Vegas happened to me. My wallet will need therapy.", effects: [{ fn: ({ s }) => addMoney(s, -Math.min(Math.max(0, s.player.money), int(s, 400, 1500))) }] }],
  },
  {
    id: "marrakesh", name: "Marrakesh", emoji: "🕌", cost: 2_800, joy: [8, 14],
    good: ["I got lost in the Marrakesh souks on purpose and found the best mint tea of my life.", "I haggled for a rug in Marrakesh for an hour. I lost, but the rug is beautiful."],
    bad: [{ text: "A friendly stranger in Marrakesh gave me a 'free' tour. It was not free.", effects: [{ fn: ({ s }) => addMoney(s, -Math.min(Math.max(0, s.player.money), int(s, 60, 200))) }] }],
  },
  {
    id: "cruise", name: "Caribbean cruise", emoji: "🛳️", cost: 3_200, joy: [8, 15],
    good: ["I spent a week on a cruise ship eating at the buffet like it was my job.", "Cruise life: sunsets, steel drums and a towel folded into a swan every night."],
    bad: [{ text: "Half the ship caught a stomach bug. Including me.", effects: [{ disease: "foodpoison" }, { stat: "happiness", d: [-4, -1] }] }],
  },
  {
    id: "bali", name: "Bali", emoji: "🌺", cost: 3_800, joy: [9, 16],
    good: ["I learned to surf in Bali. Well, I learned to fall off a board gracefully.", "Rice terraces, temples and a monkey that stole my sunglasses. Ten out of ten."],
    bad: [{ text: "A monkey in Bali stole my phone and I never saw it again.", effects: [{ stat: "happiness", d: [-4, -1] }] }],
  },
  {
    id: "paris", name: "Paris", emoji: "🗼", cost: 4_000, joy: [9, 16],
    good: ["I ate croissants in Paris every single morning and regret nothing.", "I wandered Paris museums until my feet gave out, then wandered some more."],
    bad: [{ text: "A pickpocket in Paris got my wallet before I finished my first espresso.", effects: [{ fn: ({ s }) => addMoney(s, -Math.min(Math.max(0, s.player.money), int(s, 200, 800))) }] }],
  },
  {
    id: "iceland", name: "Iceland road trip", emoji: "🌋", cost: 4_500, joy: [10, 17],
    good: ["I saw the northern lights in Iceland and cried in a rental car.", "Waterfalls, geysers, black sand beaches. Iceland is showing off."],
    bad: [{ text: "My rental car got stuck in an Icelandic snowdrift and a farmer towed me out with a tractor.", effects: [{ stat: "happiness", d: [-3, 1] }] }],
  },
  {
    id: "kyoto", name: "Kyoto", emoji: "⛩️", cost: 5_500, joy: [10, 18],
    good: ["I walked through a thousand red gates in Kyoto and felt very small in a nice way.", "I ate my body weight in noodles in Kyoto and wore a robe at a hot-spring inn."],
    bad: [{ text: "I bowed so enthusiastically in Kyoto that I headbutted a door frame.", effects: [{ stat: "health", d: [-3, -1] }] }],
  },
  {
    id: "patagonia", name: "Patagonia trek", emoji: "🏔️", cost: 6_500, joy: [10, 18],
    good: ["I trekked through Patagonia under glaciers the color of mouthwash. Unreal.", "Patagonia: wind, mountains and the best camp-stove pasta ever made."],
    bad: [{ text: "I twisted an ankle on a Patagonian trail and got carried out by a horse.", effects: [{ stat: "health", d: [-8, -3] }] }],
  },
  {
    id: "alps", name: "Alpine ski trip", emoji: "⛷️", cost: 7_500, joy: [10, 18],
    good: ["I skied the Alps and only fell down the beginner slope twice.", "Fondue, snow and a hot chocolate so thick a spoon stood up in it."],
    bad: [{ text: "I took on a black-diamond run in the Alps. The run won.", effects: [{ disease: "brokenarm" }, { stat: "happiness", d: [-4, -1] }] }],
  },
  {
    id: "safari", name: "Savanna safari", emoji: "🦒", cost: 9_000, joy: [12, 20],
    good: ["I saw a lion yawn from twenty feet away. My heart is still racing.", "A giraffe looked directly into my soul on safari. I think we bonded."],
    bad: [{ text: "Our safari jeep got a flat tire next to a very curious elephant.", effects: [{ stat: "happiness", d: [-2, 3] }] }],
  },
  {
    id: "maldives", name: "Maldives overwater villa", emoji: "🏝️", cost: 18_000, joy: [14, 22],
    good: ["I slept over the ocean in the Maldives. Fish said hi through the glass floor.", "Maldives: I did nothing for a week, beautifully."],
    bad: [{ text: "I got the worst sunburn of my life in the Maldives. I'm now a lobster.", effects: [{ stat: "health", d: [-3, -1] }, { stat: "looks", d: [-2, -1] }] }],
  },
  {
    id: "antarctica", name: "Antarctic expedition", emoji: "🐧", cost: 30_000, joy: [15, 24],
    good: ["I stood in Antarctica surrounded by penguins who did not care about me at all. Perfect.", "I took a polar plunge in Antarctica. I have never been so awake."],
    bad: [{ text: "Seasickness on the way to Antarctica was my whole personality for three days.", effects: [{ stat: "health", d: [-4, -1] }] }],
  },
  {
    id: "orbit", name: "Suborbital space hop", emoji: "🚀", cost: 450_000, joy: [20, 30],
    good: ["I floated in zero gravity for four minutes and saw the curve of the Earth. Everything is different now.", "I went to the edge of space. The souvenir mug was $90 and I bought three."],
    bad: [{ text: "I threw up in zero gravity. It went everywhere. Still worth it.", effects: [{ stat: "happiness", d: [-3, 0] }] }],
  },
];

/** Countries that turn away immigrants with a criminal record. */
export const STRICT_IMMIGRATION = ["us", "ca", "au", "jp", "uk", "no", "se", "kr", "sa", "nl"];

export function emigrateFee(countryId: string): number {
  const c = countryById(countryId);
  return Math.round((2_000 + 13_000 * c.wealth) / 100) * 100;
}

/** Why I can't move to a country (or false). */
export function emigrateBlocked(s: GameState, countryId: string): string | false {
  const p = s.player;
  if (p.prison) return "Not while locked up";
  if (p.age < 18) return "Age 18+";
  const c = COUNTRIES.find((x) => x.id === countryId);
  if (!c) return "Unknown country";
  if (c.id === p.country) return "I already live here";
  if (p.royalty?.onThrone) return "A ruling monarch can't just move away";
  if (p.criminalRecord.length && STRICT_IMMIGRATION.includes(c.id)) return "Visa denied: criminal record";
  const fee = emigrateFee(c.id);
  if (p.money < fee) return `Need ${fmtMoney(fee)}`;
  return false;
}

reg([
  {
    id: "trav-vacation",
    label: "Take a vacation",
    emoji: "🧳",
    group: "travel",
    minAge: 18,
    perYear: 2,
    disabled: ({ p }) => (p.money < DESTINATIONS[0].cost ? `Need ${fmtMoney(DESTINATIONS[0].cost)}` : false),
    run: (ctx) => {
      const { s, p } = ctx;
      let d = DESTINATIONS.find((x) => x.id === ctx.vars.dest);
      if (!d) {
        const affordable = DESTINATIONS.filter((x) => x.cost <= p.money);
        d = affordable.length ? pick(s, affordable) : undefined;
      }
      if (!d) return notify(s, "Vacation", "I can't afford a trip right now.", "🧳");
      if (p.money < d.cost) return notify(s, "Vacation", `Need ${fmtMoney(d.cost)} for ${d.name}.`, "🧳");
      count(s, "vacations");
      p.flags.lastVacation = d.name;
      const visited = String(p.flags.placesVisited ?? "");
      if (!visited.split(",").includes(d.id)) p.flags.placesVisited = visited ? `${visited},${d.id}` : d.id;
      const n = bump(s, "trav:vacation");
      const m = diminish(n);
      const joy = Math.max(1, Math.round(int(s, d.joy[0], d.joy[1]) * m));
      if (chance(s, 0.2)) {
        const bad = pick(s, d.bad);
        result(ctx, {
          title: d.name,
          emoji: d.emoji,
          tone: "neutral",
          text: `${bad.text} Still, a trip is a trip.`,
          effects: [{ money: -d.cost }, { stat: "happiness", d: Math.round(joy * 0.5) }, destress(5, 10), ...bad.effects],
        });
        return;
      }
      if (chance(s, 0.12)) {
        const name = meetFriend(s);
        if (name) {
          result(ctx, {
            title: d.name,
            emoji: d.emoji,
            tone: "good",
            text: `${pick(s, d.good)} I also met a fellow traveler, ${name}, and we kept in touch.`,
            effects: [{ money: -d.cost }, { stat: "happiness", d: joy }, { stat: "health", d: [0, 2] }, destress(10, 25)],
          });
          return;
        }
      }
      result(ctx, {
        title: d.name,
        emoji: d.emoji,
        tone: "good",
        text: pick(s, d.good),
        effects: [{ money: -d.cost }, { stat: "happiness", d: joy }, { stat: "health", d: [0, 2] }, destress(10, 25)],
      });
    },
  },
  {
    id: "trav-emigrate",
    label: "Emigrate",
    emoji: "🌍",
    group: "travel",
    minAge: 18,
    perYear: 1,
    disabled: ({ s }) =>
      COUNTRIES.some((c) => !emigrateBlocked(s, c.id)) ? false : s.player.royalty?.onThrone ? "A ruling monarch can't just move away" : "Can't afford to move anywhere",
    run: (ctx) => {
      const { s, p } = ctx;
      let target = COUNTRIES.find((c) => c.id === ctx.vars.country);
      if (!target) {
        const ok = COUNTRIES.filter((c) => !emigrateBlocked(s, c.id));
        target = ok.length ? pick(s, ok) : undefined;
      }
      if (!target) return notify(s, "Emigrate", "No country will have me right now.", "🌍");
      const why = emigrateBlocked(s, target.id);
      if (why) return notify(s, "Emigrate", why, target.flag);
      const city = target.cities.includes(String(ctx.vars.city)) ? String(ctx.vars.city) : pick(s, target.cities);
      const fee = emigrateFee(target.id);
      const from = countryById(p.country);
      if (!p.flags.homeCountry) p.flags.homeCountry = p.country;
      p.country = target.id;
      p.city = city;
      count(s, "emigrations");
      p.flags.emigratedAge = p.age;
      let jobLine = "";
      if (p.career?.track && ["politics", "military", "royalty", "hustle", "astronaut"].includes(p.career.track)) {
        jobLine = ` I had to give up my post as ${p.career.title.toLowerCase()}. You can't hold office from abroad.`;
        endCareer(s, "quit");
      } else if (p.career && !p.career.track) {
        if (chance(s, 0.4)) jobLine = " My company agreed to transfer me. Smooth.";
        else {
          jobLine = ` I had to leave my job as a ${p.career.title.toLowerCase()} behind.`;
          p.career = null;
        }
      }
      for (const f of friends(s)) f.relationship = clamp(f.relationship - int(s, 5, 15));
      result(ctx, {
        title: "New country",
        emoji: target.flag,
        tone: "major",
        text: `I packed my life into suitcases and moved from ${from.name} to ${city}, ${target.name}.${jobLine}`,
        effects: [{ money: -fee }, { stat: "happiness", d: [-4, 12] }],
      });
    },
  },
]);

// =====================================================================
// LICENSES
// =====================================================================

export function pilotOdds(p: Player): number {
  return clamp(0.3 + p.stats.smarts / 200 + p.hidden.discipline / 300, 0.2, 0.92);
}
export function boatOdds(p: Player): number {
  return clamp(0.7 + p.stats.smarts / 400, 0.5, 0.95);
}
export function motoOdds(p: Player): number {
  return clamp(0.55 + p.hidden.athleticism / 400 + (p.driversLicense ? 0.15 : 0), 0.4, 0.92);
}

function licenseTest(ctx: Ctx, cost: number, opts: { flag: string; name: string; emoji: string; odds: number; pass: string; fail: string[] }) {
  const { s, p } = ctx;
  count(s, `${opts.flag}Attempts`);
  if (chance(s, opts.odds)) {
    p.flags[opts.flag] = true;
    result(ctx, { title: opts.name, emoji: opts.emoji, tone: "good", text: opts.pass, effects: [...pay(cost), { stat: "happiness", d: [4, 9] }] });
  } else {
    result(ctx, { title: opts.name, emoji: "❌", tone: "bad", text: pick(s, opts.fail), effects: [...pay(cost), { stat: "happiness", d: [-4, -1] }] });
  }
}

reg([
  {
    id: "lic-driver-start",
    label: "Driver's test",
    emoji: "🚗",
    group: "licenses-driver",
    minAge: 16,
    perYear: 3,
    cost: (s) => (counter(s, "driverAttempts") > 0 ? DRIVING_RETAKE_FEE : 0),
    disabled: ({ s, p }) => (p.driversLicense ? "Already licensed" : activeTest(s).length ? "Test in progress" : false),
    run: (ctx, cost) => {
      const { s, p } = ctx;
      if (cost > 0) addMoney(s, -cost);
      count(s, "driverAttempts");
      p.flags.drivingTest = pickTestQuestions(s).join(",");
    },
  },
  {
    id: "lic-driver-submit",
    label: "Submit driver's test",
    emoji: "📝",
    group: "licenses-driver",
    minAge: 16,
    disabled: ({ s }) => (activeTest(s).length ? false : "No test in progress"),
    run: (ctx) => {
      const { s, p } = ctx;
      const ids = activeTest(s);
      const answers = parseAnswers(ctx.vars.answers, ids.length);
      const g = gradeDrivingTest(ids, answers);
      delete p.flags.drivingTest;
      p.flags.drivingLastScore = `${g.correct}/${g.total}`;
      if (g.passed) {
        p.driversLicense = true;
        result(ctx, {
          title: "LICENSED!",
          emoji: "🚗",
          tone: "major",
          text: `I scored ${g.correct}/${g.total} on my driver's test and passed! The license photo is tragic, but the freedom is real.`,
          effects: [{ stat: "happiness", d: [6, 12] }],
        });
      } else {
        result(ctx, {
          title: "Driver's test",
          emoji: "❌",
          tone: "bad",
          text: `I scored ${g.correct}/${g.total} on my driver's test. The examiner wrote something on her clipboard and sighed.`,
          effects: [{ stat: "happiness", d: [-5, -2] }],
        });
      }
    },
  },
  {
    id: "lic-moto",
    label: "Motorcycle license",
    emoji: "🏍️",
    group: "licenses",
    minAge: 16,
    perYear: 2,
    cost: 150,
    odds: (s) => `${Math.round(motoOdds(s.player) * 100)}% pass`,
    disabled: ({ p }) => (p.flags.motoLicense ? "Already licensed" : false),
    run: (ctx, cost) =>
      licenseTest(ctx, cost, {
        flag: "motoLicense",
        name: "Motorcycle license",
        emoji: "🏍️",
        odds: motoOdds(ctx.p),
        pass: "I passed my motorcycle test. Leather jacket: purchased. Personality: changed.",
        fail: ["I dropped the motorcycle in the cone course. Gently. Still a fail.", "I forgot which hand was the brake. The examiner did not."],
      }),
  },
  {
    id: "lic-boat",
    label: "Boating license",
    emoji: "🚤",
    group: "licenses",
    minAge: 16,
    perYear: 2,
    cost: 350,
    odds: (s) => `${Math.round(boatOdds(s.player) * 100)}% pass`,
    disabled: ({ p }) => (p.flags.boatLicense ? "Already licensed" : false),
    run: (ctx, cost) =>
      licenseTest(ctx, cost, {
        flag: "boatLicense",
        name: "Boating license",
        emoji: "🚤",
        odds: boatOdds(ctx.p),
        pass: "I passed my boating exam. I now say 'starboard' in everyday conversation.",
        fail: ["I docked the boat directly INTO the dock. That's apparently a fail.", "I couldn't tie a single knot under pressure."],
      }),
  },
  {
    id: "lic-pilot",
    label: "Pilot license",
    emoji: "🛩️",
    group: "licenses",
    minAge: 18,
    perYear: 2,
    cost: 12_000,
    odds: (s) => `${Math.round(pilotOdds(s.player) * 100)}% pass`,
    disabled: ({ p }) => (p.flags.pilotLicense ? "Already licensed" : p.stats.smarts < 35 ? "Smarts 35%+" : false),
    run: (ctx, cost) =>
      licenseTest(ctx, cost, {
        flag: "pilotLicense",
        name: "Pilot license",
        emoji: "🛩️",
        odds: pilotOdds(ctx.p),
        pass: "I logged my flight hours and passed my checkride. I am legally allowed to fly a plane. Terrifying for everyone.",
        fail: ["I bounced the landing so hard the examiner's coffee hit the ceiling. Failed.", "I got lost on my cross-country flight and landed at the wrong airport."],
      }),
  },
]);

// =====================================================================
// YEARLY (order 80, misc)
// =====================================================================

registerYearly({
  id: "activities",
  order: 80,
  run: (s) => {
    rollJackpot(s);
    payAnnuity(s);
    const p = s.player;
    // an abandoned driving test expires
    if (activeTest(s).length && chance(s, 0.5)) delete p.flags.drivingTest;
    // diets wear off
    if (p.flags.diet && chance(s, 0.4)) delete p.flags.diet;
    // gambling habit: lots of bets + low willpower
    if (counter(s, "gambles") >= 40 && p.hidden.willpower < 45 && !p.flags.gamblingHabit) {
      p.flags.gamblingHabit = true;
      log(s, "🎲 I've been gambling a lot. Like, a lot a lot. Something to keep an eye on.", "bad");
    }
  },
});
