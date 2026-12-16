// Burglary minigame: pure logic (no React, no GameState). Tile grid floor plans.
// '#' wall, '.' floor, 'D' front door (entry + exit).
import { int, nextRaw } from "@/engine/rng";

export type BTile = "#" | "." | "D";
export interface BPos {
  r: number;
  c: number;
}
export type BDir = "up" | "down" | "left" | "right";
const DELTA: Record<BDir, BPos> = { up: { r: -1, c: 0 }, down: { r: 1, c: 0 }, left: { r: 0, c: -1 }, right: { r: 0, c: 1 } };
export const BDIRS: BDir[] = ["up", "right", "down", "left"];

export interface Loot {
  pos: BPos;
  name: string;
  emoji: string;
  value: number;
  taken: boolean;
}

export interface Camera {
  pos: BPos;
  dir: BDir;
}

export interface BurglaryLevel {
  tier: 1 | 2 | 3;
  w: number;
  h: number;
  rows: string[];
  door: BPos;
  loot: Loot[];
  cameras: Camera[];
  /** tiles any camera can see (r*w+c) */
  watched: number[];
}

export type BurglaryStatus = "playing" | "escaped" | "caught";

export interface BurglaryState {
  level: BurglaryLevel;
  player: BPos;
  dog: BPos | null;
  owner: { pos: BPos; awake: boolean } | null;
  noise: number;
  /** turns until police arrive once the alarm trips; null = no alarm */
  alarm: number | null;
  loot: number;
  turns: number;
  status: BurglaryStatus;
  /** why I got caught / flavor for the last turn */
  msg: string;
  rng: number;
}

// Original floor plans. Every one is fully connected (checked in tests).
const PLANS: Record<1 | 2 | 3, string[][]> = {
  1: [
    ["#######", "#...#.#", "#...#.#", "#.....#", "###.###", "#.....#", "#.#...#", "#.#...#", "###D###"],
    ["#######", "#.....#", "#.##..#", "#.#...#", "#.#.###", "#.....#", "##.##.#", "#.....#", "#D#####"],
  ],
  2: [
    ["#######", "#..#..#", "#..#..#", "##.#.##", "#.....#", "#.##..#", "#..#..#", "#.....#", "#..#..#", "##D####"],
    ["#######", "#.....#", "#.#.#.#", "#.#...#", "#...#.#", "###.#.#", "#.....#", "#.##..#", "#.....#", "####D##"],
  ],
  3: [
    ["#########", "#...#...#", "#...#...#", "#.......#", "##.###.##", "#.......#", "#.#...#.#", "#.#...#.#", "#...#...#", "#.......#", "####D####"],
    ["#########", "#.......#", "#.##.##.#", "#.#...#.#", "#...#...#", "###...###", "#.......#", "#.#.#.#.#", "#.......#", "#.......#", "#D#######"],
  ],
};

const LOOT_TABLE: Record<1 | 2 | 3, { name: string; emoji: string; lo: number; hi: number }[]> = {
  1: [
    { name: "Jar of loose change", emoji: "🫙", lo: 30, hi: 140 },
    { name: "Dusty game console", emoji: "🎮", lo: 60, hi: 220 },
    { name: "Off-brand speaker", emoji: "🔊", lo: 25, hi: 90 },
    { name: "Grandpa's pocket watch", emoji: "⌚", lo: 80, hi: 400 },
    { name: "Laptop with a cracked screen", emoji: "💻", lo: 100, hi: 350 },
    { name: "Shoebox of cash", emoji: "📦", lo: 150, hi: 900 },
  ],
  2: [
    { name: "Flatscreen TV", emoji: "📺", lo: 300, hi: 900 },
    { name: "Wedding silverware", emoji: "🍴", lo: 400, hi: 1500 },
    { name: "Gaming PC", emoji: "🖥️", lo: 600, hi: 2200 },
    { name: "Mountain bike", emoji: "🚲", lo: 250, hi: 1200 },
    { name: "Jewelry box", emoji: "💍", lo: 700, hi: 3500 },
    { name: "Wall safe stash", emoji: "🔐", lo: 1000, hi: 5000 },
  ],
  3: [
    { name: "Painting of a disappointed horse", emoji: "🖼️", lo: 3000, hi: 18000 },
    { name: "Diamond earrings", emoji: "💎", lo: 4000, hi: 15000 },
    { name: "Gold bar paperweight", emoji: "🥇", lo: 5000, hi: 12000 },
    { name: "Vintage wine collection", emoji: "🍷", lo: 1500, hi: 9000 },
    { name: "Designer handbag", emoji: "👜", lo: 1200, hi: 6000 },
    { name: "Rare stamp album", emoji: "📮", lo: 2000, hi: 20000 },
    { name: "Safe full of bonds", emoji: "💼", lo: 6000, hi: 30000 },
  ],
};

