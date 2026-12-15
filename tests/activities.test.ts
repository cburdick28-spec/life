// Activities: blackjack logic, slots/roulette payouts, lottery, emigration, doctor, surgery, licenses, movement.
import { describe, expect, it } from "vitest";
import { createLife, resolveChoice } from "@/engine/game";
import { actionState, runAction } from "@/engine/actions";
import { counter } from "@/engine/core";
import type { GameState } from "@/engine/types";
import {
  type Card,
  bjDeal,
  bjDouble,
  bjHit,
  bjStand,
  checkNaturals,
  dealerPlay,
  dealerShouldHit,
  getHand,
  handValue,
  isBlackjack,
  settle,
} from "@/engine/systems/blackjack";
import { pocketColor, roulettePayout, rouletteWins, slotMultiplier, slotRTP, spinRoulette, spinSlots } from "@/engine/systems/casino";
import { DRAW_TIERS, SCRATCH_TIERS, awardJackpot, expectedReturn, karmaLuck, rollTier } from "@/engine/systems/lottery";
import { ROAD_QUESTIONS, gradeDrivingTest } from "@/engine/systems/drivingTest";
import { PROCEDURES, botchChance, costOf, diminish, doctorCost, emigrateBlocked, emigrateFee, setLook, surgeryOutcome } from "@/engine/systems/activities";
import { COMMUNES, foundMovement, movementOf, movementYear, rollFoundingOptions } from "@/engine/systems/cult";
import { COUNTRIES } from "@/engine/world";

const C = (r: number, s = 0): Card => ({ r, s });

/** A fresh adult life with a clean slate: no queue, known money. */
function adult(seed = 7, opts: { age?: number; money?: number; country?: string } = {}): GameState {
  const s = createLife({ seed });
  const p = s.player;
  p.age = opts.age ?? 30;
  p.money = opts.money ?? 100_000;
  if (opts.country) p.country = opts.country;
  p.prison = null;
  p.criminalRecord = [];
  p.diseases = [];
  p.royalty = null;
  s.queue = [];
  s.notices = [];
  return s;
}

describe("blackjack hand logic", () => {
  it("counts aces as 11 or 1", () => {
    expect(handValue([C(1), C(13)])).toEqual({ total: 21, soft: true });
    expect(handValue([C(1), C(1)])).toEqual({ total: 12, soft: true });
    expect(handValue([C(1), C(1), C(9)])).toEqual({ total: 21, soft: true });
    expect(handValue([C(1), C(6), C(10)])).toEqual({ total: 17, soft: false });
    expect(handValue([C(10), C(12), C(5)])).toEqual({ total: 25, soft: false });
    expect(handValue([C(1), C(1), C(1), C(1)])).toEqual({ total: 14, soft: true });
  });

  it("face cards are worth 10 and naturals are detected", () => {
    expect(handValue([C(11), C(12), C(13)]).total).toBe(30);
    expect(isBlackjack([C(1), C(11)])).toBe(true);
    expect(isBlackjack([C(7), C(7), C(7)])).toBe(false);
  });

  it("dealer hits soft 17 and stands on hard 17", () => {
    expect(dealerShouldHit([C(1), C(6)])).toBe(true);
    expect(dealerShouldHit([C(1), C(6)], false)).toBe(false);
    expect(dealerShouldHit([C(10), C(7)])).toBe(false);
    expect(dealerShouldHit([C(10), C(6)])).toBe(true);
    expect(dealerShouldHit([C(1), C(7)])).toBe(false); // soft 18 stands
  });

  it("dealer draws from the scripted shoe until standing", () => {
    const shoe = [C(1), C(5), C(10)];
    const out = dealerPlay([C(10), C(2)], () => shoe.shift()!);
    // 12 + A = 13, + 5 = 18 -> stand
    expect(out.map((c) => c.r)).toEqual([10, 2, 1, 5]);
    expect(handValue(out).total).toBe(18);
  });

  it("settles payouts correctly", () => {
    expect(settle([C(10), C(9)], [C(10), C(8)], 100)).toEqual({ outcome: "win", payout: 200 });
    expect(settle([C(10), C(8)], [C(10), C(9)], 100)).toEqual({ outcome: "lose", payout: 0 });
    expect(settle([C(10), C(8)], [C(9), C(9)], 100)).toEqual({ outcome: "push", payout: 100 });
    expect(settle([C(10), C(8), C(5)], [C(10), C(9)], 100)).toEqual({ outcome: "bust", payout: 0 });
    expect(settle([C(10), C(2)], [C(10), C(6), C(9)], 100)).toEqual({ outcome: "win", payout: 200 });
    expect(checkNaturals([C(1), C(13)], [C(10), C(9)], 100)).toEqual({ outcome: "blackjack", payout: 250 });
    expect(checkNaturals([C(1), C(13)], [C(1), C(10)], 100)).toEqual({ outcome: "push", payout: 100 });
    expect(checkNaturals([C(9), C(9)], [C(1), C(10)], 100)).toEqual({ outcome: "dealerBlackjack", payout: 0 });
    expect(checkNaturals([C(9), C(9)], [C(9), C(10)], 100)).toBeNull();
  });

  it("deal/hit/stand/double move money correctly in the engine", () => {
    for (let seed = 1; seed < 60; seed++) {
      const s = adult(seed, { money: 1_000 });
      expect(bjDeal(s, 100)).toBe(true);
      expect(counter(s, "gambles")).toBe(1);
      let h = getHand(s)!;
      if (!h.done) {
        expect(s.player.money).toBe(900);
        if (seed % 3 === 0) bjDouble(s);
        else if (seed % 3 === 1) bjHit(s);
        if (!getHand(s)!.done) bjStand(s);
      }
      h = getHand(s)!;
      expect(h.done).toBe(true);
      expect(s.player.money).toBe(1_000 - h.bet + h.payout);
      expect([0, h.bet, h.bet * 2, Math.round(h.bet * 2.5)]).toContain(h.payout);
      // can't act on a finished hand
      expect(bjHit(s)).toBe(false);
    }
  });

  it("refuses bets I can't cover and blocks minors", () => {
    const s = adult(3, { money: 50 });
    expect(bjDeal(s, 100)).toBe(false);
    expect(s.player.money).toBe(50);
    const kid = adult(3, { age: 16 });
    expect(bjDeal(kid, 10)).toBe(false);
  });
});

