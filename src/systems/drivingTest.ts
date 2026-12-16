// Driving test quiz: an original question bank. The engine picks 5 questions (seeded RNG),
// the UI shows them, and the answers come back through an action for grading.
import { shuffle } from "@/engine/rng";
import type { GameState } from "@/engine/types";

export interface RoadQuestion {
  id: string;
  q: string;
  options: string[];
  answer: number;
  emoji: string;
}

export const ROAD_QUESTIONS: RoadQuestion[] = [
  { id: "flash-red", emoji: "🚦", q: "A traffic light is blinking red. What do I do?", options: ["Floor it before it goes solid", "Come to a full stop, then go when it's clear", "Treat it like a green light", "Honk twice and roll through"], answer: 1 },
  { id: "school-bus", emoji: "🚌", q: "A school bus ahead has its red lights flashing and stop arm out. When can I pass?", options: ["When I'm running late", "If I pass on the left really fast", "Not until the lights stop and the arm folds back", "Any time if no kids are visible"], answer: 2 },
  { id: "hydroplane", emoji: "🌧️", q: "My car starts hydroplaning on a wet road. Best move?", options: ["Ease off the gas and keep the wheel steady", "Slam the brakes as hard as possible", "Yank the wheel to one side", "Shift into reverse"], answer: 0 },
  { id: "four-way", emoji: "🛑", q: "Two cars reach a four-way stop at the same moment. Who goes first?", options: ["The louder car", "The car on the left", "Whoever waves first", "The car on the right"], answer: 3 },
  { id: "solid-line", emoji: "〰️", q: "There's a solid line on my side of the center of the road. It means...", options: ["Passing lane ahead", "No passing", "Bike lane", "Speed up"], answer: 1 },
  { id: "siren", emoji: "🚑", q: "An ambulance with lights and sirens is coming up behind me. I should...", options: ["Speed up to stay ahead of it", "Stop right where I am in the lane", "Pull over to the side of the road and stop", "Follow closely so I can get through traffic"], answer: 2 },
  { id: "follow-gap", emoji: "↔️", q: "On a dry highway, how far behind the next car should I stay?", options: ["At least 3 seconds", "Half a car length", "Close enough to read their bumper sticker", "Exactly 1 second"], answer: 0 },
  { id: "lane-change", emoji: "🔀", q: "Before changing lanes I must...", options: ["Just go, mirrors are optional", "Flash my high beams", "Signal, check my mirrors and look over my shoulder", "Brake hard to make room"], answer: 2 },
  { id: "fog", emoji: "🌫️", q: "Driving through thick fog, which lights should I use?", options: ["High beams", "Hazards only, no headlights", "No lights, they just reflect", "Low beams"], answer: 3 },
  { id: "crosswalk", emoji: "🚶", q: "Someone steps into a crosswalk ahead of me. I...", options: ["Stop and let them cross", "Honk so they hurry", "Swerve around them", "Speed up to get past first"], answer: 0 },
  { id: "phone", emoji: "📱", q: "My phone buzzes with a text while I'm driving. I should...", options: ["Reply with one hand", "Read it at the next red light", "Leave it until I'm parked", "Voice-reply while looking at the screen"], answer: 2 },
  { id: "yellow", emoji: "🟡", q: "The light turns yellow and I can stop safely. What now?", options: ["Accelerate through", "Stop", "Stop halfway into the intersection", "Turn on hazards and go"], answer: 1 },
  { id: "merge", emoji: "🛣️", q: "Merging onto a highway, I should...", options: ["Stop at the end of the ramp and wait", "Match the speed of traffic and merge into a gap", "Merge at half the speed limit", "Drive on the shoulder until it clears"], answer: 1 },
  { id: "drowsy", emoji: "😴", q: "I'm getting really sleepy on a long drive. Smartest choice?", options: ["Roll the windows down and push on", "Blast music and keep going", "Pull over somewhere safe and rest", "Drive faster to get there sooner"], answer: 2 },
];

export const DRIVING_QUESTIONS_PER_TEST = 5;
export const DRIVING_PASS_MARK = 4;
export const DRIVING_RETAKE_FEE = 50;

export const questionById = (id: string) => ROAD_QUESTIONS.find((q) => q.id === id);

/** Pick a fresh set of question ids for a test. */
export function pickTestQuestions(s: GameState): string[] {
  return shuffle(s, ROAD_QUESTIONS.map((q) => q.id)).slice(0, DRIVING_QUESTIONS_PER_TEST);
}

/** Grade answers (index per question; -1 / missing = wrong). */
export function gradeDrivingTest(ids: string[], answers: number[]): { correct: number; total: number; passed: boolean } {
  let correct = 0;
  ids.forEach((id, i) => {
    const q = questionById(id);
    if (q && answers[i] === q.answer) correct += 1;
  });
  return { correct, total: ids.length, passed: ids.length > 0 && correct >= Math.min(DRIVING_PASS_MARK, ids.length) };
}

/** Question ids for the test in progress (stored as "id,id,id" in flags). */
export function activeTest(s: GameState): string[] {
  const raw = s.player.flags.drivingTest;
  if (typeof raw !== "string" || !raw) return [];
  return raw.split(",").filter((id) => !!questionById(id));
}

/** Parse an answers string like "1,0,3,2,2". Bad entries become -1. */
export function parseAnswers(raw: unknown, n: number): number[] {
  const parts = typeof raw === "string" ? raw.split(",") : typeof raw === "number" ? [String(raw)] : [];
  return Array.from({ length: n }, (_, i) => {
    const v = Number(parts[i]);
    return Number.isInteger(v) && v >= 0 && v <= 3 ? v : -1;
  });
}
