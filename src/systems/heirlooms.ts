// System module: heirlooms (the Attic) + the Back Room (yearly collectible auctions and a private museum).
// The attic can be searched once per real-world day; the UI passes today's local date string in.
import { bump, clamp, count, ctxOf, fmtMoney, log, nextId, used } from "@/engine/core";
import { notify, result } from "@/engine/effects";
import { registerYearly } from "@/engine/registry";
import { chance, int, nextRaw, pick, pickWeighted } from "@/engine/rng";
import type { Asset, GameState } from "@/engine/types";
import { baseOf, fin, gain, karmaLuck, manageBlock, pay, refreshValue, roundNice, seeded, setBase, wealthOf, within } from "./money";

export type Rarity = "common" | "uncommon" | "rare" | "legendary";
export const RARITIES: Rarity[] = ["common", "uncommon", "rare", "legendary"];
export const RARITY_LABEL: Record<Rarity, string> = { common: "Common", uncommon: "Uncommon", rare: "Rare", legendary: "Legendary" };

export interface HeirloomDef {
  id: string;
  name: string;
  emoji: string;
  rarity: Rarity;
  value: [number, number];
  lucky?: boolean;
}

const C = (id: string, name: string, emoji: string, lo: number, hi: number): HeirloomDef => ({ id, name, emoji, rarity: "common", value: [lo, hi] });
const U = (id: string, name: string, emoji: string, lo: number, hi: number, lucky?: boolean): HeirloomDef => ({ id, name, emoji, rarity: "uncommon", value: [lo, hi], lucky });
const R = (id: string, name: string, emoji: string, lo: number, hi: number): HeirloomDef => ({ id, name, emoji, rarity: "rare", value: [lo, hi] });
const L = (id: string, name: string, emoji: string, lo: number, hi: number): HeirloomDef => ({ id, name, emoji, rarity: "legendary", value: [lo, hi] });

