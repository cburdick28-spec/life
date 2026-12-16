// Start a Movement: a satirical, non-religious commune builder. All names and doctrines are original.
// State lives in player.flags (all primitives):
//   mvName, mvDoctrines ("id,id"), mvFollowers, mvDevotion (0-100), mvScandal (0-100),
//   mvCommune (0-4), mvYears, mvNameOpts ("a|b|c"), mvDocOpts ("id,id,id,id"), movementsFounded (lifetime)
import { addMoney, clamp, count, fmtMoney, log } from "@/engine/core";
import { notify, result } from "@/engine/effects";
import { queueEvent } from "@/engine/events";
import { registerActions, registerEvents, registerYearly } from "@/engine/registry";
import { chance, int, pick, rand, shuffle } from "@/engine/rng";
import type { ActionDef, Ctx, GameState, Player } from "@/engine/types";

// ---------------------------------------------------------------------
// data
// ---------------------------------------------------------------------

export interface Doctrine {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
  /** multiplies yearly recruiting */
  recruit?: number;
  /** multiplies donations */
  donate?: number;
  /** extra scandal per year */
  scandal?: number;
  /** extra devotion per year */
  devotion?: number;
}

export const DOCTRINES: Doctrine[] = [
  { id: "mondays", name: "Ban Mondays", emoji: "📅", blurb: "The week starts on Tuesday. Always has.", recruit: 1.3 },
  { id: "microwave", name: "Worship the Microwave", emoji: "📡", blurb: "It hums. It warms. It knows.", devotion: 4, scandal: 2 },
  { id: "naps", name: "Mandatory Naps", emoji: "😴", blurb: "Two per day, minimum. Three on holidays.", recruit: 1.2, donate: 0.9 },
  { id: "dessert", name: "Dessert Comes First", emoji: "🍰", blurb: "Life is short. Eat the cake.", recruit: 1.25 },
  { id: "questions", name: "Speak Only in Questions", emoji: "❓", blurb: "Isn't that obvious?", devotion: 5, recruit: 0.85 },
  { id: "pigeons", name: "Respect the Pigeons", emoji: "🐦", blurb: "They were here first. They will be here last.", devotion: 3 },
  { id: "tithe", name: "Generosity Is Mandatory", emoji: "💰", blurb: "Give until it's fun. Then give more.", donate: 1.8, scandal: 6 },
  { id: "hottub", name: "The Communal Hot Tub", emoji: "♨️", blurb: "All problems dissolve at 40 degrees.", recruit: 1.15, scandal: 3 },
  { id: "plants", name: "Name Every Houseplant", emoji: "🪴", blurb: "Gerald the fern deserves dignity.", devotion: 2, recruit: 1.1 },
  { id: "beige", name: "Beige Is the Only Color", emoji: "🟫", blurb: "Distraction-free living. Very calming.", devotion: 4, recruit: 0.9 },
  { id: "karaoke", name: "Ceremonial Karaoke", emoji: "🎤", blurb: "Every Thursday. Attendance is spiritual.", recruit: 1.2, devotion: 2 },
  { id: "noshoes", name: "Shoes Are a Prison", emoji: "🦶", blurb: "Feel the earth. Ignore the gravel.", devotion: 3, scandal: 1 },
  { id: "moon", name: "The Moon Owes Us Money", emoji: "🌕", blurb: "Collections begin soon.", donate: 1.3, scandal: 4 },
  { id: "spreadsheets", name: "Everything Goes in a Spreadsheet", emoji: "📊", blurb: "Feelings included. Color-coded.", donate: 1.2, devotion: 1 },
];

const NAME_A = ["Order", "Society", "Collective", "Circle", "League", "Fellowship", "Institute", "Union", "Assembly", "Guild"];
const NAME_B = ["Radiant", "Unbothered", "Eternal", "Glorious", "Slightly Damp", "Hydrated", "Velvet", "Infinite", "Sleepy", "Luminous", "Crunchy", "Ascended"];
const NAME_C = ["Toaster", "Crouton", "Lanyard", "Houseplant", "Thursday", "Spreadsheet", "Sock", "Teaspoon", "Pigeon", "Waffle", "Bubble Wrap", "Lamp"];

