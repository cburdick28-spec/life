// System module: money. Cost of living, bank loans, student loans, mortgages,
// the shop (houses, cars, boats, aircraft, jewelry, instruments), selling, renovating,
// insurance, and yearly asset upkeep (value drift, condition decay, repair bills, crashes).
import { queueEvent } from "@/engine/events";
import { addMoney, addRel, addStat, bump, clamp, count, ctxOf, fmtMoney, hooks, log, netWorth, nextId, parents, used } from "@/engine/core";
import { notify, result } from "@/engine/effects";
import { registerActions, registerEvents, registerYearly } from "@/engine/registry";
import { chance, gauss, int, nextRaw, pick } from "@/engine/rng";
import type { Asset, AssetKind, Ctx, GameState, Player } from "@/engine/types";
import { countryById } from "@/engine/world";

// ───────────────────────── number safety ─────────────────────────

/** Coerce anything to a finite number (NaN / Infinity / junk → fallback). */
export function fin(v: unknown, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/** Pay money out of pocket. Always a non-negative whole amount. Can push cash below zero (debt). */
export function pay(s: GameState, amount: number): number {
  const a = Math.max(0, Math.round(fin(amount)));
  if (!Number.isFinite(s.player.money)) s.player.money = 0;
  addMoney(s, -a);
  return a;
}

/** Receive money. */
export function gain(s: GameState, amount: number): number {
  const a = Math.max(0, Math.round(fin(amount)));
  if (!Number.isFinite(s.player.money)) s.player.money = 0;
  addMoney(s, a);
  return a;
}

/** Round a price to something a human would list. */
export function roundNice(n: number): number {
  const v = Math.max(1, fin(n, 1));
  if (v >= 10_000_000) return Math.round(v / 100_000) * 100_000;
  if (v >= 1_000_000) return Math.round(v / 10_000) * 10_000;
  if (v >= 100_000) return Math.round(v / 1_000) * 1_000;
  if (v >= 10_000) return Math.round(v / 100) * 100;
  if (v >= 1_000) return Math.round(v / 10) * 10;
  return Math.max(1, Math.round(v));
}

/** Clamp to an arbitrary range (core clamp defaults to 0..100). */
export const within = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, fin(v, lo)));

// ───────────────────────── deterministic local RNG ─────────────────────────
// Listings, tenant applicants and auction lots must be visible during render, where we may not
// touch s.rng. So they come from a pure hash of (seed, year, ...) and look the same until next year.

export function hashStr(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
}

export function seeded(...parts: (string | number | undefined)[]): { rng: number } {
  const r = { rng: hashStr(parts.map((x) => String(x ?? "")).join("|")) };
  nextRaw(r);
  nextRaw(r);
  return r;
}

// ───────────────────────── context helpers ─────────────────────────

export function wealthOf(s: GameState): number {
  return within(fin(countryById(s.player.country).wealth, 1), 0.15, 3);
}

/** Price multiplier per asset class: houses follow the local economy, cars partly, the rest is global. */
export function priceScale(s: GameState, kind: AssetKind): number {
  const w = wealthOf(s);
  if (kind === "house") return within(w, 0.25, 2.5);
  if (kind === "car") return 0.75 + 0.25 * w;
  return 1;
}

/** Hidden karma tilts luck: 0.7x (karma 0) to 1.4x (karma 100). */
export function karmaLuck(s: GameState): number {
  return 0.7 + (0.7 * clamp(fin(s.player.hidden?.karma, 50))) / 100;
}

export function incomeOf(p: Player): number {
  return Math.max(0, fin(p.career?.salary)) + Math.max(0, fin(p.pension));
}

export function addStress(s: GameState, d: number) {
  s.player.stress = clamp(fin(s.player.stress, 0) + fin(d));
}

/** Why the player can't shop/trade right now, or false. */
export function shopBlock(s: GameState): string | false {
  const p = s.player;
  if (!p.alive) return "You're dead";
  if (p.prison) return "Not from a prison cell";
  if (fin(p.money) < 0) return "Pay off your debt first";
  return false;
}

/** Why the player can't manage existing stuff (sell, renovate...), or false. */
export function manageBlock(s: GameState): string | false {
  const p = s.player;
  if (!p.alive) return "You're dead";
  if (p.prison) return "Not from a prison cell";
  return false;
}

// ───────────────────────── asset value model ─────────────────────────
// Every asset stores meta.base = its value in perfect condition. value = base × condition factor.

const COND_FLOOR: Record<AssetKind, number> = {
  house: 0.55,
  car: 0.45,
  boat: 0.5,
  aircraft: 0.5,
  jewelry: 0.75,
  instrument: 0.6,
  heirloom: 0.3,
  business: 1,
  collectible: 0.5,
};

export function condFactor(kind: AssetKind, cond: number): number {
  const f = COND_FLOOR[kind] ?? 0.6;
  return f + ((1 - f) * clamp(fin(cond, 50))) / 100;
}

export function baseOf(a: Asset): number {
  const b = fin(a.meta?.base, NaN);
  if (Number.isFinite(b) && b >= 1) return b;
  return Math.max(1, fin(a.value, 1) / condFactor(a.kind, a.condition));
}

export function refreshValue(a: Asset) {
  if (!a.meta) a.meta = {};
  a.condition = clamp(Math.round(fin(a.condition, 50)));
  if (a.kind === "business") {
    a.value = Math.max(1, Math.round(fin(a.value, 1)));
    return;
  }
  if (a.meta.broken) {
    a.value = 1;
    return;
  }
  a.value = Math.max(1, Math.round(baseOf(a) * condFactor(a.kind, a.condition)));
}

export function setBase(a: Asset, base: number) {
  if (!a.meta) a.meta = {};
  a.meta.base = Math.max(1, Math.round(fin(base, 1)));
  refreshValue(a);
}

/** Make sure older/foreign assets have the fields we rely on. */
export function ensureAsset(a: Asset) {
  if (!a.meta) a.meta = {};
  a.condition = clamp(Math.round(fin(a.condition, 60)));
  a.value = Math.max(1, Math.round(fin(a.value, 1)));
  a.purchasePrice = Math.max(0, Math.round(fin(a.purchasePrice, a.value)));
  if (a.kind !== "business" && !(fin(a.meta.base, 0) >= 1)) a.meta.base = Math.round(baseOf(a));
  if (a.mortgage) {
    a.mortgage.balance = Math.max(0, Math.round(fin(a.mortgage.balance)));
    a.mortgage.yearlyPayment = Math.max(0, Math.round(fin(a.mortgage.yearlyPayment)));
    a.mortgage.yearsLeft = Math.max(0, Math.round(fin(a.mortgage.yearsLeft)));
    if (a.mortgage.balance <= 0) delete a.mortgage;
  }
}

export const assetsOfKind = (s: GameState, kind: AssetKind) => s.assets.filter((a) => a.kind === kind);

/** The house the player lives in: the most valuable one that isn't a rental. */
export function primaryHome(s: GameState): Asset | undefined {
  let best: Asset | undefined;
  for (const a of s.assets) {
    if (a.kind !== "house" || a.rental) continue;
    if (!best || a.value > best.value) best = a;
  }
  return best;
}

export function livingParents(s: GameState) {
  return parents(s).filter((p) => p.alive);
}

export function livingWithParents(s: GameState): boolean {
  const p = s.player;
  if (p.age < 18) return true;
  if (p.prison || p.flags.movedOut) return false;
  if (p.age >= 30) return false;
  if (primaryHome(s)) return false;
  return livingParents(s).length > 0;
}

// ───────────────────────── credit, loans, mortgages ─────────────────────────

export function creditScore(p: Player): number {
  return within(Math.round(fin(p.flags.creditScore, 650)), 300, 850);
}

export function adjustCredit(p: Player, d: number) {
  p.flags.creditScore = within(Math.round(creditScore(p) + d), 300, 850);
}

export function loanBalance(p: Player): number {
  return Math.max(0, Math.round(fin(p.flags.loanBalance)));
}

export function loanRate(p: Player): number {
  return within(fin(p.flags.loanRate, 0.1), 0, 0.5);
}

/** Net worth including the bank loan (core netWorth now subtracts it). */
export function trueNetWorth(s: GameState): number {
  return Math.round(fin(netWorth(s)));
}

/** Payment that clears `principal` in `years` equal yearly installments. */
export function annuity(principal: number, rate: number, years: number): number {
  const P = Math.max(0, fin(principal));
  const n = Math.max(1, Math.round(fin(years, 1)));
  const r = Math.max(0, fin(rate));
  if (P <= 0) return 0;
  if (r === 0) return P / n;
  return (P * r) / (1 - Math.pow(1 + r, -n));
}

export const LOAN_YEARS = 5;
export const MORTGAGE_YEARS = 30;
export const DOWN_PAYMENT = 0.2;

export function bankruptRecently(s: GameState): boolean {
  const y = fin(s.player.flags.bankruptYear, NaN);
  return Number.isFinite(y) && s.year - y < 7;
}

export interface LoanOffer {
  max: number;
  rate: number;
  years: number;
  reason?: string;
}

