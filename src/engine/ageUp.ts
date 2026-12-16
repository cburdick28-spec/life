// The heartbeat: aging up, NPC aging/mortality, death hooks, achievements.
import { addRel, addStat, children, currentYearLog, fullName, hooks, isFamily, log, roleLabel } from "./core";
import { buildDeathSummary } from "./death";
import { autoResolve, rollYearEvents, runScheduled } from "./events";
import { ACHIEVEMENTS, YEARLY, registerYearly } from "./registry";
import { chance, gauss, int, nextRaw } from "./rng";
import type { GameState, Person } from "./types";
import { countryById } from "./world";

/** Nobody makes it past this age (near-hard survival ceiling). */
export const MAX_AGE = 125;

/** Yearly natural death probability for a given age and life expectancy. */
export function mortality(age: number, lifeExpectancy: number): number {
  if (age >= MAX_AGE) return 1;
  const shifted = age + (79 - lifeExpectancy);
  if (shifted < 1) return 0.002;
  if (shifted < 40) return 0.0008;
  return Math.min(0.85, 0.00003 * Math.exp(0.095 * shifted));
}

const PET_LIFESPAN: Record<string, number> = {
  tiger: 18,
  monkey: 25,
  fox: 10,
  dog: 13,
  cat: 15,
  hamster: 3,
  rabbit: 9,
  parrot: 40,
  horse: 28,
  snake: 20,
  turtle: 60,
  fish: 5,
};

export function petLifespan(p: Person): number {
  const sp = (p.species ?? "dog").toLowerCase();
  for (const k of Object.keys(PET_LIFESPAN)) if (sp.includes(k)) return PET_LIFESPAN[k];
  return Number(p.meta.lifespan ?? 15);
}

/**
 * NPC lifespans are rolled once (on their first birthday tick) and stored in meta.fateAge,
 * so relatives & pets have a predetermined lifespan. A tiny accident chance keeps it spicy.
 */
export function rollFateAge(s: GameState, npc: Person, le: number): number {
  if (npc.role === "pet") {
    const span = petLifespan(npc);
    return Math.max(npc.age + 1, Math.round(span * (0.75 + nextRaw(s) * 0.5)));
  }
  for (let i = 0; i < 12; i++) {
    const f = Math.round(le + gauss(s) * 9);
    if (f > npc.age) return Math.min(MAX_AGE - 3, f);
  }
  return npc.age + int(s, 1, 8);
}

function npcYear(s: GameState) {
  const le = countryById(s.player.country).lifeExpectancy;
  for (const npc of Object.values(s.people)) {
    if (!npc.alive) continue;
    if (typeof npc.meta.fateAge !== "number") npc.meta.fateAge = rollFateAge(s, npc, le);
    npc.age += 1;
    const fate = npc.meta.fateAge as number;
    let dies = npc.age >= fate;
    if (!dies && npc.role !== "pet") {
      const accident = npc.age < 60 ? 0.0008 : 0.002;
      dies = chance(s, npc.stats.health < 10 ? 0.12 : accident);
    }
    if (dies) {
      const natural = npc.age >= fate;
      hooks.killNpc(s, npc, npc.role === "pet" || (natural && npc.age > 70) ? "old age" : pickNpcCause(s));
      continue;
    }
    // health declines with age
    if (npc.age > 50) npc.stats.health = Math.max(1, npc.stats.health - int(s, 0, 3));
  }
}

function pickNpcCause(s: GameState): string {
  const causes = ["a heart attack", "a stroke", "cancer", "a car accident", "pneumonia", "an aneurysm", "a fall"];
  return causes[int(s, 0, causes.length - 1)];
}

/** Default NPC death handler: logs it, grief, inheritance from parents/grandparents. */
function killNpc(s: GameState, npc: Person, cause: string) {
  if (!npc.alive) return;
  npc.alive = false;
  npc.deathAge = npc.age;
  npc.deathCause = cause;
  const label = roleLabel(npc);
  const close = isFamily(npc) || ["spouse", "partner", "fiance", "bestfriend", "pet"].includes(npc.role);
  if (close || npc.relationship > 60) {
    log(s, `My ${label} ${npc.first} died${npc.role === "pet" ? "" : ` at age ${npc.age}`} from ${cause}.`, "bad");
    addStat(s, "happiness", -int(s, close ? 8 : 3, close ? 25 : 10));
  }
  // inheritance
  if (["mother", "father", "grandmother", "grandfather", "spouse", "stepmother", "stepfather"].includes(npc.role) && npc.money > 0) {
    const heirsCount = npc.role === "spouse" ? 1 : Math.max(1, Number(npc.meta.heirs ?? 1 + int(s, 0, 2)));
    const willing = npc.relationship >= 25 || npc.role === "spouse";
    if (willing) {
      const share = Math.round((npc.money * (npc.role.startsWith("grand") ? 0.35 : 0.8)) / heirsCount);
      if (share > 0) {
        s.player.money += share;
        log(s, `I inherited $${share.toLocaleString("en-US")} from ${npc.first}.`, "good", { money: share });
      }
    } else {
      log(s, `${npc.first} left me nothing in the will. Ouch.`, "bad");
    }
    npc.money = 0;
  }
  if (["spouse", "partner", "fiance"].includes(npc.role)) s.player.flags.widowed = true;
}

