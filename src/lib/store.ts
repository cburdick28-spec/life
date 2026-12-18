"use client";
// Zustand store: the single source of truth for the UI. The engine stays pure; this wires it to React.
import { create } from "zustand";
import { ageUp as engineAgeUp, continueAsHeir, createLife, step } from "@/engine/game";
import type { NewLifeOptions } from "@/engine/state";
import { autoResolve, currentEvent, resolveChoice, visibleChoices } from "@/engine/events";
import { int } from "@/engine/rng";
import type { GameState } from "@/engine/types";
import { challengeById, seedForChallenge } from "@/content/challenges";
import { makeRecap, statSnap, type StatSnap, type YearRecap } from "./timeline";
import { clearGame, loadGame, loadSnaps, makeSnapshot, markChallengeComplete, restoreSnapshot, saveGame, saveSnaps, type Snapshot } from "./save";

export type Tab = "life" | "career" | "people" | "assets" | "activities";
export type Overlay = Exclude<Tab, "life"> | "menu" | "creator" | "rewind" | "legacy" | "settings" | "achievements" | "challenges" | "goals" | "timeline" | null;

interface Store {
  loaded: boolean;
  state: GameState | null;
  snaps: Snapshot[];
  overlay: Overlay;
  /** birthday "Year in review" for the year just lived (UI-only, not saved) */
  recap: YearRecap | null;
  /** stats at the start of the current year, to diff against at the next birthday */
  yearStart: StatSnap | null;
  dismissRecap: () => void;
  init: () => void;
  act: (fn: (s: GameState) => void) => void;
  ageUp: () => void;
  choose: (index: number) => void;
  fate: () => void;
  dismissNotice: () => void;
  startLife: (opts: NewLifeOptions, sealed: boolean) => void;
  startChallenge: (id: string, week: number) => void;
  tryAgain: () => void;
  canTryAgain: () => boolean;
  continueAs: (heirId: string) => void;
  rewindTo: (snap: Snapshot) => void;
  replace: (s: GameState, resetSnaps?: boolean) => void;
  newLife: () => void;
  reset: () => void;
  setOverlay: (o: Overlay) => void;
}