export function loanOffer(s: GameState): LoanOffer {
  const p = s.player;
  const credit = creditScore(p);
  const rate = Math.round((0.06 + ((850 - credit) / 550) * 0.14) * 1000) / 1000;
  const base: LoanOffer = { max: 0, rate, years: LOAN_YEARS };
  if (!p.alive) return { ...base, reason: "You're dead" };
  if (p.age < 18) return { ...base, reason: "Age 18+" };
  if (p.prison) return { ...base, reason: "Not from a prison cell" };
  if (bankruptRecently(s)) return { ...base, reason: "Bankrupt in the last 7 years" };
  if (credit < 450) return { ...base, reason: "Credit score too low" };
  const assets = s.assets.reduce((t, a) => t + Math.max(0, fin(a.value) - fin(a.mortgage?.balance)), 0);
  const raw = Math.max(2000 * wealthOf(s), incomeOf(p) * 1.5 + assets * 0.3);
  const creditFactor = within((credit - 300) / 550, 0.1, 1);
  const max = Math.min(50_000_000, Math.floor((raw * creditFactor - loanBalance(p)) / 100) * 100);
  if (max < 500) return { ...base, max: 0, reason: "Loan limit reached" };
  return { ...base, max };
}

export function takeLoan(s: GameState, amount: number): boolean {
  const p = s.player;
  const offer = loanOffer(s);
  const amt = Math.round(fin(amount));
  if (offer.reason) {
    notify(s, "Bank Loan", `The bank said no: ${offer.reason.toLowerCase()}.`, "🏦", "bad");
    return false;
  }
  if (amt < 100 || amt > offer.max) {
    notify(s, "Bank Loan", `They'll lend me up to ${fmtMoney(offer.max)}.`, "🏦");
    return false;
  }
  const old = loanBalance(p);
  const blended = old > 0 ? (old * loanRate(p) + amt * offer.rate) / (old + amt) : offer.rate;
  p.flags.loanBalance = old + amt;
  p.flags.loanRate = Math.round(blended * 1000) / 1000;
  p.flags.loanYears = LOAN_YEARS;
  addStress(s, 4);
  result(ctxOf(s), {
    title: "Bank Loan",
    emoji: "🏦",
    text: `I borrowed ${fmtMoney(amt)} from the bank at ${(offer.rate * 100).toFixed(1)}% interest. The loan officer's handshake lasted a little too long.`,
    effects: [{ money: amt }],
  });
  return true;
}

export function repayLoan(s: GameState, amount: number): number {
  const p = s.player;
  const bal = loanBalance(p);
  const amt = Math.min(bal, Math.round(fin(amount)), Math.max(0, Math.floor(fin(p.money))));
  if (bal <= 0) {
    notify(s, "Bank Loan", "I don't owe the bank anything. Weird feeling.", "🏦");
    return 0;
  }
  if (amt <= 0) {
    notify(s, "Bank Loan", "I don't have any cash to pay it down with.", "🏦", "bad");
    return 0;
  }
  p.flags.loanBalance = bal - amt;
  if (bal - amt <= 0) {
    delete p.flags.loanBalance;
    delete p.flags.loanRate;
    delete p.flags.loanYears;
    adjustCredit(p, 15);
    addStress(s, -6);
  }
  result(ctxOf(s), {
    title: "Bank Loan",
    emoji: "🏦",
    text: bal - amt <= 0 ? `I paid off my bank loan in full. I'm free! Financially, at least.` : `I paid ${fmtMoney(amt)} toward my bank loan. ${fmtMoney(bal - amt)} to go.`,
    effects: [{ money: -amt }],
    tone: bal - amt <= 0 ? "good" : "neutral",
  });
  return amt;
}

/** This year's base mortgage rate (same for everyone in this world this year) plus a credit spread. */
export function mortgageRate(s: GameState): number {
  const base = 0.035 + nextRaw(seeded(s.seed, s.year, "mortgage-rate")) * 0.03;
  const spread = ((850 - creditScore(s.player)) / 550) * 0.025;
  return Math.round((base + spread) * 10000) / 10000;
}

export interface MortgageQuote {
  down: number;
  principal: number;
  rate: number;
  yearly: number;
  monthly: number;
  years: number;
}

export function mortgageQuote(s: GameState, price: number): MortgageQuote {
  const p = Math.max(0, Math.round(fin(price)));
  const down = Math.round(p * DOWN_PAYMENT);
  const principal = p - down;
  const rate = mortgageRate(s);
  const yearly = Math.round(annuity(principal, rate, MORTGAGE_YEARS));
  return { down, principal, rate, yearly, monthly: Math.round(yearly / 12), years: MORTGAGE_YEARS };
}

/** Why the bank refuses a mortgage on this price, or false. */
export function mortgageBlock(s: GameState, price: number): string | false {
  const p = s.player;
  const q = mortgageQuote(s, price);
  if (p.age < 18) return "Age 18+";
  if (bankruptRecently(s)) return "Bankrupt in the last 7 years";
  if (creditScore(p) < 520) return "Credit score too low";
  if (fin(p.money) < q.down) return `Need ${fmtMoney(q.down)} down`;
  const income = incomeOf(p);
  const cushion = fin(p.money) - q.down;
  if (q.yearly > income * 0.45 && cushion < q.yearly * 5) return "Income too low for this mortgage";
  return false;
}

/**
 * Advance one mortgage by a year. Returns what was paid (0 if missed).
 * Exported for tests: amortization must land on exactly 0 after the final payment.
 */
export function mortgageStep(a: Asset): { interest: number; principal: number; payment: number } {
  const m = a.mortgage;
  if (!m) return { interest: 0, principal: 0, payment: 0 };
  const rate = within(fin(a.meta.mortgageRate, 0.05), 0, 0.3);
  const interest = Math.round(m.balance * rate);
  let payment = m.yearlyPayment;
  if (m.yearsLeft <= 1 || payment >= m.balance + interest) payment = m.balance + interest;
  const principal = Math.max(0, payment - interest);
  m.balance = Math.max(0, m.balance - principal);
  m.yearsLeft = Math.max(0, m.yearsLeft - 1);
  return { interest, principal, payment };
}

// ───────────────────────── shop catalogs ─────────────────────────

export type ShopCat = "house" | "car" | "boat" | "aircraft" | "jewelry" | "instrument";
export const SHOP_CATS: { id: ShopCat; label: string; emoji: string; minAge: number }[] = [
  { id: "house", label: "Homes", emoji: "🏡", minAge: 18 },
  { id: "car", label: "Cars", emoji: "🚗", minAge: 16 },
  { id: "boat", label: "Boats", emoji: "⛵", minAge: 18 },
  { id: "aircraft", label: "Aircraft", emoji: "✈️", minAge: 18 },
  { id: "jewelry", label: "Bling", emoji: "💎", minAge: 12 },
  { id: "instrument", label: "Music", emoji: "🎸", minAge: 8 },
];

export interface Listing {
  key: string;
  kind: ShopCat;
  name: string;
  emoji: string;
  blurb: string;
  price: number;
  condition: number;
  minAge: number;
  meta: Record<string, number | string | boolean>;
}

interface HouseTier {
  type: string;
  emoji: string;
  price: [number, number];
  adj: string[];
  slots: number;
}

export const HOUSE_TIERS: HouseTier[] = [
  { type: "studio apartment", emoji: "🏢", price: [55_000, 120_000], adj: ["Cozy", "Shoebox", "Sun-starved", "Snug", "Above-a-laundromat"], slots: 2 },
  { type: "one-bedroom condo", emoji: "🏬", price: [120_000, 240_000], adj: ["Bright", "Freshly painted", "Slightly tilted", "Breezy", "Hip"], slots: 2 },
  { type: "townhouse", emoji: "🏘️", price: [220_000, 380_000], adj: ["Narrow", "Brick", "End-unit", "Charming", "Three-story"], slots: 3 },
  { type: "family home", emoji: "🏡", price: [340_000, 620_000], adj: ["Suburban", "Cul-de-sac", "Split-level", "Picket-fenced", "Roomy"], slots: 3 },
  { type: "historic house", emoji: "🏠", price: [550_000, 1_100_000], adj: ["Victorian", "Craftsman", "Creaky colonial", "Ivy-covered", "Gabled"], slots: 3 },
  { type: "modern villa", emoji: "🏖️", price: [1_200_000, 3_000_000], adj: ["Glass-walled", "Minimalist", "Cliffside", "Infinity-pool", "Architect-designed"], slots: 4 },
  { type: "penthouse", emoji: "🌇", price: [3_000_000, 9_000_000], adj: ["Sky-high", "Full-floor", "Panoramic", "Rooftop-garden", "Two-level"], slots: 4 },
  { type: "mansion", emoji: "🏰", price: [8_000_000, 25_000_000], adj: ["Gated", "Twelve-bedroom", "Marble-floored", "Hilltop", "Ballroom-equipped"], slots: 5 },
  { type: "mega-mansion", emoji: "🏯", price: [25_000_000, 70_000_000], adj: ["Absurd", "Bowling-alley", "Helipad-topped", "Forty-bathroom", "Moat-adjacent"], slots: 6 },
  { type: "private island", emoji: "🏝️", price: [60_000_000, 220_000_000], adj: ["Palm-fringed", "Secluded", "Volcanic", "Turquoise-lagoon", "Villain-lair-ready"], slots: 6 },
];

