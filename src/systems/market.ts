// System module: market. Fictional stocks, an index fund, bonds and two cryptos.
// Prices move once a year (drift + volatility + rare crashes/booms), never reach zero,
// and split / reverse-split to stay in a readable range.
import { bump, count, ctxOf, fmtMoney, log, used } from "@/engine/core";
import { notify, result } from "@/engine/effects";
import { registerActions, registerYearly } from "@/engine/registry";
import { chance, gauss, nextRaw, pick } from "@/engine/rng";
import type { GameState, Holding, Stock } from "@/engine/types";
import { fin, karmaLuck, manageBlock, seeded, wealthOf, within } from "./money";

export type SecurityKind = "stock" | "index" | "bond" | "crypto" | "ipo";

export interface SecurityInfo {
  symbol: string;
  name: string;
  emoji: string;
  kind: SecurityKind;
  sector: string;
  base: number;
  drift: number;
  vol: number;
  /** sensitivity to the overall market */
  beta: number;
  blurb: string;
}

export const SECURITIES: SecurityInfo[] = [
  { symbol: "BPIX", name: "Big Pile Index Fund", emoji: "📊", kind: "index", sector: "Everything", base: 100, drift: 0.07, vol: 0.04, beta: 1, blurb: "A little bit of every company. Boring on purpose." },
  { symbol: "SNZE", name: "Snooze Treasury Bond Fund", emoji: "🏛️", kind: "bond", sector: "Bonds", base: 50, drift: 0.035, vol: 0.035, beta: -0.15, blurb: "Government IOUs. Exciting as a beige wall." },
  { symbol: "QWKS", name: "Quackworks Media", emoji: "🦆", kind: "stock", sector: "Social media", base: 42, drift: 0.07, vol: 0.38, beta: 1.3, blurb: "An app where people argue about ducks." },
  { symbol: "GRBL", name: "Gerbil Logistics", emoji: "📦", kind: "stock", sector: "Shipping", base: 63, drift: 0.06, vol: 0.24, beta: 1.0, blurb: "Delivers parcels, sometimes to you." },
  { symbol: "NBLA", name: "Nebula Silicon", emoji: "💾", kind: "stock", sector: "Chips", base: 118, drift: 0.1, vol: 0.42, beta: 1.5, blurb: "Makes the tiny brains in everything." },
  { symbol: "PLNT", name: "Planterra Foods", emoji: "🥦", kind: "stock", sector: "Food", base: 27, drift: 0.05, vol: 0.3, beta: 0.8, blurb: "Burgers made of peas and optimism." },
  { symbol: "HMBL", name: "Humble Pie Restaurants", emoji: "🥧", kind: "stock", sector: "Restaurants", base: 35, drift: 0.05, vol: 0.22, beta: 0.9, blurb: "4,000 diners, zero humility." },
  { symbol: "ORBT", name: "Orbital Lemon Aerospace", emoji: "🚀", kind: "stock", sector: "Space", base: 88, drift: 0.09, vol: 0.5, beta: 1.4, blurb: "Rockets. Mostly up." },
  { symbol: "MDCN", name: "Medicorn Pharma", emoji: "💊", kind: "stock", sector: "Pharma", base: 74, drift: 0.07, vol: 0.32, beta: 0.7, blurb: "Pills with very long side-effect lists." },
  { symbol: "BRCK", name: "Brickyard Banking Co.", emoji: "🏦", kind: "stock", sector: "Banking", base: 51, drift: 0.06, vol: 0.25, beta: 1.2, blurb: "Your money, their marble lobby." },
  { symbol: "VOLT", name: "Voltwave Energy", emoji: "⚡", kind: "stock", sector: "Energy", base: 39, drift: 0.07, vol: 0.34, beta: 1.0, blurb: "Wind, sun and press releases." },
  { symbol: "CLWD", name: "Cloudwhale Software", emoji: "🐋", kind: "stock", sector: "Software", base: 152, drift: 0.09, vol: 0.36, beta: 1.3, blurb: "Your files live inside a whale now." },
  { symbol: "RTRO", name: "Retro Arcade Holdings", emoji: "🕹️", kind: "stock", sector: "Gaming", base: 22, drift: 0.06, vol: 0.4, beta: 1.1, blurb: "Nostalgia, monetized." },
  { symbol: "SNKR", name: "Sneakerhead Apparel", emoji: "👟", kind: "stock", sector: "Fashion", base: 47, drift: 0.06, vol: 0.31, beta: 1.0, blurb: "Shoes you are not supposed to wear." },
  { symbol: "GRDN", name: "Gardenia Utilities", emoji: "💡", kind: "stock", sector: "Utilities", base: 58, drift: 0.045, vol: 0.14, beta: 0.5, blurb: "Keeps the lights on. Literally." },
  { symbol: "OSTR", name: "Ostrich Motors", emoji: "🚘", kind: "stock", sector: "Cars", base: 31, drift: 0.05, vol: 0.37, beta: 1.2, blurb: "Cars that bury their heads when they see a recall." },
  { symbol: "WOBL", name: "Wobblecoin", emoji: "🪙", kind: "crypto", sector: "Crypto", base: 1800, drift: 0.12, vol: 0.75, beta: 0.6, blurb: "Digital money that wobbles. That's the whole pitch." },
  { symbol: "PBBL", name: "MoonPebble", emoji: "🌙", kind: "crypto", sector: "Crypto", base: 0.42, drift: 0.1, vol: 0.95, beta: 0.6, blurb: "Started as a joke. Still is. Up 900% though." },
];

