// Blackjack: pure hand logic + the engine ops the minigame calls through act().
//
// House rules (documented, shown in the UI):
// - Infinite shoe: every card is drawn independently with the seeded RNG (no card counting, sorry).
// - Dealer HITS soft 17 (H17). An ace counted as 11 that makes 17 is "soft", so the dealer takes another card.
// - Blackjack (ace + ten-value card as the first two cards) pays 3:2.
// - Dealer peeks: if the dealer has a natural, the hand ends at once (push if I have one too).
// - Double down on any first two cards (one more card, bet doubled). No splitting, no insurance.
// - Money: the bet leaves my wallet on the deal (and again on a double). The payout is the TOTAL returned:
//   win = 2x bet, blackjack = 2.5x bet, push = bet back, loss = 0.
import { addMoney, bump, count, fmtMoney, log, used } from "@/engine/core";
import { int } from "@/engine/rng";
import type { GameState } from "@/engine/types";

export interface Card {
  /** 1 = ace, 2-10, 11 = jack, 12 = queen, 13 = king */
  r: number;
  /** suit 0-3: ♠ ♥ ♦ ♣ */
  s: number;
}

export type BJOutcome = "blackjack" | "win" | "push" | "lose" | "bust" | "dealerBlackjack";

export interface BJHand {
  bet: number;
  player: Card[];
  dealer: Card[];
  done: boolean;
  doubled: boolean;
  outcome?: BJOutcome;
  /** total returned to me when the hand settled (0 if lost) */
  payout: number;
  /** increments every new deal so the UI can animate fresh hands */
  n: number;
}

export const BJ_MIN_BET = 10;
export const BJ_HANDS_PER_YEAR = 15;
export const BJ_CHIPS = [10, 50, 100, 500, 1_000, 5_000, 25_000];
export const DEALER_HITS_SOFT_17 = true;

export const SUITS = ["♠", "♥", "♦", "♣"];
export const RANKS = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

export function cardLabel(c: Card): string {
  return `${RANKS[c.r] ?? "?"}${SUITS[c.s] ?? ""}`;
}

/** Best total for a hand. Aces count 11 unless that would bust. `soft` = an ace is still counted as 11. */
export function handValue(cards: Card[]): { total: number; soft: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.r === 1) {
      aces += 1;
      total += 11;
    } else total += Math.min(10, c.r);
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return { total, soft: aces > 0 };
}

export const isBlackjack = (cards: Card[]) => cards.length === 2 && handValue(cards).total === 21;
export const isBust = (cards: Card[]) => handValue(cards).total > 21;

export function dealerShouldHit(cards: Card[], hitSoft17 = DEALER_HITS_SOFT_17): boolean {
  const { total, soft } = handValue(cards);
  if (total < 17) return true;
  return hitSoft17 && total === 17 && soft;
}

/** Dealer draws until standing. Returns the new hand (does not mutate the input). */
export function dealerPlay(dealer: Card[], draw: () => Card, hitSoft17 = DEALER_HITS_SOFT_17): Card[] {
  const out = dealer.slice();
  let guard = 0;
  while (dealerShouldHit(out, hitSoft17) && guard++ < 20) out.push(draw());
  return out;
}

/** Compare final hands (no naturals; those are handled on the deal). */
export function settle(player: Card[], dealer: Card[], bet: number): { outcome: BJOutcome; payout: number } {
  const pv = handValue(player).total;
  const dv = handValue(dealer).total;
  if (pv > 21) return { outcome: "bust", payout: 0 };
  if (dv > 21 || pv > dv) return { outcome: "win", payout: bet * 2 };
  if (pv === dv) return { outcome: "push", payout: bet };
  return { outcome: "lose", payout: 0 };
}

/** Resolve naturals right after the deal. Returns null when play continues. */
export function checkNaturals(player: Card[], dealer: Card[], bet: number): { outcome: BJOutcome; payout: number } | null {
  const pb = isBlackjack(player);
  const db = isBlackjack(dealer);
  if (pb && db) return { outcome: "push", payout: bet };
  if (pb) return { outcome: "blackjack", payout: Math.round(bet * 2.5) };
  if (db) return { outcome: "dealerBlackjack", payout: 0 };
  return null;
}

// ---------- engine ops (mutate state; call inside act/step) ----------

export function drawCard(s: GameState): Card {
  return { r: int(s, 1, 13), s: int(s, 0, 3) };
}

export function getHand(s: GameState): BJHand | null {
  const raw = s.player.flags.bj;
  if (typeof raw !== "string" || !raw) return null;
  try {
    const h = JSON.parse(raw) as BJHand;
    if (!h || !Array.isArray(h.player) || !Array.isArray(h.dealer) || !Number.isFinite(h.bet)) return null;
    return h;
  } catch {
    return null;
  }
}

