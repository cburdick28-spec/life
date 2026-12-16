// Education: K-12 stages, grades & popularity, clubs/sports/cliques, university, community college,
// grad school, GED and student loans. Owned by the Careers builder (see CLAUDE.md).
import { addMoney, addStat, clamp, createPerson, fmtMoney, log, parents } from "@/engine/core";
import { result } from "@/engine/effects";
import { queueEvent } from "@/engine/events";
import { registerActions, registerEvents, registerYearly } from "@/engine/registry";
import { chance, int, pick, shuffle } from "@/engine/rng";
import type { Ctx, GameState, Person, Player, SchoolStage } from "@/engine/types";
import { countryById } from "@/engine/world";
import { hasFelony, isFugitive } from "./crime";

export { hasFelony, isFugitive };

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

export type GradId = "law" | "medical" | "business" | "phd" | "dental" | "pharmacy" | "nursing" | "vet";

export interface MajorDef {
  id: string;
  name: string;
  kind: "BA" | "BS";
  emoji: string;
  stem?: boolean;
  /** grad programs this major can feed into */
  grad: GradId[];
}

export const MAJORS: MajorDef[] = [
  { id: "cs", name: "Computer Science", kind: "BS", emoji: "💻", stem: true, grad: ["phd", "business"] },
  { id: "math", name: "Mathematics", kind: "BS", emoji: "➗", stem: true, grad: ["phd", "business"] },
  { id: "physics", name: "Physics", kind: "BS", emoji: "🧲", stem: true, grad: ["phd"] },
  { id: "chem", name: "Chemistry", kind: "BS", emoji: "⚗️", stem: true, grad: ["medical", "pharmacy", "dental", "vet", "phd"] },
  { id: "bio", name: "Biology", kind: "BS", emoji: "🧬", stem: true, grad: ["medical", "dental", "vet", "pharmacy", "nursing", "phd"] },
  { id: "mecheng", name: "Mechanical Engineering", kind: "BS", emoji: "⚙️", stem: true, grad: ["phd", "business"] },
  { id: "aero", name: "Aerospace Engineering", kind: "BS", emoji: "🚀", stem: true, grad: ["phd"] },
  { id: "envsci", name: "Environmental Science", kind: "BS", emoji: "🌿", stem: true, grad: ["vet", "phd"] },
  { id: "arch", name: "Architecture", kind: "BS", emoji: "📐", stem: true, grad: ["phd"] },
  { id: "nursing", name: "Nursing", kind: "BS", emoji: "🩺", grad: ["nursing", "medical", "dental"] },
  { id: "psych", name: "Psychology", kind: "BS", emoji: "🧠", grad: ["medical", "nursing", "phd"] },
  { id: "sportsci", name: "Sports Science", kind: "BS", emoji: "🏃", grad: ["medical", "phd"] },
  { id: "finance", name: "Finance", kind: "BS", emoji: "📈", grad: ["business", "phd"] },
  { id: "econ", name: "Economics", kind: "BA", emoji: "💹", grad: ["business", "law", "phd"] },
  { id: "marketing", name: "Marketing", kind: "BA", emoji: "📣", grad: ["business"] },
  { id: "polisci", name: "Political Science", kind: "BA", emoji: "🏛️", grad: ["law", "phd"] },
  { id: "english", name: "English Literature", kind: "BA", emoji: "📚", grad: ["law", "phd"] },
  { id: "history", name: "History", kind: "BA", emoji: "🏺", grad: ["law", "phd"] },
  { id: "philosophy", name: "Philosophy", kind: "BA", emoji: "🤔", grad: ["law", "phd"] },
  { id: "journalism", name: "Journalism", kind: "BA", emoji: "📰", grad: ["law"] },
  { id: "comms", name: "Communications", kind: "BA", emoji: "🎙️", grad: ["business", "law"] },
  { id: "languages", name: "World Languages", kind: "BA", emoji: "🗺️", grad: ["phd"] },
  { id: "education", name: "Education", kind: "BA", emoji: "🍎", grad: ["phd"] },
  { id: "finearts", name: "Fine Arts", kind: "BA", emoji: "🎨", grad: ["phd"] },
  { id: "music", name: "Music", kind: "BA", emoji: "🎼", grad: ["phd"] },
  { id: "theater", name: "Theater", kind: "BA", emoji: "🎭", grad: [] },
  { id: "film", name: "Film Studies", kind: "BA", emoji: "🎬", grad: [] },
  { id: "memes", name: "Meme Studies", kind: "BA", emoji: "🐸", grad: [] },
];

export const majorById = (id: unknown) => MAJORS.find((m) => m.id === id);
export const majorByName = (name: string | undefined) => MAJORS.find((m) => m.name === name);

export interface GradDef {
  id: GradId;
  name: string;
  /** degree string pushed into education.degrees (PhD becomes "PhD:<Field>") */
  degree: string;
  years: number;
  /** yearly tuition in USD before country scaling (negative = stipend) */
  tuition: number;
  minSmarts: number;
  emoji: string;
}

export const GRAD_PROGRAMS: GradDef[] = [
  { id: "law", name: "Law School", degree: "JD", years: 3, tuition: 48_000, minSmarts: 55, emoji: "⚖️" },
  { id: "medical", name: "Medical School", degree: "MD", years: 4, tuition: 58_000, minSmarts: 70, emoji: "🩻" },
  { id: "business", name: "Business School", degree: "MBA", years: 2, tuition: 62_000, minSmarts: 50, emoji: "💼" },
  { id: "phd", name: "Doctoral Program (PhD)", degree: "PhD", years: 5, tuition: -22_000, minSmarts: 72, emoji: "🎓" },
  { id: "dental", name: "Dental School", degree: "DDS", years: 4, tuition: 52_000, minSmarts: 62, emoji: "🦷" },
  { id: "pharmacy", name: "Pharmacy School", degree: "PharmD", years: 4, tuition: 40_000, minSmarts: 58, emoji: "💊" },
  { id: "nursing", name: "Advanced Nursing (MSN)", degree: "MSN", years: 2, tuition: 30_000, minSmarts: 50, emoji: "💉" },
  { id: "vet", name: "Veterinary School", degree: "DVM", years: 4, tuition: 46_000, minSmarts: 62, emoji: "🐾" },
];
export const gradById = (id: unknown) => GRAD_PROGRAMS.find((g) => g.id === id);

export interface CCDef {
  id: string;
  name: string;
  emoji: string;
}
/** Community college programs (2 years, "AS:<name>"). */
export const CC_PROGRAMS: CCDef[] = [
  { id: "electrical", name: "Electrical Technology", emoji: "🔌" },
  { id: "automotive", name: "Automotive Technology", emoji: "🔧" },
  { id: "hygiene", name: "Dental Hygiene", emoji: "🪥" },
  { id: "paralegal", name: "Paralegal Studies", emoji: "📑" },
  { id: "radiology", name: "Radiologic Technology", emoji: "🩻" },
  { id: "webdev", name: "Web Development", emoji: "🌐" },
  { id: "earlyed", name: "Early Childhood Education", emoji: "🧸" },
  { id: "culinary", name: "Culinary Arts", emoji: "🔪" },
  { id: "ems", name: "Emergency Medical Services", emoji: "🚑" },
  { id: "graphic", name: "Graphic Design", emoji: "🖌️" },
  { id: "mortuary", name: "Mortuary Science", emoji: "⚰️" },
  { id: "plumbing", name: "Plumbing & Pipefitting", emoji: "🚿" },
];
export const ccById = (id: unknown) => CC_PROGRAMS.find((c) => c.id === id);

export interface ClubDef {
  id: string;
  name: string;
  emoji: string;
  minGrades?: number;
  minPopularity?: number;
}
export const CLUBS: ClubDef[] = [
  { id: "robotics", name: "Robotics Club", emoji: "🤖", minGrades: 50 },
  { id: "debate", name: "Debate Team", emoji: "🎤", minGrades: 45 },
  { id: "drama", name: "Drama Club", emoji: "🎭" },
  { id: "chess", name: "Chess Club", emoji: "♟️" },
  { id: "band", name: "Marching Band", emoji: "🥁" },
  { id: "yearbook", name: "Yearbook Committee", emoji: "📸" },
  { id: "mathletes", name: "Mathletes", emoji: "➗", minGrades: 70 },
  { id: "coding", name: "Coding Club", emoji: "💻", minGrades: 40 },
  { id: "garden", name: "Gardening Club", emoji: "🌱" },
  { id: "anime", name: "Anime Club", emoji: "🍥" },
  { id: "council", name: "Student Council", emoji: "🗳️", minPopularity: 55 },
  { id: "summit", name: "Mock Summit", emoji: "🌐", minGrades: 60 },
  { id: "cooking", name: "Cooking Club", emoji: "🍳" },
  { id: "eco", name: "Eco Squad", emoji: "♻️" },
  { id: "paranormal", name: "Paranormal Society", emoji: "👻" },
];

