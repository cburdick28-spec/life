// Seeded weekly challenges. Everyone gets the same challenge AND the same starting life each week,
// so friends can race the identical birth. Every past challenge stays playable (free archive).
import { counter, netWorth, peopleByRole } from "@/engine/core";
import type { GameState } from "@/engine/types";

export interface ChallengeTask {
  id: string;
  label: string;
  check: (s: GameState) => boolean;
}

export interface ChallengeDef {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
  tasks: ChallengeTask[];
}

const hasJob = (re: RegExp) => (s: GameState) => !!s.player.career && re.test(s.player.career.title);
const kids = (s: GameState) => peopleByRole(s, ["son", "daughter"], false).length;

export const CHALLENGES: ChallengeDef[] = [
  {
    id: "white-coat",
    name: "White Coat",
    emoji: "🥼",
    blurb: "Become a doctor and keep it together.",
    tasks: [
      { id: "grad", label: "Graduate high school", check: (s) => s.player.education.highSchoolGrad },
      { id: "md", label: "Earn a medical degree", check: (s) => s.player.education.degrees.some((d) => /MD|Medic/i.test(d)) },
      { id: "doc", label: "Work as a doctor or surgeon", check: hasJob(/doctor|surgeon|physician/i) },
      { id: "kids", label: "Have 2 children", check: (s) => kids(s) >= 2 },
    ],
  },
  {
    id: "rags-to-riches",
    name: "Rags to Riches",
    emoji: "💸",
    blurb: "Start poor, die loaded.",
    tasks: [
      { id: "job", label: "Get a full-time job", check: (s) => !!s.player.career && !s.player.career.partTime },
      { id: "house", label: "Own a house", check: (s) => s.assets.some((a) => a.kind === "house") },
      { id: "mil", label: "Reach a $1M net worth", check: (s) => netWorth(s) >= 1_000_000 },
      { id: "10mil", label: "Reach a $10M net worth", check: (s) => netWorth(s) >= 10_000_000 },
    ],
  },
  {
    id: "outlaw-run",
    name: "Outlaw Run",
    emoji: "🤠",
    blurb: "Crime pays. Until it doesn't.",
    tasks: [
      { id: "crimes", label: "Commit 5 crimes", check: (s) => counter(s, "crimes") >= 5 },
      { id: "prison", label: "Go to prison", check: (s) => counter(s, "prisonYears") >= 1 || !!s.player.prison },
      { id: "escape", label: "Escape from prison", check: (s) => counter(s, "escapes") >= 1 },
      { id: "boss", label: "Lead a crime family", check: (s) => !!s.player.flags.crimeBoss },
    ],
  },
  {
    id: "big-family",
    name: "Cheaper by the Dozen",
    emoji: "👨‍👩‍👧‍👦",
    blurb: "Fill a minivan. Then another one.",
    tasks: [
      { id: "marry", label: "Get married", check: (s) => counter(s, "marriages") >= 1 || peopleByRole(s, "spouse").length > 0 },
      { id: "kids4", label: "Have 4 children", check: (s) => kids(s) >= 4 },
      { id: "adopt", label: "Adopt a child", check: (s) => counter(s, "kidsAdopted") >= 1 },
      { id: "grand", label: "Have a grandchild", check: (s) => peopleByRole(s, ["grandson", "granddaughter"], false).length >= 1 },
    ],
  },
  {
    id: "star-power",
    name: "Star Power",
    emoji: "🌟",
    blurb: "Get famous. Stay famous.",
    tasks: [
      { id: "followers", label: "Reach 100,000 followers", check: (s) => s.player.fame.followers >= 100_000 },
      { id: "verified", label: "Get verified", check: (s) => s.player.fame.verified },
      { id: "fame", label: "Reach 80% fame", check: (s) => s.player.fame.fame >= 80 },
      { id: "rich", label: "Earn a $5M net worth", check: (s) => netWorth(s) >= 5_000_000 },
    ],
  },
  {
    id: "globe",
    name: "Globetrotter",
    emoji: "🌍",
    blurb: "See the world, then move to it.",
    tasks: [
      { id: "vac3", label: "Take 3 vacations", check: (s) => counter(s, "vacations") >= 3 },
      { id: "move", label: "Emigrate to a new country", check: (s) => counter(s, "emigrations") >= 1 },
      { id: "license", label: "Get a driver's license", check: (s) => s.player.driversLicense },
      { id: "80", label: "Live to 80", check: (s) => s.player.age >= 80 },
    ],
  },
  {
    id: "zen",
    name: "Zen Master",
    emoji: "🧘",
    blurb: "Live long, live calm, live kind.",
    tasks: [
      { id: "karma", label: "Reach 90 karma", check: (s) => s.player.hidden.karma >= 90 },
      { id: "happy", label: "Hit 100% happiness as an adult", check: (s) => s.player.age >= 18 && s.player.stats.happiness >= 100 },
      { id: "gym", label: "Hit the gym 20 times", check: (s) => counter(s, "gymVisits") >= 20 },
      { id: "100", label: "Live to 100", check: (s) => s.player.age >= 100 },
    ],
  },
  {
    id: "menagerie",
    name: "Menagerie",
    emoji: "🦁",
    blurb: "Every animal deserves a home. Yours.",
    tasks: [
      { id: "pet", label: "Own a pet", check: (s) => peopleByRole(s, "pet").length >= 1 },
      { id: "pets3", label: "Own 3 pets at once", check: (s) => peopleByRole(s, "pet").length >= 3 },
      { id: "farm", label: "Own a house", check: (s) => s.assets.some((a) => a.kind === "house") },
      { id: "vet", label: "Work as a vet or zookeeper", check: hasJob(/vet|zoo/i) },
    ],
  },
  {
    id: "power-hungry",
    name: "Power Hungry",
    emoji: "🏛️",
    blurb: "Run for office. Win. Keep winning.",
    tasks: [
      { id: "degree", label: "Earn a university degree", check: (s) => s.player.education.degrees.length >= 1 },
      { id: "office", label: "Hold political office", check: (s) => s.player.career?.track === "politics" },
      { id: "fame", label: "Reach 50% fame", check: (s) => s.player.fame.fame >= 50 },
      { id: "clean", label: "Never get a criminal record", check: (s) => s.player.age >= 40 && s.player.criminalRecord.length === 0 },
    ],
  },
  {
    id: "dynasty",
    name: "Dynasty",
    emoji: "🌳",
    blurb: "Three generations, one family fortune.",
    tasks: [
      { id: "kid", label: "Have a child", check: (s) => kids(s) >= 1 || s.legacy.generation >= 2 },
      { id: "gen2", label: "Play as your child", check: (s) => s.legacy.generation >= 2 },
      { id: "gen3", label: "Play as your grandchild", check: (s) => s.legacy.generation >= 3 },
      { id: "mil", label: "Reach a $1M net worth", check: (s) => netWorth(s) >= 1_000_000 },
    ],
  },
];