const STREETS = [
  "Crooked Elm St",
  "Pigeon Row",
  "Lantern Way",
  "Old Mill Rd",
  "Bramble Ct",
  "Gasworks Ln",
  "Harbor View Dr",
  "Juniper Terrace",
  "Foxglove Ave",
  "Copper Kettle Ln",
  "Quarry Hill Rd",
  "Velvet Hollow",
  "Peppercorn Pl",
  "Tinker St",
  "Marigold Crescent",
  "Lighthouse Rd",
  "Thistle Walk",
  "Badger Bend",
];
const ISLANDS = ["Gull Rock Cay", "Little Pelican Key", "the Isle of Mild Inconvenience", "Coconut Regret Atoll", "Mango Hermit Island", "Sandpiper Reach"];

interface CatalogItem {
  name: string;
  emoji: string;
  price: number;
  blurb: string;
  minAge?: number;
  meta?: Record<string, number | string | boolean>;
  /** always sold used, in this condition range */
  used?: [number, number];
}

export const CARS: CatalogItem[] = [
  { name: "Rustbucket Sputter", emoji: "🚗", price: 4_500, blurb: "Beater · runs on hope", used: [12, 40] },
  { name: "Zippa Budgie scooter", emoji: "🛵", price: 2_600, blurb: "Moped · 49cc of fury" },
  { name: "Kobold Pip hatchback", emoji: "🚗", price: 15_500, blurb: "Compact · parks anywhere" },
  { name: "Hanami Breeze sedan", emoji: "🚙", price: 24_000, blurb: "Sedan · aggressively reliable" },
  { name: "Ostrava Nestling minivan", emoji: "🚐", price: 33_000, blurb: "Minivan · seats 7 regrets" },
  { name: "Marlow Tradesman pickup", emoji: "🛻", price: 41_000, blurb: "Pickup · friends will ask you to help them move" },
  { name: "Velta Comet EV", emoji: "🚘", price: 44_000, blurb: "Electric · silent and smug" },
  { name: "Brannock Trailhound SUV", emoji: "🚙", price: 52_000, blurb: "SUV · has never seen mud" },
  { name: "Pemberton '67 Roadster", emoji: "🏎️", price: 68_000, blurb: "Classic · gains value with age", meta: { classic: true } },
  { name: "Granite Haulmaster truck", emoji: "🚚", price: 78_000, blurb: "Heavy truck · why though" },
  { name: "Calloway Regent", emoji: "🚘", price: 92_000, blurb: "Luxury sedan · heated everything" },
  { name: "Vireo GT coupe", emoji: "🏎️", price: 118_000, blurb: "Sports car · loud on purpose" },
  { name: "Sentinel Armada", emoji: "🚙", price: 145_000, blurb: "Luxury SUV · tinted to the max" },
  { name: "Brannock Grand Stretch limo", emoji: "🚘", price: 190_000, blurb: "Limousine · prom-night energy" },
  { name: "Aurelio Fenice", emoji: "🏎️", price: 340_000, blurb: "Supercar · 0-60 in a gasp" },
  { name: "Kestrel Nimbus GT", emoji: "🏎️", price: 460_000, blurb: "Grand tourer · hand-stitched smugness" },
  { name: "Halcyon Zephyr S", emoji: "🏎️", price: 2_600_000, blurb: "Hypercar · 1,600 horsepower of midlife crisis" },
  { name: "Nordvik Iceline", emoji: "🏎️", price: 3_400_000, blurb: "Hypercar · only 12 exist, now 13" },
];

export const BOATS: CatalogItem[] = [
  { name: "Puffin inflatable dinghy", emoji: "🛶", price: 1_200, blurb: "Inflatable · pray for calm water" },
  { name: "Skimmer jet ski", emoji: "🌊", price: 12_000, blurb: "Jet ski · annoys every swimmer" },
  { name: "Lakeloon bass boat", emoji: "🚤", price: 28_000, blurb: "Fishing boat · comes with a cooler" },
  { name: "Saltmarrow 24 sloop", emoji: "⛵", price: 65_000, blurb: "Sailboat · learn knots or die trying" },
  { name: "Gullwing cabin cruiser", emoji: "🛥️", price: 240_000, blurb: "Cruiser · sleeps four, seasick six" },
  { name: "Breezeline catamaran", emoji: "⛵", price: 680_000, blurb: "Catamaran · two hulls, double the brag" },
  { name: "Abyssal Works personal submarine", emoji: "🫧", price: 4_500_000, blurb: "Submarine · for brooding underwater" },
  { name: "Saltmarrow 120 superyacht", emoji: "🛳️", price: 18_000_000, blurb: "Superyacht · has its own smaller boat" },
];

export const AIRCRAFT: CatalogItem[] = [
  { name: "Dragonfly ultralight", emoji: "🪂", price: 35_000, blurb: "Ultralight · basically a lawn chair with wings" },
  { name: "Gasbag hot-air balloon", emoji: "🎈", price: 45_000, blurb: "Balloon · steering not included" },
  { name: "Skylark Mk2 single-prop", emoji: "🛩️", price: 280_000, blurb: "Prop plane · four seats, one engine" },
  { name: "Heron twin-prop", emoji: "🛩️", price: 900_000, blurb: "Twin-prop · island-hopper" },
  { name: "Whirligig H3 helicopter", emoji: "🚁", price: 1_800_000, blurb: "Helicopter · skip all traffic forever" },
  { name: "Swiftjet light jet", emoji: "✈️", price: 6_500_000, blurb: "Private jet · leather recliners" },
  { name: "Albatross long-range jet", emoji: "✈️", price: 48_000_000, blurb: "Long-range jet · any continent by dinner" },
  { name: "The Flying Living Room (converted jumbo)", emoji: "✈️", price: 180_000_000, blurb: "Jumbo airliner · has a bedroom and a bad idea" },
];

export const JEWELRY: CatalogItem[] = [
  { name: "Mood ring (current mood: expensive)", emoji: "💍", price: 40, blurb: "Novelty · changes color, not your life", minAge: 8 },
  { name: "Gold rope chain", emoji: "📿", price: 1_800, blurb: "14k gold · instant swagger" },
  { name: "Freshwater pearl necklace", emoji: "📿", price: 3_200, blurb: "Pearls · classy and quiet" },
  { name: "Diamond stud earrings", emoji: "💎", price: 6_500, blurb: "Half-carat each · sparkle on a budget" },
  { name: "Sapphire cocktail ring", emoji: "💍", price: 18_000, blurb: "Sapphire · for pointing dramatically" },
  { name: "Platinum engagement ring", emoji: "💍", price: 24_000, blurb: "Two carats · no pressure", meta: { ring: true } },
  { name: "Hartmann & Fils chronograph", emoji: "⌚", price: 38_000, blurb: "Luxury watch · tells time expensively" },
  { name: "Emerald tennis bracelet", emoji: "💎", price: 42_000, blurb: "Emeralds · not for actual tennis" },
  { name: "Ruby tiara", emoji: "👑", price: 260_000, blurb: "Tiara · for a coronation you weren't invited to" },
  { name: "The Blushing Duchess pink diamond", emoji: "💎", price: 7_500_000, blurb: "18-carat pink diamond · has its own bodyguard" },
];

export const INSTRUMENTS: CatalogItem[] = [
  { name: "Kazoo of destiny", emoji: "🎶", price: 15, blurb: "Kazoo · drives parents insane", minAge: 4 },
  { name: "Secondhand ukulele", emoji: "🪕", price: 60, blurb: "Ukulele · four strings, zero respect" },
  { name: "Acoustic guitar", emoji: "🎸", price: 450, blurb: "Guitar · campfire ready" },
  { name: "Digital keyboard", emoji: "🎹", price: 900, blurb: "Keyboard · has a 'drum beat' button" },
  { name: "Brass trumpet", emoji: "🎺", price: 1_100, blurb: "Trumpet · neighbors will love it" },
  { name: "Electric guitar & amp", emoji: "🎸", price: 1_400, blurb: "Electric · goes to eleven" },
  { name: "Five-piece drum kit", emoji: "🥁", price: 2_200, blurb: "Drums · you will lose friends" },
  { name: "Tenor saxophone", emoji: "🎷", price: 3_000, blurb: "Sax · smooth, allegedly" },
  { name: "Upright piano", emoji: "🎹", price: 7_500, blurb: "Piano · weighs as much as a car" },
  { name: "Professional cello", emoji: "🎻", price: 16_000, blurb: "Cello · needs its own plane seat" },
  { name: "Concert grand piano", emoji: "🎹", price: 140_000, blurb: "Grand piano · the living room is now the piano room" },
  { name: "18th-century master violin", emoji: "🎻", price: 2_800_000, blurb: "Antique violin · gains value every year", meta: { vintage: true } },
];

const CATALOGS: Record<Exclude<ShopCat, "house">, CatalogItem[]> = {
  car: CARS,
  boat: BOATS,
  aircraft: AIRCRAFT,
  jewelry: JEWELRY,
  instrument: INSTRUMENTS,
};

