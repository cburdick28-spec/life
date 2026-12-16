// Lottery: scratch-offs, the weekly draw, and office/neighborhood pools.
// Hidden karma gently tilts the odds (0.7x at karma 0, 1x at 50, 1.5x at 100). The jackpot stays a long shot.
import { addMoney, count, fmtMoney, log } from "@/engine/core";
import { queueEvent } from "@/engine/events";
import { int, rand } from "@/engine/rng";
import type { GameState } from "@/engine/types";

export function karmaLuck(karma: number): number {
  const k = Math.max(0, Math.min(100, Number.isFinite(karma) ? karma : 50));
  return k >= 50 ? 1 + (k - 50) / 100 : 0.7 + (0.3 * k) / 50;
}

export interface PrizeTier {
  prize: number;
  /** base chance per ticket */
  odds: number;
  label: string;
}

export const SCRATCH_PRICE = 5;
export const SCRATCH_TIERS: PrizeTier[] = [
  { prize: 250_000, odds: 1 / 2_000_000, label: "Top prize" },
  { prize: 25_000, odds: 1 / 150_000, label: "Gold row" },
  { prize: 1_000, odds: 1 / 4_000, label: "Lucky row" },
  { prize: 100, odds: 1 / 150, label: "Triple match" },
  { prize: 20, odds: 1 / 25, label: "Double match" },
  { prize: 5, odds: 1 / 5, label: "Free ticket" },
];

export const DRAW_PRICE = 2;
export const JACKPOT_ODDS = 1 / 8_000_000;
export const DRAW_TIERS: PrizeTier[] = [
  { prize: 1_000_000, odds: 1 / 3_000_000, label: "Five numbers" },
  { prize: 5_000, odds: 1 / 80_000, label: "Four numbers" },
  { prize: 100, odds: 1 / 1_500, label: "Three numbers" },
  { prize: 10, odds: 1 / 60, label: "Two numbers" },
  { prize: 2, odds: 1 / 10, label: "One number" },
];
export const POOL_BUYIN = 50;
export const POOL_TICKETS = 100;
/** prizes at or above this count toward the lifetime `lotteryWins` counter (the "Jackpot!" achievement) */
export const BIG_WIN = 1_000;

/** Walk tiers rarest-first against one uniform roll. Total probability stays well under 1. */
export function rollTier(u: number, tiers: PrizeTier[], luck: number): PrizeTier | null {
  let acc = 0;
  for (const t of tiers) {
    acc += t.odds * luck;
    if (u < acc) return t;
  }
  return null;
}

/** Expected return per $1 spent (for the odds pill and tests). */
export function expectedReturn(tiers: PrizeTier[], price: number, luck = 1): number {
  return tiers.reduce((a, t) => a + t.odds * luck * t.prize, 0) / price;
}

/** The current advertised jackpot (render-safe: no randomness, deterministic default). */
export function jackpotOf(s: GameState): number {
  const j = Number(s.player.flags.jackpot);
  return Number.isFinite(j) && j > 0 ? j : 12_000_000;
}

/** Yearly: jackpot rolls over and grows, or resets after someone (anyone) wins. */
export function rollJackpot(s: GameState) {
  const cur = jackpotOf(s);
  if (cur > 400_000_000 || rand(s) < 0.25) s.player.flags.jackpot = int(s, 8, 40) * 1_000_000;
  else s.player.flags.jackpot = Math.round((cur * (1.15 + rand(s) * 0.5)) / 100_000) * 100_000;
}

export function lotteryBlocked(s: GameState, cost: number): string | false {
  const p = s.player;
  if (p.prison) return "Not from a cell";
  if (p.age < 18) return "Age 18+";
  if (p.money < cost) return `Need ${fmtMoney(cost)}`;
  return false;
}

const normN = (n: number) => (n === 10 ? 10 : 1);

export interface TicketReport {
  tickets: number;
  spent: number;
  won: number;
  best: number;
  jackpot: boolean;
}

export function buyScratchers(s: GameState, rawN: number): TicketReport | null {
  const n = normN(rawN);
  const cost = SCRATCH_PRICE * n;
  if (lotteryBlocked(s, cost)) return null;
  addMoney(s, -cost);
  count(s, "gambles");
  count(s, "lotteryTickets", n);
  const luck = karmaLuck(s.player.hidden.karma);
  let won = 0;
  let best = 0;
  for (let i = 0; i < n; i++) {
    const t = rollTier(rand(s), SCRATCH_TIERS, luck);
    if (t) {
      won += t.prize;
      best = Math.max(best, t.prize);
    }
  }
  if (won > 0) addMoney(s, won);
  if (best >= BIG_WIN) count(s, "lotteryWins");
  const label = n === 1 ? "a scratch-off" : `${n} scratch-offs`;
  if (best >= 25_000) log(s, `🎟️ I scratched ${label} and revealed a ${fmtMoney(best)} winner. My coin is now framed.`, "major", { money: won - cost });
  else if (won > cost) log(s, `🎟️ I scratched ${label} and won ${fmtMoney(won)}.`, "good", { money: won - cost });
  else if (won > 0) log(s, `🎟️ I scratched ${label}. Won back ${fmtMoney(won)} of my ${fmtMoney(cost)}.`, "neutral", { money: won - cost });
  else log(s, `🎟️ I scratched ${label}. Nothing but silver dust under my nails.`, "bad", { money: -cost });
  s.player.flags.lastTicket = `scratch:${n}:${won}`;
  return { tickets: n, spent: cost, won, best, jackpot: false };
}