function saveHand(s: GameState, h: BJHand) {
  s.player.flags.bj = JSON.stringify(h);
}

export const handActive = (s: GameState) => {
  const h = getHand(s);
  return !!h && !h.done;
};

export const bjHandsLeft = (s: GameState) => Math.max(0, BJ_HANDS_PER_YEAR - used(s, "bjHands"));

/** Why a new deal at this bet isn't possible (or false if it is). */
export function bjDealBlocked(s: GameState, bet: number): string | false {
  const p = s.player;
  if (p.prison) return "Not from a cell";
  if (p.age < 18) return "Age 18+";
  if (p.flags.casinoBanned) return "Banned from the blackjack tables";
  if (handActive(s)) return "Finish the current hand";
  if (bjHandsLeft(s) <= 0) return "The pit boss says come back next year";
  if (!Number.isFinite(bet) || bet < BJ_MIN_BET) return `Minimum bet ${fmtMoney(BJ_MIN_BET)}`;
  if (p.money < bet) return `Need ${fmtMoney(bet)}`;
  return false;
}

function finish(s: GameState, h: BJHand, res: { outcome: BJOutcome; payout: number }) {
  h.done = true;
  h.outcome = res.outcome;
  h.payout = res.payout;
  if (res.payout > 0) addMoney(s, res.payout);
  const net = res.payout - h.bet;
  s.player.flags.bjNet = (Number(s.player.flags.bjNet) || 0) + net;
  if (net > 0) count(s, "bjWins");
  const pv = handValue(h.player).total;
  const dv = handValue(h.dealer).total;
  const lines: Record<BJOutcome, string> = {
    blackjack: `Blackjack! The dealer slid me ${fmtMoney(res.payout)} with a tiny sigh.`,
    win: `I beat the dealer at blackjack (${pv} vs ${dv > 21 ? "a bust" : dv}) and won ${fmtMoney(net)}.`,
    push: `Blackjack push at ${pv}. Nobody wins, nobody cries.`,
    lose: `The dealer's ${dv} beat my ${pv}. That was ${fmtMoney(h.bet)} I'll never see again.`,
    bust: `I hit one too many times, busted with ${pv}, and lost ${fmtMoney(h.bet)}.`,
    dealerBlackjack: `The dealer flipped a blackjack before I could even think. Lost ${fmtMoney(h.bet)}.`,
  };
  log(s, `🃏 ${lines[res.outcome]}`, net > 0 ? "good" : net < 0 ? "bad" : "neutral", { money: net || undefined });
  saveHand(s, h);
}

export function bjDeal(s: GameState, rawBet: number): boolean {
  const bet = Math.floor(rawBet);
  if (bjDealBlocked(s, bet)) return false;
  const prev = getHand(s);
  addMoney(s, -bet);
  count(s, "gambles");
  bump(s, "bjHands");
  const h: BJHand = {
    bet,
    player: [drawCard(s), drawCard(s)],
    dealer: [drawCard(s), drawCard(s)],
    done: false,
    doubled: false,
    payout: 0,
    n: (prev?.n ?? 0) + 1,
  };
  const nat = checkNaturals(h.player, h.dealer, bet);
  if (nat) finish(s, h, nat);
  else saveHand(s, h);
  return true;
}

function dealerTurn(s: GameState, h: BJHand) {
  h.dealer = dealerPlay(h.dealer, () => drawCard(s));
  finish(s, h, settle(h.player, h.dealer, h.bet));
}

export function bjHit(s: GameState): boolean {
  const h = getHand(s);
  if (!h || h.done) return false;
  h.player.push(drawCard(s));
  const v = handValue(h.player).total;
  if (v > 21) finish(s, h, { outcome: "bust", payout: 0 });
  else if (v === 21) dealerTurn(s, h);
  else saveHand(s, h);
  return true;
}

export function bjStand(s: GameState): boolean {
  const h = getHand(s);
  if (!h || h.done) return false;
  dealerTurn(s, h);
  return true;
}

export function canDouble(s: GameState): boolean {
  const h = getHand(s);
  return !!h && !h.done && h.player.length === 2 && s.player.money >= h.bet;
}

export function bjDouble(s: GameState): boolean {
  const h = getHand(s);
  if (!h || h.done || h.player.length !== 2 || s.player.money < h.bet) return false;
  addMoney(s, -h.bet);
  h.bet *= 2;
  h.doubled = true;
  h.player.push(drawCard(s));
  if (handValue(h.player).total > 21) finish(s, h, { outcome: "bust", payout: 0 });
  else dealerTurn(s, h);
  return true;
}