describe("slots and roulette", () => {
  it("pays the table", () => {
    expect(slotMultiplier(["seven", "seven", "seven"])).toBe(200);
    expect(slotMultiplier(["gem", "gem", "gem"])).toBe(80);
    expect(slotMultiplier(["cherry", "cherry", "cherry"])).toBe(5);
    expect(slotMultiplier(["cherry", "lemon", "cherry"])).toBe(2);
    expect(slotMultiplier(["cherry", "lemon", "bell"])).toBe(0);
    expect(slotMultiplier(["bell", "bell", "star"])).toBe(0);
  });

  it("has a house edge", () => {
    const rtp = slotRTP();
    expect(rtp).toBeGreaterThan(0.85);
    expect(rtp).toBeLessThan(0.95);
  });

  it("spins take the bet and store the result", () => {
    const s = adult(11, { money: 500 });
    const before = s.player.money;
    const r = spinSlots(s, 25)!;
    expect(r.reels).toHaveLength(3);
    expect(s.player.money).toBe(before - 25 + r.payout);
    expect(String(s.player.flags.slotsLast).split(",")).toEqual(r.reels);
    expect(spinSlots(adult(1, { money: 3 }), 5)).toBeNull();
  });

  it("roulette wins and payouts", () => {
    expect(pocketColor(0)).toBe("green");
    expect(pocketColor(1)).toBe("red");
    expect(pocketColor(2)).toBe("black");
    expect(rouletteWins("red", 0)).toBe(false);
    expect(rouletteWins("even", 0)).toBe(false);
    expect(rouletteWins("high", 36)).toBe(true);
    expect(rouletteWins("low", 19)).toBe(false);
    expect(roulettePayout("red", 100, 3)).toBe(200);
    expect(roulettePayout("black", 100, 3)).toBe(0);
    expect(roulettePayout("number", 10, 17, 17)).toBe(360);
    expect(roulettePayout("number", 10, 0, 0)).toBe(360);
    const s = adult(5, { money: 1_000 });
    const r = spinRoulette(s, 100, "odd")!;
    expect(s.player.money).toBe(900 + r.payout);
    expect(r.n).toBeGreaterThanOrEqual(0);
    expect(r.n).toBeLessThanOrEqual(36);
  });
});

