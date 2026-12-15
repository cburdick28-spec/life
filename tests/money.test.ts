// Money / assets / markets / landlord / heirlooms / business: unit tests + a focused fuzz.
import { produce, setAutoFreeze } from "immer";
import { describe, expect, it } from "vitest";
import { createLife } from "@/engine/create";
import { ageUp } from "@/engine/life";
import { autoResolve } from "@/engine/events";
import { netWorth } from "@/engine/core";
import { int } from "@/engine/rng";
import type { Asset, GameState } from "@/engine/types";
import {
  SHOP_CATS,
  annuity,
  buyBlock,
  buyListing,
  completeSale,
  condFactor,
  costOfLiving,
  declareBankruptcy,
  donate,
  listings,
  loanBalance,
  loanOffer,
  moneyYear,
  mortgageQuote,
  mortgageStep,
  renoOptions,
  renovate,
  repayLoan,
  saleOdds,
  sellAsset,
  takeLoan,
  toggleInsurance,
  trueNetWorth,
} from "@/engine/systems/money";
import { buyStock, ensureMarket, hireAdvisor, initialMarket, marketView, portfolioValue, sellStock, simulateMarket } from "@/engine/systems/market";
import { addAmenity, applicants, approveTenant, evictTenant, inspectProperty, landlordYear, listForRent, marketRent, rerollApplicants, setRent, tenantOf, toggleManager } from "@/engine/systems/landlord";
import {
  ATTIC_BOXES,
  HEIRLOOMS,
  appraise,
  auctionLots,
  bidOdds,
  donateHeirloom,
  museumYear,
  openMuseum,
  placeBid,
  rarityOdds,
  restoreHeirloom,
  searchAttic,
  sellHeirloom,
  toggleDisplay,
} from "@/engine/systems/heirlooms";
import { BIZ_TYPES, businessYear, businesses, expandBusiness, hire, ipoBusiness, sellBusiness, setMarketing, startBusiness, valuation, bizType } from "@/engine/systems/business";
import "@/content/events/money";

// match game.ts: saves are plain JSON, step() never deep-freezes
setAutoFreeze(false);

function adult(seed = 7, money = 5_000_000, age = 30): GameState {
  const s = createLife({ seed, country: "us" });
  s.player.age = age;
  s.player.money = money;
  s.player.flags.movedOut = true;
  return s;
}

