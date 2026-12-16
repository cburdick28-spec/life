// System module: business (Founder). Start a company, hire, market, expand, sell or take it public.
// The business is an Asset of kind "business"; its value (a rough valuation) counts toward net worth.
import { clamp, count, ctxOf, fmtMoney, log, nextId, used, bump } from "@/engine/core";
import { notify, result } from "@/engine/effects";
import { registerYearly } from "@/engine/registry";
import { chance, gauss, int, nextRaw, pick } from "@/engine/rng";
import type { Asset, GameState } from "@/engine/types";
import { listCompany } from "./market";
import { addStress, fin, gain, manageBlock, pay, roundNice, wealthOf, within } from "./money";

export interface BizType {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
  startup: number;
  revenue: number;
  /** gross margin before wages / overhead */
  gm: number;
  staff: number;
  wage: number;
  overhead: number;
  vol: number;
  growth: number;
  risk: number;
  multiple: number;
  names: string[];
}

export const BIZ_TYPES: BizType[] = [
  { id: "foodtruck", name: "Food truck", emoji: "🚚", blurb: "Tacos on wheels. Parking tickets included.", startup: 45_000, revenue: 120_000, gm: 0.6, staff: 2, wage: 24_000, overhead: 12_000, vol: 0.25, growth: 0.02, risk: 0.06, multiple: 3, names: ["Taco 'Bout It", "The Rolling Dumpling", "Wheels of Cheese", "Fryday Night"] },
  { id: "bakery", name: "Bakery", emoji: "🥐", blurb: "Up at 4 a.m. forever. Smells amazing though.", startup: 90_000, revenue: 260_000, gm: 0.55, staff: 3, wage: 28_000, overhead: 45_000, vol: 0.18, growth: 0.02, risk: 0.05, multiple: 3.5, names: ["Knead to Know", "Rise & Grind Bakehouse", "The Loafing Around", "Crumb Club"] },
  { id: "coffee", name: "Coffee shop", emoji: "☕", blurb: "Third wave, second mortgage.", startup: 140_000, revenue: 380_000, gm: 0.6, staff: 5, wage: 26_000, overhead: 70_000, vol: 0.2, growth: 0.03, risk: 0.06, multiple: 4, names: ["Bean There", "Grounds for Divorce", "The Daily Grind", "Brew-tiful Mind"] },
  { id: "streetwear", name: "Streetwear brand", emoji: "🧢", blurb: "Hoodies with one word on them. $140 each.", startup: 60_000, revenue: 220_000, gm: 0.5, staff: 2, wage: 35_000, overhead: 30_000, vol: 0.45, growth: 0.08, risk: 0.08, multiple: 5, names: ["NOSLEEP", "Fake Plants Co.", "Dripwell", "UNBOTHERED"] },
  { id: "app", name: "App startup", emoji: "📱", blurb: "Uber for something. Probably dogs.", startup: 150_000, revenue: 180_000, gm: 0.85, staff: 2, wage: 70_000, overhead: 20_000, vol: 0.8, growth: 0.3, risk: 0.12, multiple: 12, names: ["Swipr", "Snackly", "Dogbnb", "Nudge.ly", "Vibecheck"] },
  { id: "gym", name: "Gym", emoji: "🏋️", blurb: "January is your Black Friday.", startup: 300_000, revenue: 520_000, gm: 0.7, staff: 5, wage: 30_000, overhead: 190_000, vol: 0.18, growth: 0.03, risk: 0.05, multiple: 4, names: ["Iron Paradise", "Swole Patrol", "Rep Rally", "No Pain No Gainz"] },
  { id: "carwash", name: "Car wash", emoji: "🧽", blurb: "Soap, water, and a giant inflatable tube man.", startup: 220_000, revenue: 240_000, gm: 0.75, staff: 3, wage: 24_000, overhead: 60_000, vol: 0.15, growth: 0.02, risk: 0.04, multiple: 4.5, names: ["Suds City", "Bubble Trouble", "Splash & Dash", "The Squeegee Palace"] },
  { id: "landscaping", name: "Landscaping crew", emoji: "🌳", blurb: "Mow, blow, go.", startup: 35_000, revenue: 150_000, gm: 0.65, staff: 3, wage: 26_000, overhead: 10_000, vol: 0.2, growth: 0.03, risk: 0.05, multiple: 3, names: ["Lawn and Order", "Hedge Fund", "Mow Money", "Turf Wars"] },
  { id: "petgroom", name: "Pet grooming salon", emoji: "🐩", blurb: "Poodles leave looking better than you.", startup: 70_000, revenue: 200_000, gm: 0.7, staff: 3, wage: 30_000, overhead: 30_000, vol: 0.18, growth: 0.03, risk: 0.05, multiple: 3.5, names: ["Shampooch", "The Dapper Dog", "Fur Real", "Pawsh Spa"] },
  { id: "escape", name: "Escape room", emoji: "🔐", blurb: "People pay to be locked in a room. Genius.", startup: 80_000, revenue: 150_000, gm: 0.8, staff: 2, wage: 25_000, overhead: 40_000, vol: 0.22, growth: 0.02, risk: 0.06, multiple: 3.5, names: ["Locked & Loaded", "Clue Crew", "Get Out (Eventually)", "The Puzzle Box"] },
  { id: "brewery", name: "Craft brewery", emoji: "🍺", blurb: "IPAs named after local birds.", startup: 450_000, revenue: 900_000, gm: 0.5, staff: 6, wage: 35_000, overhead: 180_000, vol: 0.2, growth: 0.04, risk: 0.05, multiple: 5, names: ["Hoppy Accident", "Brewed Awakening", "Ale Mary", "The Foam Zone"] },
  { id: "esports", name: "Esports team", emoji: "🎮", blurb: "Five teenagers and an energy drink sponsor.", startup: 900_000, revenue: 1_300_000, gm: 0.7, staff: 8, wage: 80_000, overhead: 150_000, vol: 0.6, growth: 0.06, risk: 0.08, multiple: 6, names: ["Team Lag", "Rage Quit Gaming", "No Scope Club", "Cracked Esports"] },
  { id: "hotel", name: "Boutique hotel", emoji: "🏨", blurb: "Twelve rooms, each with a theme and a candle.", startup: 2_800_000, revenue: 3_200_000, gm: 0.6, staff: 25, wage: 32_000, overhead: 700_000, vol: 0.15, growth: 0.03, risk: 0.03, multiple: 6, names: ["The Velvet Pillow", "Hotel Hush", "The Snoring Swan", "Casa Nap"] },
];