describe("lottery", () => {
  it("karma tilts luck", () => {
    expect(karmaLuck(0)).toBeCloseTo(0.7);
    expect(karmaLuck(50)).toBeCloseTo(1);
    expect(karmaLuck(100)).toBeCloseTo(1.5);
    expect(karmaLuck(NaN)).toBeCloseTo(1);
  });

  it("odds tables lose money on average", () => {
    expect(expectedReturn(SCRATCH_TIERS, 5)).toBeLessThan(1);
    expect(expectedReturn(SCRATCH_TIERS, 5, 1.5)).toBeLessThan(1);
    expect(expectedReturn(DRAW_TIERS, 2)).toBeLessThan(1);
    expect(rollTier(0, SCRATCH_TIERS, 1)?.prize).toBe(250_000);
    expect(rollTier(0.999, SCRATCH_TIERS, 1)).toBeNull();
  });

  it("the jackpot queues a popup and the choice pays out", () => {
    const s = adult(9, { money: 0 });
    awardJackpot(s, 10_000_000);
    expect(s.queue[0]?.eventId).toBe("act-lottery-jackpot");
    expect(counter(s, "lotteryWins")).toBe(1);
    resolveChoice(s, 0);
    expect(s.player.money).toBe(6_000_000);
    expect(s.player.flags.pendingJackpot).toBeUndefined();

    const t = adult(9, { money: 0 });
    awardJackpot(t, 10_000_000);
    resolveChoice(t, 1);
    expect(t.player.money).toBe(500_000);
    expect(t.player.flags.annuityYears).toBe(19);
  });

  it("buying 10 tickets costs 10x", () => {
    const s = adult(4, { money: 100 });
    runAction(s, "lot-draw", undefined, { n: 10 });
    expect(counter(s, "lotteryTickets")).toBe(10);
  });
});

describe("travel", () => {
  it("emigrating changes country and city and charges the fee", () => {
    const s = adult(21, { money: 100_000, country: "us" });
    const fee = emigrateFee("es");
    runAction(s, "trav-emigrate", undefined, { country: "es", city: "Valencia" });
    expect(s.player.country).toBe("es");
    expect(s.player.city).toBe("Valencia");
    expect(s.player.money).toBe(100_000 - fee);
    expect(counter(s, "emigrations")).toBe(1);
    expect(s.player.flags.homeCountry).toBe("us");
  });

  it("blocks bad moves", () => {
    const s = adult(22, { money: 100_000, country: "es" });
    expect(emigrateBlocked(s, "es")).toBeTruthy();
    s.player.criminalRecord.push({ crime: "Shoplifting", age: 20, sentence: 0 });
    expect(emigrateBlocked(s, "us")).toMatch(/criminal record/);
    expect(emigrateBlocked(s, "br")).toBe(false);
    s.player.money = 10;
    expect(emigrateBlocked(s, "br")).toMatch(/Need/);
    // every listed country has at least one city
    for (const c of COUNTRIES) expect(c.cities.length).toBeGreaterThan(0);
  });

  it("vacations cost money and count", () => {
    const s = adult(23, { money: 10_000 });
    runAction(s, "trav-vacation", undefined, { dest: "paris" });
    expect(s.player.money).toBeLessThanOrEqual(6_000);
    expect(counter(s, "vacations")).toBe(1);
  });
});

describe("doctor", () => {
  it("prices: kids free, free-healthcare countries covered", () => {
    const us = adult(31, { country: "us" });
    expect(doctorCost(us, 300)).toBe(300);
    const uk = adult(31, { country: "uk" });
    expect(doctorCost(uk, 300)).toBe(0);
    expect(doctorCost(uk, 3_000, 0.1)).toBe(300);
    const kid = adult(31, { age: 10, country: "us" });
    expect(doctorCost(kid, 3_000, 0.1)).toBe(0);
  });

  it("treatments need a disease and cure it sometimes", () => {
    const s = adult(32, { country: "us", money: 1_000_000 });
    expect(actionState(s, "doc-family").ok).toBe(false);
    let cured = 0;
    for (let i = 0; i < 40; i++) {
      s.player.diseases = [{ id: "flu", name: "Flu", severity: 40, years: 0 }];
      s.yearCounters = {};
      const before = s.player.money;
      runAction(s, "doc-specialist", undefined, { disease: "flu" });
      expect(s.player.money).toBe(before - costOf(s, "doc-specialist"));
      if (!s.player.diseases.length) cured++;
    }
    expect(cured).toBeGreaterThan(30);
  });

  it("the therapist treats mental conditions", () => {
    const s = adult(33, { country: "de" });
    s.player.diseases = [{ id: "anxiety", name: "Anxiety", severity: 40, years: 0 }];
    let tries = 0;
    while (s.player.diseases.length && tries++ < 20) {
      s.yearCounters = {};
      runAction(s, "doc-therapist");
    }
    expect(s.player.diseases.length).toBe(0);
  });
});