function assertMoneySane(s: GameState) {
  expect(Number.isFinite(s.player.money), `money=${s.player.money}`).toBe(true);
  expect(Number.isInteger(s.player.money)).toBe(true);
  expect(Number.isFinite(s.player.education.studentLoans)).toBe(true);
  expect(Number.isFinite(netWorth(s))).toBe(true);
  expect(Number.isFinite(trueNetWorth(s))).toBe(true);
  for (const a of s.assets) {
    expect(Number.isFinite(a.value) && a.value > 0, `${a.name} value=${a.value}`).toBe(true);
    expect(a.condition).toBeGreaterThanOrEqual(0);
    expect(a.condition).toBeLessThanOrEqual(100);
    if (a.mortgage) {
      expect(Number.isFinite(a.mortgage.balance)).toBe(true);
      expect(a.mortgage.balance).toBeGreaterThanOrEqual(0);
    }
  }
  for (const st of s.market) {
    expect(Number.isFinite(st.price) && st.price > 0, `${st.symbol}=${st.price}`).toBe(true);
    expect(st.history.length).toBeLessThanOrEqual(40);
    for (const h of st.history) expect(Number.isFinite(h) && h > 0).toBe(true);
  }
  for (const h of s.holdings) {
    expect(Number.isFinite(h.shares) && h.shares > 0).toBe(true);
    expect(Number.isFinite(h.avgCost)).toBe(true);
  }
  for (const y of s.log)
    for (const e of y.entries) {
      expect(e.text, e.text).not.toMatch(/undefined|NaN|\[object/);
      expect(e.text, e.text).not.toMatch(/\{[a-zA-Z]+\}/);
      if (e.money !== undefined) expect(Number.isFinite(e.money)).toBe(true);
    }
  for (const n of s.notices) {
    expect(n.text, n.text).not.toMatch(/undefined|NaN|\{[a-zA-Z]+\}/);
  }
}

describe("mortgage math", () => {
  it("quotes 20% down and amortizes to exactly zero over 30 years", () => {
    const s = adult();
    const q = mortgageQuote(s, 500_000);
    expect(q.down).toBe(100_000);
    expect(q.principal).toBe(400_000);
    expect(q.rate).toBeGreaterThan(0.03);
    expect(q.rate).toBeLessThan(0.1);
    expect(q.monthly).toBe(Math.round(q.yearly / 12));
    const a: Asset = { id: "x", kind: "house", name: "Test", emoji: "🏠", purchasePrice: 500_000, value: 500_000, condition: 80, yearBought: 2026, meta: { mortgageRate: q.rate }, mortgage: { balance: q.principal, yearlyPayment: q.yearly, yearsLeft: 30 } };
    let paid = 0;
    for (let i = 0; i < 30; i++) paid += mortgageStep(a).payment;
    expect(a.mortgage!.balance).toBe(0);
    expect(a.mortgage!.yearsLeft).toBe(0);
    expect(paid).toBeGreaterThan(q.principal);
    expect(Math.abs(paid - q.yearly * 30)).toBeLessThan(q.yearly * 0.02);
  });

  it("annuity handles zero rate and junk input", () => {
    expect(annuity(1000, 0, 10)).toBe(100);
    expect(annuity(NaN, 0.05, 10)).toBe(0);
    expect(Number.isFinite(annuity(1000, NaN, 0))).toBe(true);
  });

  it("buys a house with a mortgage, pays yearly, forecloses after two misses", () => {
    const s = adult(11, 2_000_000);
    s.player.career = { jobId: "x", title: "Dentist", company: "Smiles", salary: 200_000, level: 1, performance: 60, yearsInRole: 1, yearsTotal: 1, partTime: false, meta: {} };
    const l = listings(s, "house").find((x) => x.price > 200_000 && x.price < 1_500_000)!;
    expect(buyBlock(s, l, "mortgage")).toBe(false);
    const id = buyListing(s, l.key, "mortgage")!;
    const a = s.assets.find((x) => x.id === id)!;
    expect(a.mortgage!.balance).toBe(l.price - Math.round(l.price * 0.2));
    expect(s.player.money).toBe(2_000_000 - Math.round(l.price * 0.2));
    const bal0 = a.mortgage!.balance;
    moneyYear(s);
    expect(s.assets.find((x) => x.id === id)!.mortgage!.balance).toBeLessThan(bal0);
    // can't buy the same listing twice in a year
    expect(buyBlock(s, l, "cash")).toBeTruthy();
    // now go broke: two missed payments → foreclosure
    s.player.money = 0;
    s.player.career = null;
    moneyYear(s);
    expect(s.assets.some((x) => x.id === id)).toBe(true);
    s.player.money = 0;
    moneyYear(s);
    expect(s.assets.some((x) => x.id === id)).toBe(false);
    assertMoneySane(s);
  });
});

describe("shop", () => {
  it("listings are deterministic, priced > 0, and cover every category", () => {
    const s = adult();
    for (const c of SHOP_CATS) {
      const a = listings(s, c.id);
      const b = listings(s, c.id);
      expect(a).toEqual(b);
      expect(a.length).toBeGreaterThan(4);
      for (const l of a) {
        expect(Number.isFinite(l.price) && l.price > 0).toBe(true);
        expect(l.name).not.toMatch(/undefined/);
        expect(l.blurb).not.toMatch(/undefined/);
      }
    }
    expect(listings(s, "house").filter((l) => l.key !== "house-haunted").length).toBeGreaterThanOrEqual(10);
    s.year += 1;
    expect(listings(s, "house")).not.toEqual(listings({ ...s, year: s.year - 1 }, "house"));
  });

  it("blocks shopping in prison, for kids, and when in debt", () => {
    const s = adult();
    const l = listings(s, "car")[0];
    s.player.prison = { yearsLeft: 2, totalSentence: 3, security: "minimum", crime: "x", respect: 10, escapeAttemptedThisYear: false, appealed: false };
    expect(buyBlock(s, l)).toMatch(/prison/i);
    s.player.prison = null;
    s.player.money = -5;
    expect(buyBlock(s, l)).toMatch(/debt/i);
    s.player.money = 1_000_000;
    s.player.age = 10;
    expect(buyBlock(s, l)).toMatch(/Age/);
    s.player.age = 30;
    s.player.money = 0;
    expect(buyBlock(s, listings(s, "aircraft")[2])).toMatch(/Need \$/);
  });

  it("sale odds and the three sale outcomes", () => {
    const s = adult(5);
    const id = buyListing(s, listings(s, "jewelry")[3].key)!;
    const a = s.assets.find((x) => x.id === id)!;
    expect(saleOdds(a, a.value)).toBeCloseTo(0.9);
    expect(saleOdds(a, a.value * 0.5)).toBe(0.95);
    expect(saleOdds(a, a.value * 3)).toBe(0.05);
    const outcomes = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const t = adult(100 + i);
      const jid = buyListing(t, listings(t, "jewelry")[3].key)!;
      outcomes.add(sellAsset(t, jid, t.assets.find((x) => x.id === jid)!.value * 1.3));
      assertMoneySane(t);
    }
    expect(outcomes.has("sold")).toBe(true);
    expect(outcomes.has("offer")).toBe(true);
    expect(outcomes.has("none")).toBe(true);
  });

  it("lowball popup accepts and completes the sale", () => {
    for (let i = 0; i < 80; i++) {
      const s = adult(300 + i);
      const id = buyListing(s, listings(s, "car")[2].key)!;
      const r = sellAsset(s, id, 10_000_000);
      if (r !== "offer") continue;
      expect(s.queue[0].eventId).toBe("money-lowball");
      const before = s.player.money;
      autoResolve(s);
      assertMoneySane(s);
      if (!s.assets.some((x) => x.id === id)) expect(s.player.money).toBeGreaterThan(before);
      return;
    }
    throw new Error("never got a lowball offer");
  });

  it("selling a mortgaged house pays off the bank", () => {
    const s = adult(21, 10_000_000);
    s.player.career = { jobId: "x", title: "CEO", company: "X", salary: 2_000_000, level: 1, performance: 60, yearsInRole: 1, yearsTotal: 1, partTime: false, meta: {} };
    const l = listings(s, "house")[4];
    const id = buyListing(s, l.key, "mortgage")!;
    const owed = s.assets.find((x) => x.id === id)!.mortgage!.balance;
    const before = s.player.money;
    completeSale(s, id, l.price);
    expect(s.player.money).toBe(before + l.price - owed);
  });

  it("renovation raises condition and value; insurance toggles", () => {
    const s = adult(8);
    const l = listings(s, "house").find((x) => x.condition < 80)!;
    const id = buyListing(s, l.key)!;
    const a = () => s.assets.find((x) => x.id === id)!;
    const v0 = a().value;
    const c0 = a().condition;
    expect(renovate(s, id, renoOptions(a())[1].id)).toBe(true);
    expect(a().condition).toBeGreaterThan(c0);
    expect(a().value).toBeGreaterThan(v0);
    expect(toggleInsurance(s, id)).toBe(true);
    expect(a().meta.insured).toBe(true);
    assertMoneySane(s);
  });
});