export function securityInfo(symbol: string, st?: Stock): SecurityInfo {
  const known = SECURITIES.find((x) => x.symbol === symbol);
  if (known) return known;
  return {
    symbol,
    name: st?.name ?? symbol,
    emoji: "🏢",
    kind: "ipo",
    sector: "My company",
    base: st?.price ?? 20,
    drift: st?.drift ?? 0.08,
    vol: st?.volatility ?? 0.4,
    beta: 1.1,
    blurb: "A company I founded and took public.",
  };
}

const MIN_PRICE = 0.01;
const HISTORY_CAP = 40;

function cents(n: number): number {
  const v = fin(n, MIN_PRICE);
  if (v < 1) return Math.max(MIN_PRICE, Math.round(v * 10000) / 10000);
  return Math.max(MIN_PRICE, Math.round(v * 100) / 100);
}

/** One year's return for a security given the market-wide return. Exported for tests. */
export function yearlyReturn(r: { rng: number }, info: SecurityInfo, st: Stock, macro: number): number {
  const z = within(gauss(r) * 1.41, -3, 3);
  const drift = fin(st.drift, info.drift);
  const vol = fin(st.volatility, info.vol);
  let ret = drift + info.beta * (macro - 0.07) + vol * z;
  if (info.kind === "crypto") {
    if (nextRaw(r) < 0.08) ret = 1 + nextRaw(r) * 2; // to the moon
    else if (nextRaw(r) < 0.08) ret = -(0.6 + nextRaw(r) * 0.25); // to the floor
  } else if (info.kind === "stock" || info.kind === "ipo") {
    if (nextRaw(r) < 0.02) ret = -(0.5 + nextRaw(r) * 0.3); // scandal
    else if (nextRaw(r) < 0.02) ret = 0.6 + nextRaw(r) * 0.8; // breakthrough
  }
  return within(ret, -0.9, 3);
}

/** The opening market for a world. Pure function of the seed (with ~12 years of back history). */
export function initialMarket(seed: number): Stock[] {
  const r = seeded(seed, "market-open");
  return SECURITIES.map((info) => {
    let price = cents(info.base * (0.75 + nextRaw(r) * 0.5));
    const history: number[] = [price];
    const st: Stock = { symbol: info.symbol, name: info.name, price, history, volatility: info.vol, drift: info.drift };
    for (let i = 0; i < 12; i++) {
      const macro = 0.07 + within(gauss(r) * 1.41, -3, 3) * 0.14;
      price = cents(price * (1 + yearlyReturn(r, info, st, macro)));
      history.push(price);
    }
    st.price = price;
    st.history = history.slice(-HISTORY_CAP);
    return st;
  });
}