describe("looks and surgery", () => {
  it("botch risk climbs with each surgery", () => {
    const s = adult(41);
    const nose = PROCEDURES.find((p) => p.id === "nose")!;
    const first = botchChance(s, nose);
    s.player.flags.surgeries = 5;
    expect(botchChance(s, nose)).toBeCloseTo(first + 0.1);
    s.player.flags.surgeries = 50;
    expect(botchChance(s, nose)).toBeCloseTo(first + 0.2);
  });

  it("surgery outcomes follow the odds (fatal only on risky procedures)", () => {
    const s = adult(42);
    const reboot = PROCEDURES.find((p) => p.id === "reboot")!;
    const lips = PROCEDURES.find((p) => p.id === "lips")!;
    const tally = { fatal: 0, botched: 0, success: 0 };
    for (let i = 0; i < 20_000; i++) tally[surgeryOutcome(s, reboot)]++;
    expect(tally.fatal / 20_000).toBeGreaterThan(0.008);
    expect(tally.fatal / 20_000).toBeLessThan(0.025);
    expect(tally.botched / 20_000).toBeGreaterThan(0.15);
    for (let i = 0; i < 5_000; i++) expect(surgeryOutcome(s, lips)).not.toBe("fatal");
  });

  it("a surgery charges, counts, and changes looks", () => {
    for (let seed = 1; seed < 20; seed++) {
      const s = adult(seed, { money: 20_000 });
      s.player.stats.looks = 50;
      runAction(s, "surgery-nose");
      expect(counter(s, "surgeries")).toBe(1);
      if (s.player.alive) {
        expect(s.player.money).toBe(13_000);
        expect(s.player.stats.looks).not.toBe(50);
      }
    }
  });

  it("appearance editing is free and validated", () => {
    const s = adult(43);
    expect(setLook(s, "Mullet", "pink")).toBe(true);
    expect(s.player.flags.hairStyle).toBe("Mullet");
    expect(setLook(s, "Not a style", "pink")).toBe(false);
    expect(setLook(s, "Bob", "plaid")).toBe(false);
  });

  it("diminishing returns shrink repeat gains", () => {
    expect(diminish(1)).toBe(1);
    expect(diminish(2)).toBeLessThan(1);
    expect(diminish(9)).toBe(0.2);
  });
});

describe("licenses", () => {
  it("grades the driving quiz", () => {
    const ids = ROAD_QUESTIONS.slice(0, 5).map((q) => q.id);
    const right = ROAD_QUESTIONS.slice(0, 5).map((q) => q.answer);
    expect(gradeDrivingTest(ids, right)).toEqual({ correct: 5, total: 5, passed: true });
    const oneWrong = [...right];
    oneWrong[0] = (oneWrong[0] + 1) % 4;
    expect(gradeDrivingTest(ids, oneWrong).passed).toBe(true);
    const twoWrong = [...oneWrong];
    twoWrong[1] = (twoWrong[1] + 1) % 4;
    expect(gradeDrivingTest(ids, twoWrong).passed).toBe(false);
    for (const q of ROAD_QUESTIONS) {
      expect(q.options).toHaveLength(4);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(4);
    }
  });

  it("start + submit with right answers grants the license; first try is free", () => {
    const s = adult(51, { age: 16, money: 0 });
    expect(actionState(s, "lic-driver-start").ok).toBe(true);
    runAction(s, "lic-driver-start");
    const ids = String(s.player.flags.drivingTest).split(",");
    expect(ids).toHaveLength(5);
    const answers = ids.map((id) => ROAD_QUESTIONS.find((q) => q.id === id)!.answer).join(",");
    runAction(s, "lic-driver-submit", undefined, { answers });
    expect(s.player.driversLicense).toBe(true);
    expect(s.player.flags.drivingTest).toBeUndefined();
  });

  it("retakes cost money", () => {
    const s = adult(52, { age: 17, money: 20 });
    runAction(s, "lic-driver-start");
    runAction(s, "lic-driver-submit", undefined, { answers: "9,9,9,9,9" });
    expect(s.player.driversLicense).toBe(false);
    expect(actionState(s, "lic-driver-start").reason).toMatch(/Need/);
  });
});

