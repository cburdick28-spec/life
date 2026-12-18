// STORY ARCS, volume 2: four more multi-year storylines (the safe deposit box, the food truck,
// the long-lost sibling, the lighthouse). Same rules as arcs.ts: each chapter is a manual popup,
// `next()` schedules the following chapter 1–3 years later and carries the story's vars, `end()` closes it.
// The max-2-active rule is shared with arcs.ts via arcSlotsUsed().
// All text is original writing for Lifespan.
import { count, createPerson, makeName } from "@/engine/core";
import { registerAchievements, registerEvents } from "@/engine/registry";
import { int } from "@/engine/rng";
import type { Ctx, Effect, EventDef, Gender } from "@/engine/types";
import { arcSlotsUsed, MAX_ACTIVE_ARCS } from "./arcs";

export const ARC2_IDS = ["vault", "truck", "sibling", "lighthouse"] as const;
export type Arc2Id = (typeof ARC2_IDS)[number];

/** The endings that count as "finishing" each arc (the walk-away endings don't). */
export const ARC2_ENDINGS: Record<Arc2Id, { real: string[]; skip: string }> = {
  vault: { real: ["fortune", "recipes", "kind", "police"], skip: "ignored" },
  truck: { real: ["sold", "lifer", "empire", "bust"], skip: "passed" },
  sibling: { real: ["family", "burned", "strangers"], skip: "unknown" },
  lighthouse: { real: ["keeper", "tours", "sold"], skip: "skipped" },
};

export function activeArcs2(p: Ctx["p"]): Arc2Id[] {
  return ARC2_IDS.filter((a) => p.flags[`arc:${a}`] !== undefined);
}

const canStart = (arc: Arc2Id) => (ctx: Ctx) =>
  !ctx.p.prison && arcSlotsUsed(ctx.p) < MAX_ACTIVE_ARCS && ctx.p.flags[`arcDone:${arc}`] === undefined && ctx.p.flags[`arc:${arc}`] === undefined;

/** Fresh name + pronouns into ctx.vars (key, keyFull, keyHe/Him/His, capitalized keyHeC/keyHisC, keyG). */
function nameVar(ctx: Ctx, key: string, gender?: Gender) {
  if (typeof ctx.vars[key] === "string") return;
  const g: Gender = gender ?? (int(ctx.s, 0, 1) ? "male" : "female");
  const n = makeName(ctx.s, g);
  const m = g === "male";
  Object.assign(ctx.vars, {
    [key]: n.first,
    [key + "Full"]: `${n.first} ${n.last}`,
    [key + "Last"]: n.last,
    [key + "G"]: g,
    [key + "He"]: m ? "he" : "she",
    [key + "Him"]: m ? "him" : "her",
    [key + "His"]: m ? "his" : "her",
    [key + "HeC"]: m ? "He" : "She",
    [key + "HisC"]: m ? "His" : "Her",
  });
}

/** Schedule the next chapter, carrying the story's vars along. */
const next = (arc: Arc2Id, chapter: string, years: [number, number] = [1, 2]): Effect => ({
  fn: (ctx) => {
    ctx.p.flags[`arc:${arc}`] = chapter;
    ctx.s.scheduled.push({ eventId: `arc-${arc}-${chapter}`, atAge: ctx.p.age + int(ctx.s, years[0], years[1]), vars: { ...ctx.vars } });
  },
});

/** End the arc with a named ending. */
const end = (arc: Arc2Id, ending: string): Effect => ({
  fn: (ctx) => {
    delete ctx.p.flags[`arc:${arc}`];
    ctx.p.flags[`arcDone:${arc}`] = ending;
    if (ending !== ARC2_ENDINGS[arc].skip) count(ctx.s, "arcsDone");
  },
});

