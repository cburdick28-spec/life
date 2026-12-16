// Health, aging, diseases and natural death for the player.
import { addStat, hooks, log } from "@/engine/core";
import { deathChance } from "@/engine/death";
import { registerYearly } from "@/engine/registry";
import { chance, int, pick } from "@/engine/rng";
import type { Disease, GameState } from "@/engine/types";
import { countryById } from "@/engine/world";

export interface DiseaseDef {
  id: string;
  name: string;
  emoji: string;
  /** health lost per year while sick */
  damage: [number, number];
  /** chance per year it goes away by itself */
  selfHeal: number;
  /** base chance a regular doctor cures it */
  cure: number;
  chronic?: boolean;
  minAge?: number;
  /** relative frequency */
  weight: number;
  fatal?: boolean;
  mental?: boolean;
}

export const DISEASES: DiseaseDef[] = [
  { id: "cold", name: "Common Cold", emoji: "🤧", damage: [1, 3], selfHeal: 0.9, cure: 0.95, weight: 30 },
  { id: "flu", name: "Flu", emoji: "🤒", damage: [3, 8], selfHeal: 0.8, cure: 0.9, weight: 20 },
  { id: "strep", name: "Strep Throat", emoji: "😷", damage: [2, 6], selfHeal: 0.4, cure: 0.95, weight: 10 },
  { id: "foodpoison", name: "Food Poisoning", emoji: "🤢", damage: [2, 6], selfHeal: 0.95, cure: 0.95, weight: 10 },
  { id: "migraines", name: "Migraines", emoji: "🤕", damage: [0, 2], selfHeal: 0.3, cure: 0.6, weight: 8 },
  { id: "allergies", name: "Seasonal Allergies", emoji: "🌼", damage: [0, 1], selfHeal: 0.1, cure: 0.5, chronic: true, weight: 8 },
  { id: "asthma", name: "Asthma", emoji: "🫁", damage: [0, 2], selfHeal: 0.05, cure: 0.3, chronic: true, weight: 5 },
  { id: "brokenarm", name: "Broken Arm", emoji: "🦴", damage: [3, 8], selfHeal: 0.6, cure: 0.98, weight: 6 },
  { id: "concussion", name: "Concussion", emoji: "💫", damage: [4, 10], selfHeal: 0.7, cure: 0.85, weight: 4 },
  { id: "pneumonia", name: "Pneumonia", emoji: "🫁", damage: [5, 12], selfHeal: 0.45, cure: 0.85, weight: 4, fatal: true },
  { id: "bp", name: "High Blood Pressure", emoji: "🩺", damage: [0, 2], selfHeal: 0.04, cure: 0.5, chronic: true, minAge: 30, weight: 7 },
  { id: "diabetes", name: "Type 2 Diabetes", emoji: "🍬", damage: [1, 3], selfHeal: 0.02, cure: 0.25, chronic: true, minAge: 30, weight: 5 },
  { id: "heart", name: "Heart Disease", emoji: "💔", damage: [2, 7], selfHeal: 0.03, cure: 0.4, chronic: true, minAge: 40, weight: 5, fatal: true },
  { id: "cancer", name: "Cancer", emoji: "🎗️", damage: [5, 14], selfHeal: 0.08, cure: 0.45, minAge: 25, weight: 3, fatal: true },
  { id: "arthritis", name: "Arthritis", emoji: "🦵", damage: [0, 2], selfHeal: 0.0, cure: 0.2, chronic: true, minAge: 55, weight: 7 },
  { id: "dementia", name: "Dementia", emoji: "🌫️", damage: [1, 4], selfHeal: 0.0, cure: 0.05, chronic: true, minAge: 70, weight: 4 },
  { id: "insomnia", name: "Insomnia", emoji: "🥱", damage: [0, 2], selfHeal: 0.35, cure: 0.7, weight: 6, mental: true },
  { id: "anxiety", name: "Anxiety", emoji: "😰", damage: [0, 2], selfHeal: 0.25, cure: 0.7, weight: 5, mental: true },
  { id: "depression", name: "Depression", emoji: "🌧️", damage: [0, 3], selfHeal: 0.2, cure: 0.65, weight: 4, mental: true },
];