export const TIER_INFO: Record<1 | 2 | 3, { label: string; emoji: string }> = {
  1: { label: "Rundown duplex", emoji: "🏚️" },
  2: { label: "Suburban split-level", emoji: "🏡" },
  3: { label: "Hilltop mansion", emoji: "🏰" },
};

export const tileAt = (lv: { rows: string[] }, p: BPos): BTile => (lv.rows[p.r]?.[p.c] as BTile | undefined) ?? "#";
export const walkable = (lv: { rows: string[] }, p: BPos) => tileAt(lv, p) !== "#";
export const bsame = (a: BPos, b: BPos) => a.r === b.r && a.c === b.c;
const key = (lv: { w: number }, p: BPos) => p.r * lv.w + p.c;
export const bmove = (p: BPos, d: BDir): BPos => ({ r: p.r + DELTA[d].r, c: p.c + DELTA[d].c });

export function bfsGrid(lv: { rows: string[]; w: number; h: number }, from: BPos, blocked: (p: BPos) => boolean = () => false): number[] {
  const dist = new Array(lv.w * lv.h).fill(-1);
  dist[key(lv, from)] = 0;
  const q: BPos[] = [from];
  while (q.length) {
    const cur = q.shift()!;
    for (const d of BDIRS) {
      const nx = bmove(cur, d);
      if (nx.r < 0 || nx.c < 0 || nx.r >= lv.h || nx.c >= lv.w) continue;
      if (!walkable(lv, nx) || blocked(nx)) continue;
      if (dist[key(lv, nx)] !== -1) continue;
      dist[key(lv, nx)] = dist[key(lv, cur)] + 1;
      q.push(nx);
    }
  }
  return dist;
}

/** One step from `from` toward `to` along a shortest path (or stay). */
export function stepToward(lv: BurglaryLevel, from: BPos, to: BPos, blocked: (p: BPos) => boolean = () => false): BPos {
  const dist = bfsGrid(lv, to, blocked);
  const here = dist[key(lv, from)];
  if (here <= 0) return from;
  for (const d of BDIRS) {
    const nx = bmove(from, d);
    if (nx.r < 0 || nx.c < 0 || nx.r >= lv.h || nx.c >= lv.w) continue;
    if (dist[key(lv, nx)] === here - 1) return nx;
  }
  return from;
}

function cameraSight(lv: { rows: string[]; w: number; h: number }, cam: Camera): number[] {
  const out = [key(lv, cam.pos)];
  let p = cam.pos;
  for (let i = 0; i < 3; i++) {
    p = bmove(p, cam.dir);
    if (!walkable(lv, p) || tileAt(lv, p) === "D") break;
    out.push(key(lv, p));
  }
  return out;
}

export function generateBurglary(seed: number, tier: 1 | 2 | 3, opts: { dog?: boolean; ownerHome?: boolean } = {}): BurglaryState {
  const rs = { rng: seed | 0 };
  const plans = PLANS[tier];
  const rows = plans[int(rs, 0, plans.length - 1)];
  const h = rows.length;
  const w = rows[0].length;
  let door: BPos = { r: h - 1, c: 0 };
  for (let c = 0; c < w; c++) if (rows[h - 1][c] === "D") door = { r: h - 1, c };
  const base = { rows, w, h };
  const dist = bfsGrid(base, door);
  const floors: BPos[] = [];
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (rows[r][c] === "." && dist[r * w + c] > 0) floors.push({ r, c });
  const taken = new Set<number>([key(base, door)]);
  // keep the tile right inside the door clear
  taken.add(key(base, { r: door.r - 1, c: door.c }));
  const grab = (minDist: number): BPos | null => {
    const pool = floors.filter((p) => !taken.has(key(base, p)) && dist[key(base, p)] >= minDist);
    if (!pool.length) return null;
    const p = pool[int(rs, 0, pool.length - 1)];
    taken.add(key(base, p));
    return p;
  };
  const lootCount = tier === 1 ? 3 : tier === 2 ? 4 : 5;
  const table = LOOT_TABLE[tier];
  const loot: Loot[] = [];
  for (let i = 0; i < lootCount; i++) {
    const pos = grab(2);
    if (!pos) break;
    const item = table[int(rs, 0, table.length - 1)];
    loot.push({ pos, name: item.name, emoji: item.emoji, value: int(rs, item.lo, item.hi), taken: false });
  }
  const camCount = tier === 1 ? 0 : tier === 2 ? 1 : 3;
  const cameras: Camera[] = [];
  for (let i = 0; i < camCount; i++) {
    const pos = grab(3);
    if (!pos) break;
    const dirs = BDIRS.filter((d) => walkable(base, bmove(pos, d)));
    cameras.push({ pos, dir: dirs.length ? dirs[int(rs, 0, dirs.length - 1)] : "up" });
  }
  const watched = Array.from(new Set(cameras.flatMap((c) => cameraSight(base, c))));
  const dog = opts.dog ? grab(4) : null;
  const ownerPos = opts.ownerHome ? grab(4) : null;
  const level: BurglaryLevel = { tier, w, h, rows, door, loot, cameras, watched };
  return {
    level,
    player: { ...door },
    dog,
    owner: ownerPos ? { pos: ownerPos, awake: false } : null,
    noise: 0,
    alarm: null,
    loot: 0,
    turns: 0,
    status: "playing",
    msg: "I'm in. Grab the goods and get back to the door.",
    rng: (seed ^ 0x5bd1e995) | 0,
  };
}

