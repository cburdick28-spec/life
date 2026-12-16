// Life Goals: pick up to 3 ambitions. Hitting one is a big moment (happiness, karma, journal).
// Gives every life a direction, which fixes the "I'm 40 and there's nothing to do" slump.
import { clamp, count, counter, log, netWorth, peopleByRole } from "@/engine/core";
import { registerAchievements, registerEvents, registerYearly } from "@/engine/registry";
import { pick, shuffle } from "@/engine/rng";
import type { ChoiceDef, GameState } from "@/engine/types";

export interface GoalDef {
  id: string;
  name: string;
  emoji: string;
  hint: string;
  check: (s: GameState) => boolean;
}

const kids = (s: GameState) => peopleByRole(s, ["son", "daughter"], false).length;

export const GOALS: GoalDef[] = [
  { id: "millionaire", name: "Become a millionaire", emoji: "💰", hint: "Reach a $1M net worth", check: (s) => netWorth(s) >= 1_000_000 },
  { id: "homeowner", name: "Own my own home", emoji: "🏡", hint: "Buy a house", check: (s) => s.assets.some((a) => a.kind === "house") },
  { id: "degree", name: "Get a university degree", emoji: "🎓", hint: "Graduate university", check: (s) => s.player.education.degrees.length > 0 },
  { id: "family", name: "Raise a family", emoji: "👨‍👩‍👧", hint: "Have 2 or more kids", check: (s) => kids(s) >= 2 },
  { id: "married", name: "Find the one", emoji: "💍", hint: "Get married", check: (s) => peopleByRole(s, "spouse").length > 0 || counter(s, "marriages") > 0 },
  { id: "famous", name: "Become famous", emoji: "🌟", hint: "Reach 60% fame", check: (s) => s.player.fame.fame >= 60 },
  { id: "travel", name: "See the world", emoji: "🌍", hint: "Take 5 vacations", check: (s) => counter(s, "vacations") >= 5 },
  { id: "expat", name: "Live abroad", emoji: "🧳", hint: "Emigrate to another country", check: (s) => counter(s, "emigrations") >= 1 },
  { id: "fit", name: "Get in peak shape", emoji: "💪", hint: "Hit 95% health as an adult", check: (s) => s.player.age >= 18 && s.player.stats.health >= 95 },
  { id: "master", name: "Master a craft", emoji: "🥇", hint: "Reach Expert (70+) in a hobby", check: (s) => Object.values(s.player.hobbies ?? {}).some((v) => v >= 70) },
  { id: "boss", name: "Be the boss", emoji: "💼", hint: "Get promoted 3 times", check: (s) => counter(s, "promotions") >= 3 },
  { id: "founder", name: "Start a business", emoji: "🚀", hint: "Own a business", check: (s) => s.assets.some((a) => a.kind === "business") },
  { id: "saint", name: "Be a genuinely good person", emoji: "😇", hint: "Reach 90 karma", check: (s) => s.player.hidden.karma >= 90 },
  { id: "philanthropist", name: "Give back", emoji: "🤝", hint: "Donate $50,000", check: (s) => counter(s, "donated") >= 50_000 },
  { id: "old", name: "Live to 90", emoji: "🎂", hint: "Reach age 90", check: (s) => s.player.age >= 90 },
  { id: "retire-early", name: "Retire early", emoji: "🏖️", hint: "Retire before 55", check: (s) => s.player.retired && s.player.age < 55 },
  { id: "champion", name: "Win at something", emoji: "🏆", hint: "Win 3 hobby competitions", check: (s) => counter(s, "competitionsWon") >= 3 },
  { id: "pets", name: "Animal person", emoji: "🐾", hint: "Have 3 pets at once", check: (s) => peopleByRole(s, "pet").length >= 3 },
];

export const MAX_GOALS = 3;
export const goalById = (id: string) => GOALS.find((g) => g.id === id);

export function goalsOf(s: GameState) {
  return s.player.goals ?? { active: [], done: [] };
}