export const HEIRLOOMS: HeirloomDef[] = [
  // common
  C("spoon", "Souvenir spoon from a town nobody visits", "🥄", 2, 8),
  C("postcards", "Shoebox of unsent postcards", "📮", 6, 20),
  C("bowlingpin", "Grandpa's lucky bowling pin", "🎳", 15, 40),
  C("porcelaincat", "Mildly haunted porcelain cat", "🐈", 25, 60),
  C("coinjar", "Jar of foreign coins (mostly buttons)", "🫙", 8, 30),
  C("tinrobot", "Tin robot missing one arm", "🤖", 35, 90),
  C("squirrel", "Taxidermied squirrel in a tiny top hat", "🐿️", 50, 140),
  C("teacups", "Box of mismatched teacups", "🍵", 20, 50),
  C("weatherman", "Signed photo of a local weatherman", "🌦️", 3, 12),
  C("decoy", "Hand-carved duck decoy", "🦆", 40, 110),
  C("mixtape", "Cassette labeled \"DO NOT PLAY\"", "📼", 2, 10),
  C("haircomb", "Victorian tortoiseshell hair comb", "🪮", 30, 80),
  C("doorknob", "Brass doorknob from the old family house", "🚪", 15, 45),
  C("humshell", "Seashell that hums if you hold it close", "🐚", 1, 5),
  C("sweater", "Hand-knit sweater with three arms", "🧶", 5, 20),
  C("bottle", "Ship-in-a-bottle (ship missing)", "🍾", 4, 15),
  C("recipe", "Family recipe card, ingredients illegible", "📇", 2, 8),
  C("snowglobe", "Snow globe of an erupting volcano", "🌋", 8, 25),
  C("dentures", "Great-grandma's dentures in a velvet box", "🦷", 3, 12),
  C("plate", "Commemorative plate of a forgotten wedding", "🍽️", 20, 65),
  C("pocketknife", "Rusty pocketknife with someone else's initials", "🔪", 10, 35),
  C("lamp", "Lava lamp that only flows backwards", "🪔", 15, 40),
  C("medalpart", "Participation medal from 1974", "🏅", 3, 10),
  // uncommon
  U("cigcase", "Art deco silver card case", "🗃️", 900, 2_500),
  U("backwatch", "Pocket watch that runs backwards", "⏱️", 2_000, 5_000),
  U("cookbook", "First-edition cookbook with butter stains", "📕", 1_200, 3_200),
  U("telescope", "Antique brass telescope", "🔭", 3_000, 6_500),
  U("dragonlamp", "Stained-glass dragonfly lamp", "🪷", 4_000, 9_000),
  U("medal", "War medal with an unclear backstory", "🎖️", 1_500, 4_200),
  U("chess", "Hand-painted chess set (one queen is a thimble)", "♟️", 700, 1_800),
  U("pens", "Vintage fountain pen collection", "🖋️", 1_800, 4_400),
  U("teaservice", "Sterling silver tea service", "🫖", 5_000, 11_000),
  U("rocket", "Mint-condition tin toy rocket", "🚀", 3_000, 7_500),
  U("cameo", "Edwardian cameo brooch", "🪞", 1_500, 3_800),
  U("card", "Rookie card of a long-forgotten shortstop", "⚾", 400, 1_600),
  U("clock13", "Grandfather clock that chimes thirteen", "🕰️", 7_000, 15_000),
  U("jadedragon", "Jade dragon figurine", "🐉", 4_500, 10_000),
  U("explorer", "Signed letter from a polar explorer", "✉️", 6_000, 13_000),
  U("musicbox", "Music box that plays one ominous note", "🎼", 2_000, 4_500),
  U("pistols", "Pair of antique dueling pistols (unloaded, probably)", "🔫", 9_000, 19_000),
  U("dice", "Lucky dice carved from bone", "🎲", 2_500, 5_500, true),
  U("map", "Hand-drawn treasure map (treasure not included)", "🗺️", 1_000, 3_000),
  // rare
  R("egg", "Jeweled clockwork egg", "🥚", 200_000, 500_000),
  R("horse", "Lost impressionist sketch of a very tired horse", "🐴", 450_000, 1_100_000),
  R("vase", "Dynasty-era porcelain vase", "🏺", 700_000, 1_800_000),
  R("bannedbook", "Original manuscript of a banned children's book", "📜", 120_000, 300_000),
  R("meteorite", "Meteorite fragment shaped like a nose", "☄️", 60_000, 140_000),
  R("katana", "Ceremonial sword with gold inlay", "⚔️", 250_000, 600_000),
  R("prayerbook", "Gold-leaf illuminated book of hours", "📖", 400_000, 900_000),
  R("logbook", "Pirate captain's logbook (last page torn out)", "🏴‍☠️", 150_000, 380_000),
  R("violin", "17th-century workshop violin", "🎻", 900_000, 2_200_000),
  R("hoard", "Roman coin hoard in a clay pot", "🪙", 180_000, 450_000),
  R("choker", "Diamond choker of a silent-film star", "💎", 500_000, 1_300_000),
  R("moonrock", "Moon rock in a mason jar (paperwork questionable)", "🌑", 1_000_000, 2_600_000),
  R("dinoegg", "Fossilized dinosaur egg", "🦕", 300_000, 800_000),
  R("torc", "Bronze-age gold torc", "📿", 400_000, 1_000_000),
  // legendary
  L("crown", "Crown of a deposed duchy", "👑", 15_000_000, 40_000_000),
  L("painting", "Lost renaissance painting found behind the water heater", "🖼️", 50_000_000, 120_000_000),
  L("charter", "Original draft of a nation's founding charter", "📜", 25_000_000, 60_000_000),
  L("sapphire", "The Hopeless Sapphire (allegedly cursed)", "🔷", 70_000_000, 170_000_000),
  L("mask", "Golden death mask of a forgotten pharaoh", "🎭", 120_000_000, 300_000_000),
  L("trex", "Tyrannosaur skull wrapped in Christmas lights", "🦖", 18_000_000, 45_000_000),
  L("notebook", "Lost notebook of a renaissance inventor", "📓", 35_000_000, 90_000_000),
  L("astrolabe", "Celestial astrolabe of a mad astronomer", "🧭", 10_000_000, 26_000_000),
  L("soda", "Grandma's soda recipe a beverage giant would kill for", "🥤", 90_000_000, 220_000_000),
];

