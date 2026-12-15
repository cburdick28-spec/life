// Seeded RNG (mulberry32). The state lives in GameState.rng so saves replay deterministically.
import type { GameState, Range } from "./types";

export function nextRaw(s: { rng: number }): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** float in [0,1) */
export const rand = (s: GameState | { rng: number }) => nextRaw(s);

/** integer in [min, max] inclusive */
export function int(s: { rng: number }, min: number, max: number): number {
  if (max < min) [min, max] = [max, min];
  return Math.floor(nextRaw(s) * (max - min + 1)) + min;
}

export function chance(s: { rng: number }, p: number): boolean {
  return nextRaw(s) < p;
}

export function pick<T>(s: { rng: number }, arr: readonly T[]): T {
  return arr[Math.floor(nextRaw(s) * arr.length)];
}

export function pickWeighted<T>(
  s: { rng: number },
  items: readonly T[],
  weight: (t: T) => number,
): T | undefined {
  let total = 0;
  const ws = items.map((it) => {
    const w = Math.max(0, weight(it) || 0);
    total += w;
    return w;
  });
  if (total <= 0) return undefined;
  let r = nextRaw(s) * total;
  for (let i = 0; i < items.length; i++) {
    r -= ws[i];
    if (r < 0) return items[i];
  }
  return items[items.length - 1];
}

export function roll(s: { rng: number }, r: Range): number {
  if (typeof r === "number") return r;
  return int(s, r[0], r[1]);
}

/** gaussian-ish via sum of uniforms, mean 0 sd ~1 */
export function gauss(s: { rng: number }): number {
  return nextRaw(s) + nextRaw(s) + nextRaw(s) + nextRaw(s) + nextRaw(s) + nextRaw(s) - 3;
}

export function shuffle<T>(s: { rng: number }, arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(nextRaw(s) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}