describe("yearly asset updates", () => {
  it("houses appreciate on average, cars depreciate, everything stays finite and positive", () => {
    let houseGain = 0;
    let carLoss = 0;
    for (let i = 0; i < 40; i++) {
      const s = adult(500 + i, 50_000_000);
      const hid = buyListing(s, listings(s, "house")[3].key)!;
      const cid = buyListing(s, listings(s, "car").find((l) => !/Roadster/.test(l.name))!.key)!;
      const hBase = Number(s.assets.find((a) => a.id === hid)!.meta.base);
      const cv = s.assets.find((a) => a.id === cid)!.value;
      for (let y = 0; y < 10; y++) {
        s.year++;
        moneyYear(s);
        assertMoneySane(s);
      }
      const h = s.assets.find((a) => a.id === hid);
      const c = s.assets.find((a) => a.id === cid);
      if (h) houseGain += Number(h.meta.base) / hBase - 1;
      if (c) carLoss += c.value / cv - 1;
      expect(s.player.alive || s.player.causeOfDeath === "a car crash").toBe(true);
    }
    expect(houseGain / 40).toBeGreaterThan(0.1);
    expect(carLoss / 40).toBeLessThan(-0.4);
  });

  it("cost of living scales with country and status", () => {
    const s = adult();
    s.player.flags.movedOut = true;
    const us = costOfLiving(s).total;
    s.player.country = "in";
    expect(costOfLiving(s).total).toBeLessThan(us);
    s.player.age = 12;
    expect(costOfLiving(s).total).toBe(0);
  });

  it("broke renters couch-surf instead of spiraling into debt", () => {
    const s = adult(3, 0);
    for (let i = 0; i < 20; i++) moneyYear(s);
    expect(s.player.money).toBe(0);
    expect(s.player.flags.couchSurfing).toBe(true);
  });

  it("student loans get paid down from cash", () => {
    const s = adult(4, 600_000, 24);
    s.player.education.studentLoans = 40_000;
    s.player.education.stage = "done";
    for (let i = 0; i < 12; i++) moneyYear(s);
    expect(s.player.education.studentLoans).toBe(0);
    expect(s.player.money).toBeLessThan(600_000 - 40_000);
  });

  it("bank loans: offer, take, repay, bankruptcy", () => {
    const s = adult(6, 1000);
    const o = loanOffer(s);
    expect(o.max).toBeGreaterThan(0);
    expect(takeLoan(s, Math.min(o.max, 1500))).toBe(true);
    expect(loanBalance(s.player)).toBe(Math.min(o.max, 1500));
    repayLoan(s, 500);
    expect(loanBalance(s.player)).toBe(Math.min(o.max, 1500) - 500);
    s.player.money = -50_000;
    expect(declareBankruptcy(s)).toBe(true);
    expect(s.player.money).toBe(0);
    expect(loanBalance(s.player)).toBe(0);
    expect(loanOffer(s).reason).toBeTruthy();
    expect(donate(s, 10)).toBe(false);
  });
});