function catMinAge(cat: ShopCat): number {
  return SHOP_CATS.find((c) => c.id === cat)?.minAge ?? 18;
}

function houseListings(s: GameState): Listing[] {
  const r = seeded(s.seed, s.year, "houses", s.player.city);
  const scale = priceScale(s, "house");
  const out: Listing[] = [];
  HOUSE_TIERS.forEach((t, i) => {
    const cond = int(r, 25, 100);
    const base = int(r, t.price[0], t.price[1]) * scale;
    const price = roundNice(base * condFactor("house", cond));
    const where = i === HOUSE_TIERS.length - 1 ? `${pick(r, ISLANDS)}, a boat ride from ${s.player.city}` : `${int(r, 2, 980)} ${pick(r, STREETS)}, ${s.player.city}`;
    out.push({
      key: `house-${i}`,
      kind: "house",
      name: `${pick(r, t.adj)} ${t.type}`,
      emoji: t.emoji,
      blurb: where,
      price,
      condition: cond,
      minAge: 18,
      meta: { tier: i, slots: t.slots, location: where },
    });
  });
  if (chance(r, 0.45)) {
    const cond = int(r, 8, 35);
    const where = `${int(r, 1, 99)} ${pick(r, STREETS)}, ${s.player.city}`;
    out.unshift({
      key: "house-haunted",
      kind: "house",
      name: pick(r, ["Suspiciously cheap Victorian", "Fixer-upper with a 'history'", "Former funeral parlor", "Creaky farmhouse (previous owners: 'gone')"]),
      emoji: "👻",
      blurb: `${where} · ghost included at no extra cost`,
      price: roundNice(int(r, 40_000, 160_000) * scale * condFactor("house", cond)),
      condition: cond,
      minAge: 18,
      meta: { tier: 3, slots: 3, location: where, haunted: true },
    });
  }
  return out;
}

function catalogListings(s: GameState, cat: Exclude<ShopCat, "house">): Listing[] {
  const r = seeded(s.seed, s.year, cat);
  const scale = priceScale(s, cat);
  const items = CATALOGS[cat];
  let pool = items.map((it, i) => ({ it, i }));
  if (cat === "car") {
    // ten random models a year, always including a cheap option
    const keyed = pool.map((x) => ({ x, k: nextRaw(r) })).sort((a, b) => a.k - b.k);
    const picked = keyed.slice(0, 10).map((y) => y.x);
    if (!picked.some((x) => x.i === 0)) picked[picked.length - 1] = pool[0];
    pool = picked.sort((a, b) => a.it.price - b.it.price);
  }
  return pool.map(({ it, i }) => {
    const fresh = !it.used && (cat === "jewelry" || cat === "instrument" || chance(r, 0.55));
    const cond = it.used ? int(r, it.used[0], it.used[1]) : fresh ? 100 : int(r, 45, 92);
    const jitter = 0.92 + nextRaw(r) * 0.16;
    const price = roundNice(it.price * scale * jitter * condFactor(cat, cond));
    return {
      key: `${cat}-${i}`,
      kind: cat,
      name: it.name,
      emoji: it.emoji,
      blurb: `${it.blurb}${fresh ? " · new" : ` · used`}`,
      price,
      condition: cond,
      minAge: it.minAge ?? catMinAge(cat),
      meta: { ...(it.meta ?? {}) },
    };
  });
}

/** This year's listings for a shop category. Pure: same state → same listings. */
export function listings(s: GameState, cat: ShopCat): Listing[] {
  return cat === "house" ? houseListings(s) : catalogListings(s, cat);
}

export function findListing(s: GameState, key: string): Listing | undefined {
  const cat = key.split("-")[0] as ShopCat;
  if (!SHOP_CATS.some((c) => c.id === cat)) return undefined;
  return listings(s, cat).find((l) => l.key === key);
}

export type PayMode = "cash" | "mortgage";

/** Why this listing can't be bought this way, or false. */
export function buyBlock(s: GameState, l: Listing, mode: PayMode = "cash"): string | false {
  const p = s.player;
  if (!p.alive) return "You're dead";
  if (p.prison) return "Not from a prison cell";
  if (p.age < l.minAge) return `Age ${l.minAge}+`;
  if (used(s, `bought:${l.key}`)) return "Sold to me already";
  if (fin(p.money) < 0) return "Pay off your debt first";
  if (mode === "mortgage") {
    if (l.kind !== "house") return "Cash only";
    return mortgageBlock(s, l.price);
  }
  if (fin(p.money) < l.price) return `Need ${fmtMoney(l.price)}`;
  return false;
}

const BUY_LINES: Record<ShopCat, string[]> = {
  house: [
    "I bought a {item} at {where}. I already hate the neighbor's wind chimes.",
    "I got the keys to a {item} at {where}. I walked around touching every wall like a weirdo.",
    "I'm a homeowner now: a {item} at {where}. Time to develop strong opinions about gutters.",
  ],
  car: [
    "I bought a {item}. I sat in it in the driveway for an hour just vibing.",
    "I drove a {item} off the lot. It lost value before I hit the first stoplight.",
    "New ride: a {item}. I named it immediately.",
  ],
  boat: ["I bought a {item}. I'm a captain now. I bought the hat too.", "I bought a {item}. Two happiest days: the day I bought it, and the day I sell it, apparently."],
  aircraft: ["I bought a {item}. My carbon footprint is now visible from space.", "I'm the proud owner of a {item}. I've started saying 'wheels up' unironically."],
  jewelry: ["I bought a {item}. I keep catching my reflection on purpose.", "I treated myself to a {item}. Worth it? Absolutely not. Do I care? Also no."],
  instrument: ["I bought a {item}. The neighbors have started a group chat about me.", "I bought a {item}. My first song was objectively bad."],
};

/** Buy a listing. Returns the new asset id or null. */
export function buyListing(s: GameState, key: string, mode: PayMode = "cash"): string | null {
  const l = findListing(s, key);
  if (!l) {
    notify(s, "Shop", "That listing is gone.", "🚫");
    return null;
  }
  const why = buyBlock(s, l, mode);
  if (why) {
    notify(s, "Can't buy that", why, "🚫");
    return null;
  }
  bump(s, `bought:${l.key}`);
  const p = s.player;
  const a: Asset = {
    id: nextId(s, "a"),
    kind: l.kind,
    name: l.name,
    emoji: l.emoji,
    purchasePrice: l.price,
    value: l.price,
    condition: l.condition,
    yearBought: s.year,
    meta: { ...l.meta, base: Math.round(l.price / condFactor(l.kind, l.condition)) },
  };
  refreshValue(a);
  let cost = l.price;
  let extra = "";
  if (mode === "mortgage") {
    const q = mortgageQuote(s, l.price);
    cost = q.down;
    a.mortgage = { balance: q.principal, yearlyPayment: q.yearly, yearsLeft: MORTGAGE_YEARS };
    a.meta.mortgageRate = q.rate;
    extra = ` I put ${fmtMoney(q.down)} down and owe the bank ${fmtMoney(q.principal)} for the next 30 years.`;
    addStress(s, 5);
  }
  s.assets.push(a);
  if (l.kind === "house") {
    count(s, "housesBought");
    if (p.age >= 18) p.flags.movedOut = true;
    delete p.flags.couchSurfing;
  }
  if (l.kind === "car") count(s, "carsBought");
  const line = pick(s, BUY_LINES[l.kind])
    .replace("{item}", l.name.charAt(0).toLowerCase() + l.name.slice(1))
    .replace("{where}", String(l.meta.location ?? p.city));
  result(ctxOf(s), {
    title: mode === "mortgage" ? "Mortgage approved" : "Purchased",
    emoji: l.emoji,
    text: line + extra,
    effects: [{ money: -cost }, { stat: "happiness", d: [2, 6] }],
    tone: "good",
  });
  return a.id;
}

// ───────────────────────── selling ─────────────────────────

export const SELLABLE: AssetKind[] = ["house", "car", "boat", "aircraft", "jewelry", "instrument", "collectible"];

/** Chance a buyer pays the asking price. Above market it drops fast. */
export function saleOdds(a: Asset, listPrice: number): number {
  const ratio = Math.max(0, fin(listPrice)) / Math.max(1, fin(a.value, 1));
  return within(0.9 - 2 * (ratio - 1), 0.05, 0.95);
}

export const SALE_TRIES_PER_YEAR = 3;

export function sellBlock(s: GameState, a: Asset): string | false {
  const m = manageBlock(s);
  if (m) return m;
  if (!SELLABLE.includes(a.kind)) return "Can't list this";
  if (used(s, `sell:${a.id}`) >= SALE_TRIES_PER_YEAR) return "No more showings this year";
  return false;
}

/**
 * List an asset at a price. Three outcomes: sold at asking, a lowball offer (popup), or no buyers.
 */