export function addGoal(s: GameState, id: string) {
  const g = goalById(id);
  const cur = goalsOf(s);
  if (!g || cur.active.includes(id) || cur.done.includes(id) || cur.active.length >= MAX_GOALS) return;
  s.player.goals = { active: [...cur.active, id], done: [...cur.done] };
  log(s, `🎯 New life goal: ${g.name.toLowerCase()}.`, "major");
  // already true? celebrate right away
  checkGoals(s);
}

export function dropGoal(s: GameState, id: string) {
  const cur = goalsOf(s);
  s.player.goals = { active: cur.active.filter((x) => x !== id), done: [...cur.done] };
}

/** Called after every action and birthday (via game.finalize). */
export function checkGoals(s: GameState) {
  const cur = s.player.goals;
  if (!cur || !cur.active.length || !s.player.alive) return;
  for (const id of [...cur.active]) {
    const g = goalById(id);
    if (!g) continue;
    let ok = false;
    try {
      ok = g.check(s);
    } catch {
      ok = false;
    }
    if (!ok) continue;
    s.player.goals = { active: s.player.goals!.active.filter((x) => x !== id), done: [...s.player.goals!.done, id] };
    s.player.stats.happiness = clamp(s.player.stats.happiness + 15);
    s.player.hidden.karma = clamp(s.player.hidden.karma + 3);
    s.player.stress = clamp((s.player.stress ?? 0) - 15);
    count(s, "goalsDone");
    log(s, `🎯 LIFE GOAL COMPLETE: ${g.name}! ${pick(s, ["I actually did it.", "Younger me would lose their mind.", "Cross that off the list.", "Worth every second."])}`, "major", { deltas: { happiness: 15 } });
    s.notices.push({ title: "Life goal complete!", text: `${g.emoji} ${g.name}. Pick a new goal from the menu.`, emoji: "🎯", tone: "major", deltas: { happiness: 15 } });
  }
}

/** At 16 the game asks you what you want out of life. */
registerEvents([
  {
    id: "goals-coming-of-age",
    tag: "Life",
    title: "WHAT DO I WANT?",
    emoji: "🎯",
    minAge: 16,
    maxAge: 30,
    manual: true,
    when: ({ p }) => !p.goals || p.goals.active.length + p.goals.done.length === 0,
    text: "Lying awake at night, I started thinking about what I actually want out of life. One thing stands out above everything else…",
    choices: [0, 1, 2, 3].map(
      (i): ChoiceDef => ({
        label: "{goal" + i + "}",
        emoji: "🎯",
        outcomes: [{ text: "I made a promise to myself.", tone: "good", effects: [{ fn: (ctx) => addGoal(ctx.s, String(ctx.vars["goalid" + i] ?? "")) }] }],
      }),
    ),
  },
]);

/** Fill the choice labels with 4 random goals (done once, when the popup is queued). */
registerYearly({
  id: "goals-prompt",
  order: 84,
  run: (s) => {
    const p = s.player;
    if (p.age < 16 || p.prison || (p.goals && p.goals.active.length + p.goals.done.length > 0) || s.eventHistory["goals-coming-of-age"] !== undefined) return;
    const picks = shuffle(s, GOALS).slice(0, 4);
    const vars: Record<string, string> = {};
    picks.forEach((g, i) => {
      vars["goal" + i] = `${g.name} (${g.hint.toLowerCase()})`;
      vars["goalid" + i] = g.id;
    });
    s.eventHistory["goals-coming-of-age"] = p.age;
    s.queue.push({ uid: `goals-${p.age}`, eventId: "goals-coming-of-age", vars });
  },
});

registerAchievements([
  { id: "goal-1", name: "Goal Getter", emoji: "🎯", description: "Complete a life goal.", check: (s) => counter(s, "goalsDone") >= 1 },
  { id: "goal-5", name: "Bucket List", emoji: "📝", description: "Complete 5 life goals in one life.", check: (s) => (s.player.goals?.done.length ?? 0) >= 5 },
]);