export const bizType = (id: unknown): BizType | undefined => BIZ_TYPES.find((b) => b.id === id);
export const businesses = (s: GameState) => s.assets.filter((a) => a.kind === "business");

export const MAX_LEVEL = 4;
export const MARKETING_LEVELS = [
  { label: "None", pct: 0, mult: 1 },
  { label: "Flyers", pct: 0.04, mult: 1.1 },
  { label: "Ads", pct: 0.09, mult: 1.22 },
  { label: "Blitz", pct: 0.16, mult: 1.35 },
];

export const startupCost = (s: GameState, t: BizType) => roundNice(t.startup * Math.max(0.3, wealthOf(s)));

export function startBlock(s: GameState, t: BizType): string | false {
  const p = s.player;
  const m = manageBlock(s);
  if (m) return m;
  if (p.age < 18) return "Age 18+";
  if (businesses(s).length >= 5) return "Five companies is enough chaos";
  if (fin(p.money) < 0) return "Pay off your debt first";
  const c = startupCost(s, t);
  if (fin(p.money) < c) return `Need ${fmtMoney(c)}`;
  return false;
}

export function startBusiness(s: GameState, typeId: string, customName?: string): Asset | null {
  const t = bizType(typeId);
  if (!t) return null;
  const why = startBlock(s, t);
  if (why) {
    notify(s, "Founder", why, "🚀");
    return null;
  }
  const cost = startupCost(s, t);
  const clean = (customName ?? "").replace(/[{}<>]/g, "").trim().slice(0, 40);
  const name = clean || pick(s, t.names);
  const w = Math.max(0.3, wealthOf(s));
  const a: Asset = {
    id: nextId(s, "a"),
    kind: "business",
    name,
    emoji: t.emoji,
    purchasePrice: cost,
    value: Math.round(cost * 0.6),
    condition: 100,
    yearBought: s.year,
    meta: {
      type: t.id,
      employees: t.staff,
      marketing: 1,
      level: 0,
      rep: 40,
      baseRev: Math.round(t.revenue * w),
      lastRev: 0,
      lastProfit: 0,
      years: 0,
      lossYears: 0,
      totalProfit: 0,
    },
  };
  s.assets.push(a);
  count(s, "businessesStarted");
  addStress(s, 6);
  result(ctxOf(s), {
    title: "Founder",
    emoji: t.emoji,
    text: `I sank ${fmtMoney(cost)} into starting ${name}, a ${t.name.toLowerCase()}. My LinkedIn headline now says "Visionary".`,
    effects: [{ money: -cost }, { stat: "happiness", d: [3, 8] }],
    tone: "major",
  });
  return a;
}