export const COMMUNES = [
  { name: "No base yet", emoji: "🏕️", cost: 0, donate: 1, cap: 60 },
  { name: "Tent Circle", emoji: "⛺", cost: 20_000, donate: 1.2, cap: 250 },
  { name: "Converted Farmhouse", emoji: "🏚️", cost: 150_000, donate: 1.5, cap: 1_500 },
  { name: "Gated Compound", emoji: "🏘️", cost: 900_000, donate: 2, cap: 10_000 },
  { name: "Hilltop Citadel", emoji: "🏰", cost: 5_000_000, donate: 2.8, cap: 100_000 },
];

export const RITUALS = [
  { id: "chant", name: "Sunrise Chanting", emoji: "🌅", devotion: [4, 9] as [number, number], scandal: [0, 3] as [number, number], text: "We chanted at sunrise until the neighbors started chanting back. Unclear if in support." },
  { id: "potluck", name: "Sacred Potluck", emoji: "🥘", devotion: [3, 7] as [number, number], scandal: [0, 1] as [number, number], text: "We held a sacred potluck. Someone brought a casserole shaped like my face." },
  { id: "robes", name: "Matching Robes Day", emoji: "🥻", devotion: [5, 10] as [number, number], scandal: [2, 6] as [number, number], text: "Everyone wore matching robes to the grocery store. The cashier called her manager." },
  { id: "bonfire", name: "Bonfire Confessions", emoji: "🔥", devotion: [6, 12] as [number, number], scandal: [3, 9] as [number, number], text: "We confessed our secrets around a bonfire. I now know far too much about everyone." },
  { id: "silence", name: "Week of Silence", emoji: "🤫", devotion: [3, 8] as [number, number], scandal: [0, 2] as [number, number], text: "We held a week of silence. Productivity soared. Nobody knows why." },
];

export const doctrineById = (id: string) => DOCTRINES.find((d) => d.id === id);

// ---------------------------------------------------------------------
// state helpers
// ---------------------------------------------------------------------

export interface Movement {
  name: string;
  doctrines: Doctrine[];
  followers: number;
  devotion: number;
  scandal: number;
  commune: number;
  years: number;
}

const n0 = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function movementOf(p: Player): Movement | null {
  if (typeof p.flags.mvName !== "string" || !p.flags.mvName) return null;
  const ids = typeof p.flags.mvDoctrines === "string" ? p.flags.mvDoctrines.split(",") : [];
  return {
    name: p.flags.mvName,
    doctrines: ids.map(doctrineById).filter((d): d is Doctrine => !!d),
    followers: Math.max(0, Math.floor(n0(p.flags.mvFollowers))),
    devotion: clamp(n0(p.flags.mvDevotion)),
    scandal: clamp(n0(p.flags.mvScandal)),
    commune: clamp(Math.floor(n0(p.flags.mvCommune)), 0, COMMUNES.length - 1),
    years: n0(p.flags.mvYears),
  };
}

function save(p: Player, m: Partial<Movement>) {
  if (m.followers !== undefined) p.flags.mvFollowers = Math.max(0, Math.floor(m.followers));
  if (m.devotion !== undefined) p.flags.mvDevotion = clamp(Math.round(m.devotion));
  if (m.scandal !== undefined) p.flags.mvScandal = clamp(Math.round(m.scandal));
  if (m.commune !== undefined) p.flags.mvCommune = m.commune;
  if (m.years !== undefined) p.flags.mvYears = m.years;
}

const mult = (m: Movement, key: "recruit" | "donate") => m.doctrines.reduce((a, d) => a * (d[key] ?? 1), 1);
const docSum = (m: Movement, key: "scandal" | "devotion") => m.doctrines.reduce((a, d) => a + (d[key] ?? 0), 0);