export const useGame = create<Store>((set, get) => ({
  loaded: false,
  state: null,
  snaps: [],
  overlay: null,
  recap: null,
  yearStart: null,

  init: () => {
    if (get().loaded) return;
    const s = loadGame();
    set({ state: s, snaps: s ? loadSnaps() : [], loaded: true, yearStart: s ? statSnap(s) : null });
  },

  dismissRecap: () => set({ recap: null }),

  act: (fn) => {
    const s = get().state;
    if (!s) return;
    set({ state: step(s, fn) });
  },

  ageUp: () => {
    const s = get().state;
    if (!s || s.dead || s.queue.length) return;
    const snaps = [...get().snaps.filter((x) => x.start || x.age < s.player.age), makeSnapshot(s)];
    const next = step(s, (d) => {
      d.notices = [];
      engineAgeUp(d);
    });
    const start = get().yearStart;
    const prev = start && start.age === s.player.age ? start : statSnap(s);
    const cur = statSnap(next);
    const show = next.settings.yearRecap !== false && next.player.alive && next.player.age > s.player.age;
    set({ snaps, state: next, yearStart: cur, recap: show ? makeRecap(prev, cur) : null });
  },

  choose: (index) =>
    get().act((d) => {
      resolveChoice(d, index);
      if (d.settings.autoResolve) autoResolve(d);
    }),

  fate: () =>
    get().act((d) => {
      const cur = currentEvent(d);
      if (!cur) {
        d.queue.shift();
        return;
      }
      const vis = visibleChoices(cur.def, cur.ctx);
      if (!vis.length) {
        d.queue.shift();
        return;
      }
      resolveChoice(d, vis[int(d, 0, vis.length - 1)].index);
    }),

  dismissNotice: () => get().act((d) => void d.notices.shift()),

  startLife: (opts, sealed) => {
    const s = createLife(opts);
    if (sealed) {
      s.player.flags.sealEdited = true;
      s.godMode = true;
    }
    if (s.origin) s.origin.opts.sealed = sealed;
    set({ state: s, snaps: [], overlay: null, recap: null, yearStart: statSnap(s) });
    saveGame(s);
  },

  startChallenge: (id, week) => {
    if (!challengeById(id)) return;
    const s = createLife({ seed: seedForChallenge(id, week) });
    s.challenge = { id, done: [], week };
    if (s.origin) s.origin.opts.challenge = { id, week };
    set({ state: s, snaps: [], overlay: null, recap: null, yearStart: statSnap(s) });
    saveGame(s);
  },

  canTryAgain: () => {
    const s = get().state;
    if (!s) return false;
    if (s.legacy.generation === 1 && s.origin) return true;
    return get().snaps.length > 0;
  },

  /** Same birth, same seed: identical starting stats & family. */
  tryAgain: () => {
    const s = get().state;
    if (!s) return;
    if (s.legacy.generation === 1 && s.origin) {
      const { sealed, challenge, ...opts } = s.origin.opts as NewLifeOptions & { sealed?: boolean; challenge?: { id: string; week: number } };
      if (challenge) {
        get().startChallenge(challenge.id, challenge.week);
        return;
      }
      get().startLife({ ...opts, seed: s.origin.seed, settings: s.settings }, !!sealed);
      return;
    }
    const first = get().snaps.find((x) => x.start) ?? get().snaps[0];
    if (!first) return;
    const next = restoreSnapshot(s, first);
    next.dead = null;
    set({ state: next, snaps: [], overlay: null, recap: null, yearStart: statSnap(next) });
  },

  continueAs: (heirId) => {
    const s = get().state;
    if (!s) return;
    // run through step() so achievements/finalize apply to the new heir too
    const next = step(continueAsHeir(s, heirId), () => {});
    set({ state: next, snaps: [{ ...makeSnapshot(next), start: true }], overlay: null, recap: null, yearStart: statSnap(next) });
  },

  rewindTo: (snap) => {
    const s = get().state;
    if (!s) return;
    const next = restoreSnapshot(s, snap);
    next.player.flags.sealRewound = true;
    next.dead = null;
    // fresh luck: otherwise the replay would roll identical dice
    next.rng = Math.floor(Math.random() * 2 ** 31);
    set({ state: next, snaps: get().snaps.filter((x) => x.start || x.age < snap.age), overlay: null, recap: null, yearStart: statSnap(next) });
  },

  replace: (s, resetSnaps = false) => set((st) => ({ state: s, snaps: resetSnaps ? [] : st.snaps, overlay: null, recap: null, yearStart: statSnap(s) })),

  newLife: () => set({ state: null, snaps: [], overlay: null, recap: null, yearStart: null }),

  reset: () => {
    clearGame();
    set({ state: null, snaps: [], overlay: null, recap: null, yearStart: null });
  },

  setOverlay: (o) => set({ overlay: o }),
}));

// ---- persistence (debounced) ----
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let snapTimer: ReturnType<typeof setTimeout> | undefined;
if (typeof window !== "undefined") {
  useGame.subscribe((cur, prev) => {
    if (cur.state && cur.state !== prev.state) {
      const ch = cur.state.challenge;
      const def = ch ? challengeById(ch.id) : undefined;
      if (ch && def && ch.done.length === def.tasks.length && !cur.state.player.flags.sealEdited) {
        markChallengeComplete(`${ch.id}:${ch.week ?? ""}`);
      }
      clearTimeout(saveTimer);
      const st = cur.state;
      saveTimer = setTimeout(() => saveGame(st), 250);
    }
    if (cur.loaded && cur.snaps !== prev.snaps) {
      clearTimeout(snapTimer);
      const sn = cur.snaps;
      snapTimer = setTimeout(() => saveSnaps(sn), 400);
    }
  });
}