function bizOf(s: GameState, id: string): { a: Asset; t: BizType } | null {
  const a = s.assets.find((x) => x.id === id && x.kind === "business");
  const t = a ? bizType(a.meta.type) : undefined;
  return a && t ? { a, t } : null;
}

export const wageOf = (s: GameState, t: BizType) => Math.round(t.wage * Math.max(0.3, wealthOf(s)));
export const expandCost = (a: Asset, t: BizType) => roundNice(fin(a.purchasePrice, t.startup) * Math.pow(1.6, fin(a.meta.level)) * 1.2);

/** Projected numbers for this year (no randomness), for the UI. */
export function bizProjection(s: GameState, a: Asset): { revenue: number; wages: number; marketing: number; overhead: number; profit: number } {
  const t = bizType(a.meta.type);
  if (!t) return { revenue: 0, wages: 0, marketing: 0, overhead: 0, profit: 0 };
  const e = Math.max(0, Math.round(fin(a.meta.employees)));
  const lvl = within(fin(a.meta.level), 0, MAX_LEVEL);
  const rep = clamp(fin(a.meta.rep, 40));
  const mk = MARKETING_LEVELS[within(Math.round(fin(a.meta.marketing)), 0, 3)];
  const need = t.staff * (1 + lvl * 0.5);
  const staffMult = e < need ? 0.3 + (0.7 * e) / need : 1 + 0.35 * Math.min(1, (e - need) / Math.max(1, need));
  const base = Math.max(1, fin(a.meta.baseRev, t.revenue));
  const revenue = Math.round(base * (1 + 0.7 * lvl) * (0.6 + rep / 100) * mk.mult * staffMult * (s.player.prison ? 0.7 : 1));
  const wages = e * wageOf(s, t);
  const marketing = Math.round(base * (1 + 0.7 * lvl) * mk.pct);
  const overhead = Math.round(t.overhead * Math.max(0.3, wealthOf(s)) * (1 + 0.5 * lvl));
  return { revenue, wages, marketing, overhead, profit: Math.round(revenue * t.gm - wages - marketing - overhead) };
}

export function valuation(a: Asset, t: BizType): number {
  const lvl = fin(a.meta.level);
  const assets = fin(a.purchasePrice, t.startup) * 0.4 * (1 + 0.6 * lvl);
  const earn = Math.max(0, fin(a.meta.lastProfit)) * t.multiple;
  return Math.max(1, Math.round(assets + earn));
}

export function hireBlock(s: GameState, a: Asset, delta: number): string | false {
  const m = manageBlock(s);
  if (m) return m;
  const e = fin(a.meta.employees);
  if (delta < 0 && e <= 0) return "No one left to fire";
  if (delta > 0 && e >= 500) return "HR has unionized";
  return false;
}

export function hire(s: GameState, id: string, delta: number): boolean {
  const b = bizOf(s, id);
  if (!b) return false;
  const d = delta >= 0 ? 1 : -1;
  const why = hireBlock(s, b.a, d);
  if (why) {
    notify(s, "Staffing", why, "🧑‍💼");
    return false;
  }
  b.a.meta.employees = Math.max(0, fin(b.a.meta.employees) + d);
  if (d < 0) b.a.meta.rep = clamp(fin(b.a.meta.rep, 40) - 1);
  return true;
}