export const diseaseDef = (id: string) => DISEASES.find((d) => d.id === id);

export function contract(s: GameState, id: string) {
  const def = diseaseDef(id);
  if (!def) return;
  if (s.player.diseases.some((d) => d.id === id)) return;
  const dz: Disease = { id, name: def.name, severity: int(s, 20, 60), years: 0 };
  s.player.diseases.push(dz);
  log(s, `${def.emoji} I was diagnosed with ${def.name.toLowerCase()}.`, "bad");
}
hooks.contract = contract;

/** The health level your body drifts toward at a given age without help (100 until 40, then down). */
export function naturalCeiling(age: number): number {
  if (age < 40) return 100;
  return Math.max(20, Math.round(100 - (age - 40) * 1.15));
}

export type TreatMethod = "doctor" | "specialist" | "alternative" | "witch";

/** Try to cure one disease. Returns a short result string. */
export function treat(s: GameState, diseaseId: string, method: TreatMethod): { cured: boolean; text: string } {
  const p = s.player;
  const dz = p.diseases.find((d) => d.id === diseaseId);
  const def = diseaseDef(diseaseId);
  if (!dz || !def) return { cured: false, text: "There was nothing to treat." };
  let chanceCure = def.cure;
  if (method === "specialist") chanceCure = Math.min(0.98, def.cure + 0.2);
  if (method === "alternative") chanceCure = def.cure * 0.3;
  if (method === "witch") chanceCure = 0.08;
  const cured = chance(s, chanceCure);
  if (cured) {
    p.diseases = p.diseases.filter((d) => d.id !== diseaseId);
    addStat(s, "health", int(s, 3, 10));
    addStat(s, "happiness", int(s, 2, 8));
    return { cured: true, text: `The treatment worked! My ${def.name.toLowerCase()} is gone.` };
  }
  if (method === "witch" && chance(s, 0.01)) {
    hooks.kill(s, "a witch doctor's 'remedy'");
    return { cured: false, text: "The witch doctor's potion was... not medicine." };
  }
  if (method === "witch" && chance(s, 0.4)) {
    addStat(s, "health", -int(s, 5, 20));
    return { cured: false, text: "The witch doctor rubbed something unholy on me. I feel worse." };
  }
  dz.severity = Math.max(5, dz.severity - int(s, 0, 15));
  return { cured: false, text: `The treatment didn't cure my ${def.name.toLowerCase()}, but it eased the symptoms a little.` };
}