export interface SportDef {
  id: string;
  name: string;
  emoji: string;
  minAth: number;
  /** pro sport id this leads to (fame.ts) */
  pro?: string;
}
export const SCHOOL_SPORTS: SportDef[] = [
  { id: "soccer", name: "Soccer", emoji: "⚽", minAth: 35, pro: "soccer" },
  { id: "basketball", name: "Basketball", emoji: "🏀", minAth: 40, pro: "basketball" },
  { id: "football", name: "Football", emoji: "🏈", minAth: 45, pro: "football" },
  { id: "baseball", name: "Baseball", emoji: "⚾", minAth: 30, pro: "baseball" },
  { id: "hockey", name: "Hockey", emoji: "🏒", minAth: 45, pro: "hockey" },
  { id: "tennis", name: "Tennis", emoji: "🎾", minAth: 35, pro: "tennis" },
  { id: "golf", name: "Golf", emoji: "⛳", minAth: 20, pro: "golf" },
  { id: "track", name: "Track & Field", emoji: "🏃", minAth: 40, pro: "track" },
  { id: "swimming", name: "Swimming", emoji: "🏊", minAth: 40, pro: "swimming" },
  { id: "wrestling", name: "Wrestling", emoji: "🤼", minAth: 45, pro: "mma" },
  { id: "volleyball", name: "Volleyball", emoji: "🏐", minAth: 35, pro: "volleyball" },
  { id: "cheer", name: "Cheer Squad", emoji: "📣", minAth: 35 },
];
export const sportById = (id: unknown) => SCHOOL_SPORTS.find((x) => x.id === id);

export interface CliqueDef {
  id: string;
  name: string;
  emoji: string;
  req: (p: Player) => string | false;
}
const inClub = (p: Player, id: string) => p.education.clubs.includes(id);
export const CLIQUES: CliqueDef[] = [
  { id: "gymrats", name: "Gym Rats", emoji: "💪", req: (p) => (sportsOf(p).length ? false : "Join a sports team first") },
  { id: "royalty", name: "Mall Royalty", emoji: "💅", req: (p) => (p.education.popularity >= 65 && p.stats.looks >= 60 ? false : "Popularity 65+ and Looks 60+") },
  { id: "honor", name: "Honor Roll Crowd", emoji: "🤓", req: (p) => (p.education.grades >= 80 ? false : "Grades 80+") },
  { id: "theater", name: "Theater Kids", emoji: "🎭", req: (p) => (inClub(p, "drama") ? false : "Join the Drama Club first") },
  { id: "skaters", name: "Skate Rats", emoji: "🛹", req: (p) => (p.hidden.athleticism >= 30 ? false : "Need better balance (athleticism)") },
  { id: "gamers", name: "Basement Gamers", emoji: "🎮", req: () => false },
  { id: "doom", name: "Doom Poets", emoji: "🖤", req: (p) => (p.stats.happiness <= 65 ? false : "Too cheerful for them") },
  { id: "bandgeeks", name: "Band Geeks", emoji: "🎺", req: (p) => (inClub(p, "band") ? false : "Join the Marching Band first") },
  { id: "vintage", name: "Vintage Snobs", emoji: "🕶️", req: (p) => (p.stats.smarts >= 50 ? false : "Smarts 50+") },
  { id: "detention", name: "Detention Regulars", emoji: "😈", req: (p) => (Number(p.flags.schoolStrikes) >= 1 || Number(p.flags.expulsions) >= 1 ? false : "Get in trouble at least once") },
  { id: "nomads", name: "Lunch Table Nomads", emoji: "🌵", req: (p) => (p.education.popularity <= 35 ? false : "Too popular for them") },
  { id: "normal", name: "Perfectly Normal Kids", emoji: "🙂", req: () => false },
  { id: "plants", name: "Plant Parents", emoji: "🪴", req: (p) => (inClub(p, "garden") || inClub(p, "eco") ? false : "Join Gardening or Eco Squad first") },
  { id: "otaku", name: "Anime Council", emoji: "🍙", req: (p) => (inClub(p, "anime") ? false : "Join the Anime Club first") },
];
export const cliqueById = (id: unknown) => CLIQUES.find((c) => c.id === id);

// ---------------------------------------------------------------------------
// Helpers other builders may use
// ---------------------------------------------------------------------------

export const K12: SchoolStage[] = ["preschool", "elementary", "middle", "high"];

/** Exact match ("MD") or prefix match ("PhD" matches "PhD:Physics", "BS" matches "BS:Biology"). */
export function hasDegree(p: Player, d: string): boolean {
  return p.education.degrees.some((x) => x === d || x.startsWith(`${d}:`));
}
export const hasBachelor = (p: Player) => p.education.degrees.some((d) => d.startsWith("BA:") || d.startsWith("BS:"));
/** Majors (names) of every bachelor's degree held. */
export const majorsHeld = (p: Player) =>
  p.education.degrees.filter((d) => d.startsWith("BA:") || d.startsWith("BS:")).map((d) => d.slice(3));
export const hasMajor = (p: Player, majorName: string) => majorsHeld(p).includes(majorName);
export const hasStemDegree = (p: Player) => majorsHeld(p).some((m) => !!majorByName(m)?.stem);
export const hasAssociate = (p: Player, program?: string) =>
  p.education.degrees.some((d) => d.startsWith("AS:") && (!program || d === `AS:${program}`));
/** Currently enrolled in K-12. */
export const inK12 = (p: Player) => K12.includes(p.education.stage);
/** Currently in university, community college or grad school. */
export const isStudent = (p: Player) => p.education.stage === "university" || p.education.stage === "grad";
export const isCC = (p: Player) => p.education.stage === "university" && !!p.flags.eduCC;
export const sportsOf = (p: Player) => p.education.clubs.filter((c) => c.startsWith("sport:")).map((c) => c.slice(6));
export const clubsOf = (p: Player) => p.education.clubs.filter((c) => !c.startsWith("sport:"));

/** "a Cashier" / "an Open Mic Comic" / "an MD". */
export function an(w: string): string {
  const word = String(w ?? "").trim();
  const initialism = /^[A-Z]{2,}\b/.test(word);
  const vowel = initialism ? /^[AEFHILMNORSX]/.test(word) : /^[aeiou]/i.test(word) && !/^(uni|use|usu|eu|one|once)/i.test(word);
  return `${vowel ? "an" : "a"} ${word}`;
}

/** Move the stress bar (types.ts Player.stress). */
export function addStress(s: GameState, d: number) {
  s.player.stress = clamp((s.player.stress ?? 0) + d);
}

/** Highest-level education label, for profiles. */
export function educationSummary(p: Player): string {
  const d = p.education.degrees;
  const top = ["MD", "JD", "PhD", "DDS", "DVM", "PharmD", "MBA", "MSN"].find((x) => hasDegree(p, x));
  if (top) return top === "PhD" ? (d.find((x) => x.startsWith("PhD")) ?? "PhD").replace(":", " in ") : top;
  const ba = d.find((x) => x.startsWith("BA:") || x.startsWith("BS:"));
  if (ba) return ba.replace(":", " in ");
  const as = d.find((x) => x.startsWith("AS:"));
  if (as) return as.replace("AS:", "Associate in ");
  if (d.length) return d[0];
  if (p.education.highSchoolGrad) return p.flags.ged ? "GED" : "High school diploma";
  return p.education.dropout ? "Dropout" : "None";
}

export function gradeLabel(p: Player): string {
  const e = p.education;
  switch (e.stage) {
    case "preschool":
      return "Preschool";
    case "elementary":
      return p.age <= 5 ? "Kindergarten" : `Elementary school, grade ${p.age - 5}`;
    case "middle":
      return `Middle school, grade ${Math.min(8, Math.max(6, p.age - 5))}`;
    case "high":
      return `High school, grade ${Math.min(12, Math.max(9, p.age - 5))}`;
    case "university": {
      const prog = p.flags.eduCC ? `Community college: ${ccById(p.flags.eduCC)?.name ?? "Associate"}` : `University: ${e.major ?? "Undeclared"}`;
      return `${prog} (year ${Math.min(e.stageLength, e.yearsInStage + 1)} of ${e.stageLength})`;
    }
    case "grad":
      return `${gradById(e.gradProgram)?.name ?? "Grad school"} (year ${Math.min(e.stageLength, e.yearsInStage + 1)} of ${e.stageLength})`;
    default:
      return educationSummary(p);
  }
}

function k12For(age: number): SchoolStage | null {
  if (age < 3) return "none";
  if (age < 5) return "preschool";
  if (age < 11) return "elementary";
  if (age < 14) return "middle";
  if (age < 18) return "high";
  return null;
}
const STAGE_LEN: Partial<Record<SchoolStage, number>> = { preschool: 2, elementary: 6, middle: 3, high: 4 };
const STAGE_NAME: Partial<Record<SchoolStage, string>> = {
  preschool: "preschool",
  elementary: "elementary school",
  middle: "middle school",
  high: "high school",
};

/** Deterministic per-year random source that never touches game state (safe in render). */
export function yearRng(s: GameState, salt: number): { rng: number } {
  return { rng: (s.seed ^ Math.imul(s.player.age + 1, 2654435761) ^ Math.imul(salt + 7, 40503) ^ Math.imul(s.legacy.generation, 977)) | 0 };
}

const wealthOf = (s: GameState) => countryById(s.player.country).wealth;
/** USD amount scaled by country wealth, rounded to the nearest $100. */
export function scaled(s: GameState, usd: number): number {
  return Math.round((usd * wealthOf(s)) / 100) * 100;
}

// ---------------------------------------------------------------------------
// NPCs: classmates & teachers
// ---------------------------------------------------------------------------

/**
 * Remove NPCs that belong to a place I left (school, job).
 * NPCs referenced by a scheduled echo / pending popup are kept as friend/enemy so the echo still works.
 */