export function sellAsset(s: GameState, id: string, listPrice: number): "sold" | "offer" | "none" | "blocked" {
  const a = s.assets.find((x) => x.id === id);
  if (!a) return "blocked";
  const why = sellBlock(s, a);
  const price = Math.round(fin(listPrice));
  if (why || price < 1) {
    notify(s, "Can't sell", why || "Pick a real price.", "🚫");
    return "blocked";
  }
  bump(s, `sell:${a.id}`);
  if (chance(s, saleOdds(a, price))) {
    completeSale(s, a.id, price);
    return "sold";
  }
  if (chance(s, 0.5)) {
    const offer = Math.max(1, roundNice(a.value * (0.8 + nextRaw(s) * 0.15)));
    queueEvent(s, "money-lowball", undefined, { assetId: a.id, offer, offerText: fmtMoney(offer), item: a.name.toLowerCase(), asked: fmtMoney(price) });
    return "offer";
  }
  notify(
    s,
    "No buyers",
    pick(s, [
      `Nobody wanted my ${a.name.toLowerCase()} at ${fmtMoney(price)}. One guy came by just to use the bathroom.`,
      `Zero offers on my ${a.name.toLowerCase()}. The market has spoken, and it said "lol".`,
      `I listed my ${a.name.toLowerCase()} for ${fmtMoney(price)}. Crickets. Literal crickets.`,
    ]),
    "🦗",
    "bad",
  );
  return "none";
}

/** Finalize a sale: pay off any mortgage, drop any tenant, remove the asset, pay the player. */
export function completeSale(s: GameState, id: string, price: number, opts: { silent?: boolean } = {}): number {
  const idx = s.assets.findIndex((x) => x.id === id);
  if (idx < 0) return 0;
  const a = s.assets[idx];
  const amt = Math.max(1, Math.round(fin(price, a.value)));
  const owed = Math.round(fin(a.mortgage?.balance));
  if (a.rental?.tenantId) {
    const t = s.people[a.rental.tenantId];
    if (t && t.role === "tenant") delete s.people[t.id];
  }
  s.assets.splice(idx, 1);
  const profit = amt - fin(a.purchasePrice);
  if (a.kind === "house") {
    count(s, "housesSold");
    if (profit > 0) count(s, "flipProfit", Math.round(profit));
  }
  const net = amt - owed;
  const tail = owed > 0 ? ` After paying off the ${fmtMoney(owed)} mortgage, I pocketed ${fmtMoney(net)}.` : "";
  const mood = profit >= 0 ? `a ${fmtMoney(profit)} profit` : `a ${fmtMoney(-profit)} loss`;
  result(ctxOf(s), {
    title: "Sold!",
    emoji: a.emoji,
    text: `I sold my ${a.name.toLowerCase()} for ${fmtMoney(amt)}. That's ${mood}.${tail}`,
    effects: [{ money: net }],
    tone: profit >= 0 ? "good" : "neutral",
    silent: opts.silent,
  });
  return net;
}

// ───────────────────────── renovation, repair, insurance ─────────────────────────

export interface RenoOption {
  id: string;
  label: string;
  emoji: string;
  costPct: number;
  gain: [number, number];
  /** house value bump on top of the condition gain */
  bump: [number, number];
}

const HOUSE_RENOS: RenoOption[] = [
  { id: "touchup", label: "Touch-up (paint, patch, pray)", emoji: "🖌️", costPct: 0.04, gain: [10, 20], bump: [0, 1] },
  { id: "full", label: "Full renovation", emoji: "🔨", costPct: 0.12, gain: [25, 40], bump: [1, 3] },
  { id: "gut", label: "Gut it and rebuild", emoji: "🏗️", costPct: 0.25, gain: [45, 65], bump: [2, 5] },
];
const VEHICLE_RENOS: RenoOption[] = [
  { id: "tune", label: "Tune-up", emoji: "🔧", costPct: 0.03, gain: [10, 20], bump: [0, 0] },
  { id: "overhaul", label: "Major overhaul", emoji: "⚙️", costPct: 0.1, gain: [25, 45], bump: [0, 0] },
  { id: "restore", label: "Full restoration", emoji: "✨", costPct: 0.22, gain: [50, 70], bump: [0, 1] },
];
const SMALL_RENOS: RenoOption[] = [
  { id: "clean", label: "Professional cleaning", emoji: "🧽", costPct: 0.03, gain: [10, 25], bump: [0, 0] },
  { id: "restore", label: "Expert restoration", emoji: "✨", costPct: 0.1, gain: [30, 60], bump: [0, 0] },
];

export function renoOptions(a: Asset): RenoOption[] {
  if (a.kind === "house") return HOUSE_RENOS;
  if (a.kind === "car" || a.kind === "boat" || a.kind === "aircraft") return VEHICLE_RENOS;
  if (a.kind === "jewelry" || a.kind === "instrument" || a.kind === "collectible") return SMALL_RENOS;
  return [];
}

export function renoCost(a: Asset, opt: RenoOption): number {
  return Math.max(25, roundNice(baseOf(a) * opt.costPct));
}

export function renoBlock(s: GameState, a: Asset, opt: RenoOption): string | false {
  const m = manageBlock(s);
  if (m) return m;
  if (a.condition >= 100) return "Already pristine";
  if (used(s, `reno:${a.id}`) >= 2) return "Contractors booked until next year";
  const c = renoCost(a, opt);
  if (fin(s.player.money) < c) return `Need ${fmtMoney(c)}`;
  return false;
}

export function renovate(s: GameState, id: string, optId: string): boolean {
  const a = s.assets.find((x) => x.id === id);
  const opt = a ? renoOptions(a).find((o) => o.id === optId) : undefined;
  if (!a || !opt) return false;
  const why = renoBlock(s, a, opt);
  if (why) {
    notify(s, "Can't do that", why, "🚫");
    return false;
  }
  bump(s, `reno:${a.id}`);
  const cost = renoCost(a, opt);
  const before = a.value;
  a.condition = clamp(a.condition + int(s, opt.gain[0], opt.gain[1]));
  const extra = int(s, opt.bump[0], opt.bump[1]);
  setBase(a, baseOf(a) * (1 + extra / 100));
  a.meta.renos = fin(a.meta.renos) + 1;
  const what = a.kind === "house" ? pick(s, ["The contractor only cried once.", "We found a mystery room. It's a closet now.", "I picked a paint color called 'Whispering Oat'."]) : pick(s, ["It looks better than it ever has.", "Good as new. Better, honestly.", "The mechanic said 'wow' in a good way."]);
  result(ctxOf(s), {
    title: opt.label,
    emoji: opt.emoji,
    text: `I spent ${fmtMoney(cost)} on my ${a.name.toLowerCase()}: condition is now ${a.condition}% and it's worth ${fmtMoney(a.value)} (was ${fmtMoney(before)}). ${what}`,
    effects: [{ money: -cost }],
    tone: "good",
  });
  return true;
}

const PREMIUM_RATE: Partial<Record<AssetKind, number>> = {
  house: 0.004,
  car: 0.04,
  boat: 0.02,
  aircraft: 0.025,
  jewelry: 0.015,
  instrument: 0.015,
  heirloom: 0.01,
  collectible: 0.01,
};

export function premium(a: Asset): number {
  const r = PREMIUM_RATE[a.kind];
  if (!r) return 0;
  return Math.max(50, Math.round(fin(a.value) * r));
}

export function toggleInsurance(s: GameState, id: string): boolean {
  const a = s.assets.find((x) => x.id === id);
  if (!a || !premium(a)) return false;
  const why = manageBlock(s);
  if (why) {
    notify(s, "Insurance", why, "🚫");
    return false;
  }
  if (a.meta.insured) {
    delete a.meta.insured;
    notify(s, "Insurance", `I cancelled the insurance on my ${a.name.toLowerCase()}. Living dangerously.`, "🛡️");
  } else {
    a.meta.insured = true;
    notify(s, "Insurance", `My ${a.name.toLowerCase()} is insured for ${fmtMoney(premium(a))}/yr. The agent called me "a wise steward".`, "🛡️", "good");
  }
  return true;
}

// ───────────────────────── charity ─────────────────────────

export function donate(s: GameState, amount: number): boolean {
  const p = s.player;
  const amt = Math.round(fin(amount));
  const why = manageBlock(s);
  if (why || amt < 1 || amt > fin(p.money)) {
    notify(s, "Charity", why || "I can't give away money I don't have.", "🤝");
    return false;
  }
  count(s, "donated", amt);
  p.hidden.karma = clamp(fin(p.hidden.karma, 50) + Math.min(10, 1 + Math.floor(Math.log10(Math.max(1, amt)))));
  const cause = pick(s, ["a children's hospital", "the local animal shelter", "a library that's mostly pigeons now", "a clean-water charity", "a retirement home for racing greyhounds", "a food bank", "a scholarship fund"]);
  result(ctxOf(s), {
    title: "Donation",
    emoji: "🤝",
    text: `I donated ${fmtMoney(amt)} to ${cause}. ${amt >= 1_000_000 ? "They're naming a wing after me." : amt >= 10_000 ? "They sent a very nice fruit basket." : "I felt like a good person for almost an hour."}`,
    effects: [{ money: -amt }, { stat: "happiness", d: [2, 6] }],
    tone: "good",
  });
  return true;
}

// ───────────────────────── bankruptcy ─────────────────────────