/** Monday-based week number since epoch → stable for everyone in the same week. */
export function weekIndex(d: Date): number {
  const ms = d.getTime() + 3 * 86400000; // shift so weeks start on Monday
  return Math.floor(ms / (7 * 86400000));
}

export function challengeForWeek(week: number): ChallengeDef {
  return CHALLENGES[((week % CHALLENGES.length) + CHALLENGES.length) % CHALLENGES.length];
}

export function seedForChallenge(id: string, week: number): number {
  let h = 2166136261;
  for (const ch of `${id}:${week}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export const challengeById = (id: string) => CHALLENGES.find((c) => c.id === id);

/** Update progress on the state (call inside step/finalize). */
export function progressChallenge(s: GameState) {
  if (!s.challenge) return;
  const def = challengeById(s.challenge.id);
  if (!def) return;
  for (const t of def.tasks) {
    if (s.challenge.done.includes(t.id)) continue;
    let ok = false;
    try {
      ok = t.check(s);
    } catch {
      ok = false;
    }
    if (ok) {
      s.challenge.done.push(t.id);
      s.notices.push({ title: "Challenge progress", text: `✅ ${t.label} (${s.challenge.done.length}/${def.tasks.length})`, emoji: def.emoji, tone: "good" });
      if (s.challenge.done.length === def.tasks.length) {
        s.notices.push({ title: "Challenge complete!", text: `You finished "${def.name}". Legendary.`, emoji: "🏆", tone: "major" });
      }
    }
  }
}