/** Name options and doctrine options are rolled by the engine, then shown in the UI. */
export function rollFoundingOptions(s: GameState) {
  const names = new Set<string>();
  let guard = 0;
  while (names.size < 3 && guard++ < 30) names.add(`The ${pick(s, NAME_B)} ${pick(s, NAME_A)} of the ${pick(s, NAME_C)}`);
  s.player.flags.mvNameOpts = [...names].join("|");
  s.player.flags.mvDocOpts = shuffle(s, DOCTRINES.map((d) => d.id)).slice(0, 6).join(",");
}

export function foundingOptions(p: Player): { names: string[]; doctrines: Doctrine[] } {
  const names = typeof p.flags.mvNameOpts === "string" && p.flags.mvNameOpts ? p.flags.mvNameOpts.split("|") : [];
  const docs = typeof p.flags.mvDocOpts === "string" && p.flags.mvDocOpts ? p.flags.mvDocOpts.split(",").map(doctrineById).filter((d): d is Doctrine => !!d) : [];
  return { names, doctrines: docs };
}

export const FOUNDING_COST = 1_000;

/** Found a movement. Returns false if anything is invalid. */
export function foundMovement(s: GameState, name: string, d1: string, d2: string): boolean {
  const p = s.player;
  if (movementOf(p) || p.prison || p.age < 21 || p.money < FOUNDING_COST) return false;
  const cleanName = name.trim().slice(0, 60);
  if (!cleanName || d1 === d2 || !doctrineById(d1) || !doctrineById(d2)) return false;
  addMoney(s, -FOUNDING_COST);
  p.flags.mvName = cleanName;
  p.flags.mvDoctrines = `${d1},${d2}`;
  save(p, { followers: int(s, 2, 5) + Math.floor(p.hidden.charisma / 25), devotion: 55, scandal: 0, commune: 0, years: 0 });
  delete p.flags.mvNameOpts;
  delete p.flags.mvDocOpts;
  count(s, "movementsFounded");
  return true;
}

/** Yearly + action recruiting: charisma-driven, boosted by fame and doctrines, capped by the commune. */
export function recruitRoll(s: GameState, m: Movement, effort = 1): number {
  const p = s.player;
  const base = 2 + p.hidden.charisma / 8 + p.fame.fame / 6 + Math.sqrt(m.followers) * 1.2;
  const raw = base * mult(m, "recruit") * effort * (0.5 + rand(s));
  const room = Math.max(0, COMMUNES[m.commune].cap - m.followers);
  return Math.max(0, Math.min(room, Math.round(raw)));
}

/** Donations per year: followers x devotion x commune x doctrines. */
export function donationsFor(m: Movement): number {
  return Math.round(m.followers * 40 * (m.devotion / 100) * COMMUNES[m.commune].donate * mult(m, "donate"));
}

export function disband(s: GameState, reason: string) {
  const p = s.player;
  for (const k of ["mvName", "mvDoctrines", "mvFollowers", "mvDevotion", "mvScandal", "mvCommune", "mvYears", "mvNameOpts", "mvDocOpts"]) delete p.flags[k];
  p.flags.formerLeader = true;
  log(s, reason, "major");
}

// ---------------------------------------------------------------------
// actions
// ---------------------------------------------------------------------

const lead = (ctx: Ctx) => movementOf(ctx.p);
const guard = (extra?: (ctx: Ctx, m: Movement) => string | false) => (ctx: Ctx) => {
  if (ctx.p.prison) return "Not while locked up";
  const m = lead(ctx);
  if (!m) return "I don't lead a movement";
  return extra ? extra(ctx, m) : false;
};

