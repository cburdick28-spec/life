// Browser persistence: current save + Rewind snapshots (one per birthday).
import type { GameState } from "@/engine/types";

const SAVE_KEY = "lifespan:save:v1";
const SNAP_KEY = "lifespan:snaps:v1";
const HALL_KEY = "lifespan:hall:v1";
const MAX_SNAPS = 120;

export interface Snapshot {
  age: number;
  year: number;
  logLen: number;
  /** the very start of an heir's life (kept for Try Again; never trimmed) */
  start?: boolean;
  /** state without the journal (journal is append-only, so we just truncate it on restore) */
  state: Omit<GameState, "log">;
}

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function loadGame(): GameState | null {
  const raw = safeGet(SAVE_KEY);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as GameState;
    if (!s || !s.player || s.version !== 1) return null;
    // forward-compat defaults
    s.notices ??= [];
    s.queue ??= [];
    s.scheduled ??= [];
    s.settings ??= { autoResolve: false, darkMode: true, sound: false, matureEvents: true };
    return s;
  } catch {
    return null;
  }
}

export function saveGame(s: GameState) {
  if (!safeSet(SAVE_KEY, JSON.stringify(s))) {
    // storage full: trim old journal years and retry
    const trimmed = { ...s, log: s.log.slice(-60) };
    safeSet(SAVE_KEY, JSON.stringify(trimmed));
  }
}

export function clearGame() {
  try {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(SNAP_KEY);
  } catch {
    /* ignore */
  }
}

export function loadSnaps(): Snapshot[] {
  const raw = safeGet(SNAP_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as Snapshot[];
  } catch {
    return [];
  }
}

export function saveSnaps(snaps: Snapshot[]) {
  const start = snaps.filter((x) => x.start);
  let rest = snaps.filter((x) => !x.start).slice(-MAX_SNAPS);
  while (!safeSet(SNAP_KEY, JSON.stringify([...start, ...rest]))) {
    if (!rest.length) break;
    rest = rest.slice(Math.ceil(rest.length / 4));
  }
}

export function makeSnapshot(s: GameState): Snapshot {
  const { log, ...rest } = s;
  return { age: s.player.age, year: s.year, logLen: log.length, state: structuredClone(rest) };
}

export function restoreSnapshot(current: GameState, snap: Snapshot): GameState {
  const st = structuredClone(snap.state) as GameState;
  st.log = structuredClone(current.log.slice(0, snap.logLen));
  st.notices = [];
  return st;
}

// ---- Hall of lives (finished lives across all families, for the Legacy screen) ----
export interface HallEntry {
  name: string;
  age: number;
  ribbon: string;
  netWorth: number;
  family: string;
  generation: number;
  died: number;
  sealed: boolean;
}

export function loadHall(): HallEntry[] {
  const raw = safeGet(HALL_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as HallEntry[];
  } catch {
    return [];
  }
}

export function addToHall(e: HallEntry) {
  const list = [e, ...loadHall()].slice(0, 200);
  safeSet(HALL_KEY, JSON.stringify(list));
}

export function exportSave(s: GameState): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify(s))));
}

export function importSave(code: string): GameState | null {
  try {
    const s = JSON.parse(decodeURIComponent(escape(atob(code.trim())))) as GameState;
    if (!s?.player || s.version !== 1) return null;
    return s;
  } catch {
    return null;
  }
}

// ---- Challenge archive (completed challenge ids, e.g. "white-coat:2920") ----
const CH_KEY = "lifespan:challenges:v1";
export function loadCompletedChallenges(): string[] {
  const raw = safeGet(CH_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as string[];
  } catch {
    return [];
  }
}
export function markChallengeComplete(key: string) {
  const list = loadCompletedChallenges();
  if (!list.includes(key)) safeSet(CH_KEY, JSON.stringify([...list, key]));
}