export function bankruptcyBlock(s: GameState): string | false {
  const p = s.player;
  if (p.age < 18) return "Age 18+";
  if (p.prison) return "Not from a prison cell";
  if (bankruptRecently(s)) return "Already bankrupt recently";
  if (fin(p.money) >= -1000 && trueNetWorth(s) >= 0) return "You're not broke enough";
  return false;
}

export function declareBankruptcy(s: GameState): boolean {
  const why = bankruptcyBlock(s);
  if (why) {
    notify(s, "Bankruptcy", why, "⚖️");
    return false;
  }
  const p = s.player;
  const seized: string[] = [];
  s.assets = s.assets.filter((a) => {
    const luxury = a.kind === "boat" || a.kind === "aircraft" || a.kind === "jewelry" || a.kind === "collectible";
    if (luxury || a.mortgage) {
      if (a.rental?.tenantId && s.people[a.rental.tenantId]?.role === "tenant") delete s.people[a.rental.tenantId];
      seized.push(a.name.toLowerCase());
      return false;
    }
    return true;
  });
  p.money = 0;
  delete p.flags.loanBalance;
  delete p.flags.loanRate;
  delete p.flags.loanYears;
  p.flags.creditScore = 380;
  p.flags.bankruptYear = s.year;
  count(s, "bankruptcies");
  addStress(s, -10);
  result(ctxOf(s), {
    title: "Bankruptcy",
    emoji: "⚖️",
    text: `I declared bankruptcy. ${seized.length ? `The court took my ${seized.slice(0, 3).join(", ")}${seized.length > 3 ? " and more" : ""}.` : "There wasn't much to take."} My debts are wiped, my credit is radioactive, and my student loans laughed and stayed.`,
    effects: [{ stat: "happiness", d: [-15, -8] }],
    tone: "bad",
  });
  return true;
}

// ───────────────────────── housing status ─────────────────────────

export function moveOut(s: GameState): boolean {
  const p = s.player;
  if (p.age < 18 || p.flags.movedOut) return false;
  p.flags.movedOut = true;
  result(ctxOf(s), {
    title: "Moved Out",
    emoji: "📦",
    text: "I moved out of my parents' place. My first dinner as an independent adult was dry cereal eaten over the sink.",
    effects: [{ stat: "happiness", d: [3, 8] }],
    tone: "good",
  });
  return true;
}

export function moveHome(s: GameState): boolean {
  const p = s.player;
  if (p.age < 18 || p.age >= 30 || !p.flags.movedOut || primaryHome(s) || !livingParents(s).length || p.prison) return false;
  delete p.flags.movedOut;
  delete p.flags.couchSurfing;
  for (const par of livingParents(s)) addRel(par, -int(s, 3, 8));
  result(ctxOf(s), {
    title: "Back Home",
    emoji: "🛏️",
    text: "I moved back into my childhood bedroom. The glow-in-the-dark stars on the ceiling are judging me.",
    effects: [{ stat: "happiness", d: [-6, -1] }],
  });
  return true;
}

// ───────────────────────── cost of living ─────────────────────────

export interface CostBreakdown {
  living: number;
  rent: number;
  homeUpkeep: number;
  total: number;
  status: "kid" | "prison" | "parents" | "owner" | "renter" | "student";
}

/** What this year of existing costs. Pure (no rng), so the UI can preview it. */
export function costOfLiving(s: GameState): CostBreakdown {
  const p = s.player;
  const w = wealthOf(s);
  if (p.age < 18) return { living: 0, rent: 0, homeUpkeep: 0, total: 0, status: "kid" };
  if (p.prison) return { living: 0, rent: 0, homeUpkeep: 0, total: 0, status: "prison" };
  if (livingWithParents(s)) {
    const living = Math.round(2400 * w);
    return { living, rent: 0, homeUpkeep: 0, total: living, status: "parents" };
  }
  const living = Math.round(7000 * w);
  const home = primaryHome(s);
  if (home) {
    const homeUpkeep = Math.round(fin(home.value) * 0.008);
    return { living, rent: 0, homeUpkeep, total: living + homeUpkeep, status: "owner" };
  }
  const student = p.education.stage === "university" || p.education.stage === "grad";
  const rent = Math.round(11_000 * w * (student ? 0.6 : 1));
  return { living, rent, homeUpkeep: 0, total: living + rent, status: student ? "student" : "renter" };
}

// ───────────────────────── yearly pieces ─────────────────────────

interface Ledger {
  living: number;
  housing: number;
  upkeep: number;
  debt: number;
  allowance: number;
}

function allowanceYear(s: GameState, L: Ledger) {
  const p = s.player;
  if (p.age < 5 || p.age > 17 || p.prison) return;
  const givers = livingParents(s).filter((x) => x.relationship >= 25 && fin(x.money) > 0);
  if (!givers.length) return;
  const g = givers.reduce((a, b) => (fin(b.generosity) > fin(a.generosity) ? b : a));
  const rich = fin(g.money) > 1_000_000 ? 4 : fin(g.money) > 100_000 ? 1.5 : 1;
  const amt = Math.round((40 + clamp(fin(g.generosity, 50)) * 4) * rich * wealthOf(s));
  if (amt <= 0 || fin(g.money) < amt) return;
  g.money = Math.round(fin(g.money) - amt);
  gain(s, amt);
  L.allowance += amt;
  if (!p.flags.allowanceStarted) {
    p.flags.allowanceStarted = true;
    log(s, `${g.first} started giving me an allowance: about ${fmtMoney(amt)} a year. I'm basically a tycoon.`, "good", { money: amt });
  }
}

function housingStatus(s: GameState) {
  const p = s.player;
  if (p.age < 18 || p.flags.movedOut) return;
  if (!livingParents(s).length) {
    p.flags.movedOut = true;
    if (!primaryHome(s)) log(s, "With no parents' place to crash at, I'm officially on my own.", "neutral");
    return;
  }
  if (p.age === 18 && !p.flags.askedMoveOut && !p.prison) {
    p.flags.askedMoveOut = true;
    queueEvent(s, "money-moving-out");
    return;
  }
  if (p.age >= 30 && !primaryHome(s)) {
    p.flags.movedOut = true;
    for (const par of livingParents(s)) addRel(par, -int(s, 2, 6));
    log(s, "I turned 30 and my parents changed the locks. I found my stuff on the lawn in labeled boxes.", "bad");
    return;
  }
  if (livingWithParents(s) && !p.prison) {
    for (const par of livingParents(s)) addRel(par, -int(s, 1, 3));
  }
}

function costOfLivingYear(s: GameState, L: Ledger) {
  const p = s.player;
  const c = costOfLiving(s);
  if (c.total <= 0) return;
  const cash = Math.max(0, Math.floor(fin(p.money)));
  if (cash >= c.total) {
    pay(s, c.total);
    L.living += c.living;
    L.housing += c.rent + c.homeUpkeep;
    if (c.status !== "parents") delete p.flags.couchSurfing;
    return;
  }
  // can't afford the full year
  pay(s, cash);
  L.living += cash;
  if (c.status === "parents") {
    for (const par of livingParents(s)) addRel(par, -int(s, 1, 4));
    return;
  }
  if (c.status === "owner") {
    // property tax and bills don't care that I'm broke
    pay(s, c.total - cash);
    L.housing += c.total - cash;
    addStress(s, 6);
    log(s, "I couldn't cover my bills this year. The utility company now knows me by name.", "bad");
    return;
  }
  addStress(s, 8);
  addStat(s, "happiness", -int(s, 3, 8));
  if (!p.flags.couchSurfing) log(s, "I couldn't make rent, so I started couch-surfing. My friends' couches have tiers now.", "bad");
  p.flags.couchSurfing = true;
}

function studentLoanYear(s: GameState, L: Ledger) {
  const p = s.player;
  const ed = p.education;
  if (!Number.isFinite(ed.studentLoans) || ed.studentLoans < 0) ed.studentLoans = 0;
  if (ed.studentLoans <= 0) {
    delete p.flags.slYears;
    return;
  }
  const inSchool = ed.stage === "university" || ed.stage === "grad";
  // interest accrues no matter what
  ed.studentLoans = Math.round(ed.studentLoans * 1.04);
  if (inSchool || p.age < 22 || p.prison) return;
  const yearsLeft = Math.max(1, 10 - fin(p.flags.slYears));
  const due = Math.min(ed.studentLoans, Math.max(1200, Math.round(annuity(ed.studentLoans, 0.04, yearsLeft))));
  const cash = Math.max(0, Math.floor(fin(p.money)));
  const paid = Math.min(due, cash);
  if (paid > 0) {
    pay(s, paid);
    ed.studentLoans = Math.max(0, ed.studentLoans - paid);
    L.debt += paid;
  }
  p.flags.slYears = fin(p.flags.slYears) + 1;
  if (paid < due) {
    adjustCredit(p, -20);
    addStress(s, 5);
    if (chance(s, 0.4)) log(s, "I missed a student loan payment. My old university mascot appeared to me in a dream, disappointed.", "bad");
  }
  if (ed.studentLoans <= 0) {
    ed.studentLoans = 0;
    delete p.flags.slYears;
    adjustCredit(p, 20);
    log(s, "🎓 I made my final student loan payment. I am finally, truly, done paying for that degree.", "good");
  }
}