const ACTIONS: ActionDef[] = [
  {
    id: "movement-options",
    label: "Brainstorm a movement",
    emoji: "💡",
    group: "movement-setup",
    minAge: 21,
    disabled: ({ p }) => (p.prison ? "Not while locked up" : movementOf(p) ? "Already leading one" : false),
    run: ({ s }) => rollFoundingOptions(s),
  },
  {
    id: "movement-found",
    label: "Found the movement",
    emoji: "🕯️",
    group: "movement-setup",
    minAge: 21,
    disabled: ({ p }) => (p.prison ? "Not while locked up" : movementOf(p) ? "Already leading one" : p.money < FOUNDING_COST ? `Need ${fmtMoney(FOUNDING_COST)}` : false),
    run: (ctx) => {
      const { s, p } = ctx;
      if (!foundingOptions(p).names.length) rollFoundingOptions(s);
      const opts = foundingOptions(p);
      const name = typeof ctx.vars.name === "string" && ctx.vars.name ? ctx.vars.name : pick(s, opts.names);
      let d1 = String(ctx.vars.d1 ?? "");
      let d2 = String(ctx.vars.d2 ?? "");
      if (!doctrineById(d1) || !doctrineById(d2) || d1 === d2) {
        const two = shuffle(s, (opts.doctrines.length >= 2 ? opts.doctrines : DOCTRINES).map((d) => d.id)).slice(0, 2);
        [d1, d2] = two;
      }
      if (!foundMovement(s, name, d1, d2)) return notify(s, "Start a Movement", "That didn't work. Check the name and pick two different doctrines.", "🕯️");
      const m = movementOf(p);
      result(ctx, {
        title: "A MOVEMENT IS BORN",
        emoji: "🕯️",
        tone: "major",
        text: `I founded ${name}. Our sacred principles: ${m?.doctrines.map((d) => d.name).join(" and ")}. ${m?.followers ?? 0} people showed up to the first meeting, mostly for the snacks.`,
        effects: [{ stat: "happiness", d: [4, 10] }],
      });
    },
  },
  {
    id: "movement-recruit",
    label: "Recruit followers",
    emoji: "📣",
    group: "movement",
    minAge: 21,
    perYear: 2,
    disabled: guard((_c, m) => (m.followers >= COMMUNES[m.commune].cap ? "Full! Upgrade the commune" : false)),
    run: (ctx) => {
      const { s, p } = ctx;
      const m = lead(ctx);
      if (!m) return;
      const gained = recruitRoll(s, m, 1);
      save(p, { followers: m.followers + gained, scandal: m.scandal + (gained > 30 ? int(s, 1, 4) : 0) });
      const how = pick(s, [
        "I handed out flyers outside a farmers market",
        "I gave a passionate speech on a park bench",
        "I posted a very earnest video at 3 a.m.",
        "I set up a free lemonade stand with pamphlets",
      ]);
      result(ctx, {
        title: m.name,
        emoji: "📣",
        tone: gained > 0 ? "good" : "neutral",
        text: gained > 0 ? `${how}. ${gained} new follower${gained === 1 ? "" : "s"} joined ${m.name}.` : `${how}. Nobody joined. A dog seemed interested.`,
        effects: [{ hidden: "charisma", d: [0, 1] }],
      });
    },
  },
  {
    id: "movement-ritual",
    label: "Hold a ritual",
    emoji: "🔥",
    group: "movement",
    minAge: 21,
    perYear: 2,
    disabled: guard(),
    run: (ctx) => {
      const { s, p } = ctx;
      const m = lead(ctx);
      if (!m) return;
      const r = RITUALS.find((x) => x.id === ctx.vars.ritual) ?? pick(s, RITUALS);
      const dv = int(s, r.devotion[0], r.devotion[1]);
      const sc = int(s, r.scandal[0], r.scandal[1]);
      save(p, { devotion: m.devotion + dv, scandal: m.scandal + sc });
      count(s, "rituals");
      result(ctx, {
        title: r.name,
        emoji: r.emoji,
        tone: "good",
        text: `${r.text} (Devotion +${dv}${sc ? `, scandal +${sc}` : ""})`,
        effects: [{ stat: "happiness", d: [2, 6] }],
      });
    },
  },
  {
    id: "movement-commune",
    label: "Upgrade the commune",
    emoji: "🏗️",
    group: "movement",
    minAge: 21,
    perYear: 1,
    disabled: guard(({ p }, m) => {
      const next = COMMUNES[m.commune + 1];
      if (!next) return "Already a citadel";
      return p.money < next.cost ? `Need ${fmtMoney(next.cost)}` : false;
    }),
    run: (ctx) => {
      const { s, p } = ctx;
      const m = lead(ctx);
      if (!m) return;
      const next = COMMUNES[m.commune + 1];
      if (!next || p.money < next.cost) return;
      save(p, { commune: m.commune + 1, devotion: m.devotion + int(s, 5, 12) });
      result(ctx, {
        title: next.name,
        emoji: next.emoji,
        tone: "major",
        text: `${m.name} moved into a ${next.name.toLowerCase()}. Room for ${next.cap.toLocaleString("en-US")} believers and one very nice welcome mat.`,
        effects: [{ money: -next.cost }, { stat: "happiness", d: [3, 7] }],
      });
    },
  },
  {
    id: "movement-laylow",
    label: "Lay low",
    emoji: "🫥",
    group: "movement",
    minAge: 21,
    perYear: 1,
    disabled: guard((_c, m) => (m.scandal <= 0 ? "No heat right now" : false)),
    run: (ctx) => {
      const { s, p } = ctx;
      const m = lead(ctx);
      if (!m) return;
      const drop = int(s, 15, 30);
      save(p, { scandal: m.scandal - drop, devotion: m.devotion - int(s, 2, 6) });
      result(ctx, {
        title: "Laying low",
        emoji: "🫥",
        tone: "neutral",
        text: `We canceled the robes, stopped chanting in public and hosted a very normal bake sale. Scandal -${drop}.`,
        effects: [],
      });
    },
  },
  {
    id: "movement-disband",
    label: "Disband the movement",
    emoji: "🧹",
    group: "movement",
    minAge: 21,
    disabled: guard(),
    run: (ctx) => {
      const { s } = ctx;
      const m = lead(ctx);
      if (!m) return;
      disband(s, `I disbanded ${m.name}. ${m.followers.toLocaleString("en-US")} followers had to find new hobbies.`);
      result(ctx, {
        title: "Disbanded",
        emoji: "🧹",
        tone: "neutral",
        text: pick(s, ["I sent everyone home with a tote bag. It's over.", "I turned the commune lights off for the last time. Somebody was still chanting in the barn."]),
        effects: [{ stat: "happiness", d: [-6, 4] }, { hidden: "karma", d: [0, 3] }],
      });
    },
  },
];
registerActions(ACTIONS);

