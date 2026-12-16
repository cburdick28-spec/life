// Prison escape maze: pure logic (no React, no GameState). Walls sit BETWEEN cells.
// The guard takes two greedy steps for every one of mine, so it can be lured into dead ends.
import { int, nextRaw } from "@/engine/rng";

export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;
export type Dir = typeof N | typeof E | typeof S | typeof W;
export const DIRS: Dir[] = [N, E, S, W];
const DR: Record<Dir, number> = { [N]: -1, [E]: 0, [S]: 1, [W]: 0 };
const DC: Record<Dir, number> = { [N]: 0, [E]: 1, [S]: 0, [W]: -1 };
const OPP: Record<Dir, Dir> = { [N]: S, [E]: W, [S]: N, [W]: E };

export interface Pos {
  r: number;
  c: number;
}

export interface Maze {
  w: number;
  h: number;
  /** wall bitmask per cell (index r*w+c): N=1 E=2 S=4 W=8. Outer border is always walled. */
  walls: number[];
  exit: Pos;
  /** which border side the exit door is on (drawn open) */
  exitSide: Dir;
  start: Pos;
  guard: Pos;
}

export type EscapeStatus = "playing" | "won" | "caught";

export interface EscapeState {
  maze: Maze;
  player: Pos;
  guard: Pos;
  moves: number;
  status: EscapeStatus;
  /** guard didn't move at all on its last turn */
  guardStuck: boolean;
  /** guard speed pattern: 1 = one step per move, 1.5 = alternates 1/2, 2 = two steps per move */
  speed: GuardSpeed;
  /** turns the guard stays frozen (distraction) */
  stun: number;
  /** distractions left (thrown rock, fake alarm...) */
  distractions: number;
}

export type GuardSpeed = 1 | 1.5 | 2;

/** How many steps the guard takes after my move number `move` (1-based). */
export function guardStepsFor(speed: GuardSpeed, move: number): number {
  if (speed === 1) return 1;
  if (speed === 2) return 2;
  return move % 2 === 0 ? 2 : 1;
}

export const same = (a: Pos, b: Pos) => a.r === b.r && a.c === b.c;
const idx = (m: { w: number }, p: Pos) => p.r * m.w + p.c;
const inside = (m: { w: number; h: number }, p: Pos) => p.r >= 0 && p.c >= 0 && p.r < m.h && p.c < m.w;

export function hasWall(m: Maze, p: Pos, d: Dir): boolean {
  return (m.walls[idx(m, p)] & d) !== 0;
}

export function stepPos(p: Pos, d: Dir): Pos {
  return { r: p.r + DR[d], c: p.c + DC[d] };
}

/** Can someone at p move one cell in direction d? */
export function canMove(m: Maze, p: Pos, d: Dir): boolean {
  if (hasWall(m, p, d)) return false;
  return inside(m, stepPos(p, d));
}

function removeWall(m: { w: number; h: number; walls: number[] }, p: Pos, d: Dir) {
  const q = stepPos(p, d);
  if (!inside(m, q)) return;
  m.walls[idx(m, p)] &= ~d;
  m.walls[idx(m, q)] &= ~OPP[d];
}

/**
 * One guard step (pure). The guard closes the bigger gap first (ties: horizontal),
 * and only tries the other axis if a wall blocks it. No pathfinding, which is
 * exactly what makes it trappable behind walls.
 */
export function guardStep(m: Maze, g: Pos, p: Pos): Pos {
  if (same(g, p)) return g;
  const dr = p.r - g.r;
  const dc = p.c - g.c;
  const hDir: Dir | null = dc > 0 ? E : dc < 0 ? W : null;
  const vDir: Dir | null = dr > 0 ? S : dr < 0 ? N : null;
  const order: (Dir | null)[] = Math.abs(dr) > Math.abs(dc) ? [vDir, hDir] : [hDir, vDir];
  for (const d of order) {
    if (d !== null && canMove(m, g, d)) return stepPos(g, d);
  }
  return g;
}

/** The guard's full turn: two steps, stopping the moment it reaches the player. */
export function guardTurn(m: Maze, g: Pos, p: Pos, steps = 2): { guard: Pos; caught: boolean; moved: number } {
  let cur = g;
  let moved = 0;
  for (let i = 0; i < steps; i++) {
    const nxt = guardStep(m, cur, p);
    if (!same(nxt, cur)) moved++;
    cur = nxt;
    if (same(cur, p)) return { guard: cur, caught: true, moved };
  }
  return { guard: cur, caught: false, moved };
}