export const heirloomDef = (id: unknown) => HEIRLOOMS.find((h) => h.id === id);

export interface AtticBox {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
  /** multiplier on rare + legendary weights */
  rareMult: number;
  /** chance a critter jumps out (you still find something common) */
  critter: number;
}

export const ATTIC_BOXES: AtticBox[] = [
  { id: "trunk", name: "Dusty steamer trunk", emoji: "🧳", blurb: "Smells like mothballs and secrets", rareMult: 1, critter: 0.05 },
  { id: "hatbox", name: "Round hatbox", emoji: "🎩", blurb: "Something inside rattles", rareMult: 1, critter: 0.05 },
  { id: "cardboard", name: "Sagging cardboard box", emoji: "📦", blurb: "Labeled 'MISC (DO NOT)'", rareMult: 0.85, critter: 0.02 },
  { id: "chest", name: "Locked iron chest", emoji: "🗝️", blurb: "Better odds. Something lives in there.", rareMult: 1.5, critter: 0.25 },
];

const BASE_WEIGHTS: Record<Rarity, number> = { common: 70, uncommon: 22, rare: 7, legendary: 1 };

/** Rarity weights after karma and box choice. Karma tilts rare finds 0.7x-1.4x. */
export function rarityWeights(s: GameState, box?: AtticBox): Record<Rarity, number> {
  const k = karmaLuck(s);
  const m = box?.rareMult ?? 1;
  return {
    common: BASE_WEIGHTS.common,
    uncommon: BASE_WEIGHTS.uncommon * ((1 + k) / 2),
    rare: BASE_WEIGHTS.rare * k * m,
    legendary: BASE_WEIGHTS.legendary * k * m,
  };
}

export function rarityOdds(s: GameState, box?: AtticBox): Record<Rarity, number> {
  const w = rarityWeights(s, box);
  const total = RARITIES.reduce((t, r) => t + w[r], 0);
  return { common: w.common / total, uncommon: w.uncommon / total, rare: w.rare / total, legendary: w.legendary / total };
}