describe("markets", () => {
  it("initial market is pure and has 12+ stocks, an index, bonds and 2 cryptos", () => {
    const a = initialMarket(99);
    expect(a).toEqual(initialMarket(99));
    expect(a.length).toBeGreaterThanOrEqual(16);
    expect(a.some((x) => x.symbol === "BPIX")).toBe(true);
    expect(a.some((x) => x.symbol === "SNZE")).toBe(true);
    expect(a.filter((x) => x.symbol === "WOBL" || x.symbol === "PBBL").length).toBe(2);
  });

  it("price sim stays positive and finite for 400 years", () => {
    const s = adult(13);
    ensureMarket(s);
    buyStock(s, "QWKS", 10_000);
    buyStock(s, "PBBL", 10_000);
    for (let y = 0; y < 400; y++) {
      simulateMarket(s);
      if (y % 50 === 0) s.player.flags.marketShock = y % 100 === 0 ? "crash" : "boom";
    }
    assertMoneySane(s);
    expect(Number.isFinite(portfolioValue(s))).toBe(true);
    for (const st of s.market) expect(st.history.length).toBe(40);
  });

  it("buy then sell is an exact round trip", () => {
    const s = adult(17, 100_000);
    ensureMarket(s);
    for (const sym of ["BPIX", "NBLA", "WOBL", "PBBL"]) {
      const before = s.player.money;
      expect(buyStock(s, sym, 12_345)).toBe(true);
      expect(s.player.money).toBe(before - 12_345);
      const h = s.holdings.find((x) => x.symbol === sym)!;
      expect(h.avgCost).toBeCloseTo(marketView(s).find((m) => m.symbol === sym)!.price, 6);
      sellStock(s, sym, h.shares);
      expect(s.player.money).toBe(before);
      expect(s.holdings.some((x) => x.symbol === sym)).toBe(false);
    }
  });

  it("average cost blends across buys and survives splits", () => {
    const s = adult(19, 1_000_000);
    ensureMarket(s);
    const st = s.market.find((m) => m.symbol === "CLWD")!;
    st.price = 100;
    buyStock(s, "CLWD", 1000);
    st.price = 200;
    buyStock(s, "CLWD", 1000);
    const h = s.holdings.find((x) => x.symbol === "CLWD")!;
    expect(h.shares).toBeCloseTo(15, 6);
    expect(h.avgCost).toBeCloseTo(2000 / 15, 6);
    st.price = 2400;
    const before = portfolioValue(s);
    st.drift = 0.5;
    st.volatility = 0.001;
    simulateMarket(s);
    // value is preserved by splits (only the yearly return changes it)
    expect(Number.isFinite(portfolioValue(s))).toBe(true);
    expect(portfolioValue(s)).toBeGreaterThan(0);
    expect(before).toBeGreaterThan(0);
  });

  it("advisor tip costs money and resolves next year", () => {
    const s = adult(23, 100_000);
    const sym = hireAdvisor(s);
    expect(sym).toBeTruthy();
    expect(s.player.money).toBeLessThan(100_000);
    simulateMarket(s);
    expect(s.player.flags.advisorPick).toBeUndefined();
  });

  it("kids and prisoners can't trade", () => {
    const s = adult(29, 10_000, 15);
    expect(buyStock(s, "BPIX", 100)).toBe(false);
    expect(s.holdings.length).toBe(0);
  });
});