// ---------------------------------------------------------------------
// events (popups queued by the yearly system)
// ---------------------------------------------------------------------

const mv = (ctx: Ctx) => movementOf(ctx.p);
const cut = (pct: [number, number]) => ({ fn: (ctx: Ctx) => {
  const m = mv(ctx);
  if (m) save(ctx.p, { followers: Math.round(m.followers * (1 - int(ctx.s, pct[0], pct[1]) / 100)) });
} });
const scandalD = (d: number) => ({ fn: (ctx: Ctx) => {
  const m = mv(ctx);
  if (m) save(ctx.p, { scandal: m.scandal + d });
} });
const devotionD = (d: number) => ({ fn: (ctx: Ctx) => {
  const m = mv(ctx);
  if (m) save(ctx.p, { devotion: m.devotion + d });
} });

registerEvents([
  {
    id: "mv-scandal",
    manual: true,
    tag: "Movement",
    title: "SCANDAL",
    emoji: "📰",
    when: (ctx) => !!mv(ctx),
    text: (ctx) => `A local reporter published an exposé on ${mv(ctx)?.name ?? "my movement"}, calling it 'a timeshare with chanting.' Followers are asking questions.`,
    choices: [
      { label: "Hold a press conference", emoji: "🎙️", outcomes: [
        { weight: (c) => 1 + c.p.hidden.charisma / 40, text: "I gave a dazzling press conference. Half the reporters signed up by the end.", tone: "good", effects: [scandalD(-15), devotionD(5), { fame: [1, 4] }] },
        { weight: 1, text: "I sweated through my robe on live TV. Not a great look.", tone: "bad", effects: [scandalD(10), cut([5, 15])] },
      ] },
      { label: "Blame a rival group", emoji: "👉", outcomes: [
        { weight: 1, text: "I blamed a rival commune across town. People bought it, mostly.", tone: "neutral", effects: [scandalD(-8), { hidden: "karma", d: [-5, -2] }] },
        { weight: 1, text: "The rival group had receipts. Literal receipts.", tone: "bad", effects: [scandalD(12), cut([10, 20])] },
      ] },
      { label: "Ignore it", emoji: "🙈", outcomes: [
        { weight: 1, text: "I ignored the article. A chunk of my followers did not.", tone: "bad", effects: [cut([8, 18]), scandalD(5)] },
      ] },
    ],
  },
  {
    id: "mv-defector",
    manual: true,
    tag: "Movement",
    title: "DEFECTOR",
    emoji: "📖",
    when: (ctx) => !!mv(ctx),
    text: (ctx) => `One of my most loyal followers quit ${mv(ctx)?.name ?? "the movement"} and announced a tell-all memoir titled 'I Wore Beige For Nothing.'`,
    choices: [
      { label: "Offer a hush payment", emoji: "💸", outcomes: [
        { weight: 3, text: "They took the money and the memoir became a cookbook instead.", tone: "neutral", effects: [{ fn: ({ s }) => addMoney(s, -Math.min(Math.max(0, s.player.money), 25_000)) }, scandalD(-5)] },
        { weight: 1, text: "They took the money AND published the memoir. Chapter 12 is about the hush payment.", tone: "bad", effects: [{ fn: ({ s }) => addMoney(s, -Math.min(Math.max(0, s.player.money), 25_000)) }, scandalD(15), cut([5, 12])] },
      ] },
      { label: "Wish them well", emoji: "🕊️", outcomes: [
        { weight: 1, text: "I wished them well publicly. It made me look surprisingly reasonable.", tone: "good", effects: [{ hidden: "karma", d: [2, 5] }, cut([2, 6])] },
        { weight: 1, text: "The memoir came out. It was a bestseller. My chapter was not flattering.", tone: "bad", effects: [scandalD(10), cut([6, 14])] },
      ] },
    ],
  },
  {
    id: "mv-investigation",
    manual: true,
    tag: "Movement",
    title: "INVESTIGATION",
    emoji: "🕵️",
    when: (ctx) => !!mv(ctx),
    text: (ctx) => `Government investigators showed up at the gates of ${mv(ctx)?.name ?? "my movement"} with a warrant and a lot of clipboards. They want the books.`,
    choices: [
      { label: "Cooperate fully", emoji: "📂", outcomes: [
        { weight: 3, text: "I handed over everything. They found sloppy bookkeeping and a lot of glitter. I paid a fine.", tone: "neutral", effects: [{ fn: ({ s }) => addMoney(s, -Math.min(Math.max(0, s.player.money), 50_000)) }, scandalD(-30), cut([15, 30])] },
        { weight: 1, text: "Cooperating revealed some 'creative' donation accounting. I'm going away for a bit.", tone: "bad", effects: [cut([40, 70]), { prison: [1, 3], crime: "Movement fraud" }] },
      ] },
      { label: "Shred the paperwork", emoji: "🗑️", outcomes: [
        { weight: 1, text: "The shredder jammed with the investigators standing right there. Fraud and obstruction.", tone: "bad", effects: [{ fn: (c) => disband(c.s, "The authorities shut my movement down.") }, { prison: [2, 6], crime: "Fraud and obstruction" }] },
        { weight: 1, text: "Every page went through the shredder before they got inside. Nothing to see here.", tone: "neutral", effects: [scandalD(-20), { hidden: "karma", d: [-8, -4] }] },
      ] },
      { label: "Disband and walk away", emoji: "🚪", outcomes: [
        { weight: 1, text: "I shut everything down before they could. The investigation fizzled out.", tone: "neutral", effects: [{ fn: (c) => disband(c.s, "I dissolved my movement to make an investigation go away.") }] },
      ] },
    ],
  },
  {
    id: "mv-gift",
    manual: true,
    tag: "Movement",
    title: "OFFERING",
    emoji: "🎁",
    when: (ctx) => !!mv(ctx),
    text: (ctx) => `A devoted follower of ${mv(ctx)?.name ?? "my movement"} tried to give me their grandmother's vintage convertible 'for the cause.'`,
    choices: [
      { label: "Accept graciously", emoji: "🙏", outcomes: [
        { weight: 1, text: "I accepted the car. It smells like mothballs and destiny. I sold it.", tone: "good", effects: [{ money: [8_000, 30_000] }, scandalD(4)] },
      ] },
      { label: "Politely refuse", emoji: "🙅", outcomes: [
        { weight: 1, text: "I refused the gift. The follower cried happy tears and recruited three cousins.", tone: "good", effects: [devotionD(6), { hidden: "karma", d: [2, 4] }, { fn: (c) => {
          const m = mv(c);
          if (m) save(c.p, { followers: m.followers + 3 });
        } }] },
      ] },
    ],
  },
]);