export function dismissNpcs(s: GameState, list: Person[]) {
  const referenced = new Set<string>();
  for (const x of s.scheduled) if (x.npcId) referenced.add(x.npcId);
  for (const q of s.queue) if (q.npcId) referenced.add(q.npcId);
  for (const n of list) {
    if (referenced.has(n.id)) {
      n.role = n.relationship >= 45 ? "friend" : "enemy";
      n.meta.formerPlace = true;
    } else {
      delete s.people[n.id];
    }
  }
}

export function schoolNpcs(s: GameState): Person[] {
  return Object.values(s.people).filter((n) => n.role === "classmate" || n.role === "teacher");
}

export function leaveSchoolNpcs(s: GameState) {
  dismissNpcs(s, schoolNpcs(s));
}

const SUBJECTS = ["Math", "English", "Science", "History", "Art", "Gym", "Music", "Chemistry", "Geography", "Spanish", "Biology", "Computer Lab"];

function spawnSchoolNpcs(s: GameState, stage: SchoolStage) {
  leaveSchoolNpcs(s);
  const p = s.player;
  const plan: Partial<Record<SchoolStage, [number, number]>> = {
    preschool: [3, 1],
    elementary: [4, 2],
    middle: [5, 3],
    high: [6, 3],
    university: [4, 2],
    grad: [3, 2],
  };
  const [nc, nt] = plan[stage] ?? [4, 2];
  const higher = stage === "university" || stage === "grad";
  for (let i = 0; i < nc; i++) {
    const age = higher ? Math.max(17, p.age + int(s, -2, 3)) : Math.max(2, p.age + int(s, -1, 1));
    createPerson(s, { role: "classmate", age, relationship: int(s, 25, 60), meta: { school: stage } });
  }
  for (let i = 0; i < nt; i++) {
    const t = createPerson(s, {
      role: "teacher",
      age: int(s, 26, 66),
      relationship: int(s, 35, 65),
      jobTitle: higher ? "Professor" : "Teacher",
      meta: { school: stage, subject: pick(s, SUBJECTS), strict: int(s, 0, 100) },
    });
    t.salary = scaled(s, higher ? int(s, 70, 140) * 1000 : int(s, 38, 70) * 1000);
  }
}

// ---------------------------------------------------------------------------
// Tuition / enrollment
// ---------------------------------------------------------------------------

/** Yearly tuition for a program before scholarships (0 in free-university countries; negative = stipend). */
export function tuitionFor(s: GameState, kind: "uni" | "cc" | GradId): number {
  const c = countryById(s.player.country);
  if (kind === "cc") return c.freeUni ? 0 : scaled(s, 4_500);
  if (kind === "uni") return c.freeUni ? 0 : scaled(s, 26_000);
  const g = gradById(kind);
  if (!g) return 0;
  if (g.tuition < 0) return scaled(s, g.tuition);
  return c.freeUni ? scaled(s, Math.round(g.tuition * 0.1)) : scaled(s, g.tuition);
}

/** University acceptance chance 0..1 (pure). */
export function uniChance(s: GameState): number {
  const p = s.player;
  let c = 0.22 + p.education.grades / 180 + p.stats.smarts / 260;
  if (p.flags.athleteScholarship) c += 0.25;
  if (p.flags.ged) c -= 0.08;
  if (hasFelony(p)) c -= 0.15;
  return clamp(c, 0.05, 0.97);
}

export function gradChance(s: GameState, g: GradDef): number {
  const p = s.player;
  let c = 0.15 + (p.stats.smarts - g.minSmarts) / 55 + (p.education.grades - 50) / 150;
  if (hasFelony(p)) c -= 0.2;
  return clamp(c, 0.03, 0.95);
}

/** Why the player can't apply to university / community college right now (or false). */
export function uniReason(s: GameState): string | false {
  const p = s.player;
  if (p.prison) return "Not from a cell";
  if (p.age < 18) return "Age 18+";
  if (!p.education.highSchoolGrad) return "Need a high school diploma or GED";
  if (isStudent(p)) return "Already enrolled";
  if (p.career && !p.career.partTime) return "Quit your full-time job first";
  return false;
}

export function gradReason(s: GameState, g: GradDef): string | false {
  const p = s.player;
  if (p.prison) return "Not from a cell";
  if (isStudent(p)) return "Already enrolled";
  if (!hasBachelor(p)) return "Need a bachelor's degree";
  if (p.age < 21) return "Age 21+";
  const ok = majorsHeld(p).some((m) => majorByName(m)?.grad.includes(g.id));
  if (!ok) {
    const fits = MAJORS.filter((m) => m.grad.includes(g.id)).slice(0, 3).map((m) => m.name);
    return `Needs a major like ${fits.join(", ")}`;
  }
  if (g.id !== "phd" && hasDegree(p, g.degree)) return `Already have ${an(g.degree)}`;
  if (p.stats.smarts < g.minSmarts - 25) return `Smarts ${g.minSmarts - 25}+`;
  if (p.career && !p.career.partTime) return "Quit your full-time job first";
  return false;
}

/** Majors universities are offering this year (deterministic per age, safe in render). */
export function offeredMajors(s: GameState): MajorDef[] {
  return shuffle(yearRng(s, 11), MAJORS).slice(0, 16);
}

function pickPayer(s: GameState, tuition: number): Person | undefined {
  const ps = parents(s).filter((x) => x.money >= tuition);
  ps.sort((a, b) => b.money - a.money);
  const best = ps[0];
  if (!best) return undefined;
  const odds = 0.25 + best.generosity / 160 + best.relationship / 250 + (best.money > tuition * 8 ? 0.25 : 0);
  return chance(s, clamp(odds, 0, 0.95)) ? best : undefined;
}

function startProgram(s: GameState, stage: "university" | "grad", length: number) {
  const e = s.player.education;
  e.stage = stage;
  e.yearsInStage = 0;
  e.stageLength = length;
  e.grades = clamp(Math.round((e.grades + s.player.stats.smarts) / 2));
  e.clubs = [];
  e.clique = undefined;
  delete s.player.flags.uniRepeated;
  delete s.player.flags.eduCC;
  delete s.player.flags.schoolStrikes;
  spawnSchoolNpcs(s, stage);
}

/** Enroll in university (acceptance roll, scholarships, funding). Returns true if accepted. */
export function applyUniversity(s: GameState, majorId: string, funding: "loans" | "parents" = "loans"): boolean {
  const p = s.player;
  const ctx: Ctx = { s, p, vars: {} };
  const why = uniReason(s);
  const major = majorById(majorId);
  if (why || !major) {
    result(ctx, { title: "University", emoji: "🎓", text: why || "That major doesn't exist." });
    return false;
  }
  if (hasMajor(p, major.name)) {
    result(ctx, { title: "University", emoji: "🎓", text: `I already have a degree in ${major.name}. One was plenty.` });
    return false;
  }
  if (!chance(s, uniChance(s))) {
    result(ctx, {
      title: "Rejected",
      emoji: "📭",
      tone: "bad",
      text: `Every university I applied to for ${major.name} sent the same thin envelope. I'll try again next year.`,
      effects: [{ stat: "happiness", d: [-12, -5] }],
    });
    return false;
  }
  startProgram(s, "university", 4);
  p.education.major = major.name;
  const tuition = tuitionFor(s, "uni");
  let share = 1;
  let scholarship: string | undefined;
  if (p.flags.athleteScholarship) {
    share = 0;
    scholarship = "Athletic (full ride)";
    p.flags.collegeAthlete = true;
    delete p.flags.athleteScholarship;
  } else if (p.education.grades >= 85 && p.stats.smarts >= 80 && chance(s, 0.55)) {
    share = 0;
    scholarship = "Academic (full)";
  } else if (p.education.grades >= 70 && p.stats.smarts >= 65 && chance(s, 0.5)) {
    share = 0.5;
    scholarship = "Academic (half)";
  }
  p.education.scholarship = scholarship;
  p.flags.tuitionShare = share;
  delete p.flags.tuitionPayer;
  let funded = "";
  if (tuition === 0) funded = " Tuition is free here. My country is the real MVP.";
  else if (share > 0 && funding === "parents") {
    const payer = pickPayer(s, tuition * share);
    if (payer) {
      p.flags.tuitionPayer = payer.id;
      funded = ` ${payer.first} agreed to cover tuition.`;
    } else funded = " My parents laughed and handed me a loan application.";
  } else if (share > 0) funded = ` Tuition is ${fmtMoney(Math.round(tuition * share))} a year, on loans.`;
  result(ctx, {
    title: "Accepted!",
    emoji: "🎓",
    tone: "good",
    text: `I got into university to study ${major.name}!${scholarship ? ` I even got a scholarship: ${scholarship}.` : ""}${funded}`,
    effects: [{ stat: "happiness", d: [8, 15] }],
  });
  return true;
}

export function applyCommunityCollege(s: GameState, programId: string): boolean {
  const p = s.player;
  const ctx: Ctx = { s, p, vars: {} };
  const prog = ccById(programId);
  const why = uniReason(s);
  if (why || !prog) {
    result(ctx, { title: "Community college", emoji: "🏫", text: why || "That program doesn't exist." });
    return false;
  }
  if (hasAssociate(p, prog.name)) {
    result(ctx, { title: "Community college", emoji: "🏫", text: `I already finished ${prog.name}.` });
    return false;
  }
  startProgram(s, "university", 2);
  p.flags.eduCC = prog.id;
  p.education.major = prog.name;
  p.education.scholarship = undefined;
  p.flags.tuitionShare = 1;
  delete p.flags.tuitionPayer;
  result(ctx, {
    title: "Enrolled",
    emoji: "🏫",
    tone: "good",
    text: `I enrolled at community college for ${prog.name}. Two years, cheap parking, zero ivy.`,
    effects: [{ stat: "happiness", d: [2, 6] }],
  });
  return true;
}