/** Award the jackpot: queues the big popup where I pick lump sum vs. annual payments. */
export function awardJackpot(s: GameState, amount: number, share = 1) {
  const p = s.player;
  const prize = Math.round(amount * share);
  p.flags.pendingJackpot = prize;
  p.flags.jackpotWon = true;
  count(s, "lotteryWins");
  log(s, `🎉 My numbers came up. ALL of them. ${fmtMoney(prize)} jackpot!`, "major");
  queueEvent(s, "act-lottery-jackpot", undefined, {
    prize: fmtMoney(prize),
    lump: fmtMoney(Math.round(prize * 0.6)),
    yearly: fmtMoney(Math.round(prize / 20)),
  });
}

export function buyDrawTickets(s: GameState, rawN: number): TicketReport | null {
  const n = normN(rawN);
  const cost = DRAW_PRICE * n;
  if (lotteryBlocked(s, cost)) return null;
  addMoney(s, -cost);
  count(s, "gambles");
  count(s, "lotteryTickets", n);
  const luck = karmaLuck(s.player.hidden.karma);
  let won = 0;
  let best = 0;
  let jackpot = false;
  for (let i = 0; i < n; i++) {
    if (!jackpot && rand(s) < JACKPOT_ODDS * luck) {
      jackpot = true;
      continue;
    }
    const t = rollTier(rand(s), DRAW_TIERS, luck);
    if (t) {
      won += t.prize;
      best = Math.max(best, t.prize);
    }
  }
  if (won > 0) addMoney(s, won);
  if (best >= BIG_WIN) count(s, "lotteryWins");
  const label = n === 1 ? "a ticket" : `${n} tickets`;
  if (best >= 1_000_000) log(s, `🎱 I matched five numbers on the weekly draw and won ${fmtMoney(best)}!`, "major", { money: won - cost });
  else if (won > cost) log(s, `🎱 I bought ${label} for the weekly draw and won ${fmtMoney(won)}.`, "good", { money: won - cost });
  else if (!jackpot) log(s, `🎱 I bought ${label} for the weekly draw. ${won > 0 ? `Won ${fmtMoney(won)}. Still down.` : "Not one number. Not one."}`, won > 0 ? "neutral" : "bad", { money: won - cost });
  if (jackpot) awardJackpot(s, jackpotOf(s));
  s.player.flags.lastTicket = `draw:${n}:${won}`;
  return { tickets: n, spent: cost, won, best, jackpot };
}

/** Pool: everyone chips in, we share POOL_TICKETS tickets and split anything big. */
export function joinPool(s: GameState): { members: number; share: number; jackpot: boolean } | null {
  if (lotteryBlocked(s, POOL_BUYIN)) return null;
  addMoney(s, -POOL_BUYIN);
  count(s, "gambles");
  const luck = karmaLuck(s.player.hidden.karma);
  const members = int(s, 6, 16);
  const who = s.player.career ? "the office" : "the neighborhood";
  if (rand(s) < JACKPOT_ODDS * POOL_TICKETS * luck) {
    log(s, `🤝 The lottery pool at ${who} hit the jackpot. ${members} of us screamed in a parking lot.`, "major");
    awardJackpot(s, jackpotOf(s), 1 / members);
    return { members, share: Math.round(jackpotOf(s) / members), jackpot: true };
  }
  const big = rand(s) < DRAW_TIERS[0].odds * POOL_TICKETS * luck;
  const mid = !big && rand(s) < DRAW_TIERS[1].odds * POOL_TICKETS * luck;
  const small = int(s, 0, 4) * 10 + int(s, 2, 9) * 2;
  const total = big ? DRAW_TIERS[0].prize : mid ? DRAW_TIERS[1].prize : small;
  const share = Math.round(total / members);
  if (share > 0) addMoney(s, share);
  if (big) {
    log(s, `🤝 Our lottery pool at ${who} matched five numbers! My cut: ${fmtMoney(share)}.`, "major", { money: share - POOL_BUYIN });
  } else if (mid) {
    log(s, `🤝 The pool at ${who} won ${fmtMoney(total)}. Split ${members} ways, I got ${fmtMoney(share)}.`, "good", { money: share - POOL_BUYIN });
  } else {
    log(s, `🤝 The lottery pool at ${who} won ${fmtMoney(total)} total. My share was ${fmtMoney(share)}. Worth it for the group chat drama.`, "neutral", { money: share - POOL_BUYIN });
  }
  return { members, share, jackpot: false };
}

/** Yearly annuity payments after taking the jackpot as installments. */
export function payAnnuity(s: GameState) {
  const p = s.player;
  const left = Number(p.flags.annuityYears) || 0;
  const amt = Number(p.flags.annuityAmount) || 0;
  if (left <= 0 || amt <= 0) return;
  addMoney(s, amt);
  p.flags.annuityYears = left - 1;
  log(s, `💸 My yearly lottery payment of ${fmtMoney(amt)} arrived. ${left - 1 > 0 ? `${left - 1} to go.` : "That was the last one."}`, "good", { money: amt });
  if (left - 1 <= 0) {
    delete p.flags.annuityYears;
    delete p.flags.annuityAmount;
  }
}