export function setMarketing(s: GameState, id: string, level: number): boolean {
  const b = bizOf(s, id);
  if (!b || manageBlock(s)) return false;
  b.a.meta.marketing = within(Math.round(fin(level)), 0, 3);
  return true;
}

export function expandBlock(s: GameState, a: Asset): string | false {
  const t = bizType(a.meta.type);
  const m = manageBlock(s);
  if (m) return m;
  if (!t) return "Unknown business";
  if (fin(a.meta.level) >= MAX_LEVEL) return "Fully expanded";
  if (used(s, `expand:${a.id}`)) return "One expansion per year";
  const c = expandCost(a, t);
  if (fin(s.player.money) < c) return `Need ${fmtMoney(c)}`;
  return false;
}

const EXPANSION_NAMES = ["Second location", "Regional chain", "National brand", "Global empire"];
export const expansionName = (lvl: number) => EXPANSION_NAMES[within(Math.round(lvl), 0, EXPANSION_NAMES.length - 1)];

export function expandBusiness(s: GameState, id: string): boolean {
  const b = bizOf(s, id);
  if (!b) return false;
  const why = expandBlock(s, b.a);
  if (why) {
    notify(s, "Expansion", why, "📈");
    return false;
  }
  bump(s, `expand:${id}`);
  const cost = expandCost(b.a, b.t);
  const lvl = fin(b.a.meta.level);
  b.a.meta.level = lvl + 1;
  b.a.value = valuation(b.a, b.t);
  addStress(s, 4);
  result(ctxOf(s), {
    title: "Expansion",
    emoji: "📈",
    text: `I spent ${fmtMoney(cost)} expanding ${b.a.name}: ${expansionName(lvl).toLowerCase()}! I now say "synergy" in normal conversation.`,
    effects: [{ money: -cost }],
    tone: "good",
  });
  return true;
}

export function sellBizBlock(s: GameState, a: Asset): string | false {
  const m = manageBlock(s);
  if (m) return m;
  if (fin(a.meta.years) < 1) return "Too new to sell";
  return false;
}

export function sellBusiness(s: GameState, id: string): number {
  const b = bizOf(s, id);
  if (!b) return 0;
  const why = sellBizBlock(s, b.a);
  if (why) {
    notify(s, "Sell Company", why, "🤝");
    return 0;
  }
  const offer = Math.max(1, Math.round(valuation(b.a, b.t) * (0.85 + nextRaw(s) * 0.25)));
  s.assets = s.assets.filter((x) => x.id !== id);
  count(s, "businessesSold");
  addStress(s, -8);
  result(ctxOf(s), {
    title: "Acquired!",
    emoji: "🤝",
    text: `I sold ${b.a.name} for ${fmtMoney(offer)}. The new owners immediately changed the logo to something worse.`,
    effects: [{ money: offer }, { stat: "happiness", d: [3, 10] }],
    tone: "major",
  });
  return offer;
}

export const IPO_MIN_VALUE = 20_000_000;

export function ipoBlock(s: GameState, a: Asset): string | false {
  const t = bizType(a.meta.type);
  const m = manageBlock(s);
  if (m) return m;
  if (!t) return "Unknown business";
  if (fin(a.meta.years) < 3) return "Needs 3+ years of history";
  if (valuation(a, t) < IPO_MIN_VALUE) return `Needs a ${fmtMoney(IPO_MIN_VALUE)}+ valuation`;
  return false;
}