const hap = (d: number | [number, number]): Effect => ({ stat: "happiness", d });
const smt = (d: number | [number, number]): Effect => ({ stat: "smarts", d });
const karma = (d: number | [number, number]): Effect => ({ hidden: "karma", d });
const cash = (m: number | [number, number]): Effect => ({ money: m });
const stress = (n: number): Effect => ({ fn: ({ p }) => void (p.stress = Math.max(0, Math.min(100, (Number(p.stress) || 0) + n))) });
const flag = (f: string, value: string | boolean = true): Effect => ({ flag: f, value });
const hasCash = (n: number) => (c: Ctx) => c.p.money >= n;

const ARC: Pick<EventDef, "tag" | "manual"> = { tag: "Storyline", manual: true };

export const ARC2_EVENTS: EventDef[] = [
  // ─────────────────────────── 1. THE SAFE DEPOSIT BOX ───────────────────────────
  {
    id: "arc-vault-start",
    tag: "Storyline",
    title: "BOX 1147",
    emoji: "🏦",
    minAge: 25,
    maxAge: 75,
    weight: 5,
    when: (ctx) => canStart("vault")(ctx) && (nameVar(ctx, "vx", "male"), true),
    text: "A bank sent me a letter: safe deposit box 1147 has been sitting in my name for 31 years, rent unpaid. It was opened by someone called {vxFull}. I have never heard of {vxHim} in my life.",
    choices: [
      { label: "Pay the back rent", emoji: "💳", when: hasCash(300), outcomes: [{ text: "I paid $300 in late fees for a box I didn't know I owned. The bank said drilling the lock takes 'six to fourteen months.' Banks.", effects: [cash(-300), next("vault", "2")] }] },
      { label: "Ask them to waive the fees", emoji: "🥺", outcomes: [
        { weight: ({ p }) => 0.5 + p.hidden.charisma / 50, text: "I told the bank manager the whole story with real tears. She waived everything and said 'I need to know how this ends.' Same.", effects: [hap(3), next("vault", "2")], tone: "good" },
        { weight: 1, text: "The bank said rules are rules. I paid out of pure spite-curiosity.", effects: [cash(-300), next("vault", "2")] },
      ]},
      { label: "Throw the letter away", emoji: "🗑️", outcomes: [{ text: "It's a scam, or it's a mystery, and I don't have time for either. Into the bin it went. I think about box 1147 sometimes.", effects: [end("vault", "ignored")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-vault-2",
    title: "THE BOX",
    emoji: "🗝️",
    text: "They finally drilled box 1147 open. Inside: a brass key on a red ribbon, an old map of {city} with a bakery circled in pencil, and a note in {vx}'s handwriting: 'If you're reading this, I was right about you.'",
    choices: [
      { label: "Follow the map", emoji: "🗺️", outcomes: [{ text: "I folded the map into my coat pocket. I've started walking past that part of {city} 'by accident.' Soon.", effects: [hap(3), next("vault", "3")] }] },
      { label: "Research the name first", emoji: "🔎", outcomes: [{ text: "Three weekends in the city archive. {vxFull} was a pastry chef who vanished from the records in the 1990s. Also: he owed my grandparents money. A lot.", effects: [smt(3), flag("vaultResearch"), next("vault", "3")] }] },
      { label: "Hand it all to the police", emoji: "👮", outcomes: [{ text: "The police logged the box, gave me a receipt and, months later, a $500 'finder's acknowledgment' with a form letter. I'll never know what the key opened.", effects: [karma(3), cash(500), end("vault", "police")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-vault-3",
    title: "THE BAKERY",
    emoji: "🥐",
    text: "The bakery on the map is still there. The old woman at the counter saw the red ribbon and went pale. '{vx} was my brother. He said someone would come.' Behind the ovens is a rusty locker. The key fits.",
    choices: [
      { label: "Open the locker", emoji: "🔓", outcomes: [
        { weight: ({ p }) => (p.flags.vaultResearch ? 2 : 1), text: "Inside: old bonds, still valid, and a letter. {vx} had borrowed from my grandparents to open this bakery and never found the courage to repay them. He finally has. The bank cashed it all.", effects: [cash([60_000, 150_000]), hap([8, 14]), end("vault", "fortune")], tone: "good" },
        { weight: 1, text: "Inside: forty years of handwritten recipes and a note: 'The debt is the cinnamon rolls. Learn them.' His sister taught me every single one. I've never been richer in butter.", effects: [hap([8, 12]), smt(2), { hidden: "discipline", d: 3 }, end("vault", "recipes")], tone: "good" },
      ]},
      { label: "Give the key to his sister", emoji: "🤲", outcomes: [{ text: "I pressed the key into her hand. 'It's your family's.' She opened it alone. Ever since, a box of warm pastries has appeared on my doorstep every Sunday.", effects: [karma(6), hap([8, 12]), end("vault", "kind")], tone: "good" }] },
    ],
  },

  // ─────────────────────────── 2. THE FOOD TRUCK ───────────────────────────
  {
    id: "arc-truck-start",
    tag: "Storyline",
    title: "TRUCK FOR SALE",
    emoji: "🚚",
    minAge: 22,
    maxAge: 60,
    weight: 5,
    when: (ctx) => canStart("truck")(ctx) && (nameVar(ctx, "tx"), true),
    text: "{tx}, a retired cook with forearms like two hams, is selling {txHis} food truck, the Rolling Spud, for $8,000. {txHisC} only condition: 'Feed people right.'",
    choices: [
      { label: "Buy it", emoji: "🔑", when: hasCash(8000), outcomes: [{ text: "I handed over $8,000 and {tx} handed me the keys, a spatula and a look that said 'don't you dare.' The Rolling Spud is mine.", effects: [cash(-8000), hap(6), next("truck", "2")] }] },
      { label: "Buy it with a loan", emoji: "🏦", when: (c) => c.p.money < 8000, outcomes: [{ text: "I took out a loan with an interest rate the banker said very quietly. The Rolling Spud is mine. So is a new stress rash.", effects: [cash(-8000), stress(10), next("truck", "2")] }] },
      { label: "Walk away", emoji: "🚶", outcomes: [{ text: "I said no. {tx} sold it to a teenager who now makes the best fries in {city}. I get them every Friday. It hurts every Friday.", effects: [hap(-2), end("truck", "passed")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-truck-2",
    title: "OPENING DAY",
    emoji: "🍟",
    text: "Opening day for the Rolling Spud. The menu board is blank. I have to decide what this truck IS.",
    choices: [
      { label: "Comfort food, done perfectly", emoji: "🥔", outcomes: [{ text: "Loaded potatoes, soup in bread bowls, a grilled cheese that made a grown man call his mother. The line went around the block.", effects: [hap(6), flag("truckMenu", "comfort"), next("truck", "3")], tone: "good" }] },
      { label: "Wild fusion experiments", emoji: "🧪", outcomes: [{ text: "Curry waffles. Pickle-chili sundaes. A burrito with a croissant inside. Half the town is scared of me. The other half is obsessed.", effects: [hap(4), { hidden: "craziness", d: 3 }, flag("truckMenu", "wild"), next("truck", "3")] }] },
      { label: "Whatever's cheapest", emoji: "🪙", outcomes: [{ text: "Frozen everything, microwaved with confidence. Margins are great. {tx} drove past once, slowed down and shook {txHis} head.", effects: [cash(2000), karma(-2), flag("truckMenu", "cheap"), next("truck", "3")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-truck-3",
    title: "THE CRITIC",
    emoji: "📰",
    text: "The most feared food critic in {city} is standing in my line. Everyone recognizes the hat. The hat has ended careers.",
    choices: [
      { label: "Cook exactly like always", emoji: "🍳", outcomes: [
        { weight: ({ p }) => (p.flags.truckMenu === "comfort" ? 3 : p.flags.truckMenu === "wild" ? 2 : 0.4), text: "The review called the Rolling Spud 'the best thing on four wheels in this city.' My phone hasn't stopped buzzing. {tx} sent a single thumbs-up.", effects: [hap([8, 12]), cash([5000, 12_000]), flag("truckRave"), next("truck", "4")], tone: "good" },
        { weight: 1, text: "The review said 'fine.' One word. Fine. I've read it 400 times. I've had it framed out of spite.", effects: [hap(-4), next("truck", "4")], tone: "bad" },
      ]},
      { label: "Make something special off-menu", emoji: "✨", outcomes: [
        { weight: ({ p }) => 0.4 + p.stats.smarts / 50, text: "I invented a dish on the spot. The critic closed their eyes for a full ten seconds. The headline: 'GENIUS IN A PARKING LOT.'", effects: [hap([10, 14]), cash([6000, 14_000]), flag("truckRave"), next("truck", "4")], tone: "good" },
        { weight: 1, text: "My improvised special was described as 'a cry for help in a paper boat.' Business dropped for a month.", effects: [hap(-6), cash(-1500), next("truck", "4")], tone: "bad" },
      ]},
    ],
  },
  {
    ...ARC,
    id: "arc-truck-4",
    title: "THE OFFER",
    emoji: "🤝",
    when: (ctx) => {
      const n = ctx.p.flags.truckRave ? 350_000 : 60_000;
      ctx.vars.offerN = n;
      ctx.vars.offer = `$${n.toLocaleString("en-US")}`;
      return true;
    },
    text: "A restaurant group wants to buy the Rolling Spud: the name, the recipes, the truck, even the dent shaped like a heart. Their offer: {offer}.",
    choices: [
      { label: "Sell", emoji: "✍️", outcomes: [{ text: "I signed. There are now nine Rolling Spuds in three cities. None of them taste right. All of them pay me.", effects: [{ fn: (c) => void (c.p.money += Number(c.vars.offerN) || 0) }, hap(4), end("truck", "sold")], tone: "good" }] },
      { label: "Keep rolling", emoji: "🛞", outcomes: [{ text: "I said no. Some things aren't for sale. I'll be parked on the same corner until the wheels fall off. Then I'll get new wheels.", effects: [hap([10, 14]), karma(3), end("truck", "lifer")], tone: "good" }] },
      { label: "Open a real restaurant", emoji: "🏠", outcomes: [
        { weight: ({ p }) => (p.flags.truckRave ? 3 : 1), text: "The Rolling Spud restaurant opened with a line out the door and never lost it. Three locations later, I park the old truck out front as a museum piece.", effects: [cash([150_000, 300_000]), hap([10, 16]), end("truck", "empire")], tone: "good" },
        { weight: 1, text: "Rent, staff, a walk-in fridge that broke twice. The restaurant closed in eleven months. I still have the truck. The truck never betrayed me.", effects: [cash(-40_000), hap(-8), stress(12), end("truck", "bust")], tone: "bad" },
      ]},
    ],
  },

  // ─────────────────────────── 3. THE LONG-LOST SIBLING ───────────────────────────
  {
    id: "arc-sibling-start",
    tag: "Storyline",
    title: "A NEW MATCH",
    emoji: "🧬",
    minAge: 20,
    maxAge: 70,
    weight: 5,
    when: (ctx) => canStart("sibling")(ctx) && (nameVar(ctx, "sb"), true),
    text: "I took a DNA ancestry kit as a joke. The results are not a joke: I have a half-sibling. {sbFull}. Same father. Lives two hours away. The app has a 'Say hello' button. It's glowing at me.",
    choices: [
      { label: "Say hello", emoji: "👋", outcomes: [{ text: "I typed 'hi' and deleted it 30 times. I finally sent: 'Hi, I think we share a nose.' {sb} replied in four minutes: 'I KNEW IT.'", effects: [hap(5), next("sibling", "2")] }] },
      { label: "Delete the app", emoji: "📵", outcomes: [{ text: "I deleted the app. Some doors stay closed. I still wonder what {sb} is like. I suspect: like me, but different.", effects: [hap(-3), end("sibling", "unknown")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-sibling-2",
    title: "FIRST MEETING",
    emoji: "☕",
    text: "{sb} and I met at a café. Same nose. Same laugh. Same habit of tearing napkins into little strips while we talk. It was like meeting a remix of myself.",
    choices: [
      { label: "Invite them to the holidays", emoji: "🎄", outcomes: [{ text: "{sb} came to the holidays. It was awkward for exactly eleven minutes. Then {sbHe} beat everyone at cards and became family.", effects: [hap([8, 12]), flag("sibWarm"), next("sibling", "3")], tone: "good" }] },
      { label: "Take it slow", emoji: "🐢", outcomes: [{ text: "We agreed to coffee once a month. Careful, polite, a little stiff. It's a start. We tear napkins in sync.", effects: [hap(3), flag("sibSlow"), next("sibling", "3")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-sibling-3",
    title: "THE ASK",
    emoji: "📞",
    text: "{sb} called with a shaky voice. {sbHisC} small business is about to go under and {sbHe} needs $10,000 by Friday. {sbHeC} swears {sbHe}'ll pay it back. I've known {sbHim} for two years.",
    choices: [
      { label: "Lend the money", emoji: "💵", when: hasCash(10_000), outcomes: [
        { weight: ({ p }) => (p.flags.sibWarm ? 3 : 1.5), text: "{sb} paid it back in a year, with interest, and a framed napkin strip that says 'thank you.' {sbHeC} is my sibling. Not half. Whole.", effects: [cash(1000), hap([10, 14]), karma(3), { fn: (c) => addSibling(c) }, end("sibling", "family")], tone: "good" },
        { weight: 1, text: "The money cleared. {sb}'s number stopped working a week later. I don't know if it was a con or just shame. Either way, I lost a sibling twice.", effects: [cash(-10_000), hap(-10), end("sibling", "burned")], tone: "bad" },
      ]},
      { label: "Say no, but help another way", emoji: "🧰", outcomes: [
        { weight: ({ p }) => (p.flags.sibWarm ? 3 : 1), text: "I said no to the money but spent three weekends doing {sbHis} books. We found the problem together. The business survived. So did we.", effects: [smt(2), hap(8), { fn: (c) => addSibling(c) }, end("sibling", "family")], tone: "good" },
        { weight: ({ p }) => (p.flags.sibSlow ? 2 : 1), text: "{sb} said 'I understand' in a voice that didn't. The monthly coffees got further apart, then stopped. We share a nose. That's all.", effects: [hap(-5), end("sibling", "strangers")], tone: "bad" },
      ]},
    ],
  },

  // ─────────────────────────── 4. THE LIGHTHOUSE ───────────────────────────
  {
    id: "arc-lighthouse-start",
    tag: "Storyline",
    title: "FOR SALE: $1",
    emoji: "🗼",
    minAge: 30,
    maxAge: 80,
    weight: 5,
    when: (ctx) => canStart("lighthouse")(ctx) && (nameVar(ctx, "lk"), nameVar(ctx, "gh"), true),
    text: "The town is auctioning its old lighthouse for $1, as long as the buyer pays $15,000 in repairs. Locals say the lamp still turns on by itself. Nobody bids. Everyone slowly turns to look at me.",
    choices: [
      { label: "Buy the lighthouse", emoji: "🔨", outcomes: [{ text: "I bid $1. The auctioneer sighed with relief. I now own a lighthouse, 112 stairs and a seagull that has claimed the balcony.", effects: [cash(-15_000), hap(6), next("lighthouse", "2")] }] },
      { label: "Laugh it off", emoji: "😂", outcomes: [{ text: "A lighthouse? Me? I laughed. Then I lay awake that night watching a light sweep across my ceiling. Must have been a car.", effects: [end("lighthouse", "skipped")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-lighthouse-2",
    title: "2:14 A.M.",
    emoji: "💡",
    text: "The lamp switched on at 2:14 a.m. It isn't wired to anything. The power's been off for decades. I watched it sweep the bay for an hour in my pajamas.",
    choices: [
      { label: "Stake it out myself", emoji: "🔦", outcomes: [{ text: "I set up a folding chair, a thermos and a baseball bat at the bottom of the stairs. Every night. I'm going to catch whatever this is.", effects: [{ hidden: "willpower", d: 3 }, flag("lhWatch"), next("lighthouse", "3", [1, 1])] }] },
      { label: "Hire a ghost hunter", emoji: "👻", outcomes: [{ text: "I hired {ghFull}, a professional ghost hunter with a van full of beeping equipment. {ghHeC} said the readings are 'off the charts.' The charts are hand-drawn.", effects: [cash(-800), flag("lhHunter"), next("lighthouse", "3", [1, 1])] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-lighthouse-3",
    title: "THE KEEPER",
    emoji: "🧓",
    text: (c) =>
      `At 2:13 a.m. the cellar trapdoor creaked open and out climbed {lkFull}, the town's last lighthouse keeper, age 91, carrying a car battery and a sandwich. '${c.p.flags.lhHunter ? "Oh. You brought a ghost person." : "Oh. You're up."}' {lkHeC} has been sneaking in every night for 30 years. 'Boats still need it,' {lkHe} said. 'Well. One kayak.'${c.p.flags.lhHunter ? " {gh} looked devastated, then immediately asked to buy the place." : ""}`,
    choices: [
      { label: "Make the keeper official", emoji: "🎖️", outcomes: [{ text: "I gave {lk} a key, a title and a proper electric hookup. {lkHeC} lights the lamp every night at dusk now, through the front door. The kayaker sent a thank-you card.", effects: [karma(6), hap([10, 14]), end("lighthouse", "keeper")], tone: "good" }] },
      { label: "Keep the legend alive: ghost tours", emoji: "🕯️", outcomes: [{ text: "I never told anyone. 'Haunted Lighthouse Tours' sell out every weekend. {lk} plays the ghost for a cut. {lkHeC}'s a natural. We're both rich and slightly ashamed.", effects: [cash([20_000, 60_000]), karma(-2), hap(6), end("lighthouse", "tours")] }] },
      { label: "Sell it", emoji: "💰", outcomes: [{ text: "I sold the lighthouse to {gh} for $30,000. {ghHeC} still believes it's haunted. {lk} still sneaks in every night. Everyone's happy, especially the seagull.", effects: [cash(30_000), hap(3), end("lighthouse", "sold")] }] },
    ],
  },
];

/** The long-lost sibling joins the family tree as a real NPC. */
function addSibling(c: Ctx) {
  const g = c.vars.sbG === "female" ? "female" : "male";
  createPerson(c.s, {
    role: g === "male" ? "brother" : "sister",
    gender: g,
    first: String(c.vars.sb),
    last: String(c.vars.sbLast ?? c.p.last),
    age: Math.max(18, c.p.age + int(c.s, -8, 8)),
    relationship: 80,
    meta: { halfSibling: true },
  });
}

registerEvents(ARC2_EVENTS);

const finished = (arc: Arc2Id) => (s: { player: { flags: Record<string, unknown> } }) => ARC2_ENDINGS[arc].real.includes(String(s.player.flags[`arcDone:${arc}`]));

registerAchievements([
  { id: "arc2-vault", name: "Box 1147", emoji: "🗝️", description: "See the safe deposit box mystery through to the end.", check: finished("vault") },
  { id: "arc2-truck", name: "Spud Life", emoji: "🥔", description: "Run the Rolling Spud until its final chapter.", check: finished("truck") },
  { id: "arc2-sibling", name: "Same Nose", emoji: "🧬", description: "Find your long-lost sibling and see where it leads.", check: finished("sibling") },
  { id: "arc2-lighthouse", name: "Night Watch", emoji: "🗼", description: "Solve the mystery of the lighthouse lamp.", check: finished("lighthouse") },
  { id: "arc2-all", name: "Anthology", emoji: "📚", description: "Finish all four of the newer storylines in one life.", check: (s) => ARC2_IDS.every((a) => finished(a)(s)) },
]);