function bankLoanYear(s: GameState, L: Ledger) {
  const p = s.player;
  const bal = loanBalance(p);
  if (bal <= 0) return;
  const rate = loanRate(p);
  const years = Math.max(1, Math.round(fin(p.flags.loanYears, LOAN_YEARS)));
  const interest = Math.round(bal * rate);
  const due = Math.round(annuity(bal, rate, years));
  if (!p.prison && fin(p.money) >= due) {
    pay(s, due);
    L.debt += due;
    const left = Math.max(0, bal + interest - due);
    if (left <= 1 || years <= 1) {
      delete p.flags.loanBalance;
      delete p.flags.loanRate;
      delete p.flags.loanYears;
      adjustCredit(p, 15);
      log(s, "🏦 I made the last payment on my bank loan. The bank sent a form letter that said 'Congratulations' in Comic Sans.", "good");
    } else {
      p.flags.loanBalance = left;
      p.flags.loanYears = years - 1;
      adjustCredit(p, 4);
    }
    return;
  }
  // missed it: interest piles on, credit tanks
  p.flags.loanBalance = bal + interest;
  p.flags.loanMissed = fin(p.flags.loanMissed) + 1;
  adjustCredit(p, -45);
  addStress(s, 8);
  log(
    s,
    fin(p.flags.loanMissed) >= 3
      ? "🏦 The bank handed my loan to a collections agency. A man named Gus now calls me every day at 7 a.m."
      : `🏦 I missed my bank loan payment. ${fmtMoney(interest)} of interest got added to the pile.`,
    "bad",
  );
}

function foreclose(s: GameState, a: Asset) {
  const sale = Math.round(a.value * 0.75);
  const owed = Math.round(fin(a.mortgage?.balance));
  const net = sale - owed;
  if (a.rental?.tenantId && s.people[a.rental.tenantId]?.role === "tenant") delete s.people[a.rental.tenantId];
  s.assets = s.assets.filter((x) => x.id !== a.id);
  addMoney(s, net);
  adjustCredit(s.player, -120);
  addStress(s, 15);
  addStat(s, "happiness", -int(s, 8, 15));
  count(s, "foreclosures");
  log(
    s,
    `🏚️ The bank foreclosed on my ${a.name.toLowerCase()} and auctioned it for ${fmtMoney(sale)}. ${net >= 0 ? `I got ${fmtMoney(net)} back.` : `I still owe ${fmtMoney(-net)}.`}`,
    "bad",
    { money: net },
  );
}

function mortgageYear(s: GameState, L: Ledger) {
  const p = s.player;
  for (const a of s.assets.slice()) {
    if (!a.mortgage) continue;
    const m = a.mortgage;
    if (m.balance <= 0 || m.yearsLeft <= 0) {
      delete a.mortgage;
      continue;
    }
    const rate = within(fin(a.meta.mortgageRate, 0.05), 0, 0.3);
    const dueNow = m.yearsLeft <= 1 ? m.balance + Math.round(m.balance * rate) : Math.min(m.yearlyPayment, m.balance + Math.round(m.balance * rate));
    if (fin(p.money) >= dueNow) {
      const r = mortgageStep(a);
      pay(s, r.payment);
      L.debt += r.payment;
      a.meta.missed = 0;
      adjustCredit(p, 2);
      if (a.mortgage && a.mortgage.balance <= 0) {
        delete a.mortgage;
        log(s, `🔑 I paid off the mortgage on my ${a.name.toLowerCase()}. I own it. Like, actually own it.`, "good");
        addStat(s, "happiness", int(s, 4, 9));
        addStress(s, -8);
      }
      continue;
    }
    // missed payment
    m.balance = Math.round(m.balance + m.balance * rate);
    a.meta.missed = fin(a.meta.missed) + 1;
    adjustCredit(p, -45);
    addStress(s, 10);
    if (fin(a.meta.missed) >= 2) foreclose(s, a);
    else log(s, `📬 I missed a mortgage payment on my ${a.name.toLowerCase()}. The bank's letter used the word "regrettably" four times.`, "bad");
  }
}

const DECAY: Record<AssetKind, [number, number]> = {
  house: [1, 4],
  car: [4, 9],
  boat: [3, 7],
  aircraft: [3, 6],
  jewelry: [0, 1],
  instrument: [1, 3],
  heirloom: [0, 2],
  collectible: [0, 1],
  business: [0, 0],
};

/** Yearly value change for an asset (fraction, e.g. 0.03 = +3%). */
export function driftFor(s: GameState, a: Asset): number {
  const z = within(gauss(s) * 1.41, -3, 3);
  switch (a.kind) {
    case "house":
      return within(0.03 + z * 0.025 - (a.condition < 40 ? (40 - a.condition) / 1000 : 0), -0.1, 0.14);
    case "car":
      return a.meta.classic ? within(0.035 + z * 0.03, -0.05, 0.12) : -(0.08 + nextRaw(s) * 0.07);
    case "boat":
      return -(0.05 + nextRaw(s) * 0.05);
    case "aircraft":
      return -(0.04 + nextRaw(s) * 0.05);
    case "jewelry":
      return within(z * 0.015, -0.03, 0.04);
    case "instrument":
      return a.meta.vintage ? 0.01 + nextRaw(s) * 0.03 : within(z * 0.01 - 0.005, -0.03, 0.02);
    case "heirloom":
      return within(0.01 + z * 0.02, -0.03, 0.06);
    case "collectible":
      return within(0.03 + z * 0.03, -0.05, 0.1);
    default:
      return 0;
  }
}

const REPAIR: Partial<Record<AssetKind, { div: number; pct: [number, number]; lines: string[] }>> = {
  house: {
    div: 200,
    pct: [0.004, 0.025],
    lines: [
      "The roof sprang a leak right over my bed",
      "Termites threw a rave inside my walls",
      "The furnace died with a dramatic bang",
      "A raccoon moved into my attic and refused to sign a lease",
      "The water heater exploded",
      "The basement flooded and now has a smell with a personality",
    ],
  },
  car: {
    div: 250,
    pct: [0.03, 0.14],
    lines: [
      "My {item} broke down on the highway. The tow truck driver laughed",
      "The check-engine light on my {item} turned out to be serious",
      "My {item}'s transmission made a noise like a dying walrus",
      "A pothole ate a wheel off my {item}",
    ],
  },
  boat: {
    div: 250,
    pct: [0.02, 0.08],
    lines: ["My {item}'s engine quit at sea and a teenager on a jet ski towed me home", "Barnacles staged a hostile takeover of my {item}'s hull"],
  },
  aircraft: {
    div: 300,
    pct: [0.01, 0.05],
    lines: ["A bird flew into my {item}'s engine. The bird lost. So did my wallet", "My {item} failed its inspection because of 'a lot of things, honestly'"],
  },
};

function lower(name: string) {
  return name.charAt(0).toLowerCase() + name.slice(1);
}

function assetsYear(s: GameState, L: Ledger) {
  const p = s.player;
  for (const a of s.assets.slice()) {
    if (a.kind === "business") continue;
    ensureAsset(a);
    // wear and tear
    const d = DECAY[a.kind] ?? [0, 1];
    a.condition = clamp(a.condition - int(s, d[0], d[1]));
    // market drift on the perfect-condition value
    const r = driftFor(s, a);
    const floor = a.kind === "car" ? Math.max(200, fin(a.purchasePrice) * 0.04) : 1;
    setBase(a, Math.max(floor, baseOf(a) * (1 + r)));

    // insurance
    if (a.meta.insured) {
      const prem = premium(a);
      pay(s, prem);
      L.upkeep += prem;
    }
    // carrying costs
    if (a.kind === "boat" && a.value > 20_000) {
      const dock = Math.round(a.value * 0.025);
      const captain = !p.flags.boatLicense && a.value > 500_000 ? Math.round(a.value * 0.02) : 0;
      pay(s, dock + captain);
      L.upkeep += dock + captain;
    }
    if (a.kind === "aircraft") {
      const hangar = Math.round(a.value * 0.035);
      const pilot = p.flags.pilotLicense ? 0 : Math.max(4000, Math.round(a.value * 0.04));
      pay(s, hangar + pilot);
      L.upkeep += hangar + pilot;
    }
    // random repair bills (more likely when run down)
    const rep = REPAIR[a.kind];
    if (rep && chance(s, (100 - a.condition) / rep.div)) {
      const bill = Math.max(150, roundNice(a.value * (rep.pct[0] + nextRaw(s) * (rep.pct[1] - rep.pct[0]))));
      const covered = a.meta.insured ? Math.round(bill * 0.8) : 0;
      const owe = bill - covered;
      pay(s, owe);
      L.upkeep += owe;
      a.condition = clamp(a.condition + int(s, 5, 15));
      refreshValue(a);
      const what = pick(s, rep.lines).replace("{item}", lower(a.name));
      log(s, `🔧 ${what}. Repairs: ${fmtMoney(bill)}${covered ? ` (insurance covered ${fmtMoney(covered)})` : ""}.`, "bad", { money: -owe });
    }
  }
  carCrash(s, L);
}