function killPlayer(s: GameState, cause: string) {
  const p = s.player;
  if (!p.alive) return;
  if (p.flags.immortal) {
    log(s, `I nearly died from ${cause}, but Creator Mode said "not today."`, "major");
    p.stats.health = Math.max(p.stats.health, 10);
    return;
  }
  p.alive = false;
  p.causeOfDeath = cause;
  s.queue = [];
  log(s, `I died from ${cause}.`, "major");
  s.dead = buildDeathSummary(s);
}

function endRelationship(s: GameState, npc: Person) {
  if (npc.role === "spouse" || npc.role === "fiance") npc.role = npc.role === "spouse" ? "exspouse" : "ex";
  else if (npc.role === "partner") npc.role = "ex";
  else if (npc.role === "friend" || npc.role === "bestfriend") npc.role = "enemy";
  npc.relationship = Math.min(npc.relationship, 25);
}

hooks.killNpc = killNpc;
hooks.kill = killPlayer;
hooks.endRelationship = endRelationship;

registerYearly({ id: "npcs", order: 10, run: npcYear });

// Relationship drift baseline: bars slowly decay without contact; family holds better.
registerYearly({
  id: "relationship-drift",
  order: 11,
  run: (s) => {
    for (const npc of Object.values(s.people)) {
      if (!npc.alive || npc.role === "pet") continue;
      const fam = isFamily(npc);
      const d = fam ? int(s, -4, 1) : int(s, -8, 1);
      addRel(npc, d);
    }
  },
});

export function checkAchievements(s: GameState) {
  for (const a of ACHIEVEMENTS) {
    if (s.achievements.includes(a.id)) continue;
    let ok = false;
    try {
      ok = a.check(s);
    } catch {
      ok = false;
    }
    if (ok) {
      s.achievements.push(a.id);
      log(s, `🏆 Achievement unlocked: ${a.name}`, "major");
    }
  }
}

function runBand(s: GameState, lo: number, hi: number) {
  for (const sys of YEARLY) {
    if (sys.order < lo || sys.order >= hi) continue;
    if (!s.player.alive) return;
    try {
      sys.run(s);
    } catch (e) {
      console.error(`yearly system ${sys.id} failed`, e);
    }
  }
}

/**
 * Advance one year. Mutates s (call inside step()). The 10-step pipeline:
 *  1. Guard: dead, or a popup still waiting for a decision → do nothing
 *  2. Clock: age +1, year +1, reset per-year limits, open a new journal year
 *  3. People: relatives/friends/pets age, predetermined fates, relationship drift (order < 20)
 *  4. School: grades, graduation, university (order 20–29)
 *  5. Work: salary, raises, promotions, firing, pensions (order 30–39)
 *  6. Money: living costs, loans, assets, markets, businesses (order 40–49)
 *  7. Body: aging, stress, illness, natural death (order 50–59)
 *  8. World: prison, crime heat, fame, movements, misc (order ≥ 60)
 *  9. Story: consequence echoes fire, then the yearly random event draw
 * 10. Wrap-up: achievements, auto-resolve, "quiet year" filler line
 */
export function ageUp(s: GameState) {
  const p = s.player;
  // 1. guard
  if (!p.alive || s.dead || s.queue.length) return;
  // 2. clock
  p.age += 1;
  s.year += 1;
  s.yearCounters = {};
  s.notices = [];
  currentYearLog(s);
  // 3–8. systems by band
  runBand(s, -Infinity, 20);
  runBand(s, 20, 30);
  runBand(s, 30, 40);
  runBand(s, 40, 50);
  runBand(s, 50, 60);
  runBand(s, 60, Infinity);
  // 9. story
  if (p.alive) runScheduled(s);
  if (p.alive) rollYearEvents(s);
  // 10. wrap-up
  checkAchievements(s);
  if (s.settings.autoResolve && p.alive) autoResolve(s);
  if (currentYearLog(s).entries.length === 0 && s.queue.length === 0) log(s, pickQuietLine(s));
}

const QUIET = [
  "Nothing much happened this year.",
  "Another year, another candle on the cake.",
  "A quiet year. I'm not complaining.",
  "The year flew by.",
];
function pickQuietLine(s: GameState) {
  return QUIET[int(s, 0, QUIET.length - 1)];
}

export function familySummary(s: GameState): string {
  const kids = children(s);
  return kids.map((k) => fullName(k)).join(", ");
}