/** Lazily create the market inside an act/yearly run. */
export function ensureMarket(s: GameState) {
  if (!Array.isArray(s.market)) s.market = [];
  if (!Array.isArray(s.holdings)) s.holdings = [];
  if (s.market.length === 0) {
    s.market = initialMarket(s.seed);
    return;
  }
  const have = new Set(s.market.map((m) => m.symbol));
  const fresh = SECURITIES.filter((x) => !have.has(x.symbol));
  if (fresh.length) {
    const open = initialMarket(s.seed);
    for (const f of fresh) {
      const st = open.find((o) => o.symbol === f.symbol);
      if (st) s.market.push(st);
    }
  }
  for (const st of s.market) {
    if (!(fin(st.price) > 0)) st.price = cents(securityInfo(st.symbol, st).base);
    if (!Array.isArray(st.history)) st.history = [st.price];
  }
}

/** Read-only view for the UI (before the first birthday the market isn't stored yet). */
export function marketView(s: GameState): Stock[] {
  return s.market && s.market.length ? s.market : initialMarket(s.seed);
}

export function stockBySymbol(s: GameState, symbol: string): Stock | undefined {
  return s.market.find((m) => m.symbol === symbol);
}

export function holdingValue(s: GameState, h: Holding): number {
  const st = marketView(s).find((m) => m.symbol === h.symbol);
  return st ? fin(st.price) * fin(h.shares) : 0;
}

export function portfolioValue(s: GameState): number {
  return (s.holdings ?? []).reduce((t, h) => t + holdingValue(s, h), 0);
}

export function portfolioCost(s: GameState): number {
  return (s.holdings ?? []).reduce((t, h) => t + fin(h.avgCost) * fin(h.shares), 0);
}

/** % change over the last year for display. */
export function lastChange(st: Stock): number {
  const h = st.history ?? [];
  if (h.length < 2) return 0;
  const prev = fin(h[h.length - 2], 0);
  if (prev <= 0) return 0;
  return fin(h[h.length - 1]) / prev - 1;
}

function splitStock(s: GameState, st: Stock, factor: number) {
  // factor > 1: forward split (price ÷ factor, shares × factor)
  st.price = cents(st.price / factor);
  st.history = st.history.map((x) => cents(x / factor));
  for (const h of s.holdings) {
    if (h.symbol !== st.symbol) continue;
    h.shares = fin(h.shares) * factor;
    h.avgCost = fin(h.avgCost) / factor;
  }
}

/** Yearly market simulation (order 45). */
export function simulateMarket(s: GameState) {
  ensureMarket(s);
  const p = s.player;
  const before = portfolioValue(s);
  // market-wide year
  let macro = 0.07 + within(gauss(s) * 1.41, -3, 3) * 0.14;
  let mood: "crash" | "boom" | null = null;
  const forced = p.flags.marketShock;
  if (forced === "crash" || chance(s, 0.05)) {
    macro = -(0.25 + nextRaw(s) * 0.2);
    mood = "crash";
  } else if (forced === "boom" || chance(s, 0.04)) {
    macro = 0.2 + nextRaw(s) * 0.15;
    mood = "boom";
  }
  delete p.flags.marketShock;

  const tip = typeof p.flags.advisorPick === "string" ? p.flags.advisorPick : null;
  const tipGood = !!p.flags.advisorGood;
  let tipReturn = 0;
  for (const st of s.market) {
    const info = securityInfo(st.symbol, st);
    let ret = yearlyReturn(s, info, st, macro);
    if (tip && st.symbol === tip) {
      ret += tipGood ? 0.1 + nextRaw(s) * 0.25 : -(0.05 + nextRaw(s) * 0.15);
      ret = within(ret, -0.9, 3);
      tipReturn = ret;
    }
    st.price = cents(fin(st.price, info.base) * (1 + ret));
    if (!(st.price > 0) || !Number.isFinite(st.price)) st.price = cents(info.base);
    st.history = [...(st.history ?? []), st.price].slice(-HISTORY_CAP);
    if (info.kind !== "crypto" && info.kind !== "bond") {
      if (st.price > 2500) splitStock(s, st, 10);
      else if (st.price < 1) splitStock(s, st, 0.1);
    }
  }
  if (tip) {
    delete p.flags.advisorPick;
    delete p.flags.advisorGood;
    const held = s.holdings.some((h) => h.symbol === tip);
    if (held || p.age >= 18) {
      log(
        s,
        tipReturn >= 0
          ? `📈 My advisor's pick, ${tip}, went ${pct(tipReturn)} this year. ${held ? "I may have to send a fruit basket." : "I didn't buy any. Classic me."}`
          : `📉 My advisor's "sure thing", ${tip}, went ${pct(tipReturn)}. He's not returning my calls.`,
        tipReturn >= 0 ? "good" : "bad",
      );
    }
  }
  const after = portfolioValue(s);
  if (mood === "crash" && p.age >= 16) log(s, `📉 The stock market crashed ${pct(macro)}. Everyone's uncle became an economist overnight.`, "bad");
  else if (mood === "boom" && p.age >= 16) log(s, `📈 The stock market boomed ${pct(macro)}. My barber started giving stock tips.`, "good");
  if (before > 100 && s.holdings.length) {
    const ch = after / before - 1;
    if (Math.abs(ch) >= 0.15) log(s, `💼 My portfolio went ${pct(ch)} this year (now ${fmtMoney(after)}).`, ch >= 0 ? "good" : "bad");
  }
}