export function applyGradSchool(s: GameState, gradId: string): boolean {
  const p = s.player;
  const ctx: Ctx = { s, p, vars: {} };
  const g = gradById(gradId);
  const why = g ? gradReason(s, g) : "Unknown program";
  if (!g || why) {
    result(ctx, { title: "Grad school", emoji: "🎓", text: why || "Unknown program" });
    return false;
  }
  if (!chance(s, gradChance(s, g))) {
    result(ctx, {
      title: "Rejected",
      emoji: "📭",
      tone: "bad",
      text: `${g.name} rejected me with a form letter that spelled my name wrong.`,
      effects: [{ stat: "happiness", d: [-12, -5] }],
    });
    return false;
  }
  startProgram(s, "grad", g.years);
  p.education.gradProgram = g.id;
  p.flags.tuitionShare = 1;
  delete p.flags.tuitionPayer;
  if (g.id === "phd") {
    const m = majorsHeld(p).find((x) => majorByName(x)?.grad.includes("phd")) ?? majorsHeld(p)[0] ?? "General Studies";
    p.flags.phdField = m;
  }
  result(ctx, {
    title: "Accepted!",
    emoji: g.emoji,
    tone: "good",
    text: `I got into ${g.name}! ${g.years} more years of being broke and tired, but with prestige.`,
    effects: [{ stat: "happiness", d: [6, 12] }],
  });
  return true;
}

/** Leave university/grad/CC without a degree. `verb` e.g. "dropped out of", "was expelled from". */
export function dropOutHigherEd(s: GameState, verb = "dropped out of") {
  const p = s.player;
  const e = p.education;
  if (!isStudent(p)) return;
  const what = e.stage === "grad" ? (gradById(e.gradProgram)?.name ?? "grad school") : p.flags.eduCC ? "community college" : "university";
  e.stage = "done";
  e.gradProgram = undefined;
  delete p.flags.eduCC;
  delete p.flags.tuitionPayer;
  delete p.flags.collegeAthlete;
  leaveSchoolNpcs(s);
  log(s, `I ${verb} ${what}.`, "bad");
}

function graduateHigherEd(s: GameState) {
  const p = s.player;
  const e = p.education;
  let degree: string;
  if (e.stage === "grad") {
    const g = gradById(e.gradProgram);
    degree = g?.id === "phd" ? `PhD:${p.flags.phdField ?? e.major ?? "General Studies"}` : (g?.degree ?? "MA");
  } else if (p.flags.eduCC) {
    degree = `AS:${ccById(p.flags.eduCC)?.name ?? e.major ?? "General Studies"}`;
  } else {
    const m = majorByName(e.major);
    degree = `${m?.kind ?? "BA"}:${e.major ?? "General Studies"}`;
  }
  if (!e.degrees.includes(degree)) e.degrees.push(degree);
  const label = degree.startsWith("AS:") ? `an associate degree in ${degree.slice(3)}` : degree.includes(":") ? degree.replace(":", " in ") : `my ${degree}`;
  const honors = e.grades >= 90 ? " with honors" : e.grades < 40 ? " by the skin of my teeth" : "";
  e.stage = "done";
  e.gradProgram = undefined;
  delete p.flags.eduCC;
  delete p.flags.tuitionPayer;
  delete p.flags.collegeAthlete;
  leaveSchoolNpcs(s);
  log(s, `🎓 I graduated${honors}! I earned ${label}.`, "major");
  addStat(s, "happiness", int(s, 6, 14));
  addStress(s, -10);
}

function chargeTuition(s: GameState) {
  const p = s.player;
  const e = p.education;
  const kind: "uni" | "cc" | GradId = e.stage === "grad" ? (gradById(e.gradProgram)?.id ?? "law") : p.flags.eduCC ? "cc" : "uni";
  const full = tuitionFor(s, kind);
  if (full < 0) {
    addMoney(s, -full);
    log(s, `My PhD stipend paid me ${fmtMoney(-full)} to read papers and quietly panic.`, "neutral", { money: -full });
    return;
  }
  const share = p.flags.tuitionShare === undefined ? 1 : Number(p.flags.tuitionShare) || 0;
  const due = Math.round(full * share);
  if (due <= 0) return;
  const payerId = p.flags.tuitionPayer;
  const payer = typeof payerId === "string" ? s.people[payerId] : undefined;
  if (payer && payer.alive && payer.money >= due) {
    payer.money -= due;
    return;
  }
  if (payerId !== undefined) delete p.flags.tuitionPayer;
  e.studentLoans += due;
}

// ---------------------------------------------------------------------------
// Yearly
// ---------------------------------------------------------------------------

function driftGrades(s: GameState) {
  const p = s.player;
  const e = p.education;
  const studied = Number(p.flags.eduStudied) || 0;
  const skipped = Number(p.flags.eduSkipped) || 0;
  const target = clamp(p.stats.smarts * 0.6 + p.hidden.discipline * 0.25 + studied * 6 - skipped * 6 + 10 + (p.stats.happiness < 25 ? -8 : 0));
  e.grades = clamp(Math.round(e.grades + (target - e.grades) * 0.35 + int(s, -4, 4)));
  delete p.flags.eduStudied;
  delete p.flags.eduSkipped;
  if (e.grades >= 60 && chance(s, 0.6)) addStat(s, "smarts", int(s, 1, 2));
  else if (chance(s, 0.3)) addStat(s, "smarts", 1);
  // school pressure
  if (e.grades < 40 || studied >= 3) addStress(s, int(s, 2, 6));
}

function driftPopularity(s: GameState) {
  const p = s.player;
  const e = p.education;
  const target = clamp(p.stats.looks * 0.35 + p.hidden.charisma * 0.35 + clubsOf(p).length * 4 + sportsOf(p).length * 7 + (e.clique ? 8 : 0) + 5);
  e.popularity = clamp(Math.round(e.popularity + (target - e.popularity) * 0.3 + int(s, -5, 5)));
}

function graduateHighSchool(s: GameState) {
  const p = s.player;
  const e = p.education;
  e.highSchoolGrad = true;
  e.stage = "done";
  e.yearsInStage = 0;
  e.stageLength = 0;
  e.clubs = [];
  e.clique = undefined;
  leaveSchoolNpcs(s);
  log(s, `🎓 I graduated from high school${e.grades >= 90 ? " as valedictorian" : e.grades < 35 ? ", somehow" : ""}!`, "major");
  addStat(s, "happiness", int(s, 4, 10));
  const sportYears = Number(p.flags.sportYears) || 0;
  if (sportYears >= 3 && p.hidden.athleticism >= 70) {
    p.flags.athleteScholarship = true;
    log(s, "College scouts showed up at my last game. An athletic scholarship is mine if I enroll.", "good");
  }
}

function k12Year(s: GameState) {
  const p = s.player;
  const e = p.education;
  const want = k12For(p.age);
  if (want === "none") return;
  if (want && !e.dropout && !e.highSchoolGrad) {
    if (e.stage !== want) {
      const first = !K12.includes(e.stage);
      e.stage = want;
      e.yearsInStage = 0;
      e.stageLength = STAGE_LEN[want] ?? 1;
      spawnSchoolNpcs(s, want);
      log(s, first ? `I started ${STAGE_NAME[want]}.` : `I moved up to ${STAGE_NAME[want]}.`, "neutral");
      if (first) {
        e.grades = clamp(Math.round(p.stats.smarts * 0.7 + int(s, 5, 20)));
        e.popularity = clamp(Math.round(p.stats.looks * 0.4 + p.hidden.charisma * 0.3 + int(s, 0, 20)));
      }
    } else {
      e.yearsInStage += 1;
      if (!Object.values(s.people).some((n) => n.role === "classmate")) spawnSchoolNpcs(s, want);
    }
    if (want !== "preschool") {
      driftGrades(s);
      driftPopularity(s);
    }
    if (sportsOf(p).length) {
      p.flags.sportYears = (Number(p.flags.sportYears) || 0) + 1;
      p.hidden.athleticism = clamp(p.hidden.athleticism + int(s, 1, 3));
      addStat(s, "health", int(s, 0, 2));
    }
    p.flags.eduLastAge = p.age;
    return;
  }
  // aged out of (or left) K-12
  if (K12.includes(e.stage)) {
    const last = p.flags.eduLastAge;
    const continuous = last === undefined || Number(last) >= p.age - 1;
    if (e.stage === "high" && !e.dropout && !e.highSchoolGrad && p.age >= 18 && continuous) graduateHighSchool(s);
    else {
      e.stage = "done";
      e.clubs = [];
      e.clique = undefined;
      leaveSchoolNpcs(s);
    }
  } else if (e.stage === "none" && p.age >= 18) {
    e.stage = "done";
  }
}

function higherEdYear(s: GameState) {
  const p = s.player;
  const e = p.education;
  e.yearsInStage += 1;
  chargeTuition(s);
  driftGrades(s);
  if (p.flags.collegeAthlete) {
    p.flags.sportYears = (Number(p.flags.sportYears) || 0) + 1;
    p.hidden.athleticism = clamp(p.hidden.athleticism + int(s, 0, 3));
  }
  if (e.yearsInStage >= e.stageLength) {
    if (e.grades < 22 && !p.flags.uniRepeated) {
      p.flags.uniRepeated = true;
      e.stageLength += 1;
      log(s, "My grades were so bad I have to repeat my final year. The registrar didn't even look up.", "bad");
      return;
    }
    graduateHigherEd(s);
  }
}