describe("guards", () => {
  it("prison blocks activities", () => {
    const s = adult(61);
    s.player.prison = { yearsLeft: 3, totalSentence: 3, security: "medium", crime: "Theft", respect: 0, escapeAttemptedThisYear: false, appealed: false };
    for (const id of ["mb-gym", "night-club", "trav-vacation", "lot-draw", "bj-deal", "surgery-nose", "movement-found", "doc-checkup"]) {
      expect(actionState(s, id).ok, id).toBe(false);
    }
  });

  it("broke players are blocked from paid activities, free ones still work", () => {
    const s = adult(62, { money: 0, country: "us" });
    expect(actionState(s, "mb-spa").reason).toMatch(/Need/);
    expect(actionState(s, "mb-walk").ok).toBe(true);
    expect(actionState(s, "mb-meditate").ok).toBe(true);
    s.player.money = -500;
    expect(actionState(s, "night-bar").ok).toBe(false);
  });

  it("meditation raises karma and lowers stress", () => {
    const s = adult(63);
    s.player.hidden.karma = 40;
    s.player.stress = 60;
    runAction(s, "mb-meditate");
    expect(s.player.hidden.karma).toBeGreaterThan(40);
    expect(s.player.stress).toBeLessThan(60);
  });

  it("martial arts eventually reaches black belt", () => {
    const s = adult(64, { age: 10 });
    for (let y = 0; y < 30 && !s.player.flags.blackBelt; y++) {
      s.yearCounters = {};
      runAction(s, "mb-martial");
      runAction(s, "mb-martial");
    }
    expect(s.player.flags.blackBelt).toBe(true);
    expect(s.player.flags.belt).toBe(7);
  });
});

describe("start a movement", () => {
  it("founds a movement and runs the yearly loop", () => {
    const s = adult(71, { money: 50_000 });
    rollFoundingOptions(s);
    expect(String(s.player.flags.mvNameOpts).split("|")).toHaveLength(3);
    expect(foundMovement(s, "The Sleepy Order of the Waffle", "mondays", "mondays")).toBe(false);
    expect(foundMovement(s, "The Sleepy Order of the Waffle", "mondays", "tithe")).toBe(true);
    expect(s.player.money).toBe(49_000);
    expect(foundMovement(s, "Another", "naps", "plants")).toBe(false);
    const m = movementOf(s.player)!;
    expect(m.doctrines.map((d) => d.id)).toEqual(["mondays", "tithe"]);
    s.player.flags.mvFollowers = 50;
    s.player.flags.mvDevotion = 80;
    const before = s.player.money;
    movementYear(s);
    expect(s.player.money).toBeGreaterThan(before);
    expect(movementOf(s.player)!.years).toBe(1);
    expect(movementOf(s.player)!.followers).toBeLessThanOrEqual(COMMUNES[0].cap);
  });

  it("a huge scandal triggers an investigation that can send me to prison", () => {
    let investigated = 0;
    for (let seed = 1; seed < 40; seed++) {
      const s = adult(seed, { money: 50_000 });
      foundMovement(s, "The Crunchy Guild of the Lamp", "moon", "tithe");
      s.player.flags.mvFollowers = 40;
      s.player.flags.mvScandal = 100;
      movementYear(s);
      if (s.queue[0]?.eventId === "mv-investigation") {
        investigated++;
        resolveChoice(s, 1); // shred the paperwork
      }
    }
    expect(investigated).toBeGreaterThan(5);
  });

  it("followers drift away while I'm in prison and the movement can dissolve", () => {
    const s = adult(72, { money: 50_000 });
    foundMovement(s, "The Velvet Union of the Sock", "naps", "plants");
    s.player.flags.mvFollowers = 10;
    s.player.prison = { yearsLeft: 9, totalSentence: 9, security: "medium", crime: "Fraud", respect: 0, escapeAttemptedThisYear: false, appealed: false };
    for (let i = 0; i < 40 && movementOf(s.player); i++) movementYear(s);
    expect(movementOf(s.player)).toBeNull();
  });

  it("recruit/ritual/disband actions work through runAction", () => {
    const s = adult(73, { money: 50_000 });
    runAction(s, "movement-found");
    expect(movementOf(s.player)).not.toBeNull();
    const f0 = movementOf(s.player)!.followers;
    runAction(s, "movement-recruit");
    expect(movementOf(s.player)!.followers).toBeGreaterThanOrEqual(f0);
    runAction(s, "movement-ritual");
    runAction(s, "movement-disband");
    expect(movementOf(s.player)).toBeNull();
    expect(s.player.flags.formerLeader).toBe(true);
  });
});