function carCrash(s: GameState, L: Ledger) {
  const p = s.player;
  if (p.prison || p.age < 16 || !p.alive) return;
  const cars = s.assets.filter((a) => a.kind === "car");
  if (!cars.length) return;
  const car = cars.reduce((a, b) => (b.value > a.value ? b : a));
  const cond = car.condition;
  const risk = 0.025 * (cond < 30 ? 3 : cond < 50 ? 1.6 : 1) * (p.driversLicense ? 1 : 1.5);
  if (!chance(s, risk)) return;
  count(s, "carCrashes");
  const dmg = int(s, 15, 45);
  car.condition = clamp(car.condition - dmg);
  refreshValue(car);
  const hurt = int(s, 3, 15);
  addStat(s, "health", -hurt);
  const fatal = chance(s, cond < 20 ? 0.06 : 0.015);
  if (fatal) {
    log(s, `💥 I crashed my ${lower(car.name)}. It was bad.`, "bad");
    hooks.kill(s, "a car crash");
    return;
  }
  if (car.condition <= 5) {
    const payout = car.meta.insured ? Math.round(car.value * 0.8 + baseOf(car) * 0.2) : 0;
    s.assets = s.assets.filter((x) => x.id !== car.id);
    if (payout) gain(s, payout);
    log(
      s,
      `💥 I totaled my ${lower(car.name)}. I walked away with bruises and a deep distrust of left turns.${payout ? ` Insurance paid ${fmtMoney(payout)}.` : " No insurance. Brutal."}`,
      "bad",
      { money: payout || undefined, deltas: { health: -hurt } },
    );
    return;
  }
  const bill = Math.max(300, roundNice(car.value * (0.1 + nextRaw(s) * 0.2)));
  const covered = car.meta.insured ? Math.round(bill * 0.8) : 0;
  pay(s, bill - covered);
  L.upkeep += bill - covered;
  log(
    s,
    `💥 ${pick(s, ["I rear-ended a minivan full of choir kids", "I backed into a lamppost that had done nothing wrong", "I fishtailed into a hedge shaped like a swan", "A deer hit ME, honestly"])} in my ${lower(car.name)}. Damage: ${fmtMoney(bill)}${covered ? `, insurance covered ${fmtMoney(covered)}` : ""}.`,
    "bad",
    { money: -(bill - covered), deltas: { health: -hurt } },
  );
}

function creditYear(s: GameState) {
  const p = s.player;
  if (p.age < 18) return;
  if (fin(p.money) < 0) {
    adjustCredit(p, -10);
    addStress(s, within(Math.log10(Math.max(10, -fin(p.money))) * 2, 2, 12));
  } else if (fin(p.money) > 0) adjustCredit(p, 2);
}

/** The money heartbeat. Runs every birthday (order 40). */
export function moneyYear(s: GameState) {
  const p = s.player;
  if (!p.alive) return;
  if (!Number.isFinite(p.money)) p.money = 0;
  for (const a of s.assets) ensureAsset(a);
  const L: Ledger = { living: 0, housing: 0, upkeep: 0, debt: 0, allowance: 0 };
  allowanceYear(s, L);
  housingStatus(s);
  costOfLivingYear(s, L);
  studentLoanYear(s, L);
  bankLoanYear(s, L);
  mortgageYear(s, L);
  assetsYear(s, L);
  creditYear(s);
  p.flags.ledger = JSON.stringify({ year: s.year, ...L });
  if (!Number.isFinite(p.money)) p.money = 0;
}

export interface LedgerView {
  year: number;
  living: number;
  housing: number;
  upkeep: number;
  debt: number;
  allowance: number;
}

/** Last year's spending, for the UI. Never throws. */
export function lastLedger(p: Player): LedgerView | null {
  const raw = p.flags.ledger;
  if (typeof raw !== "string") return null;
  try {
    const o = JSON.parse(raw) as Partial<LedgerView>;
    return {
      year: fin(o.year),
      living: fin(o.living),
      housing: fin(o.housing),
      upkeep: fin(o.upkeep),
      debt: fin(o.debt),
      allowance: fin(o.allowance),
    };
  } catch {
    return null;
  }
}

registerYearly({ id: "money", order: 40, run: moneyYear });

// ───────────────────────── system events (popups the money system queues) ─────────────────────────

function annoyParents(lo: number, hi: number) {
  return (ctx: Ctx) => {
    for (const par of livingParents(ctx.s)) addRel(par, -int(ctx.s, lo, hi));
  };
}

registerEvents([
  {
    id: "money-moving-out",
    tag: "Money",
    title: "MOVING OUT?",
    emoji: "📦",
    manual: true,
    text: "I'm 18. My parents keep 'accidentally' leaving apartment listings on my pillow.",
    choices: [
      {
        label: "Move out",
        emoji: "🚪",
        outcomes: [
          {
            text: "I packed my whole life into four trash bags and moved out. Freedom smells like instant noodles.",
            effects: [{ flag: "movedOut" }, { stat: "happiness", d: [2, 7] }],
            tone: "good",
          },
        ],
      },
      {
        label: "Stay and save money",
        emoji: "🛋️",
        outcomes: [
          {
            text: "I'm staying put. My parents smiled the way hostages smile.",
            effects: [{ stat: "happiness", d: [0, 3] }, { fn: annoyParents(3, 8) }],
          },
        ],
      },
    ],
  },
  {
    id: "money-lowball",
    tag: "Money",
    title: "LOWBALL OFFER",
    emoji: "🤝",
    manual: true,
    when: (ctx) => ctx.s.assets.some((a) => a.id === String(ctx.vars.assetId)),
    text: "I asked {asked} for my {item}. A buyer came back with {offerText} and a smile that said 'take it or leave it'.",
    choices: [
      {
        label: "Take the offer",
        emoji: "✅",
        outcomes: [
          {
            text: (ctx) => (ctx.s.assets.some((a) => a.id === String(ctx.vars.assetId)) ? "I took the money. A bird in the hand, and so on." : "Turns out I didn't own it anymore. Awkward handshake."),
            effects: [
              {
                fn: (ctx) => {
                  const offer = fin(ctx.vars.offer);
                  if (offer > 0) completeSale(ctx.s, String(ctx.vars.assetId), offer, { silent: true });
                },
              },
            ],
          },
        ],
      },
      {
        label: "Hold out",
        emoji: "🙅",
        outcomes: [{ text: "I told them to try again when they were serious. They did not try again." }],
      },
    ],
  },
]);

// ───────────────────────── menu actions ─────────────────────────

registerActions([
  {
    id: "fin-move-out",
    label: "Move out",
    emoji: "📦",
    group: "finance",
    description: "Get my own place (and my own bills)",
    minAge: 18,
    when: ({ s }) => livingWithParents(s) && !s.player.prison,
    run: ({ s }) => {
      moveOut(s);
    },
  },
  {
    id: "fin-move-home",
    label: "Move back in with my parents",
    emoji: "🛏️",
    group: "finance",
    description: "Cheaper. Humbling.",
    minAge: 18,
    maxAge: 29,
    when: ({ s }) => !!s.player.flags.movedOut && !primaryHome(s) && livingParents(s).length > 0,
    disabled: ({ s }) => (s.player.prison ? "Not from a prison cell" : false),
    run: ({ s }) => {
      moveHome(s);
    },
  },
  {
    id: "fin-bankruptcy",
    label: "Declare bankruptcy",
    emoji: "⚖️",
    group: "finance",
    description: "Wipe debts, lose the toys, wreck my credit",
    minAge: 18,
    when: ({ s }) => fin(s.player.money) < 0 || loanBalance(s.player) > 0,
    disabled: ({ s }) => bankruptcyBlock(s),
    run: ({ s }) => {
      declareBankruptcy(s);
    },
  },
  {
    id: "bank-quick-loan",
    label: "Ask the bank for a loan",
    emoji: "🏦",
    group: "bank",
    minAge: 18,
    perYear: 2,
    disabled: ({ s }) => loanOffer(s).reason ?? false,
    run: ({ s }) => {
      const o = loanOffer(s);
      takeLoan(s, Math.max(100, Math.min(o.max, Math.round(10_000 * wealthOf(s)))));
    },
  },
  {
    id: "bank-repay",
    label: "Pay down my bank loan",
    emoji: "💳",
    group: "bank",
    minAge: 18,
    when: ({ p }) => loanBalance(p) > 0,
    disabled: ({ s }) => manageBlock(s) || (fin(s.player.money) <= 0 ? "No cash" : false),
    run: ({ s }) => {
      repayLoan(s, s.player.money);
    },
  },
  {
    id: "bank-donate",
    label: "Donate 10% of my cash",
    emoji: "🤝",
    group: "bank",
    minAge: 10,
    perYear: 3,
    disabled: ({ s }) => manageBlock(s) || (fin(s.player.money) < 10 ? "Need $10" : false),
    run: ({ s }) => {
      donate(s, Math.max(1, Math.floor(fin(s.player.money) * 0.1)));
    },
  },
]);