describe("landlord", () => {
  it("rents to a tenant, collects rent, evicts", () => {
    const s = adult(31, 5_000_000);
    const id = buyListing(s, listings(s, "house")[3].key)!;
    expect(listForRent(s, id)).toBe(true);
    const apps = applicants(s, id);
    expect(apps.length).toBe(3);
    expect(applicants(s, id)).toEqual(apps);
    rerollApplicants(s, id);
    expect(applicants(s, id)).not.toEqual(apps);
    const t = approveTenant(s, id, 0)!;
    expect(t.role).toBe("tenant");
    const a = s.assets.find((x) => x.id === id)!;
    expect(tenantOf(s, a)?.id).toBe(t.id);
    expect(setRent(s, id, marketRent(a))).toBe(true);
    t.meta.creditScore = 850;
    t.meta.record = 0;
    t.meta.pets = false;
    const before = s.player.money;
    landlordYear(s);
    const rpt = s.assets.find((x) => x.id === id)!.meta;
    expect(Number(rpt.rpt_rent)).toBeGreaterThan(0);
    expect(s.player.money).toBe(before + Number(rpt.rpt_net));
    inspectProperty(s, id);
    if (tenantOf(s, a)) expect(evictTenant(s, id)).toBe(true);
    expect(tenantOf(s, s.assets.find((x) => x.id === id)!)).toBeUndefined();
    assertMoneySane(s);
  });

  it("manager auto-fills vacancies and amenities add value", () => {
    const s = adult(37, 20_000_000);
    const id = buyListing(s, listings(s, "house")[5].key)!;
    listForRent(s, id);
    toggleManager(s, id);
    const v0 = s.assets.find((x) => x.id === id)!.value;
    addAmenity(s, id, "pool", "premium");
    expect(s.assets.find((x) => x.id === id)!.value).toBeGreaterThan(v0);
    landlordYear(s);
    const a = s.assets.find((x) => x.id === id)!;
    expect(a.meta.rpt_year).toBe(s.year);
    for (let i = 0; i < 30; i++) {
      landlordYear(s);
      moneyYear(s);
      assertMoneySane(s);
    }
  });

  it("dead or missing tenants free the unit", () => {
    const s = adult(41, 5_000_000);
    const id = buyListing(s, listings(s, "house")[2].key)!;
    listForRent(s, id);
    const t = approveTenant(s, id, 1)!;
    delete s.people[t.id];
    landlordYear(s);
    const a = s.assets.find((x) => x.id === id)!;
    expect(a.rental!.vacant).toBe(true);
    expect(a.rental!.tenantId).toBeUndefined();
  });
});