/** Take a company public: cash out 30% at a pop, keep 70% as shares on the market. */
export function ipoBusiness(s: GameState, id: string): number {
  const b = bizOf(s, id);
  if (!b) return 0;
  const why = ipoBlock(s, b.a);
  if (why) {
    notify(s, "IPO", why, "🔔");
    return 0;
  }
  const val = valuation(b.a, b.t) * (1 + nextRaw(s) * 0.4);
  const price = 20;
  const totalShares = val / price;
  const st = listCompany(s, { symbol: b.a.name, name: b.a.name, price, drift: 0.04 + b.t.growth * 0.3, vol: within(b.t.vol * 0.6, 0.2, 0.7) });
  const cash = Math.round(val * 0.3);
  s.holdings.push({ symbol: st.symbol, shares: totalShares * 0.7, avgCost: st.price });
  s.assets = s.assets.filter((x) => x.id !== id);
  count(s, "ipos");
  result(ctxOf(s), {
    title: "IPO!",
    emoji: "🔔",
    text: `I rang the opening bell as ${b.a.name} went public as ${st.symbol}. I cashed out ${fmtMoney(cash)} and still own 70% of the shares (${fmtMoney(totalShares * 0.7 * st.price)}).`,
    effects: [{ money: cash }, { stat: "happiness", d: [8, 15] }],
    tone: "major",
  });
  return cash;
}

const GOOD_NEWS = [
  "went viral when a food critic called it 'deranged, in a good way'",
  "got a glowing review from a local news anchor",
  "was featured on a 'hidden gems' list",
  "got an influencer shout-out that actually worked",
];
const BAD_NEWS = [
  "failed a health inspection because of 'the situation in the back'",
  "got review-bombed by a man who hated the font on the sign",
  "had an employee quit by setting the break room microwave on fire",
  "lost a big client to a cheaper competitor named, I swear, 'Cheaper'",
];

/** Yearly business results (order 42). */
export function businessYear(s: GameState) {
  const p = s.player;
  if (!p.alive) return;
  for (const a of businesses(s)) {
    const t = bizType(a.meta.type);
    if (!t) continue;
    a.meta.years = fin(a.meta.years) + 1;
    // organic growth of the underlying market
    const z = within(gauss(s) * 1.41, -3, 3);
    a.meta.baseRev = Math.max(1000, Math.round(fin(a.meta.baseRev, t.revenue) * (1 + t.growth + z * t.vol * 0.35)));
    // reputation drift + news
    let rep = clamp(fin(a.meta.rep, 40) + fin(a.meta.marketing) * 1.5 - 1.5 + int(s, -4, 4));
    let news = "";
    if (chance(s, 0.12)) {
      if (chance(s, 0.5)) {
        rep = clamp(rep + int(s, 8, 15));
        news = ` It ${pick(s, GOOD_NEWS)}.`;
      } else {
        rep = clamp(rep - int(s, 8, 15));
        news = ` It ${pick(s, BAD_NEWS)}.`;
      }
    }
    a.meta.rep = rep;
    const proj = bizProjection(s, a);
    const noise = 1 + within(gauss(s) * 1.41, -3, 3) * t.vol * 0.3;
    const revenue = Math.max(0, Math.round(proj.revenue * noise));
    const profit = Math.round(revenue * t.gm - proj.wages - proj.marketing - proj.overhead);
    a.meta.lastRev = revenue;
    a.meta.lastProfit = profit;
    a.meta.totalProfit = fin(a.meta.totalProfit) + profit;
    a.meta.lossYears = profit < 0 ? fin(a.meta.lossYears) + 1 : 0;
    if (profit >= 0) gain(s, profit);
    else pay(s, -profit);
    a.value = valuation(a, t);
    // failure check
    const failRisk = t.risk * (profit < 0 ? 1.5 + fin(a.meta.lossYears) : 0.4) * (fin(p.money) < 0 ? 2 : 1);
    if (fin(a.meta.years) >= 2 && chance(s, within(failRisk, 0, 0.6))) {
      s.assets = s.assets.filter((x) => x.id !== a.id);
      count(s, "businessesFailed");
      addStress(s, 12);
      log(s, `🪦 ${a.name} went under after ${a.meta.years} ${a.meta.years === 1 ? "year" : "years"}. I kept the sign. It's in my garage now, judging me.`, "bad");
      continue;
    }
    if (profit < 0) addStress(s, 3);
    log(
      s,
      `${t.emoji} ${a.name} ${profit >= 0 ? `made ${fmtMoney(profit)} profit` : `lost ${fmtMoney(-profit)}`} on ${fmtMoney(revenue)} revenue.${news}`,
      profit >= 0 ? "good" : "bad",
      { money: profit || undefined },
    );
  }
}

registerYearly({ id: "business", order: 42, run: businessYear });