function loansYear(s: GameState) {
  const p = s.player;
  const e = p.education;
  if (!(e.studentLoans > 0) || isStudent(p) || p.age < 21) return;
  e.studentLoans = Math.round(e.studentLoans * 1.045);
  if (p.prison) return;
  const payment = Math.min(e.studentLoans, Math.max(scaled(s, 2_500), Math.round(e.studentLoans * 0.12)));
  if (payment > 0 && p.money >= payment) {
    addMoney(s, -payment);
    e.studentLoans -= payment;
    if (e.studentLoans <= 0) {
      e.studentLoans = 0;
      log(s, `I made my final student loan payment of ${fmtMoney(payment)}. I am FREE.`, "good", { money: -payment });
      addStat(s, "happiness", int(s, 5, 10));
    } else {
      log(s, `I paid ${fmtMoney(payment)} toward my student loans (${fmtMoney(e.studentLoans)} to go).`, "neutral", { money: -payment });
    }
  } else if (chance(s, 0.5)) {
    log(s, "I couldn't make my student loan payment. The interest grew. It always grows.", "bad");
    addStat(s, "happiness", -int(s, 2, 5));
    addStress(s, int(s, 3, 7));
  }
}

function educationYear(s: GameState) {
  const p = s.player;
  // Prison pauses school entirely (prison.ts stores/restores the K-12 stage in flags.prisonSchool).
  if (p.prison) {
    loansYear(s);
    return;
  }
  // tidy up after anything that pulled me out of school elsewhere (e.g. prison.ts)
  if (!isStudent(p)) {
    delete p.flags.eduCC;
    delete p.flags.tuitionPayer;
    delete p.flags.collegeAthlete;
    if (!inK12(p) && schoolNpcs(s).length) leaveSchoolNpcs(s);
  }
  if (isStudent(p)) higherEdYear(s);
  else k12Year(s);
  loansYear(s);
}

registerYearly({ id: "education", order: 20, run: educationYear });

// ---------------------------------------------------------------------------
// Discipline ladder
// ---------------------------------------------------------------------------

/** Detention → suspension → expulsion (auto re-enrolled at a new school). Returns a short sentence. */
export function schoolTrouble(s: GameState): string {
  const p = s.player;
  const e = p.education;
  const strikes = (Number(p.flags.schoolStrikes) || 0) + 1;
  p.flags.schoolStrikes = strikes;
  addStress(s, 5);
  if (isStudent(p)) {
    if (strikes >= 3) {
      p.flags.schoolStrikes = 0;
      dropOutHigherEd(s, "was expelled from");
      return "The dean expelled me. My academic career ended in one very quiet meeting.";
    }
    e.grades = clamp(e.grades - int(s, 3, 8));
    return strikes === 1 ? "I got a formal warning from the dean." : "I'm on academic probation. One more slip and I'm out.";
  }
  if (strikes === 1) {
    e.grades = clamp(e.grades - 2);
    return "I got detention.";
  }
  if (strikes === 2) {
    e.grades = clamp(e.grades - int(s, 4, 8));
    addStat(s, "happiness", -int(s, 2, 6));
    return "I got suspended for three days. My parents' faces said everything.";
  }
  p.flags.schoolStrikes = 0;
  p.flags.expulsions = (Number(p.flags.expulsions) || 0) + 1;
  e.popularity = int(s, 20, 40);
  e.grades = clamp(e.grades - int(s, 5, 10));
  e.clubs = [];
  e.clique = undefined;
  if (K12.includes(e.stage)) spawnSchoolNpcs(s, e.stage);
  return "I got EXPELLED. My parents enrolled me at a different school across town. Fresh start, same me.";
}

// ---------------------------------------------------------------------------
// Clubs / sports / cliques (requirement helpers the UI uses)
// ---------------------------------------------------------------------------

export function clubReason(s: GameState, c: ClubDef): string | false {
  const p = s.player;
  if (!["middle", "high"].includes(p.education.stage)) return "Middle or high school only";
  if (p.education.clubs.includes(c.id)) return "Already a member";
  if (clubsOf(p).length >= 3) return "Max 3 clubs";
  if (c.minGrades && p.education.grades < c.minGrades) return `Grades ${c.minGrades}+`;
  if (c.minPopularity && p.education.popularity < c.minPopularity) return `Popularity ${c.minPopularity}+`;
  return false;
}

export function sportReason(s: GameState, sp: SportDef): string | false {
  const p = s.player;
  if (!["middle", "high"].includes(p.education.stage)) return "Middle or high school only";
  if (sportsOf(p).includes(sp.id)) return "Already on the team";
  if (sportsOf(p).length >= 2) return "Max 2 sports";
  if (p.education.grades < 35) return "Grades 35+ to be eligible";
  if (p.stats.health < 35) return "Health 35+";
  return false;
}
export function sportOdds(s: GameState, sp: SportDef): number {
  const p = s.player;
  return clamp(0.3 + (p.hidden.athleticism - sp.minAth) / 60 + p.stats.health / 400, 0.05, 0.95);
}