/** Local calendar day, e.g. "2026-12-15". Call it from an event handler, never during render. */
export function localDay(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function atticBlock(s: GameState, today: string): string | false {
  const p = s.player;
  if (!p.alive) return "You're dead";
  if (p.prison) return "No attic in prison (I checked)";
  if (p.age < 5) return "Age 5+";
  if (!today) return "Pick a box";
  if (s.lastAtticDay === today) return "Searched today. Come back tomorrow.";
  return false;
}

function makeHeirloom(s: GameState, def: HeirloomDef, condition: number): Asset {
  const base = int(s, def.value[0], def.value[1]);
  const a: Asset = {
    id: nextId(s, "a"),
    kind: "heirloom",
    name: def.name,
    emoji: def.emoji,
    purchasePrice: 0,
    value: base,
    condition,
    yearBought: s.year,
    rarity: def.rarity,
    meta: { def: def.id, base, appraised: false },
  };
  if (def.lucky) a.meta.lucky = true;
  refreshValue(a);
  return a;
}

/** Search the attic: pick a box, get a keepsake. Once per real-world day. */
export function searchAttic(s: GameState, today: string, boxIndex: number): Asset | null {
  const why = atticBlock(s, today);
  if (why) {
    notify(s, "The Attic", why, "🔦");
    return null;
  }
  const box = ATTIC_BOXES[Math.floor(fin(boxIndex))] ?? ATTIC_BOXES[0];
  s.lastAtticDay = today;
  const critter = chance(s, box.critter);
  const w = rarityWeights(s, box);
  const rarity: Rarity = critter ? "common" : (pickWeighted(s, RARITIES, (r) => w[r]) ?? "common");
  const def = pick(s, HEIRLOOMS.filter((h) => h.rarity === rarity));
  const cond = int(s, rarity === "legendary" ? 35 : 20, 95);
  const a = makeHeirloom(s, def, cond);
  s.assets.push(a);
  s.player.flags.lastAtticFind = a.id;
  count(s, "heirloomsFound");
  if (rarity === "legendary") count(s, "legendaryFinds");
  const intro = critter
    ? pick(s, ["A possum burst out of the chest and hissed at me. Behind it I found", "A bat flew out and I screamed like a kettle. Inside:", "Something with too many legs ran up my arm. Once I stopped flailing I found"])
    : pick(s, ["I dug through the dark with a flashlight and found", "Under three layers of dust and a wasp nest, I found", "Wedged behind a broken rocking horse, I found", "Wrapped in newspaper from 1962, I found"]);
  const tail =
    rarity === "legendary"
      ? " My hands are shaking. This could be worth a fortune."
      : rarity === "rare"
        ? " This feels important. Possibly museum-important."
        : rarity === "uncommon"
          ? " Might actually be worth something."
          : " It's mostly sentimental. Mostly.";
  result(ctxOf(s), {
    title: `${RARITY_LABEL[rarity]} find!`,
    emoji: def.emoji,
    text: `${intro} ${def.name.charAt(0).toLowerCase() + def.name.slice(1)}.${tail}`,
    tone: rarity === "rare" || rarity === "legendary" ? "major" : "good",
    effects: critter ? [{ stat: "health", d: [-2, 0] }] : [{ stat: "happiness", d: rarity === "common" ? [0, 2] : [3, 8] }],
  });
  return a;
}

/** What I think it's worth before appraisal: the catalog range at current condition. */
export function heirloomEstimate(a: Asset): [number, number] {
  const def = heirloomDef(a.meta.def);
  if (!def) return [a.value, a.value];
  const f = a.value / Math.max(1, baseOf(a));
  return [Math.max(1, Math.round(def.value[0] * f)), Math.max(1, Math.round(def.value[1] * f))];
}

export const appraisalFee = (a: Asset) => Math.round(within(a.value * 0.01, 25, 25_000));

export function appraiseBlock(s: GameState, a: Asset): string | false {
  const m = manageBlock(s);
  if (m) return m;
  if (a.meta.appraised) return "Already appraised";
  const fee = appraisalFee(a);
  if (fin(s.player.money) < fee) return `Need ${fmtMoney(fee)}`;
  return false;
}

export function appraise(s: GameState, id: string): number | null {
  const a = s.assets.find((x) => x.id === id);
  if (!a || (a.kind !== "heirloom" && a.kind !== "collectible")) return null;
  const why = appraiseBlock(s, a);
  if (why) {
    notify(s, "Appraisal", why, "🧐");
    return null;
  }
  const fee = appraisalFee(a);
  a.meta.appraised = true;
  const big = a.value >= 1_000_000;
  result(ctxOf(s), {
    title: "Appraisal",
    emoji: "🧐",
    text: big
      ? `The appraiser looked at my ${a.name.toLowerCase()}, sat down, and asked for water. It's worth ${fmtMoney(a.value)}.`
      : a.value < 100
        ? `The appraiser said my ${a.name.toLowerCase()} is worth ${fmtMoney(a.value)}, then charged me ${fmtMoney(fee)} to hear it.`
        : `My ${a.name.toLowerCase()} was appraised at ${fmtMoney(a.value)}. The appraiser's eyebrow did a little dance.`,
    effects: [{ money: -fee }],
    tone: big ? "major" : "neutral",
  });
  return a.value;
}

export function breakChance(a: Asset): number {
  const r = (a.rarity ?? "common") as Rarity;
  return { common: 0.05, uncommon: 0.07, rare: 0.09, legendary: 0.12 }[r] ?? 0.08;
}

export const restoreCost = (a: Asset) => Math.max(40, roundNice(baseOf(a) * 0.08));

export function restoreBlock(s: GameState, a: Asset): string | false {
  const m = manageBlock(s);
  if (m) return m;
  if (a.meta.broken) return "It's in pieces";
  if (a.condition >= 80) return "Condition is fine";
  if (used(s, `restore:${a.id}`)) return "Restorer booked until next year";
  const c = restoreCost(a);
  if (fin(s.player.money) < c) return `Need ${fmtMoney(c)}`;
  return false;
}

/** Restore a keepsake. Small chance the restorer breaks it. */
export function restoreHeirloom(s: GameState, id: string): boolean {
  const a = s.assets.find((x) => x.id === id);
  if (!a || a.kind !== "heirloom") return false;
  const why = restoreBlock(s, a);
  if (why) {
    notify(s, "Restoration", why, "🪄");
    return false;
  }
  bump(s, `restore:${id}`);
  const cost = restoreCost(a);
  if (chance(s, breakChance(a))) {
    a.meta.broken = true;
    a.condition = 0;
    refreshValue(a);
    result(ctxOf(s), {
      title: "Restoration",
      emoji: "💥",
      text: `The restorer dropped my ${a.name.toLowerCase()}. It's now a "mosaic". They still charged me ${fmtMoney(cost)}.`,
      effects: [{ money: -cost }, { stat: "happiness", d: [-10, -4] }],
      tone: "bad",
    });
    return true;
  }
  a.condition = clamp(a.condition + int(s, 20, 50));
  refreshValue(a);
  result(ctxOf(s), {
    title: "Restoration",
    emoji: "🪄",
    text: `My ${a.name.toLowerCase()} came back restored to ${a.condition}% condition. It's worth ${fmtMoney(a.value)} now.`,
    effects: [{ money: -cost }],
    tone: "good",
  });
  return true;
}

/** Dealers know when you don't know what you have. */
export function dealerOffer(s: GameState, a: Asset): [number, number] {
  if (a.meta.broken) return [1, 1];
  return a.meta.appraised ? [Math.round(a.value * 0.85), Math.round(a.value)] : [Math.round(a.value * 0.4), Math.round(a.value * 0.7)];
}

export function sellHeirloom(s: GameState, id: string): number {
  const a = s.assets.find((x) => x.id === id);
  if (!a || a.kind !== "heirloom") return 0;
  const why = manageBlock(s);
  if (why) {
    notify(s, "Antiques Dealer", why, "🏺");
    return 0;
  }
  const [lo, hi] = dealerOffer(s, a);
  const offer = Math.max(1, int(s, lo, Math.max(lo, hi)));
  s.assets = s.assets.filter((x) => x.id !== id);
  result(ctxOf(s), {
    title: "Antiques Dealer",
    emoji: "🏺",
    text: a.meta.broken
      ? `I sold the pieces of my ${a.name.toLowerCase()} for ${fmtMoney(offer)}. The dealer used them as a paperweight.`
      : `I sold my ${a.name.toLowerCase()} to an antiques dealer for ${fmtMoney(offer)}.${a.meta.appraised ? "" : " He smiled a little too fast."}`,
    effects: [{ money: offer }],
    tone: "good",
  });
  return offer;
}

export function donateHeirloom(s: GameState, id: string): boolean {
  const a = s.assets.find((x) => x.id === id);
  if (!a || (a.kind !== "heirloom" && a.kind !== "collectible")) return false;
  const why = manageBlock(s);
  if (why) {
    notify(s, "Donation", why, "🏛️");
    return false;
  }
  s.assets = s.assets.filter((x) => x.id !== id);
  count(s, "donated", a.value);
  const p = s.player;
  p.hidden.karma = clamp(fin(p.hidden.karma, 50) + (a.value > 1_000_000 ? 8 : a.value > 10_000 ? 4 : 1));
  result(ctxOf(s), {
    title: "Donated",
    emoji: "🏛️",
    text:
      a.value > 1_000_000
        ? `I donated my ${a.name.toLowerCase()} to the national museum. There's a little plaque with my name on it. I visit it more than is normal.`
        : `I donated my ${a.name.toLowerCase()} to a museum. They said "oh. thank you." in a tone I chose to hear as gratitude.`,
    effects: [{ stat: "happiness", d: [2, 6] }],
    tone: "good",
  });
  return true;
}

// ───────────────────────── Back Room: auctions ─────────────────────────

export interface CollectibleDef {
  id: string;
  name: string;
  emoji: string;
  estimate: number;
}

export const COLLECTIBLES: CollectibleDef[] = [
  { id: "ferret", name: "Taxidermied two-headed ferret", emoji: "🦦", estimate: 8_000 },
  { id: "bear", name: "Stuffed polar bear in a tuxedo", emoji: "🐻‍❄️", estimate: 65_000 },
  { id: "jackalope", name: "Mounted jackalope (certified real by a guy)", emoji: "🐇", estimate: 12_000 },
  { id: "mummycat", name: "Mummified cat from a pharaoh's neighbor", emoji: "🐈‍⬛", estimate: 40_000 },
  { id: "paperweight", name: "Meteorite paperweight", emoji: "☄️", estimate: 25_000 },
  { id: "vampkit", name: "Victorian vampire-hunting kit (garlic expired)", emoji: "🧄", estimate: 55_000 },
  { id: "helmet", name: "Antique brass diving helmet", emoji: "🤿", estimate: 18_000 },
  { id: "phrenology", name: "Phrenology head covered in insults", emoji: "🗿", estimate: 9_000 },
  { id: "arcade", name: "Lost prototype arcade cabinet", emoji: "🕹️", estimate: 120_000 },
  { id: "patch", name: "Moon mission patch (allegedly flown)", emoji: "🌕", estimate: 85_000 },
  { id: "squid", name: "Giant squid in a glass tank", emoji: "🦑", estimate: 300_000 },
  { id: "sabertooth", name: "Fossilized sabertooth skull", emoji: "🐅", estimate: 650_000 },
  { id: "skull", name: "Crystal skull of dubious origin", emoji: "💀", estimate: 180_000 },
  { id: "dummy", name: "Haunted ventriloquist dummy", emoji: "🎎", estimate: 22_000 },
  { id: "carriage", name: "Royal carriage with one square wheel", emoji: "🛞", estimate: 420_000 },
  { id: "tusk", name: "Mastodon tusk", emoji: "🦣", estimate: 260_000 },
  { id: "goldbar", name: "Shipwreck gold bar", emoji: "🧈", estimate: 1_100_000 },
  { id: "chessbot", name: "Mechanical chess automaton (cheats)", emoji: "♞", estimate: 900_000 },
  { id: "dodo", name: "Dodo skeleton (mostly dodo)", emoji: "🦤", estimate: 2_400_000 },
  { id: "capsule", name: "Space capsule seat (still smells like astronaut)", emoji: "🧑‍🚀", estimate: 3_500_000 },
  { id: "mermaid", name: "Sideshow 'mermaid' (it's a fish and a doll)", emoji: "🧜", estimate: 35_000 },
  { id: "ouija", name: "Ouija board that only spells 'no'", emoji: "🔮", estimate: 15_000 },
];

export interface Lot {
  key: string;
  def: CollectibleDef;
  estimate: number;
}

/** This year's auction lots. Pure. */
export function auctionLots(s: GameState): Lot[] {
  const r = seeded(s.seed, s.year, "auction");
  const keyed = COLLECTIBLES.map((d) => ({ d, k: nextRaw(r) })).sort((a, b) => a.k - b.k);
  return keyed.slice(0, 4).map(({ d }, i) => ({ key: `lot-${i}`, def: d, estimate: roundNice(d.estimate * (0.8 + nextRaw(r) * 0.4)) }));
}

/** Rival bidders' max bid is uniform on [lo, hi] × estimate; good karma shrinks the range a bit. */
function rivalRange(s: GameState): [number, number] {
  const k = 1.15 - (0.3 * clamp(fin(s.player.hidden?.karma, 50))) / 100;
  return [0.75 * k, 1.55 * k];
}

/** Transparent odds: chance my bid beats the room. */
export function bidOdds(s: GameState, estimate: number, bid: number): number {
  const [lo, hi] = rivalRange(s);
  const x = fin(bid) / Math.max(1, fin(estimate, 1));
  return within((x - lo) / (hi - lo), 0, 1);
}

export function bidBlock(s: GameState, lot: Lot, bid: number): string | false {
  const p = s.player;
  const m = manageBlock(s);
  if (m) return m;
  if (p.age < 18) return "Age 18+";
  if (used(s, `bid:${lot.key}`)) return "Already bid this year";
  if (fin(bid) < lot.estimate * 0.5) return "Bid too low to be taken seriously";
  if (fin(p.money) < fin(bid)) return `Need ${fmtMoney(bid)}`;
  return false;
}

export function placeBid(s: GameState, lotKey: string, bid: number): "won" | "lost" | "blocked" {
  const lot = auctionLots(s).find((l) => l.key === lotKey);
  if (!lot) return "blocked";
  const amt = Math.round(fin(bid));
  const why = bidBlock(s, lot, amt);
  if (why) {
    notify(s, "Back Room", why, "🔨");
    return "blocked";
  }
  bump(s, `bid:${lot.key}`);
  const [lo, hi] = rivalRange(s);
  const rival = lot.estimate * (lo + nextRaw(s) * (hi - lo));
  if (amt >= rival) {
    const price = Math.max(1, Math.min(amt, roundNice(rival * 1.03)));
    const trueValue = Math.max(1, Math.round(lot.estimate * (0.6 + nextRaw(s) * 0.9)));
    const a: Asset = {
      id: nextId(s, "a"),
      kind: "collectible",
      name: lot.def.name,
      emoji: lot.def.emoji,
      purchasePrice: price,
      value: trueValue,
      condition: int(s, 55, 95),
      yearBought: s.year,
      meta: { def: lot.def.id, appraised: false },
    };
    setBase(a, trueValue);
    s.assets.push(a);
    count(s, "auctionsWon");
    result(ctxOf(s), {
      title: "SOLD! (to me)",
      emoji: lot.def.emoji,
      text: `Going once, going twice... I won the ${lot.def.name.toLowerCase()} for ${fmtMoney(price)}. A man in a cape glared at me from across the room.`,
      effects: [{ money: -price }, { stat: "happiness", d: [3, 8] }],
      tone: "good",
    });
    return "won";
  }
  result(ctxOf(s), {
    title: "Outbid",
    emoji: "🔨",
    text: `I lost the ${lot.def.name.toLowerCase()} to an anonymous phone bidder. I bet it was a dentist.`,
    effects: [{ stat: "happiness", d: [-3, 0] }],
  });
  return "lost";
}

export function sellToCollector(s: GameState, id: string): number {
  const a = s.assets.find((x) => x.id === id);
  if (!a || a.kind !== "collectible") return 0;
  const why = manageBlock(s);
  if (why) {
    notify(s, "Back Room", why, "🔨");
    return 0;
  }
  const offer = Math.max(1, Math.round(a.value * (0.8 + nextRaw(s) * 0.3)));
  s.assets = s.assets.filter((x) => x.id !== id);
  result(ctxOf(s), {
    title: "Private sale",
    emoji: "🤫",
    text: `A collector who only communicates through his assistant paid ${fmtMoney(offer)} for my ${a.name.toLowerCase()}.`,
    effects: [{ money: offer }],
    tone: "good",
  });
  return offer;
}

// ───────────────────────── Back Room: private museum ─────────────────────────

export const museumCost = (s: GameState) => roundNice(400_000 * wealthOf(s));
export const museumUpkeep = (s: GameState) => roundNice(25_000 * wealthOf(s));
export const hasMuseum = (s: GameState) => !!s.player.flags.museum;
export const displayable = (a: Asset) => (a.kind === "collectible" || a.kind === "heirloom") && !a.meta.broken;
export const displayed = (s: GameState) => s.assets.filter((a) => displayable(a) && !!a.meta.displayed);

export function museumBlock(s: GameState): string | false {
  const m = manageBlock(s);
  if (m) return m;
  if (s.player.age < 21) return "Age 21+";
  if (hasMuseum(s)) return "Already own one";
  const c = museumCost(s);
  if (fin(s.player.money) < c) return `Need ${fmtMoney(c)}`;
  return false;
}

export function openMuseum(s: GameState): boolean {
  const why = museumBlock(s);
  if (why) {
    notify(s, "Private Museum", why, "🏛️");
    return false;
  }
  const cost = museumCost(s);
  const p = s.player;
  p.flags.museum = true;
  p.flags.museumName = `The ${p.last} Collection of Curious Things`;
  p.flags.museumRep = 20;
  result(ctxOf(s), {
    title: "Private Museum",
    emoji: "🏛️",
    text: `I bought an old bank building for ${fmtMoney(cost)} and opened ${p.flags.museumName}. The gift shop sells my face on a mug.`,
    effects: [{ money: -cost }, { stat: "happiness", d: [4, 9] }],
    tone: "major",
  });
  return true;
}

export function closeMuseum(s: GameState): boolean {
  const p = s.player;
  if (!hasMuseum(s)) return false;
  const why = manageBlock(s);
  if (why) {
    notify(s, "Private Museum", why, "🏛️");
    return false;
  }
  const back = Math.round(museumCost(s) * 0.5);
  const name = String(p.flags.museumName ?? "my museum");
  delete p.flags.museum;
  delete p.flags.museumName;
  delete p.flags.museumRep;
  delete p.flags.museumIncome;
  for (const a of s.assets) delete a.meta.displayed;
  result(ctxOf(s), { title: "Museum closed", emoji: "🏚️", text: `I closed ${name} and sold the building for ${fmtMoney(back)}. The mugs are worthless.`, effects: [{ money: back }] });
  return true;
}

export function toggleDisplay(s: GameState, id: string): boolean {
  const a = s.assets.find((x) => x.id === id);
  if (!a || !displayable(a) || !hasMuseum(s)) return false;
  if (s.player.prison) return false;
  if (a.meta.displayed) delete a.meta.displayed;
  else a.meta.displayed = true;
  return true;
}

/** Projected yearly ticket money before upkeep. */
export function museumTicketIncome(s: GameState): number {
  const items = displayed(s);
  const rep = clamp(fin(s.player.flags.museumRep, 20));
  const v = items.reduce((t, a) => t + fin(a.value), 0);
  return Math.round(v * 0.025 * (0.6 + rep / 100) + items.length * 1500 * wealthOf(s));
}

export function museumYear(s: GameState) {
  const p = s.player;
  if (!p.alive || !hasMuseum(s)) return;
  const items = displayed(s);
  p.flags.museumRep = clamp(fin(p.flags.museumRep, 20) + Math.min(6, items.length) - 2 + int(s, -2, 3));
  const tickets = museumTicketIncome(s);
  const upkeep = museumUpkeep(s);
  const net = tickets - upkeep;
  if (tickets > 0) gain(s, tickets);
  pay(s, upkeep);
  p.flags.museumIncome = net;
  // rare heist
  if (items.length && chance(s, 0.03)) {
    const victim = pick(s, items);
    s.assets = s.assets.filter((x) => x.id !== victim.id);
    const payout = victim.meta.insured ? Math.round(victim.value * 0.9) : 0;
    if (payout) gain(s, payout);
    log(s, `🕵️ Thieves rappelled into ${p.flags.museumName} and stole my ${victim.name.toLowerCase()}.${payout ? ` Insurance paid ${fmtMoney(payout)}.` : " It wasn't insured. I'm taking up screaming."}`, "bad");
  }
  log(
    s,
    `🏛️ ${p.flags.museumName}: ${items.length} ${items.length === 1 ? "piece" : "pieces"} on display, ${net >= 0 ? "earned" : "lost"} ${fmtMoney(Math.abs(net))} after upkeep.`,
    net >= 0 ? "good" : "neutral",
    { money: net || undefined },
  );
}

registerYearly({ id: "museum", order: 43, run: museumYear });