export function pct(x: number): string {
  const v = fin(x) * 100;
  return `${v >= 0 ? "+" : ""}${v.toFixed(Math.abs(v) < 10 ? 1 : 0)}%`;
}

// ───────────────────────── trading ─────────────────────────

export function tradeBlock(s: GameState): string | false {
  const p = s.player;
  const m = manageBlock(s);
  if (m) return m;
  if (p.age < 18) return "Age 18+";
  return false;
}

export function buyStock(s: GameState, symbol: string, dollars: number): boolean {
  ensureMarket(s);
  const p = s.player;
  const st = stockBySymbol(s, symbol);
  const amt = Math.floor(fin(dollars));
  const why = tradeBlock(s) || (fin(p.money) < 0 ? "Pay off your debt first" : false);
  if (!st || why) {
    notify(s, "Markets", why || "That ticker doesn't exist.", "📈");
    return false;
  }
  if (amt < 1 || amt > fin(p.money)) {
    notify(s, "Markets", amt < 1 ? "Minimum trade is $1." : `I only have ${fmtMoney(Math.max(0, p.money))}.`, "📈");
    return false;
  }
  const shares = amt / st.price;
  let h = s.holdings.find((x) => x.symbol === symbol);
  if (!h) {
    h = { symbol, shares: 0, avgCost: 0 };
    s.holdings.push(h);
  }
  const totalCost = fin(h.avgCost) * fin(h.shares) + amt;
  h.shares = fin(h.shares) + shares;
  h.avgCost = h.shares > 0 ? totalCost / h.shares : st.price;
  count(s, "trades");
  const info = securityInfo(symbol, st);
  result(ctxOf(s), {
    title: "Bought",
    emoji: info.emoji,
    text: `I bought ${fmtMoney(amt)} of ${st.name} (${symbol}) at ${fmtPrice(st.price)} a share. ${info.kind === "crypto" ? "Strapping in." : "Long-term thinking, baby."}`,
    effects: [{ money: -amt }],
  });
  return true;
}

/** Sell a number of shares (clamped to what I own). Returns proceeds. */
export function sellStock(s: GameState, symbol: string, shares: number): number {
  ensureMarket(s);
  const st = stockBySymbol(s, symbol);
  const h = s.holdings.find((x) => x.symbol === symbol);
  const why = manageBlock(s);
  if (!st || !h || why) {
    notify(s, "Markets", why || "I don't own any of that.", "📈");
    return 0;
  }
  const n = Math.min(fin(h.shares), Math.max(0, fin(shares)));
  if (n <= 0) return 0;
  const proceeds = Math.round(n * st.price);
  const profit = proceeds - n * fin(h.avgCost);
  h.shares = fin(h.shares) - n;
  if (h.shares < 1e-6) s.holdings = s.holdings.filter((x) => x.symbol !== symbol);
  count(s, "trades");
  if (profit > 0) count(s, "tradingProfit", Math.round(profit));
  const info = securityInfo(symbol, st);
  result(ctxOf(s), {
    title: "Sold",
    emoji: info.emoji,
    text: `I sold ${fmtShares(n)} of ${st.name} for ${fmtMoney(proceeds)}: ${profit >= 0 ? `a ${fmtMoney(profit)} gain` : `a ${fmtMoney(-profit)} loss`}. ${profit >= 0 ? "Genius. Pure genius." : "I prefer to call it 'tuition'."}`,
    effects: [{ money: proceeds }],
    tone: profit >= 0 ? "good" : "bad",
  });
  return proceeds;
}