/** Player move: a direction, or null to wait a turn. Returns a NEW state. */
export function escapeMove(st: EscapeState, d: Dir | null): EscapeState {
  if (st.status !== "playing") return st;
  const m = st.maze;
  let player = st.player;
  if (d !== null) {
    if (!canMove(m, player, d)) return st; // bumping a wall costs nothing
    player = stepPos(player, d);
  }
  if (same(player, st.guard)) return { ...st, player, moves: st.moves + 1, status: "caught", guardStuck: false };
  if (same(player, m.exit)) return { ...st, player, moves: st.moves + 1, status: "won", guardStuck: false };
  const moves = st.moves + 1;
  if (st.stun > 0) return { ...st, player, moves, stun: st.stun - 1, guardStuck: true };
  const t = guardTurn(m, st.guard, player, guardStepsFor(st.speed, moves));
  return {
    ...st,
    player,
    guard: t.guard,
    moves,
    status: t.caught ? "caught" : "playing",
    guardStuck: t.moved === 0,
  };
}

/** Throw a distraction: the guard freezes for the next 3 of my moves. Doesn't cost a move. */
export function distract(st: EscapeState): EscapeState {
  if (st.status !== "playing" || st.distractions <= 0 || st.stun > 0) return st;
  return { ...st, distractions: st.distractions - 1, stun: 3 };
}

/** Where the guard would end up if I stood still this turn (shown as footprints). */
export function guardPreview(st: EscapeState): Pos {
  if (st.stun > 0) return st.guard;
  return guardTurn(st.maze, st.guard, st.player, guardStepsFor(st.speed, st.moves + 1)).guard;
}

export function startEscape(m: Maze, speed: GuardSpeed = 2, distractions = 0): EscapeState {
  return { maze: m, player: { ...m.start }, guard: { ...m.guard }, moves: 0, status: "playing", guardStuck: false, speed, stun: 0, distractions };
}

export const GUARD_SPEED: Record<"minimum" | "medium" | "maximum", GuardSpeed> = { minimum: 1, medium: 1.5, maximum: 1.5 };
/** only max security insists on layouts where the obvious route gets you caught */
export const HARD_LAYOUT: Record<"minimum" | "medium" | "maximum", boolean> = { minimum: false, medium: false, maximum: true };

/** Direction from a to an orthogonally adjacent b, or null. */
export function dirTo(a: Pos, b: Pos): Dir | null {
  for (const d of DIRS) {
    const q = stepPos(a, d);
    if (same(q, b)) return d;
  }
  return null;
}

/**
 * BFS over the joint (player, guard) state space. Returns the shortest winning move list
 * (null entries = wait), or null if the maze can't be beaten.
 */
export function solveEscape(m: Maze, maxDepth = 200): (Dir | null)[] | null {
  const cells = m.w * m.h;
  const key = (p: Pos, g: Pos) => idx(m, p) * cells + idx(m, g);
  const startP = m.start;
  const startG = m.guard;
  if (same(startP, startG)) return null;
  if (same(startP, m.exit)) return [];
  const prev = new Map<number, { from: number; move: Dir | null }>();
  const startKey = key(startP, startG);
  prev.set(startKey, { from: -1, move: null });
  let frontier: { p: Pos; g: Pos; k: number }[] = [{ p: startP, g: startG, k: startKey }];
  const moves: (Dir | null)[] = [N, E, S, W, null];
  for (let depth = 0; depth < maxDepth && frontier.length; depth++) {
    const next: typeof frontier = [];
    for (const node of frontier) {
      for (const mv of moves) {
        let p = node.p;
        if (mv !== null) {
          if (!canMove(m, p, mv)) continue;
          p = stepPos(p, mv);
        }
        if (same(p, node.g)) continue;
        if (same(p, m.exit)) {
          const path: (Dir | null)[] = [mv];
          let k = node.k;
          while (k !== startKey) {
            const pr = prev.get(k)!;
            path.push(pr.move);
            k = pr.from;
          }
          return path.reverse();
        }
        const t = guardTurn(m, node.g, p);
        if (t.caught) continue;
        const k2 = key(p, t.guard);
        if (prev.has(k2)) continue;
        prev.set(k2, { from: node.k, move: mv });
        next.push({ p, g: t.guard, k: k2 });
      }
    }
    frontier = next;
  }
  return null;
}

/** Plain BFS distance ignoring the guard (used for placement and the "too easy" check). */
export function bfsDistances(m: Maze, from: Pos): number[] {
  const dist = new Array(m.w * m.h).fill(-1);
  dist[idx(m, from)] = 0;
  const q: Pos[] = [from];
  while (q.length) {
    const cur = q.shift()!;
    for (const d of DIRS) {
      if (!canMove(m, cur, d)) continue;
      const nx = stepPos(cur, d);
      if (dist[idx(m, nx)] !== -1) continue;
      dist[idx(m, nx)] = dist[idx(m, cur)] + 1;
      q.push(nx);
    }
  }
  return dist;
}