// ---------------------------------------------------------------------
// yearly
// ---------------------------------------------------------------------

export function movementYear(s: GameState) {
  const p = s.player;
  const m = movementOf(p);
  if (!m) return;
  const years = m.years + 1;
  // leaderless while I'm locked up
  if (p.prison) {
    const left = Math.min(m.followers, Math.max(1, Math.round(m.followers * (0.15 + rand(s) * 0.2))));
    save(p, { followers: m.followers - left, devotion: m.devotion - int(s, 5, 12), scandal: m.scandal - int(s, 3, 8), years });
    log(s, `🕯️ Without me around, ${left} followers drifted away from ${m.name}.`, "bad");
    if (m.followers - left <= 0) disband(s, `${m.name} quietly dissolved while I was locked up.`);
    return;
  }
  // donations
  const cash = donationsFor(m);
  if (cash > 0) {
    addMoney(s, cash);
    log(s, `🕯️ ${m.name} collected ${fmtMoney(cash)} in donations from ${m.followers.toLocaleString("en-US")} followers.`, "good", { money: cash });
  }
  // organic growth or defections
  let followers = m.followers;
  if (m.devotion >= 35) followers += Math.round(recruitRoll(s, m, 0.5));
  else {
    const lost = Math.round(followers * (0.05 + (35 - m.devotion) / 200));
    followers -= lost;
    if (lost > 0) log(s, `🕯️ Devotion is low. ${lost} followers defected from ${m.name}.`, "bad");
  }
  const devotion = m.devotion - int(s, 2, 7) + docSum(m, "devotion");
  const scandal = m.scandal + int(s, 0, 4) + docSum(m, "scandal") + (followers > 1_000 ? 3 : 0) + (followers > 10_000 ? 4 : 0);
  save(p, { followers, devotion, scandal, years });
  // fame from a big following
  if (followers > 500) p.fame.fame = clamp(p.fame.fame + int(s, 0, followers > 10_000 ? 4 : 2));
  // popups
  const sc = clamp(scandal);
  if (sc >= 70 && chance(s, (sc - 50) / 80)) queueEvent(s, "mv-investigation");
  else if (sc >= 30 && chance(s, sc / 160)) queueEvent(s, "mv-scandal");
  else if (m.devotion < 40 && chance(s, 0.25)) queueEvent(s, "mv-defector");
  else if (m.devotion >= 70 && chance(s, 0.15)) queueEvent(s, "mv-gift");
  if (followers <= 0) disband(s, `The last follower of ${m.name} left. It's just me and the welcome mat now.`);
}

registerYearly({ id: "movement", order: 80, run: movementYear });