describe("text hygiene", () => {
  it("every activity leaves clean journal text", () => {
    const ids = [
      "mb-gym", "mb-walk", "mb-movies", "mb-marathon", "mb-meditate", "mb-martial", "mb-library", "mb-yoga", "mb-diet", "mb-spa", "mb-extreme",
      "doc-checkup", "doc-therapist", "doc-blood", "looks-salon", "looks-makeover", "looks-glowup", "looks-restyle",
      "night-club", "night-bar", "night-party", "night-karaoke", "night-crawl", "casino-slots", "casino-roulette", "casino-horses",
      "lot-scratch", "lot-draw", "lot-pool", "trav-vacation", "lic-moto", "lic-boat", "lic-pilot",
    ];
    for (let seed = 1; seed < 25; seed++) {
      const s = adult(seed, { money: 5_000_000 });
      s.player.stats.smarts = 80;
      for (const id of ids) if (s.player.alive) runAction(s, id);
      for (const y of s.log)
        for (const e of y.entries) {
          expect(e.text).not.toMatch(/\{\w+\}|undefined|NaN|NEWFRIEND/);
        }
      for (const n of s.notices) expect(n.text).not.toMatch(/\{\w+\}|undefined|NaN|NEWFRIEND/);
    }
  });
});

describe("activities fuzz", () => {
  it("random activities across many lives stay sane", async () => {
    const { ACTIONS } = await import("@/engine/registry");
    const { ageUp } = await import("@/engine/game");
    const { autoResolve } = await import("@/engine/events");
    const { int } = await import("@/engine/rng");
    const mine = ACTIONS.filter((a) => /^(mb|doc|looks|surgery|night|casino|bj|lot|trav|lic|movement)-/.test(a.id));
    expect(mine.length).toBeGreaterThan(50);
    const bad = /\{\w+\}|undefined|NaN|NEWFRIEND/;
    for (let life = 0; life < 40; life++) {
      const s = createLife({ seed: 5000 + life });
      s.player.money = int(s, 0, 3) === 0 ? 0 : int(s, 50, 2_000_000);
      let guard = 0;
      while (s.player.alive && guard++ < 120) {
        for (let k = 0; k < 6 && s.player.alive; k++) {
          const a = mine[int(s, 0, mine.length - 1)];
          const vars: Record<string, string | number> = {};
          if (int(s, 0, 1)) vars.bet = [5, 10, 100, 2_500, 999_999_999][int(s, 0, 4)];
          if (int(s, 0, 1)) vars.n = int(s, 0, 1) ? 10 : 1;
          if (int(s, 0, 1)) vars.dest = ["paris", "orbit", "nowhere"][int(s, 0, 2)];
          if (int(s, 0, 1)) vars.country = ["es", "us", "xx", s.player.country][int(s, 0, 3)];
          if (int(s, 0, 1)) vars.disease = "flu";
          const logBefore = s.log.map((y) => y.entries.length);
          const noticesBefore = s.notices.length;
          if (actionState(s, a.id).ok) runAction(s, a.id, undefined, vars);
          // check only what this action wrote
          s.log.forEach((y, i) => y.entries.slice(logBefore[i] ?? 0).forEach((e) => expect(e.text, a.id).not.toMatch(bad)));
          s.notices.slice(noticesBefore).forEach((n) => expect(n.text, a.id).not.toMatch(bad));
          expect(Number.isFinite(s.player.money), a.id).toBe(true);
          for (const v of Object.values(s.player.stats)) expect(Number.isFinite(v) && v >= 0 && v <= 100, a.id).toBe(true);
          for (const v of Object.values(s.player.hidden)) expect(Number.isFinite(v), a.id).toBe(true);
          expect(Number.isFinite(s.player.stress), a.id).toBe(true);
        }
        autoResolve(s);
        s.notices = [];
        ageUp(s);
        autoResolve(s);
      }
      expect(JSON.parse(JSON.stringify(s)).player.first).toBe(s.player.first);
    }
  });

  it("no action ever spends money I don't have", () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = adult(seed, { money: 7 });
      for (const id of ["mb-spa", "night-club", "trav-vacation", "lot-pool", "surgery-reboot", "lic-pilot", "casino-horses", "bj-deal", "casino-roulette"]) {
        runAction(s, id, undefined, { bet: 5_000 });
      }
      expect(s.player.money).toBeGreaterThanOrEqual(0);
    }
  });
});