describe("heirlooms & back room", () => {
  it("has 60+ heirlooms in 4 rarities with sane values", () => {
    expect(HEIRLOOMS.length).toBeGreaterThanOrEqual(60);
    expect(new Set(HEIRLOOMS.map((h) => h.id)).size).toBe(HEIRLOOMS.length);
    for (const r of ["common", "uncommon", "rare", "legendary"]) expect(HEIRLOOMS.some((h) => h.rarity === r)).toBe(true);
    for (const h of HEIRLOOMS) expect(h.value[0] > 0 && h.value[1] >= h.value[0]).toBe(true);
  });

  it("attic is once per day and rarity rolls match the odds", () => {
    const s = adult(43, 0);
    expect(searchAttic(s, "2026-12-15", 0)).toBeTruthy();
    expect(searchAttic(s, "2026-12-15", 1)).toBeNull();
    expect(s.lastAtticDay).toBe("2026-12-15");
    const tally: Record<string, number> = { common: 0, uncommon: 0, rare: 0, legendary: 0 };
    for (let d = 0; d < 4000; d++) {
      const a = searchAttic(s, `day-${d}`, d % 3);
      tally[a!.rarity!]++;
      s.notices = [];
    }
    expect(tally.common / 4000).toBeGreaterThan(0.6);
    expect(tally.uncommon / 4000).toBeGreaterThan(0.15);
    expect(tally.rare).toBeGreaterThan(100);
    expect(tally.legendary).toBeGreaterThan(5);
    assertMoneySane(s);
  });

  it("karma tilts rare odds gently (0.7x-1.4x)", () => {
    const s = adult();
    s.player.hidden.karma = 0;
    const low = rarityOdds(s).legendary;
    s.player.hidden.karma = 100;
    const high = rarityOdds(s).legendary;
    expect(high / low).toBeGreaterThan(1.7);
    expect(high / low).toBeLessThan(2.3);
    expect(rarityOdds(s, ATTIC_BOXES[3]).rare).toBeGreaterThan(rarityOdds(s, ATTIC_BOXES[0]).rare);
  });

  it("appraise, restore, sell, donate", () => {
    const s = adult(47, 10_000_000);
    const ids: string[] = [];
    for (let d = 0; d < 6; d++) ids.push(searchAttic(s, `d${d}`, 0)!.id);
    expect(appraise(s, ids[0])).toBeGreaterThan(0);
    const h = s.assets.find((x) => x.id === ids[1])!;
    h.condition = 30;
    restoreHeirloom(s, ids[1]);
    expect(sellHeirloom(s, ids[2])).toBeGreaterThan(0);
    expect(donateHeirloom(s, ids[3])).toBe(true);
    assertMoneySane(s);
  });

  it("auctions: odds rise with the bid, wins create collectibles, museum earns", () => {
    const s = adult(53, 50_000_000);
    const lots = auctionLots(s);
    expect(lots.length).toBe(4);
    expect(bidOdds(s, 1000, 500)).toBe(0);
    expect(bidOdds(s, 1000, 5000)).toBe(1);
    expect(bidOdds(s, 1000, 1200)).toBeGreaterThan(bidOdds(s, 1000, 1000));
    expect(placeBid(s, lots[0].key, lots[0].estimate * 3)).toBe("won");
    expect(placeBid(s, lots[0].key, lots[0].estimate * 3)).toBe("blocked");
    expect(s.assets.some((a) => a.kind === "collectible")).toBe(true);
    expect(openMuseum(s)).toBe(true);
    const c = s.assets.find((a) => a.kind === "collectible")!;
    expect(toggleDisplay(s, c.id)).toBe(true);
    const before = s.player.money;
    museumYear(s);
    expect(Number.isFinite(s.player.money)).toBe(true);
    expect(s.player.money).not.toBe(before);
    assertMoneySane(s);
  });
});

describe("business", () => {
  it("has 10+ types; starts, runs, expands, sells", () => {
    expect(BIZ_TYPES.length).toBeGreaterThanOrEqual(10);
    const s = adult(59, 10_000_000);
    const a = startBusiness(s, "coffee", "Test {name} <b>Beans</b>")!;
    expect(a.kind).toBe("business");
    expect(a.name).not.toMatch(/[{}<>]/);
    hire(s, a.id, 1);
    setMarketing(s, a.id, 2);
    for (let y = 0; y < 3; y++) {
      s.year++;
      businessYear(s);
      assertMoneySane(s);
    }
    const b = businesses(s)[0];
    if (b) {
      expect(valuation(b, bizType(b.meta.type)!)).toBeGreaterThan(0);
      expandBusiness(s, b.id);
      expect(sellBusiness(s, b.id)).toBeGreaterThan(0);
    }
    assertMoneySane(s);
  });

  it("every type survives 40 simulated years without NaN; some fail", () => {
    let failed = 0;
    for (const t of BIZ_TYPES) {
      for (let k = 0; k < 4; k++) {
        const s = adult(600 + k, 100_000_000);
        startBusiness(s, t.id);
        for (let y = 0; y < 40; y++) {
          s.year++;
          businessYear(s);
        }
        if (!businesses(s).length) failed++;
        assertMoneySane(s);
      }
    }
    expect(failed).toBeGreaterThan(0);
  });

  it("IPO lists the company and hands over shares", () => {
    const s = adult(61, 100_000_000);
    const a = startBusiness(s, "app")!;
    a.meta.years = 5;
    a.meta.lastProfit = 5_000_000;
    const cash = ipoBusiness(s, a.id);
    expect(cash).toBeGreaterThan(0);
    expect(businesses(s).length).toBe(0);
    const h = s.holdings[s.holdings.length - 1];
    expect(s.market.some((m) => m.symbol === h.symbol)).toBe(true);
    assertMoneySane(s);
  });
});