/** Walk the guard-blind shortest path; true if that naive route wins (maze is "too easy"). */
export function naiveRouteWins(m: Maze): boolean {
  const dist = bfsDistances(m, m.exit);
  let st = startEscape(m);
  let guard = 0;
  while (st.status === "playing" && guard++ < m.w * m.h * 2) {
    const here = dist[idx(m, st.player)];
    const d = DIRS.find((dd) => canMove(m, st.player, dd) && dist[idx(m, stepPos(st.player, dd))] === here - 1);
    if (d === undefined) return false;
    st = escapeMove(st, d);
  }
  return st.status === "won";
}

function carve(w: number, h: number, rs: { rng: number }): number[] {
  const m = { w, h, walls: new Array(w * h).fill(N | E | S | W) };
  const seen = new Array(w * h).fill(false);
  const stack: Pos[] = [{ r: int(rs, 0, h - 1), c: int(rs, 0, w - 1) }];
  seen[idx(m, stack[0])] = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const opts = DIRS.filter((d) => {
      const q = stepPos(cur, d);
      return inside(m, q) && !seen[idx(m, q)];
    });
    if (!opts.length) {
      stack.pop();
      continue;
    }
    const d = opts[Math.floor(nextRaw(rs) * opts.length)];
    removeWall(m, cur, d);
    const q = stepPos(cur, d);
    seen[idx(m, q)] = true;
    stack.push(q);
  }
  // knock out extra walls to create loops (kiting room)
  const extra = Math.round(w * h * 0.22);
  for (let i = 0; i < extra; i++) {
    const p = { r: int(rs, 0, h - 1), c: int(rs, 0, w - 1) };
    const d = DIRS[int(rs, 0, 3)];
    removeWall(m, p, d);
  }
  return m.walls;
}

function borderCells(w: number, h: number): { p: Pos; side: Dir }[] {
  const out: { p: Pos; side: Dir }[] = [];
  for (let c = 0; c < w; c++) {
    out.push({ p: { r: 0, c }, side: N });
    out.push({ p: { r: h - 1, c }, side: S });
  }
  for (let r = 1; r < h - 1; r++) {
    out.push({ p: { r, c: 0 }, side: W });
    out.push({ p: { r, c: w - 1 }, side: E });
  }
  return out;
}

export const MAZE_SIZE: Record<"minimum" | "medium" | "maximum", number> = { minimum: 5, medium: 6, maximum: 7 };

/**
 * Generate a solvable escape maze from a seed. Prefers layouts where the guard-blind
 * shortest route gets you caught (so you actually have to outsmart the guard).
 * Always returns a maze that solveEscape() can beat.
 */
export function generateMaze(seed: number, size: number, preferHard = true): Maze {
  const rs = { rng: seed | 0 };
  const w = Math.max(3, Math.min(10, size));
  const h = w;
  let fallback: Maze | null = null;
  for (let attempt = 0; attempt < 120; attempt++) {
    const walls = carve(w, h, rs);
    const borders = borderCells(w, h);
    const ex = borders[int(rs, 0, borders.length - 1)];
    const base: Maze = { w, h, walls, exit: ex.p, exitSide: ex.side, start: ex.p, guard: ex.p };
    const dExit = bfsDistances(base, ex.p);
    // start: one of the farthest cells from the exit
    const maxD = Math.max(...dExit);
    const far: Pos[] = [];
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (dExit[r * w + c] >= maxD - 1) far.push({ r, c });
    const start = far[int(rs, 0, far.length - 1)];
    const dStart = bfsDistances(base, start);
    // guard: somewhere between me and the door, not too close to me
    const cands: Pos[] = [];
    for (let r = 0; r < h; r++)
      for (let c = 0; c < w; c++) {
        const i = r * w + c;
        if (dStart[i] >= 4 && dExit[i] >= 1 && dExit[i] < maxD) cands.push({ r, c });
      }
    if (!cands.length) continue;
    const guard = cands[int(rs, 0, cands.length - 1)];
    const m: Maze = { ...base, start, guard };
    const sol = solveEscape(m);
    if (!sol || sol.length < 3) continue;
    if (!preferHard || !naiveRouteWins(m)) return m;
    if (!fallback) fallback = m;
  }
  if (fallback) return fallback;
  // Last resort (never observed in tests): an open grid with the guard boxed in.
  const walls = new Array(w * h).fill(0);
  for (let c = 0; c < w; c++) {
    walls[c] |= N;
    walls[(h - 1) * w + c] |= S;
  }
  for (let r = 0; r < h; r++) {
    walls[r * w] |= W;
    walls[r * w + w - 1] |= E;
  }
  const g: Pos = { r: 0, c: 0 };
  const m: Maze = { w, h, walls, exit: { r: h - 1, c: w - 1 }, exitSide: S, start: { r: h - 1, c: w - 2 }, guard: g };
  // wall the guard into its corner
  m.walls[0] |= E | S;
  m.walls[1] |= W;
  m.walls[w] |= N;
  return m;
}