const manhattan = (a: BPos, b: BPos) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c);

/** Can the player step to `to` right now? */
export function canStep(st: BurglaryState, to: BPos): boolean {
  if (st.status !== "playing") return false;
  if (manhattan(st.player, to) !== 1) return false;
  if (!walkable(st.level, to)) return false;
  if (st.dog && bsame(st.dog, to)) return false;
  if (st.owner && !st.owner.awake && bsame(st.owner.pos, to)) return false;
  return true;
}

/** Advance one turn by moving the player (pure: returns a new state). */
export function burglaryStep(prev: BurglaryState, d: BDir): BurglaryState {
  const to = bmove(prev.player, d);
  if (!canStep(prev, to)) return prev;
  const lv = prev.level;
  const rs = { rng: prev.rng };
  const st: BurglaryState = {
    ...prev,
    level: { ...lv, loot: lv.loot.map((l) => ({ ...l })) },
    player: to,
    dog: prev.dog ? { ...prev.dog } : null,
    owner: prev.owner ? { pos: { ...prev.owner.pos }, awake: prev.owner.awake } : null,
    turns: prev.turns + 1,
    msg: "",
  };
  const notes: string[] = [];
  // walking into an awake owner
  if (st.owner?.awake && bsame(st.owner.pos, to)) {
    return { ...st, status: "caught", msg: "I walked straight into the homeowner. Awkward.", rng: rs.rng };
  }
  // back out the front door
  if (tileAt(lv, to) === "D") {
    return { ...st, status: "escaped", msg: st.loot > 0 ? "Out the door and into the night." : "I left empty-handed. At least I'm free.", rng: rs.rng };
  }
  // creaky floors
  st.noise += int(rs, 0, lv.tier);
  // loot
  const item = st.level.loot.find((l) => !l.taken && bsame(l.pos, to));
  if (item) {
    item.taken = true;
    st.loot += item.value;
    st.noise += 4;
    notes.push(`Grabbed: ${item.name}.`);
  }
  // cameras
  if (lv.watched.includes(key(lv, to))) {
    st.noise += 30;
    notes.push("📹 A camera spotted me!");
  }
  // dog
  if (st.dog) {
    const dist = bfsGrid(lv, st.dog)[key(lv, to)];
    if (dist !== -1 && dist <= 4) {
      const nx = stepToward(lv, st.dog, to, (p) => !!st.owner && bsame(st.owner.pos, p));
      if (!bsame(nx, to)) st.dog = nx;
    } else {
      const opts = BDIRS.map((dd) => bmove(st.dog!, dd)).filter(
        (p) => walkable(lv, p) && tileAt(lv, p) !== "D" && !bsame(p, to) && !(st.owner && bsame(st.owner.pos, p)),
      );
      if (opts.length) st.dog = opts[Math.floor(nextRaw(rs) * opts.length)];
    }
    if (manhattan(st.dog, to) <= 1) {
      st.noise += 18;
      notes.push("🐕 The dog is barking at me!");
    }
  }
  // owner
  if (st.owner) {
    if (!st.owner.awake) {
      if (manhattan(st.owner.pos, to) <= 1) st.noise += 8;
      if (st.noise >= 50) {
        st.owner.awake = true;
        notes.push("💡 The lights flicked on. Someone's awake.");
      }
    } else {
      st.owner.pos = stepToward(lv, st.owner.pos, to);
      if (bsame(st.owner.pos, to)) {
        return { ...st, status: "caught", msg: "The homeowner grabbed me by the hoodie.", rng: rs.rng };
      }
    }
  }
  // alarm
  if (st.alarm === null && st.noise >= 100) {
    st.alarm = 6;
    notes.push("🚨 Somebody called the cops!");
  } else if (st.alarm !== null) {
    st.alarm -= 1;
    if (st.alarm <= 0) return { ...st, alarm: 0, status: "caught", msg: "Red and blue lights everywhere. The cops got me.", rng: rs.rng };
  }
  st.noise = Math.min(100, st.noise);
  st.msg = notes.join(" ") || (st.owner?.awake ? "Footsteps behind me..." : "So far so good.");
  st.rng = rs.rng;
  return st;
}

/** Direction to an adjacent tile, or null. */
export function bdirTo(a: BPos, b: BPos): BDir | null {
  for (const d of BDIRS) if (bsame(bmove(a, d), b)) return d;
  return null;
}