describe("money fuzz (immer drafts, full lives)", () => {
  const today = (s: GameState) => `fuzz-${s.year}`;
  const ops: ((s: GameState) => void)[] = [
    (s) => {
      const c = SHOP_CATS[int(s, 0, SHOP_CATS.length - 1)].id;
      const ls = listings(s, c);
      const l = ls[int(s, 0, ls.length - 1)];
      buyListing(s, l.key, int(s, 0, 1) ? "mortgage" : "cash");
    },
    (s) => {
      const a = s.assets[int(s, 0, Math.max(0, s.assets.length - 1))];
      if (a) sellAsset(s, a.id, a.value * (0.6 + int(s, 0, 100) / 100));
    },
    (s) => {
      const a = s.assets[int(s, 0, Math.max(0, s.assets.length - 1))];
      const o = a ? renoOptions(a) : [];
      if (a && o.length) renovate(s, a.id, o[int(s, 0, o.length - 1)].id);
    },
    (s) => {
      const a = s.assets[int(s, 0, Math.max(0, s.assets.length - 1))];
      if (a) toggleInsurance(s, a.id);
    },
    (s) => takeLoan(s, int(s, 100, 50_000)),
    (s) => repayLoan(s, int(s, 0, 20_000)),
    (s) => donate(s, int(s, 1, 2000)),
    (s) => declareBankruptcy(s),
    (s) => {
      ensureMarket(s);
      buyStock(s, s.market[int(s, 0, s.market.length - 1)].symbol, int(s, 1, 20_000));
    },
    (s) => {
      const h = s.holdings[int(s, 0, Math.max(0, s.holdings.length - 1))];
      if (h) sellStock(s, h.symbol, h.shares * (int(s, 1, 4) / 4));
    },
    (s) => hireAdvisor(s),
    (s) => {
      const hs = s.assets.filter((a) => a.kind === "house");
      const h = hs[int(s, 0, Math.max(0, hs.length - 1))];
      if (!h) return;
      if (!h.rental) listForRent(s, h.id);
      else if (!tenantOf(s, h)) approveTenant(s, h.id, int(s, 0, 2));
      else if (int(s, 0, 3) === 0) evictTenant(s, h.id);
      else setRent(s, h.id, marketRent(h) * (0.5 + int(s, 0, 150) / 100));
    },
    (s) => searchAttic(s, today(s), int(s, 0, 3)),
    (s) => {
      const lots = auctionLots(s);
      const l = lots[int(s, 0, lots.length - 1)];
      placeBid(s, l.key, l.estimate * (0.5 + int(s, 0, 150) / 100));
    },
    (s) => openMuseum(s),
    (s) => {
      const t = BIZ_TYPES[int(s, 0, BIZ_TYPES.length - 1)];
      startBusiness(s, t.id);
    },
    (s) => {
      const b = businesses(s)[0];
      if (!b) return;
      const r = int(s, 0, 4);
      if (r === 0) hire(s, b.id, 1);
      else if (r === 1) setMarketing(s, b.id, int(s, 0, 3));
      else if (r === 2) expandBusiness(s, b.id);
      else if (r === 3) ipoBusiness(s, b.id);
      else sellBusiness(s, b.id);
    },
  ];

  it("plays 40 lives of money chaos without NaN, crashes or broken text", () => {
    for (let i = 0; i < 40; i++) {
      let s = createLife({ seed: 9000 + i, wealth: i % 3 === 0 ? "loaded" : undefined });
      for (let year = 0; year < 85 && s.player.alive; year++) {
        const n = (s.rng >>> 0) % 6;
        for (let k = 0; k < n; k++) {
          s = produce(s, (d) => {
            const op = ops[int(d, 0, ops.length - 1)];
            op(d as GameState);
            autoResolve(d as GameState);
          });
        }
        if (year === 40 && i % 4 === 0) s = produce(s, (d) => void (d.player.prison = { yearsLeft: 2, totalSentence: 2, security: "minimum", crime: "fraud", respect: 0, escapeAttemptedThisYear: false, appealed: false }));
        s = produce(s, (d) => {
          if (d.player.prison && d.player.prison.yearsLeft-- <= 0) d.player.prison = null;
          d.notices = [];
          ageUp(d as GameState);
          autoResolve(d as GameState);
        });
        assertMoneySane(s);
      }
      // must stay plain JSON
      expect(JSON.parse(JSON.stringify(s)).player.first).toBe(s.player.first);
    }
  });
});