export function cliqueReason(s: GameState, c: CliqueDef): string | false {
  const p = s.player;
  if (!["middle", "high"].includes(p.education.stage)) return "Middle or high school only";
  if (p.education.clique === c.id) return "Already in";
  return c.req(p);
}
export function cliqueOdds(s: GameState): number {
  const p = s.player;
  return clamp(0.35 + p.education.popularity / 200 + p.hidden.charisma / 300, 0.1, 0.92);
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

const k12Reason = (p: Player): string | false => {
  if (p.prison) return "Not in prison";
  if (!inK12(p)) return "Not enrolled in school";
  return false;
};
const anySchoolReason = (p: Player): string | false => {
  if (p.prison) return "Not in prison";
  if (!inK12(p) && !isStudent(p)) return "Not enrolled in school";
  if (p.education.stage === "preschool") return "Too young";
  return false;
};
const teachers = (s: GameState) => Object.values(s.people).filter((n) => n.role === "teacher" && n.alive);

registerActions([
  {
    id: "edu-study",
    label: "Study harder",
    emoji: "📖",
    group: "school",
    perYear: 3,
    description: "Grades up, fun down",
    when: ({ p }) => (inK12(p) && p.education.stage !== "preschool") || isStudent(p),
    disabled: ({ p }) => anySchoolReason(p),
    run: (ctx) => {
      const { s, p } = ctx;
      const gain = int(s, 3, 7) + Math.round(p.hidden.discipline / 25);
      p.education.grades = clamp(p.education.grades + gain);
      p.flags.eduStudied = (Number(p.flags.eduStudied) || 0) + 1;
      addStress(s, int(s, 1, 4));
      const lines = [
        "I made flashcards for my flashcards. My grades went up.",
        "I studied until the words stopped meaning things.",
        "I locked myself in the library and emerged a slightly smarter person.",
        "I highlighted the entire textbook. Technically that's studying.",
      ];
      result(ctx, { title: "Study harder", emoji: "📖", tone: "good", text: pick(s, lines), effects: [{ stat: "smarts", d: [0, 2] }, { stat: "happiness", d: [-3, 0] }] });
    },
  },
  {
    id: "edu-skip",
    label: "Skip class",
    emoji: "🏃",
    group: "school",
    perYear: 2,
    minAge: 11,
    description: "Freedom, at a price",
    when: ({ p }) => (inK12(p) && p.age >= 11) || isStudent(p),
    disabled: ({ p }) => anySchoolReason(p),
    run: (ctx) => {
      const { s, p } = ctx;
      p.flags.eduSkipped = (Number(p.flags.eduSkipped) || 0) + 1;
      p.education.grades = clamp(p.education.grades - int(s, 2, 5));
      if (chance(s, 0.3)) {
        const t = schoolTrouble(s);
        result(ctx, { title: "Busted", emoji: "🚨", tone: "bad", text: `I got caught skipping. ${t}`, effects: [{ stat: "happiness", d: [-4, 0] }] });
      } else {
        addStress(s, -int(s, 2, 6));
        const lines = [
          "I skipped class and spent the day at the arcade. Zero regrets so far.",
          "I ditched and sat by the river contemplating my future. Mostly snacks.",
          "I skipped. The world kept turning. Suspicious.",
        ];
        result(ctx, { title: "Skipped class", emoji: "🏃", tone: "good", text: pick(s, lines), effects: [{ stat: "happiness", d: [3, 8] }] });
      }
    },
  },
  {
    id: "edu-teacher",
    label: "Talk to a teacher",
    emoji: "🧑‍🏫",
    group: "school",
    perYear: 2,
    minAge: 5,
    when: ({ p }) => inK12(p) || isStudent(p),
    disabled: ({ s, p }) => anySchoolReason(p) || (teachers(s).length ? false : "No teachers around"),
    run: (ctx) => {
      const { s, p } = ctx;
      const list = teachers(s);
      if (!list.length) {
        result(ctx, { title: "Teacher", emoji: "🧑‍🏫", text: "I couldn't find a single teacher. Suspicious." });
        return;
      }
      const t = pick(s, list);
      const tctx: Ctx = { ...ctx, npc: t };
      const strict = Number(t.meta.strict) || 50;
      if (chance(s, 0.75 - strict / 400)) {
        p.education.grades = clamp(p.education.grades + int(s, 2, 6));
        result(tctx, { title: "Office hours", emoji: "🧑‍🏫", tone: "good", text: "I stayed after class to ask {npc} for help. {He} explained it in a way that finally clicked.", effects: [{ rel: [4, 10] }] });
      } else {
        result(tctx, { title: "Office hours", emoji: "🧑‍🏫", text: 'I asked {npc} for help. {He} sighed and told me to "re-read the chapter." Very helpful.', effects: [{ rel: [-3, 2] }] });
      }
    },
  },
  {
    id: "edu-principal",
    label: "Visit the principal",
    emoji: "🏢",
    group: "school",
    perYear: 1,
    minAge: 6,
    description: "Pitch, complain or beg",
    when: ({ p }) => inK12(p) || isStudent(p),
    disabled: ({ p }) => anySchoolReason(p),
    run: ({ s }) => {
      queueEvent(s, "edu-principal-visit");
    },
  },
  {
    id: "edu-cheat",
    label: "Cheat on a test",
    emoji: "📝",
    group: "school",
    perYear: 1,
    minAge: 8,
    description: "High risk, high grades",
    when: ({ p }) => inK12(p) || isStudent(p),
    disabled: ({ p }) => anySchoolReason(p),
    run: (ctx) => {
      const { s, p } = ctx;
      if (chance(s, 0.35 - p.hidden.charisma / 500)) {
        const t = schoolTrouble(s);
        result(ctx, { title: "Caught cheating", emoji: "📝", tone: "bad", text: `The answers were written on my water bottle label. The teacher read it out loud. ${t}`, effects: [{ hidden: "karma", d: -3 }, { stat: "happiness", d: [-8, -3] }] });
      } else {
        p.education.grades = clamp(p.education.grades + int(s, 6, 14));
        result(ctx, { title: "Cheated", emoji: "📝", tone: "good", text: "I aced the test thanks to a tiny cheat sheet in my sleeve. My conscience filed a complaint.", effects: [{ hidden: "karma", d: -2 }] });
      }
    },
  },
  {
    id: "edu-dropout",
    label: "Drop out",
    emoji: "🚪",
    group: "school",
    minAge: 14,
    perYear: 1,
    description: "Parents may block it",
    when: ({ p }) => p.education.stage === "high" || isStudent(p),
    disabled: ({ p }) => (p.prison ? "Not in prison" : p.education.stage === "high" || isStudent(p) ? false : "Not in high school or college"),
    run: (ctx) => {
      const { s, p } = ctx;
      if (isStudent(p)) {
        dropOutHigherEd(s);
        addStress(s, -10);
        s.notices.push({ title: "Dropped out", emoji: "🚪", text: "I walked out of the registrar's office a free, slightly panicked person.", tone: "neutral" });
        return;
      }
      const ps = parents(s).filter((x) => x.age >= 18);
      const block = ps.length ? clamp(0.6 + p.stats.smarts / 400 + Math.max(...ps.map((x) => x.relationship)) / 600, 0, 0.92) : 0;
      if (ps.length && chance(s, block)) {
        const parent = pick(s, ps);
        result({ ...ctx, npc: parent }, { title: "Blocked", emoji: "🙅", tone: "bad", text: "I told my {role} {npc} I was dropping out. {He} said absolutely not and changed the Wi-Fi password.", effects: [{ rel: -5 }, { stat: "happiness", d: [-6, -2] }] });
        return;
      }
      p.education.dropout = true;
      p.education.stage = "done";
      p.education.clubs = [];
      p.education.clique = undefined;
      leaveSchoolNpcs(s);
      addStress(s, -10);
      result(ctx, { title: "Dropped out", emoji: "🚪", tone: "bad", text: "I dropped out of high school. My backpack is now a snack bag.", effects: [{ stat: "happiness", d: [2, 8] }] });
    },
  },
  {
    id: "edu-reenroll",
    label: "Go back to high school",
    emoji: "🔁",
    group: "edu",
    minAge: 14,
    maxAge: 17,
    when: ({ p }) => p.education.dropout && !p.education.highSchoolGrad,
    disabled: ({ p }) => (p.prison ? "Not in prison" : !p.education.dropout || p.education.highSchoolGrad ? "Not a dropout" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      p.education.dropout = false;
      p.education.stage = "high";
      p.education.yearsInStage = 0;
      p.education.stageLength = 4;
      spawnSchoolNpcs(s, "high");
      result(ctx, { title: "Back to school", emoji: "🔁", tone: "good", text: "I re-enrolled in high school. My old locker combination still worked. Destiny.", effects: [{ stat: "happiness", d: [0, 4] }] });
    },
  },
  {
    id: "edu-ged",
    label: "Take the GED",
    emoji: "📜",
    group: "edu",
    minAge: 16,
    perYear: 1,
    description: "High school equivalency",
    when: ({ p }) => !p.education.highSchoolGrad && !inK12(p),
    disabled: ({ s, p }) =>
      p.prison
        ? "Not in prison"
        : p.education.highSchoolGrad
          ? "Already have a diploma"
          : inK12(p)
            ? "Still in school"
            : p.money < scaled(s, 150)
              ? `Need ${fmtMoney(scaled(s, 150))}`
              : false,
    run: (ctx) => {
      const { s, p } = ctx;
      const fee = scaled(s, 150);
      if (chance(s, clamp(0.25 + p.stats.smarts / 110, 0.1, 0.97))) {
        p.education.highSchoolGrad = true;
        p.flags.ged = true;
        result(ctx, { title: "GED", emoji: "📜", tone: "good", text: "I passed the GED! Same doors open, way less homework.", effects: [{ money: -fee }, { stat: "happiness", d: [5, 10] }, { stat: "smarts", d: [1, 3] }] });
      } else {
        result(ctx, { title: "GED", emoji: "📜", tone: "bad", text: "I failed the GED. The essay asked about my goals and I panicked.", effects: [{ money: -fee }, { stat: "happiness", d: [-6, -2] }] });
      }
    },
  },
  {
    id: "edu-apply-uni",
    label: "Apply to university",
    emoji: "🎓",
    group: "edu",
    minAge: 18,
    perYear: 1,
    description: "4-year bachelor's degree",
    disabled: ({ s }) => uniReason(s),
    run: ({ s, vars }) => {
      const offered = offeredMajors(s).filter((m) => !hasMajor(s.player, m.name));
      const chosen = offered.find((m) => m.id === vars.major) ?? (offered.length ? pick(s, offered) : MAJORS[0]);
      applyUniversity(s, chosen.id, vars.funding === "parents" ? "parents" : "loans");
    },
  },
  {
    id: "edu-apply-cc",
    label: "Enroll in community college",
    emoji: "🏫",
    group: "edu",
    minAge: 18,
    perYear: 1,
    description: "2-year trade programs",
    disabled: ({ s }) => uniReason(s),
    run: ({ s, vars }) => {
      const open = CC_PROGRAMS.filter((c) => !hasAssociate(s.player, c.name));
      const prog = open.find((c) => c.id === vars.program) ?? (open.length ? pick(s, open) : CC_PROGRAMS[0]);
      applyCommunityCollege(s, prog.id);
    },
  },
  {
    id: "edu-apply-grad",
    label: "Apply to grad school",
    emoji: "🏛️",
    group: "edu",
    minAge: 21,
    perYear: 1,
    description: "Law, medicine, business, PhD...",
    disabled: ({ s, p }) => {
      if (p.prison) return "Not in prison";
      if (!hasBachelor(p)) return "Need a bachelor's degree";
      if (isStudent(p)) return "Already enrolled";
      return GRAD_PROGRAMS.some((g) => !gradReason(s, g)) ? false : "No program fits your degree";
    },
    run: ({ s, vars }) => {
      const open = GRAD_PROGRAMS.filter((g) => !gradReason(s, g));
      const g = open.find((x) => x.id === vars.program) ?? (open.length ? pick(s, open) : GRAD_PROGRAMS[0]);
      applyGradSchool(s, g.id);
    },
  },
  {
    id: "edu-pay-loans",
    label: "Pay off student loans",
    emoji: "💸",
    group: "edu",
    minAge: 18,
    when: ({ p }) => p.education.studentLoans > 0,
    disabled: ({ p }) => (p.education.studentLoans <= 0 ? "No loans" : p.money <= 0 ? "No cash" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const pay = Math.min(p.money, p.education.studentLoans);
      p.education.studentLoans -= pay;
      addStress(s, -5);
      result(ctx, {
        title: "Loans",
        emoji: "💸",
        tone: "good",
        text: p.education.studentLoans <= 0 ? `I paid off the rest of my student loans (${fmtMoney(pay)}). Debt-free!` : `I threw ${fmtMoney(pay)} at my student loans. ${fmtMoney(p.education.studentLoans)} left.`,
        effects: [{ money: -pay }, { stat: "happiness", d: [2, 6] }],
      });
    },
  },
  // ---- clubs, sports, cliques ----
  {
    id: "edu-join-club",
    label: "Join a club",
    emoji: "🧩",
    group: "school-clubs",
    minAge: 11,
    perYear: 2,
    disabled: ({ s, p }) => k12Reason(p) || (CLUBS.some((c) => !clubReason(s, c)) ? false : "No clubs available"),
    run: (ctx) => {
      const { s, p, vars } = ctx;
      const open = CLUBS.filter((c) => !clubReason(s, c));
      const club = open.find((c) => c.id === vars.club) ?? (open.length ? pick(s, open) : undefined);
      if (!club) {
        result(ctx, { title: "Clubs", emoji: "🧩", text: "No club would have me this year." });
        return;
      }
      p.education.clubs.push(club.id);
      p.education.popularity = clamp(p.education.popularity + int(s, 1, 5));
      if (clubsOf(p).length + sportsOf(p).length >= 4) addStress(s, int(s, 4, 8));
      result(ctx, { title: club.name, emoji: club.emoji, tone: "good", text: `I joined the ${club.name}. I now have a reason to stay after school and a group chat I'll mute.`, effects: [{ stat: "happiness", d: [2, 6] }] });
    },
  },
  {
    id: "edu-leave-club",
    label: "Quit a club or team",
    emoji: "👋",
    group: "school-clubs",
    minAge: 11,
    disabled: ({ p }) => k12Reason(p) || (p.education.clubs.length ? false : "Not in any club"),
    run: (ctx) => {
      const { s, p, vars } = ctx;
      if (!p.education.clubs.length) return;
      const id = p.education.clubs.includes(String(vars.club)) ? String(vars.club) : pick(s, p.education.clubs);
      p.education.clubs = p.education.clubs.filter((c) => c !== id);
      const name = id.startsWith("sport:") ? `the ${(sportById(id.slice(6))?.name ?? "sports").toLowerCase()} team` : `the ${CLUBS.find((c) => c.id === id)?.name ?? "club"}`;
      result(ctx, { title: "Quit", emoji: "👋", text: `I quit ${name}. Nobody threw me a goodbye party, which is fair.` });
    },
  },
  {
    id: "edu-tryout",
    label: "Try out for a team",
    emoji: "🏅",
    group: "school-clubs",
    minAge: 11,
    perYear: 2,
    disabled: ({ s, p }) => k12Reason(p) || (SCHOOL_SPORTS.some((x) => !sportReason(s, x)) ? false : "No teams available"),
    run: (ctx) => {
      const { s, p, vars } = ctx;
      const open = SCHOOL_SPORTS.filter((x) => !sportReason(s, x));
      const sp = open.find((x) => x.id === vars.sport) ?? (open.length ? pick(s, open) : undefined);
      if (!sp) {
        result(ctx, { title: "Tryouts", emoji: "🏅", text: "Every team was full this year." });
        return;
      }
      if (chance(s, sportOdds(s, sp))) {
        p.education.clubs.push(`sport:${sp.id}`);
        if (!p.flags.mainSport && sp.pro) p.flags.mainSport = sp.id;
        result(ctx, { title: `${sp.name} team`, emoji: sp.emoji, tone: "good", text: `I made the ${sp.name.toLowerCase()} team! Coach said I "have potential," which is coach for "you'll do."`, effects: [{ stat: "happiness", d: [5, 10] }, { hidden: "athleticism", d: [1, 3] }] });
      } else {
        result(ctx, { title: "Cut", emoji: sp.emoji, tone: "bad", text: `I got cut at ${sp.name.toLowerCase()} tryouts. The list was alphabetical and my name just... wasn't on it.`, effects: [{ stat: "happiness", d: [-8, -3] }] });
      }
    },
  },
  {
    id: "edu-practice",
    label: "Practice harder",
    emoji: "🏋️",
    group: "school-clubs",
    minAge: 11,
    perYear: 1,
    when: ({ p }) => sportsOf(p).length > 0 || !!p.flags.collegeAthlete,
    disabled: ({ p }) => (p.prison ? "Not in prison" : (inK12(p) && sportsOf(p).length) || (isStudent(p) && p.flags.collegeAthlete) ? false : "Not on a team"),
    run: (ctx) => {
      const { s, p } = ctx;
      const captain = !p.flags.teamCaptain && p.hidden.athleticism >= 70 && chance(s, 0.3);
      if (captain) p.flags.teamCaptain = true;
      result(ctx, {
        title: "Practice",
        emoji: "🏋️",
        tone: "good",
        text: captain ? "I ran extra drills until I saw colors. Coach named me team captain!" : "I ran extra drills after practice until my legs filed a complaint.",
        effects: [{ hidden: "athleticism", d: [2, 5] }, { stat: "health", d: [1, 3] }, { stat: "happiness", d: [-2, 2] }],
      });
    },
  },
  {
    id: "edu-join-clique",
    label: "Join a clique",
    emoji: "👥",
    group: "school-clubs",
    minAge: 11,
    perYear: 1,
    disabled: ({ s, p }) => k12Reason(p) || (CLIQUES.some((c) => !cliqueReason(s, c)) ? false : "No clique will have you"),
    run: (ctx) => {
      const { s, p, vars } = ctx;
      const open = CLIQUES.filter((x) => !cliqueReason(s, x));
      const c = open.find((x) => x.id === vars.clique) ?? (open.length ? pick(s, open) : undefined);
      if (!c) {
        result(ctx, { title: "Cliques", emoji: "👥", text: "Every lunch table went silent when I walked up." });
        return;
      }
      if (chance(s, cliqueOdds(s))) {
        p.education.clique = c.id;
        result(ctx, { title: c.name, emoji: c.emoji, tone: "good", text: `I'm officially one of the ${c.name}. There was a secret handshake. I will never be able to explain it.`, effects: [{ stat: "happiness", d: [4, 9] }] });
      } else {
        result(ctx, { title: "Rejected", emoji: c.emoji, tone: "bad", text: `I asked to join the ${c.name}. They voted. It wasn't close.`, effects: [{ stat: "happiness", d: [-18, -8] }] });
      }
    },
  },
  {
    id: "edu-leave-clique",
    label: "Leave my clique",
    emoji: "🚶",
    group: "school-clubs",
    minAge: 11,
    disabled: ({ p }) => k12Reason(p) || (p.education.clique ? false : "Not in a clique"),
    run: (ctx) => {
      const { p } = ctx;
      const c = cliqueById(p.education.clique);
      p.education.clique = undefined;
      result(ctx, { title: "Lone wolf", emoji: "🚶", text: `I left the ${c?.name ?? "clique"}. I eat lunch wherever I want now. Mostly alone.` });
    },
  },
  // ---- university life ----
  {
    id: "edu-uni-party",
    label: "Go to a campus party",
    emoji: "🎉",
    group: "school",
    minAge: 17,
    perYear: 2,
    when: ({ p }) => isStudent(p),
    disabled: ({ p }) => (p.prison ? "Not in prison" : isStudent(p) ? false : "College students only"),
    run: (ctx) => {
      const { s, p } = ctx;
      p.education.grades = clamp(p.education.grades - int(s, 0, 4));
      addStress(s, -int(s, 3, 8));
      if (chance(s, 0.12)) {
        result(ctx, { title: "Campus party", emoji: "🎉", tone: "bad", text: "Campus security broke up the party. I hid in a recycling bin for an hour.", effects: [{ stat: "happiness", d: [-3, 3] }, { stat: "health", d: [-3, 0] }] });
      } else {
        const lines = ["I went to a party at a house that smelled like regret and nachos. Legendary night.", "I danced on a coffee table. Nobody filmed it. I checked.", "I made six new best friends I'll never see again."];
        result(ctx, { title: "Campus party", emoji: "🎉", tone: "good", text: pick(s, lines), effects: [{ stat: "happiness", d: [5, 10] }] });
      }
    },
  },
  {
    id: "edu-greek",
    label: "Rush a frat / sorority",
    emoji: "🏛️",
    group: "school",
    minAge: 17,
    perYear: 1,
    when: ({ p }) => isStudent(p) && !p.flags.eduCC && (p.country === "us" || p.country === "ca"),
    disabled: ({ p }) =>
      p.prison ? "Not in prison" : !isStudent(p) || p.flags.eduCC ? "University students only" : p.country !== "us" && p.country !== "ca" ? "Only at US/Canadian schools" : p.flags.greek ? "Already a member" : false,
    run: (ctx) => {
      const { s, p } = ctx;
      const house = pick(s, ["Kappa Nu Delta", "Sigma Pho Theta", "Omega Lambda Chi", "Zeta Mu Pi", "Gamma Gamma Gamma"]);
      if (chance(s, clamp(0.35 + p.stats.looks / 300 + p.hidden.charisma / 300, 0.1, 0.9))) {
        p.flags.greek = house;
        result(ctx, { title: house, emoji: "🏛️", tone: "good", text: `I got a bid from ${house}! Hazing involved reciting the alphabet backwards while holding a goldfish. Worth it.`, effects: [{ stat: "happiness", d: [6, 12] }] });
      } else {
        result(ctx, { title: "No bid", emoji: "🏛️", tone: "bad", text: `${house} passed on me. Their loss. Their very well-connected loss.`, effects: [{ stat: "happiness", d: [-8, -3] }] });
      }
    },
  },
  {
    id: "edu-change-major",
    label: "Change my major",
    emoji: "🔄",
    group: "school",
    minAge: 18,
    perYear: 1,
    when: ({ p }) => p.education.stage === "university" && !p.flags.eduCC,
    disabled: ({ p }) => (p.prison ? "Not in prison" : p.education.stage !== "university" || p.flags.eduCC ? "University students only" : p.education.yearsInStage > 1 ? "Too late (years 1-2 only)" : false),
    run: (ctx) => {
      const { s, p, vars } = ctx;
      const offered = offeredMajors(s).filter((m) => m.name !== p.education.major && !hasMajor(p, m.name));
      const m = offered.find((x) => x.id === vars.major) ?? (offered.length ? pick(s, offered) : undefined);
      if (!m) return;
      p.education.major = m.name;
      p.education.yearsInStage = 0;
      result(ctx, { title: "New major", emoji: m.emoji, text: `I switched my major to ${m.name}. My advisor sighed so hard the papers moved. The clock restarts.` });
    },
  },
  // ---- per-NPC school interactions ----
  {
    id: "edu-t-suckup",
    label: "Suck up",
    emoji: "🍎",
    group: "school-teacher",
    perYear: 1,
    when: ({ npc }) => npc?.role === "teacher",
    disabled: ({ p, npc }) => (npc?.role !== "teacher" ? "Teachers only" : anySchoolReason(p)),
    run: (ctx) => {
      const { s, p } = ctx;
      if (chance(s, 0.65)) {
        p.education.grades = clamp(p.education.grades + int(s, 2, 5));
        p.education.popularity = clamp(p.education.popularity - int(s, 0, 4));
        result(ctx, { title: "Teacher's pet", emoji: "🍎", tone: "good", text: "I told {npc} {his} class was the highlight of my week. {He} believed me. My grades believed me too.", effects: [{ rel: [5, 12] }] });
      } else {
        result(ctx, { title: "Too obvious", emoji: "🍎", tone: "bad", text: "I complimented {npc}'s tie. {He} wasn't wearing a tie. Awkward.", effects: [{ rel: [-4, 0] }] });
      }
    },
  },
  {
    id: "edu-t-help",
    label: "Ask for extra credit",
    emoji: "✍️",
    group: "school-teacher",
    perYear: 1,
    when: ({ npc }) => npc?.role === "teacher",
    disabled: ({ p, npc }) => (npc?.role !== "teacher" ? "Teachers only" : anySchoolReason(p)),
    run: (ctx) => {
      const { s, p, npc } = ctx;
      if (chance(s, 0.4 + (npc?.relationship ?? 50) / 200)) {
        p.education.grades = clamp(p.education.grades + int(s, 3, 7));
        result(ctx, { title: "Extra credit", emoji: "✍️", tone: "good", text: "{npc} gave me an extra credit essay. I wrote it at 2 a.m. and it was weirdly great.", effects: [{ rel: [2, 6] }] });
      } else {
        result(ctx, { title: "Denied", emoji: "✍️", text: '{npc} said "extra credit is for people who did the regular credit." Brutal.', effects: [{ rel: [-3, 0] }] });
      }
    },
  },
  {
    id: "edu-t-actup",
    label: "Act up in class",
    emoji: "🤪",
    group: "school-teacher",
    perYear: 1,
    when: ({ npc }) => npc?.role === "teacher",
    disabled: ({ p, npc }) => (npc?.role !== "teacher" ? "Teachers only" : anySchoolReason(p)),
    run: (ctx) => {
      const { s, p } = ctx;
      p.education.popularity = clamp(p.education.popularity + int(s, 2, 7));
      if (chance(s, 0.5)) {
        const t = schoolTrouble(s);
        result(ctx, { title: "Class clown", emoji: "🤪", tone: "bad", text: `I did my impression of {npc} during {his} own lecture. The class lost it. So did {npc}. ${t}`, effects: [{ rel: [-15, -8] }] });
      } else {
        result(ctx, { title: "Class clown", emoji: "🤪", tone: "good", text: "I made the whole class laugh while {npc} was writing on the board. {He} never figured out why.", effects: [{ stat: "happiness", d: [3, 7] }] });
      }
    },
  },
  {
    id: "edu-c-study",
    label: "Study together",
    emoji: "📚",
    group: "school-classmate",
    perYear: 1,
    when: ({ npc }) => npc?.role === "classmate",
    disabled: ({ p, npc }) => (npc?.role !== "classmate" ? "Classmates only" : anySchoolReason(p)),
    run: (ctx) => {
      const { s, p, npc } = ctx;
      const helps = (npc?.stats.smarts ?? 50) >= 50;
      if (helps) p.education.grades = clamp(p.education.grades + int(s, 1, 4));
      result(ctx, {
        title: "Study buddy",
        emoji: "📚",
        tone: "good",
        text: helps ? "{npc} and I studied together. {He} actually knew stuff. I absorbed some of it." : "{npc} and I 'studied' together. We watched videos of raccoons for three hours.",
        effects: [{ rel: [5, 12] }, { stat: "happiness", d: [1, 4] }],
      });
    },
  },
  {
    id: "edu-c-copy",
    label: "Copy their homework",
    emoji: "📋",
    group: "school-classmate",
    perYear: 1,
    when: ({ npc }) => npc?.role === "classmate",
    disabled: ({ p, npc }) => (npc?.role !== "classmate" ? "Classmates only" : anySchoolReason(p)),
    run: (ctx) => {
      const { s, p, npc } = ctx;
      if ((npc?.relationship ?? 0) >= 55 && chance(s, 0.75)) {
        p.education.grades = clamp(p.education.grades + int(s, 1, 4));
        result(ctx, { title: "Homework heist", emoji: "📋", tone: "good", text: "{npc} let me copy {his} homework. I changed a few answers so it looked natural. Genius.", effects: [{ hidden: "karma", d: -1 }] });
      } else {
        p.education.popularity = clamp(p.education.popularity - int(s, 1, 4));
        result(ctx, { title: "Denied", emoji: "📋", tone: "bad", text: "I asked {npc} to copy {his} homework. {He} said no and told half the class I asked.", effects: [{ rel: [-8, -3] }] });
      }
    },
  },
  {
    id: "edu-c-prank",
    label: "Prank them",
    emoji: "🪤",
    group: "school-classmate",
    perYear: 1,
    when: ({ npc }) => npc?.role === "classmate",
    disabled: ({ p, npc }) => (npc?.role !== "classmate" ? "Classmates only" : anySchoolReason(p)),
    run: (ctx) => {
      const { s, p } = ctx;
      if (chance(s, 0.6)) {
        p.education.popularity = clamp(p.education.popularity + int(s, 2, 6));
        result(ctx, { title: "Prank", emoji: "🪤", tone: "good", text: "I filled {npc}'s locker with packing peanuts. It took {him} twenty minutes to find {his} backpack.", effects: [{ rel: [-10, -3] }, { stat: "happiness", d: [3, 7] }] });
      } else {
        const t = schoolTrouble(s);
        result(ctx, { title: "Prank backfired", emoji: "🪤", tone: "bad", text: `My prank on {npc} went wrong in front of a hall monitor. ${t}`, effects: [{ rel: [-12, -5] }] });
      }
    },
  },
]);

// Principal / dean popup (queued by "Visit the principal").
registerEvents([
  {
    id: "edu-principal-visit",
    manual: true,
    tag: "School",
    title: "PRINCIPAL'S OFFICE",
    emoji: "🏢",
    text: ({ p }) =>
      isStudent(p)
        ? "I booked a meeting with the dean. The office smelled like old coffee and power. What did I want?"
        : "I walked into the principal's office voluntarily, which has apparently never happened before. What did I want?",
    choices: [
      {
        label: "Pitch a new school holiday",
        emoji: "🎈",
        outcomes: [
          { weight: 1, text: "I pitched 'National Nap Day.' They laughed, then actually approved a half day. Hero status.", tone: "good", effects: [{ fn: ({ p }) => void (p.education.popularity = clamp(p.education.popularity + 10)) }, { stat: "happiness", d: [4, 8] }] },
          { weight: 2, text: "I pitched a new holiday. I was escorted out with a pamphlet about time management.", effects: [{ stat: "happiness", d: [-2, 0] }] },
        ],
      },
      {
        label: "Ask for harder classes",
        emoji: "🧠",
        outcomes: [
          { weight: (c) => (c.p.education.grades >= 70 ? 3 : 1), text: "They moved me into advanced classes. My brain is sweating, but growing.", tone: "good", effects: [{ stat: "smarts", d: [2, 5] }, { stat: "happiness", d: [-3, 0] }] },
          { weight: (c) => (c.p.education.grades >= 70 ? 1 : 3), text: "They looked at my grades and gently suggested I master the regular classes first.", tone: "bad", effects: [{ stat: "happiness", d: [-4, -1] }] },
        ],
      },
      {
        label: "Complain about a teacher",
        emoji: "😤",
        outcomes: [
          { weight: 1, text: "They took my complaint seriously and the teacher had to apologize. Power.", tone: "good", effects: [{ stat: "happiness", d: [3, 6] }] },
          {
            weight: 2,
            text: "They forwarded my complaint straight to the teacher. Our relationship is now 'professional.'",
            tone: "bad",
            effects: [
              {
                fn: ({ s }) => {
                  for (const x of Object.values(s.people)) if (x.role === "teacher") x.relationship = clamp(x.relationship - 8);
                },
              },
            ],
          },
        ],
      },
      {
        label: "Beg for a clean slate",
        emoji: "🙏",
        outcomes: [
          { weight: 2, text: "I apologized for everything I've ever done. They wiped my disciplinary record. I feel reborn.", tone: "good", effects: [{ unflag: "schoolStrikes" }, { stat: "happiness", d: [-4, -1] }] },
          { weight: 1, text: "I begged. They said my record 'speaks for itself.' It said a lot.", effects: [{ stat: "happiness", d: [-5, -2] }] },
        ],
      },
    ],
  },
]);
