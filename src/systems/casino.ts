// Slots + roulette: pure payout logic and engine ops. Results are stored in player.flags
// so the UI can animate toward an outcome the engine already decided (no Math.random in render).
import { addMoney, count, fmtMoney, log } from "@/engine/core";
import { int, pickWeighted } from "@/engine/rng";
import type { GameState } from "@/engine/types";

// ---------------- slots ----------------

export interface SlotSymbol {
  id: string;
  emoji: string;
  weight: number;
}

/** Each reel draws independently with these weights (sum 100). */
export const SLOT_SYMBOLS: SlotSymbol[] = [
  { id: "cherry", emoji: "🍒", weight: 32 },
  { id: "lemon", emoji: "🍋", weight: 25 },
  { id: "bell", emoji: "🔔", weight: 18 },
  { id: "star", emoji: "⭐", weight: 12 },
  { id: "gem", emoji: "💎", weight: 8 },
  { id: "seven", emoji: "7️⃣", weight: 5 },
];

/** Payout table: multiplier = total returned per $1 bet. */
export const SLOT_PAYTABLE: { label: string; mult: number }[] = [
  { label: "7️⃣ 7️⃣ 7️⃣", mult: 200 },
  { label: "💎 💎 💎", mult: 80 },
  { label: "⭐ ⭐ ⭐", mult: 30 },
  { label: "🔔 🔔 🔔", mult: 15 },
  { label: "🍋 🍋 🍋", mult: 8 },
  { label: "🍒 🍒 🍒", mult: 5 },
  { label: "Any two 🍒", mult: 2 },
];

const THREE: Record<string, number> = { seven: 200, gem: 80, star: 30, bell: 15, lemon: 8, cherry: 5 };

export const SLOT_BETS = [5, 25, 100, 500, 2_500];
export const SLOT_SPINS_PER_YEAR = 30;

export const slotEmoji = (id: string) => SLOT_SYMBOLS.find((x) => x.id === id)?.emoji ?? "❔";

export function slotMultiplier(reels: string[]): number {
  if (reels.length !== 3) return 0;
  const [a, b, c] = reels;
  if (a === b && b === c) return THREE[a] ?? 0;
  const cherries = reels.filter((r) => r === "cherry").length;
  if (cherries === 2) return 2;
  return 0;
}

/** Exact expected return per $1 (the "RTP"). About 0.91 with the table above. */
export function slotRTP(): number {
  const total = SLOT_SYMBOLS.reduce((a, x) => a + x.weight, 0);
  let ev = 0;
  for (const a of SLOT_SYMBOLS)
    for (const b of SLOT_SYMBOLS)
      for (const c of SLOT_SYMBOLS) {
        const p = (a.weight / total) * (b.weight / total) * (c.weight / total);
        ev += p * slotMultiplier([a.id, b.id, c.id]);
      }
  return ev;
}

export function spinReels(s: GameState): string[] {
  return [0, 1, 2].map(() => pickWeighted(s, SLOT_SYMBOLS, (x) => x.weight)?.id ?? "cherry");
}

export function slotsBlocked(s: GameState, bet: number): string | false {
  const p = s.player;
  if (p.prison) return "Not from a cell";
  if (p.age < 18) return "Age 18+";
  if (!Number.isFinite(bet) || bet <= 0) return "Pick a bet";
  if (p.money < bet) return `Need ${fmtMoney(bet)}`;
  return false;
}

/** Spin once. Takes the bet, pays out, stores the result in flags for the UI. */
export function spinSlots(s: GameState, rawBet: number): { reels: string[]; mult: number; payout: number } | null {
  const bet = Math.floor(rawBet);
  if (slotsBlocked(s, bet)) return null;
  const p = s.player;
  addMoney(s, -bet);
  count(s, "gambles");
  const reels = spinReels(s);
  const mult = slotMultiplier(reels);
  const payout = bet * mult;
  if (payout > 0) addMoney(s, payout);
  p.flags.slotsLast = reels.join(",");
  p.flags.slotsWin = payout;
  p.flags.slotsBet = bet;
  p.flags.slotsSpin = (Number(p.flags.slotsSpin) || 0) + 1;
  const face = reels.map(slotEmoji).join(" ");
  const net = payout - bet;
  if (mult >= 30) log(s, `🎰 ${face} JACKPOT ROW! The machine screamed and paid me ${fmtMoney(payout)}.`, "major", { money: net });
  else if (net > 0) log(s, `🎰 ${face} The slot machine coughed up ${fmtMoney(payout)}.`, "good", { money: net });
  else if (net === 0) log(s, `🎰 ${face} Broke even on the slots.`, "neutral");
  else log(s, `🎰 ${face} The slot machine ate ${fmtMoney(bet)}.`, "bad", { money: net });
  return { reels, mult, payout };
}