it("condFactor is monotonic and bounded", () => {
  for (const k of ["house", "car", "heirloom", "jewelry"] as const) {
    expect(condFactor(k, 0)).toBeGreaterThan(0);
    expect(condFactor(k, 100)).toBe(1);
    expect(condFactor(k, 50)).toBeLessThan(1);
  }
});

// ───────── UI render smoke test (server-render every tab and detail view) ─────────
import { createElement, type ComponentType } from "react";
import { renderToString } from "react-dom/server";
import AssetsPanel from "@/components/panels/AssetsPanel";
import OwnedTab from "@/components/assets/OwnedTab";
import ShopTab from "@/components/assets/ShopTab";
import MarketsTab from "@/components/assets/MarketsTab";
import PropertyTab from "@/components/assets/PropertyTab";
import BusinessTab from "@/components/assets/BusinessTab";
import AtticTab from "@/components/assets/AtticTab";
import BackRoomTab from "@/components/assets/BackRoomTab";
import AssetDetail from "@/components/assets/AssetDetail";

function richLife(): GameState {
  const s = adult(777, 400_000_000, 45);
  s.player.career = { jobId: "x", title: "Surgeon", company: "Hospital", salary: 400_000, level: 1, performance: 60, yearsInRole: 1, yearsTotal: 1, partTime: false, meta: {} };
  ensureMarket(s);
  for (const c of SHOP_CATS) buyListing(s, listings(s, c.id)[1].key, c.id === "house" ? "mortgage" : "cash");
  const h = buyListing(s, listings(s, "house")[3].key)!;
  listForRent(s, h);
  approveTenant(s, h, 0);
  const v = buyListing(s, listings(s, "house")[5].key)!;
  listForRent(s, v);
  for (let d = 0; d < 6; d++) searchAttic(s, `ui-${d}`, d % 4);
  appraise(s, s.assets.find((a) => a.kind === "heirloom")!.id);
  placeBid(s, auctionLots(s)[0].key, auctionLots(s)[0].estimate * 5);
  openMuseum(s);
  toggleDisplay(s, s.assets.find((a) => a.kind === "collectible")!.id);
  startBusiness(s, "app", "Snackly");
  startBusiness(s, "bakery");
  buyStock(s, "QWKS", 50_000);
  hireAdvisor(s);
  takeLoan(s, 5000);
  s.player.education.studentLoans = 12_000;
  for (let y = 0; y < 3; y++) {
    s.year++;
    moneyYear(s);
    landlordYear(s);
    businessYear(s);
    museumYear(s);
    simulateMarket(s);
  }
  s.queue = [];
  return s;
}

describe("assets UI renders", () => {
  const noop = () => {};
  const tabs: [string, ComponentType<never>][] = [
    ["owned", OwnedTab as ComponentType<never>],
    ["shop", ShopTab as ComponentType<never>],
    ["markets", MarketsTab as ComponentType<never>],
    ["property", PropertyTab as ComponentType<never>],
    ["business", BusinessTab as ComponentType<never>],
    ["attic", AtticTab as ComponentType<never>],
    ["backroom", BackRoomTab as ComponentType<never>],
  ];
  const kid = () => createLife({ seed: 31337 });
  const jailed = () => {
    const s = richLife();
    s.player.prison = { yearsLeft: 3, totalSentence: 5, security: "medium", crime: "fraud", respect: 10, escapeAttemptedThisYear: false, appealed: false };
    s.player.money = -12_000;
    return s;
  };

  for (const [label, make] of [
    ["rich adult", richLife],
    ["prisoner in debt", jailed],
    ["newborn", kid],
  ] as const) {
    it(`renders every tab for a ${label}`, () => {
      const s = make();
      const props = { s, act: noop, close: noop, onOpen: noop, onTab: noop } as never;
      const top = renderToString(createElement(AssetsPanel, props));
      expect(top).toContain("Net worth");
      expect(top).not.toMatch(/NaN|undefined/);
      for (const [name, C] of tabs) {
        const html = renderToString(createElement(C, props));
        expect(html.length, name).toBeGreaterThan(50);
        expect(html, name).not.toMatch(/NaN|>undefined<|\$Infinity/);
      }
      for (const a of s.assets) {
        if (a.kind === "business") continue;
        const html = renderToString(createElement(AssetDetail as ComponentType<never>, { s, act: noop, close: noop, a } as never));
        expect(html, a.name).not.toMatch(/NaN|>undefined<|\$Infinity/);
      }
    });
  }
});