export function fmtPrice(n: number): string {
  const v = fin(n);
  if (v < 1) return `$${v.toFixed(4)}`;
  if (v >= 100_000) return fmtMoney(v);
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function fmtShares(n: number): string {
  const v = fin(n);
  if (v >= 1000) return `${Math.round(v).toLocaleString("en-US")} shares`;
  if (v >= 10) return `${v.toFixed(1)} shares`;
  return `${v.toFixed(v >= 1 ? 2 : 4)} shares`;
}

// ───────────────────────── advisor ─────────────────────────

export function advisorFee(s: GameState): number {
  return Math.round(Math.max(500, 1500 * wealthOf(s), portfolioValue(s) * 0.005));
}

export function advisorBlock(s: GameState): string | false {
  const t = tradeBlock(s);
  if (t) return t;
  if (typeof s.player.flags.advisorPick === "string") return "Already have this year's pick";
  if (used(s, "advisor")) return "Done for this year";
  const fee = advisorFee(s);
  if (fin(s.player.money) < fee) return `Need ${fmtMoney(fee)}`;
  return false;
}

/** Pay an advisor for one pick of the year. ~65% of picks beat the market (karma helps). */
export function hireAdvisor(s: GameState): string | null {
  ensureMarket(s);
  const why = advisorBlock(s);
  if (why) {
    notify(s, "Advisor", why, "🧐");
    return null;
  }
  bump(s, "advisor");
  const fee = advisorFee(s);
  const pool = s.market.filter((m) => securityInfo(m.symbol, m).kind !== "bond");
  const st = pick(s, pool);
  const good = chance(s, within(0.65 * karmaLuck(s), 0.4, 0.85));
  s.player.flags.advisorPick = st.symbol;
  s.player.flags.advisorGood = good;
  const name = pick(s, ["Chad Moneybags", "Priscilla Yield", "a man named Steve who wears two watches", "Dr. Ticker (not a real doctor)", "Ms. Holloway from the 40th floor"]);
  result(ctxOf(s), {
    title: "Pick of the Year",
    emoji: "🧐",
    text: `I paid ${fmtMoney(fee)} to ${name} for a stock tip. The pick: ${st.name} (${st.symbol}). "Trust me," they said, twice.`,
    effects: [{ money: -fee }],
  });
  return st.symbol;
}

/** Add a newly public company to the market (used by business IPOs). */
export function listCompany(s: GameState, init: { symbol: string; name: string; price: number; drift: number; vol: number }): Stock {
  ensureMarket(s);
  let symbol = init.symbol.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4) || "MINE";
  let n = 1;
  while (s.market.some((m) => m.symbol === symbol)) symbol = `${symbol.slice(0, 3)}${n++}`;
  const price = cents(Math.max(1, fin(init.price, 20)));
  const st: Stock = { symbol, name: init.name, price, history: [price], volatility: within(fin(init.vol, 0.4), 0.05, 1.2), drift: within(fin(init.drift, 0.07), -0.2, 0.4) };
  s.market.push(st);
  return st;
}

registerYearly({ id: "market", order: 45, run: simulateMarket });

registerActions([
  {
    id: "mkt-advisor",
    label: "Pay for a stock tip",
    emoji: "🧐",
    group: "bank",
    minAge: 18,
    disabled: ({ s }) => advisorBlock(s),
    run: ({ s }) => {
      hireAdvisor(s);
    },
  },
  {
    id: "mkt-index",
    label: "Put 10% of my cash in the index fund",
    emoji: "📊",
    group: "bank",
    minAge: 18,
    perYear: 2,
    disabled: ({ s }) => tradeBlock(s) || (fin(s.player.money) < 100 ? "Need $100" : false),
    run: ({ s }) => {
      buyStock(s, "BPIX", Math.floor(fin(s.player.money) * 0.1));
    },
  },
]);