function healthYear(s: GameState) {
  const p = s.player;
  const age = p.age;

  // aging: health drifts toward an age-based natural ceiling. Below it the body slowly heals
  // (unless a serious illness is active); above it, time wins. Gym/diet push you over the ceiling.
  const ceiling = naturalCeiling(age);
  const seriouslyIll = p.diseases.some((d) => diseaseDef(d.id)?.fatal);
  if (p.stats.health < ceiling && !seriouslyIll) addStat(s, "health", int(s, 1, age < 50 ? 3 : 2));
  else if (p.stats.health > ceiling) addStat(s, "health", -int(s, 0, age > 75 ? 4 : age > 55 ? 3 : 2));
  if (age > 50) addStat(s, "looks", -int(s, 0, age > 70 ? 3 : 2));

  // existing diseases
  for (const dz of [...p.diseases]) {
    const def = diseaseDef(dz.id);
    if (!def) continue;
    dz.years += 1;
    addStat(s, "health", -int(s, def.damage[0], def.damage[1]));
    if (def.mental) addStat(s, "happiness", -int(s, 2, 6));
    if (!def.chronic && chance(s, def.selfHeal)) {
      p.diseases = p.diseases.filter((d) => d.id !== dz.id);
      log(s, `My ${def.name.toLowerCase()} went away on its own.`, "good");
    } else if (def.chronic && chance(s, def.selfHeal)) {
      p.diseases = p.diseases.filter((d) => d.id !== dz.id);
      log(s, `Miraculously, my ${def.name.toLowerCase()} went into remission.`, "good");
    }
  }

  // stress: high stress grinds you down, and it slowly fades on its own
  const st = p.stress ?? 0;
  if (st >= 70) {
    addStat(s, "happiness", -int(s, 1, 5));
    addStat(s, "health", -int(s, 0, 3));
    if (st >= 90 && chance(s, 0.25)) log(s, "I'm running on caffeine and spite. My stress is through the roof.", "bad");
  }
  p.stress = Math.max(0, Math.min(100, st - int(s, 3, 9)));

  // untreated high blood pressure can cause a sudden stroke
  if (p.diseases.some((d) => d.id === "bp") && chance(s, age > 60 ? 0.03 : 0.012)) {
    hooks.kill(s, "a stroke (untreated high blood pressure)");
    return;
  }

  // years of misery wear you down: rare serious illness after consecutive bad years
  if (p.stats.health < 30 && p.stats.happiness < 30) p.flags.rundownYears = (Number(p.flags.rundownYears) || 0) + 1;
  else delete p.flags.rundownYears;
  if (Number(p.flags.rundownYears) >= 3 && chance(s, 0.15)) {
    contract(s, pick(s, age > 40 ? ["heart", "cancer", "pneumonia"] : ["pneumonia", "depression", "insomnia"]));
  }

  // catch something new
  const base = 0.08 + (age > 60 ? 0.06 : 0) + (p.stats.health < 40 ? 0.05 : 0);
  if (age >= 2 && chance(s, base)) {
    const pool = DISEASES.filter((d) => (d.minAge ?? 0) <= age && !p.diseases.some((x) => x.id === d.id));
    let total = 0;
    for (const d of pool) total += d.weight;
    let r = int(s, 0, Math.max(0, total - 1));
    for (const d of pool) {
      r -= d.weight;
      if (r < 0) {
        contract(s, d.id);
        break;
      }
    }
  }

  // death checks
  if (p.flags.immortal && p.stats.health <= 0) p.stats.health = 1;
  if (p.stats.health <= 0) {
    // only genuinely dangerous illnesses get named as the cause; allergies don't kill people
    const fatal = p.diseases.find((d) => diseaseDef(d.id)?.fatal);
    hooks.kill(s, fatal ? fatal.name.toLowerCase() : age >= 75 ? "old age" : "health complications");
    return;
  }
  const le = countryById(p.country).lifeExpectancy;
  let q = deathChance(age, p.stats.health, p.hidden.karma, le);
  if (p.flags.immortal) q = 0;
  if (chance(s, q)) {
    const serious = p.diseases.find((d) => diseaseDef(d.id)?.fatal);
    const cause = serious
      ? serious.name.toLowerCase()
      : age >= 70
        ? "old age"
        : age < 18
          ? pick(s, ["a sudden illness", "a freak accident"])
          : pick(s, ["a heart attack", "a stroke", "an aneurysm"]);
    hooks.kill(s, cause);
  }
}

registerYearly({ id: "health", order: 50, run: healthYear });

// Second Wind: our free replacement for "watch an ad for a boost". Once every 5 years.
export const SECOND_WIND_COOLDOWN = 5;
export function secondWindReady(s: GameState): number {
  const last = Number(s.player.flags.secondWindAge ?? -99);
  return Math.max(0, last + SECOND_WIND_COOLDOWN - s.player.age);
}
export function takeSecondWind(s: GameState) {
  if (secondWindReady(s) > 0 || !s.player.alive) return;
  s.player.flags.secondWindAge = s.player.age;
  const h = addStat(s, "happiness", 15);
  const hp = addStat(s, "health", 15);
  s.player.stress = Math.max(0, (s.player.stress ?? 0) - 20);
  log(s, "I caught a second wind. Somehow, everything feels possible again.", "good", { deltas: { happiness: h, health: hp } });
  s.notices.push({ title: "Second Wind", text: "A burst of energy out of nowhere. Use it wisely.", emoji: "🌬️", tone: "good", deltas: { happiness: h, health: hp } });
}