// ---------------- roulette (European, single zero) ----------------

export const ROULETTE_RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
/** Pocket order around a single-zero wheel, clockwise from 0. */
export const WHEEL_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];

export type RouletteKind = "red" | "black" | "odd" | "even" | "low" | "high" | "number";
export const ROULETTE_KINDS: { id: RouletteKind; label: string; pays: string }[] = [
  { id: "red", label: "Red", pays: "1:1" },
  { id: "black", label: "Black", pays: "1:1" },
  { id: "odd", label: "Odd", pays: "1:1" },
  { id: "even", label: "Even", pays: "1:1" },
  { id: "low", label: "1-18", pays: "1:1" },
  { id: "high", label: "19-36", pays: "1:1" },
  { id: "number", label: "Single number", pays: "35:1" },
];
export const ROULETTE_BETS = [10, 50, 100, 500, 1_000, 5_000];
export const ROULETTE_SPINS_PER_YEAR = 20;

export function pocketColor(n: number): "green" | "red" | "black" {
  if (n === 0) return "green";
  return ROULETTE_RED.has(n) ? "red" : "black";
}

export function rouletteWins(kind: RouletteKind, n: number, pickNum?: number): boolean {
  if (kind === "number") return pickNum === n;
  if (n === 0) return false; // zero loses every outside bet
  switch (kind) {
    case "red":
      return ROULETTE_RED.has(n);
    case "black":
      return !ROULETTE_RED.has(n);
    case "odd":
      return n % 2 === 1;
    case "even":
      return n % 2 === 0;
    case "low":
      return n >= 1 && n <= 18;
    case "high":
      return n >= 19 && n <= 36;
  }
  return false;
}

/** Total returned (bet included) for a winning or losing spin. */
export function roulettePayout(kind: RouletteKind, bet: number, n: number, pickNum?: number): number {
  if (!rouletteWins(kind, n, pickNum)) return 0;
  return kind === "number" ? bet * 36 : bet * 2;
}

export function rouletteBlocked(s: GameState, bet: number, kind: RouletteKind, pickNum?: number): string | false {
  const p = s.player;
  if (p.prison) return "Not from a cell";
  if (p.age < 18) return "Age 18+";
  if (!ROULETTE_KINDS.some((k) => k.id === kind)) return "Pick a bet type";
  if (kind === "number" && !(Number.isInteger(pickNum) && pickNum! >= 0 && pickNum! <= 36)) return "Pick a number 0-36";
  if (!Number.isFinite(bet) || bet <= 0) return "Pick a bet";
  if (p.money < bet) return `Need ${fmtMoney(bet)}`;
  return false;
}

export function spinRoulette(s: GameState, rawBet: number, kind: RouletteKind, pickNum?: number): { n: number; payout: number } | null {
  const bet = Math.floor(rawBet);
  if (rouletteBlocked(s, bet, kind, pickNum)) return null;
  const p = s.player;
  addMoney(s, -bet);
  count(s, "gambles");
  const n = int(s, 0, 36);
  const payout = roulettePayout(kind, bet, n, pickNum);
  if (payout > 0) addMoney(s, payout);
  p.flags.rouletteLast = n;
  p.flags.rouletteWin = payout;
  p.flags.rouletteSpin = (Number(p.flags.rouletteSpin) || 0) + 1;
  const what = kind === "number" ? `number ${pickNum}` : (ROULETTE_KINDS.find((k) => k.id === kind)?.label ?? kind).toLowerCase();
  const landed = `${n} ${pocketColor(n)}`;
  if (payout > 0) log(s, `🎡 The ball landed on ${landed}. My bet on ${what} paid ${fmtMoney(payout)}.`, kind === "number" ? "major" : "good", { money: payout - bet });
  else log(s, `🎡 The ball landed on ${landed}. My ${fmtMoney(bet)} on ${what} went to the house.`, "bad", { money: -bet });
  return { n, payout };
}
