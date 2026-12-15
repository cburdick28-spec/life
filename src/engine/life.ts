// The heartbeat: aging up, NPC aging/mortality, death hooks, achievements.
import { addRel, addStat, children, currentYearLog, fullName, hooks, isFamily, log, roleLabel } from "./core";
import { buildDeathSummary } from "./death";
import { autoResolve, rollYearEvents, runScheduled } from "./events";
import { ACHIEVEMENTS, YEARLY, registerYearly } from "./registry";
import { chance, int } from "./rng";
import type { GameState, Person } from "./types";
import { countryById } from "./world";

/** Yearly natural death probability for a given age and life expectancy. */
export function mortality(age: number, lifeExpectancy: number): number {
  const shifted = age + (79 - lifeExpectancy);
  if (shifted < 1) return 0.002;
  if (shifted < 40) return 0.0008;
  return Math.min(0.85, 0.00003 * Math.exp(0.095 * shifted));
}

const PET_LIFESPAN: Record<string, number> = {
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

function npcYear(s: GameState) {
  const le = countryById(s.player.country).lifeExpectancy;
  for (const npc of Object.values(s.people)) {
    if (!npc.alive) continue;
    npc.age += 1;
    // natural mortality
    let q: number;
    if (npc.role === "pet") {
      const span = petLifespan(npc);
      q = npc.age < span * 0.7 ? 0.01 : npc.age < span ? 0.12 : 0.45;
    } else {
      q = mortality(npc.age, le);
      if (npc.stats.health < 20) q *= 2;
    }
    if (chance(s, q)) {
      hooks.killNpc(s, npc, npc.role === "pet" ? "old age" : npc.age > 70 ? "old age" : pickNpcCause(s));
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

/** Advance one year. Mutates s. Caller must clone first. */
export function ageUp(s: GameState) {
  const p = s.player;
  if (!p.alive || s.dead || s.queue.length) return;
  p.age += 1;
  s.year += 1;
  s.yearCounters = {};
  s.notices = [];
  currentYearLog(s);
  for (const sys of YEARLY) {
    try {
      sys.run(s);
    } catch (e) {
      console.error(`yearly system ${sys.id} failed`, e);
    }
    if (!p.alive) break;
  }
  if (p.alive) runScheduled(s);
  if (p.alive) rollYearEvents(s);
  checkAchievements(s);
  if (s.settings.autoResolve && p.alive) autoResolve(s);
  if (currentYearLog(s).entries.length === 0) log(s, pickQuietLine(s));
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
