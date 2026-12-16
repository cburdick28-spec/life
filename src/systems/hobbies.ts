// Hobbies & skills: practice something for years, get genuinely good, then compete or cash in.
// Skill (0-100) lives in p.hobbies. Skills fade a little in years you don't practice.
import { addMoney, clamp, count, counter, fmtMoney, log } from "@/engine/core";
import { result } from "@/engine/effects";
import { karmaTilt } from "@/engine/events";
import { registerActions, registerAchievements, registerYearly } from "@/engine/registry";
import { chance, int, pick } from "@/engine/rng";
import type { Ctx, GameState, HiddenKey, Player, StatKey } from "@/engine/types";
import { countryById } from "@/engine/world";

export interface HobbyDef {
  id: string;
  name: string;
  emoji: string;
  minAge: number;
  /** one-time cost to get started (gear, lessons) */
  startCost: number;
  /** what practicing improves */
  boosts: { stat?: StatKey; hidden?: HiddenKey; d: [number, number] }[];
  /** talents that make you learn faster */
  talents: string[];
  practice: string[];
  compete: { name: string; emoji: string; win: string; lose: string };
  /** how you make money once you're great (skill 70+) */
  side: { name: string; perYear: [number, number] };
  milestones: [string, string, string, string];
}

export const HOBBIES: HobbyDef[] = [
  {
    id: "guitar",
    name: "Guitar",
    emoji: "🎸",
    minAge: 7,
    startCost: 150,
    boosts: [{ stat: "happiness", d: [1, 4] }, { hidden: "charisma", d: [0, 2] }],
    talents: ["Musical"],
    practice: ["I practiced chords until my fingertips filed for divorce.", "I learned a riff. I played it 400 times. My neighbors know it too now.", "I tuned my guitar for 20 minutes and played for 5. Progress."],
    compete: { name: "Open mic night", emoji: "🎤", win: "I crushed the open mic. A stranger bought me a drink and called me 'the real deal'.", lose: "I froze at the open mic and played the same chord for three minutes. Avant-garde, technically." },
    side: { name: "gigs & lessons", perYear: [2000, 18000] },
    milestones: ["I can play three chords and one sad song.", "I can actually play songs people recognize.", "People stop and listen when I play.", "I'm a genuinely great guitarist. Strangers cry. In a good way."],
  },
  {
    id: "piano",
    name: "Piano",
    emoji: "🎹",
    minAge: 5,
    startCost: 400,
    boosts: [{ stat: "smarts", d: [1, 3] }, { stat: "happiness", d: [0, 3] }],
    talents: ["Musical", "Genius"],
    practice: ["Scales. So many scales.", "I played a piece without looking at my hands once. Then I looked and ruined it.", "I practiced until the metronome started to sound like a heartbeat."],
    compete: { name: "Piano recital", emoji: "🎼", win: "Standing ovation at the recital. My hands are legally weapons now.", lose: "I skipped a whole page at the recital. Nobody noticed except everyone." },
    side: { name: "recitals & lessons", perYear: [3000, 22000] },
    milestones: ["I can play 'Chopsticks' with confidence.", "I can sight-read simple pieces.", "I play at weddings now. Other people's.", "I'm a concert-level pianist."],
  },
  {
    id: "painting",
    name: "Painting",
    emoji: "🎨",
    minAge: 5,
    startCost: 120,
    boosts: [{ stat: "happiness", d: [1, 4] }, { stat: "smarts", d: [0, 1] }],
    talents: ["Artistic"],
    practice: ["I painted a bowl of fruit. The fruit looks worried.", "I painted a sunset. It looks like a sunset. Huge.", "I tried abstract art. It's either genius or a spill."],
    compete: { name: "Gallery show", emoji: "🖼️", win: "A gallery sold three of my paintings. Someone called my work 'brave'.", lose: "Nobody bought anything at the gallery. One guy used my painting as a backdrop for a selfie." },
    side: { name: "commissions & prints", perYear: [1500, 30000] },
    milestones: ["My stick figures have personality now.", "My paintings are fridge-worthy (other people's fridges).", "People commission my work.", "Museums are starting to notice me."],
  },
  {
    id: "writing",
    name: "Writing",
    emoji: "✍️",
    minAge: 8,
    startCost: 0,
    boosts: [{ stat: "smarts", d: [1, 3] }, { stat: "happiness", d: [0, 2] }],
    talents: ["Genius", "Comedic"],
    practice: ["I wrote 2,000 words. 1,900 of them were deleted. The 100 left are gold.", "I wrote a short story about a lighthouse keeper's cat. It made me cry.", "Writer's block. I stared at a blank page for an hour and called it research."],
    compete: { name: "Writing contest", emoji: "🏆", win: "I won a short story contest! The prize money is small but the bragging is enormous.", lose: "My story got rejected with a form letter. I've framed it. Character building." },
    side: { name: "freelance & royalties", perYear: [1000, 40000] },
    milestones: ["I finished a whole short story.", "Strangers enjoy my writing on purpose.", "I'm working on a novel. A real one.", "I'm a published, respected author."],
  },
  {
    id: "coding",
    name: "Coding",
    emoji: "💻",
    minAge: 9,
    startCost: 300,
    boosts: [{ stat: "smarts", d: [2, 4] }, { stat: "health", d: [-1, 0] }],
    talents: ["Genius", "Entrepreneurial"],
    practice: ["I spent six hours debugging. The bug was a missing semicolon. I am at peace.", "I built a little game. It crashes when you win. Feature.", "I automated my homework. Then I spent longer automating it than doing it."],
    compete: { name: "Hackathon", emoji: "🏁", win: "My team won the hackathon on four hours of sleep and pure spite.", lose: "Our hackathon demo crashed live. The judges were kind. Too kind." },
    side: { name: "freelance apps", perYear: [5000, 60000] },
    milestones: ["I wrote 'Hello World' and felt like a god.", "I can build small apps that actually work.", "Companies want to hire me for side projects.", "I'm an elite programmer. I dream in code."],
  },
  {
    id: "cooking",
    name: "Cooking",
    emoji: "🍳",
    minAge: 8,
    startCost: 100,
    boosts: [{ stat: "health", d: [1, 3] }, { stat: "happiness", d: [1, 3] }],
    talents: ["Artistic"],
    practice: ["I made pasta from scratch. My kitchen looks like a flour bomb went off.", "I nailed a soufflé. Then I opened the oven too early. RIP.", "I cooked dinner for everyone and nobody got sick. Chef's kiss."],
    compete: { name: "Cooking competition", emoji: "👨‍🍳", win: "I won the cooking competition. The judge took a second bite. A SECOND bite.", lose: "My dish was 'interesting', according to the judges. That's not a compliment." },
    side: { name: "catering & supper clubs", perYear: [2000, 25000] },
    milestones: ["I can make more than toast.", "Friends invite themselves over for dinner.", "My cooking is restaurant-quality.", "I'm a legendary home chef."],
  },
  {
    id: "chess",
    name: "Chess",
    emoji: "♟️",
    minAge: 6,
    startCost: 30,
    boosts: [{ stat: "smarts", d: [1, 4] }, { hidden: "discipline", d: [0, 2] }],
    talents: ["Genius"],
    practice: ["I studied openings. I now know eight ways to lose quickly.", "I played online until 3 a.m. My rating went up 4 points.", "I beat my uncle at chess. He flipped the board. Victory."],
    compete: { name: "Chess tournament", emoji: "🏆", win: "I won the local chess tournament without blundering my queen once.", lose: "I lost in the first round to a 9-year-old. She didn't even look up." },
    side: { name: "tournaments & coaching", perYear: [1000, 30000] },
    milestones: ["I know how the horse moves.", "I can beat most people I know.", "I have a real tournament rating.", "I'm a chess master. People fear my opening."],
  },
  {
    id: "photography",
    name: "Photography",
    emoji: "📷",
    minAge: 10,
    startCost: 500,
    boosts: [{ stat: "happiness", d: [1, 3] }, { stat: "smarts", d: [0, 2] }],
    talents: ["Artistic"],
    practice: ["I took 400 photos of a pigeon. One of them is incredible.", "I learned about the rule of thirds. Now I can't unsee it.", "Golden hour shoot. I got a sunburn and a masterpiece."],
    compete: { name: "Photo contest", emoji: "🏅", win: "My photo won a contest and got printed in a magazine!", lose: "My entry got 'honorable mention'. That's the participation trophy of photography." },
    side: { name: "shoots & stock photos", perYear: [2000, 35000] },
    milestones: ["My photos are in focus now. Mostly.", "People ask me to shoot their events.", "My work gets published.", "I'm a renowned photographer."],
  },
  {
    id: "dance",
    name: "Dancing",
    emoji: "💃",
    minAge: 5,
    startCost: 200,
    boosts: [{ stat: "health", d: [1, 4] }, { stat: "looks", d: [0, 2] }, { hidden: "athleticism", d: [0, 2] }],
    talents: ["Athletic", "Charismatic"],
    practice: ["I practiced a routine in my room until the downstairs neighbor banged on the ceiling. In rhythm.", "Dance class. I'm the one who goes left when everyone goes right.", "I nailed a spin and immediately fell over. Half credit."],
    compete: { name: "Dance battle", emoji: "🕺", win: "I won a dance battle. The crowd chanted my name. Well, 'that guy'. Close enough.", lose: "I slipped mid-battle. I turned it into a worm. It was not enough." },
    side: { name: "performances & classes", perYear: [1500, 20000] },
    milestones: ["I can dance without looking like I'm being electrocuted.", "I'm the best dancer at every wedding.", "I perform on stage.", "I'm an elite dancer."],
  },
  {
    id: "garden",
    name: "Gardening",
    emoji: "🌱",
    minAge: 6,
    startCost: 60,
    boosts: [{ stat: "happiness", d: [1, 4] }, { stat: "health", d: [0, 2] }],
    talents: [],
    practice: ["I grew a tomato. One. I've named it and I'll never eat it.", "I weeded for three hours. The weeds will be back. I'll be ready.", "My sunflowers are taller than me. I feel threatened and proud."],
    compete: { name: "Giant vegetable fair", emoji: "🎃", win: "My pumpkin won first prize at the county fair. It weighed more than me.", lose: "My zucchini lost to a man who has clearly made a deal with dark forces." },
    side: { name: "farmers market stall", perYear: [800, 9000] },
    milestones: ["I kept a plant alive for a whole year.", "My garden feeds my family a few times a week.", "Neighbors ask for my secret.", "My garden is a local landmark."],
  },
  {
    id: "skate",
    name: "Skateboarding",
    emoji: "🛹",
    minAge: 8,
    startCost: 120,
    boosts: [{ hidden: "athleticism", d: [1, 3] }, { stat: "happiness", d: [1, 3] }, { stat: "health", d: [-2, 1] }],
    talents: ["Athletic"],
    practice: ["I landed a kickflip. Then I didn't land the next 40.", "I practiced at the skate park. My knees are now 40% scab.", "I filmed a trick for 3 hours. The final clip is 2 seconds long. Worth it."],
    compete: { name: "Skate contest", emoji: "🏆", win: "I won the local skate contest with a trick I've never landed before.", lose: "I bailed on every trick at the contest. The crowd respected the commitment." },
    side: { name: "sponsorship", perYear: [1000, 25000] },
    milestones: ["I can ride without falling. Usually.", "I can land real tricks.", "I got a local sponsor.", "I'm a legend at every skate park in the city."],
  },
  {
    id: "gaming",
    name: "Competitive Gaming",
    emoji: "🎮",
    minAge: 8,
    startCost: 400,
    boosts: [{ stat: "happiness", d: [1, 3] }, { stat: "smarts", d: [0, 1] }, { stat: "health", d: [-1, 0] }],
    talents: ["Genius"],
    practice: ["I grinded ranked for 9 hours. Same rank. Different person.", "I practiced aim drills until my mouse begged for mercy.", "I watched pros play and took notes. I am now unbeatable in theory."],
    compete: { name: "Esports tournament", emoji: "🏆", win: "My team won an online tournament. We have merch now. Three shirts.", lose: "We got knocked out in the first round. Lag. It was definitely lag." },
    side: { name: "streaming & tournaments", perYear: [1000, 50000] },
    milestones: ["I stopped getting yelled at by teammates.", "I'm in the top ranks of my game.", "I get invited to real tournaments.", "I'm a pro-level gamer with fans."],
  },
];

export const hobbyById = (id: string) => HOBBIES.find((h) => h.id === id);

export function skillOf(p: Player, id: string): number {
  return Math.round(p.hobbies?.[id] ?? -1);
}

export function hasHobby(p: Player, id: string): boolean {
  return (p.hobbies?.[id] ?? -1) >= 0;
}

export function skillTier(skill: number): string {
  if (skill >= 90) return "Master";
  if (skill >= 70) return "Expert";
  if (skill >= 45) return "Skilled";
  if (skill >= 20) return "Hobbyist";
  return "Beginner";
}

/** How much one practice session improves skill (diminishing near the top). */
export function practiceGain(p: Player, h: HobbyDef, skill: number): [number, number] {
  const talent = p.talent && h.talents.includes(p.talent) ? 1.6 : 1;
  const disc = 0.7 + p.hidden.discipline / 200; // 0.7..1.2
  const room = 1 - skill / 115;
  const lo = Math.max(1, Math.round(3 * talent * disc * room));
  const hi = Math.max(lo + 1, Math.round(8 * talent * disc * room));
  return [lo, hi];
}

/** Odds of winning the hobby's competition. */
export function competeOdds(p: Player, id: string): number {
  const sk = skillOf(p, id);
  if (sk < 0) return 0;
  return clamp(Math.round((sk / 100) * 70 + (p.hidden.charisma - 50) / 10 + (p.hidden.karma - 50) / 20 + 5), 3, 90) / 100;
}

export const COMPETE_MIN = 35;
export const SIDE_MIN = 70;

function setSkill(p: Player, id: string, v: number) {
  p.hobbies = { ...(p.hobbies ?? {}), [id]: clamp(v) };
}

const blocked = (ctx: Ctx): string | false => (ctx.p.prison ? "Not from a cell" : false);

/** Engine: start a hobby. */
export function startHobby(s: GameState, id: string) {
  const p = s.player;
  const h = hobbyById(id);
  if (!h || hasHobby(p, id) || p.prison || p.age < h.minAge) return;
  const cost = p.age < 18 ? 0 : h.startCost;
  if (p.money < cost) return;
  addMoney(s, -cost);
  setSkill(p, id, 2);
  count(s, "hobbiesStarted");
  log(s, `${h.emoji} I took up ${h.name.toLowerCase()}.${cost ? ` The gear cost me ${fmtMoney(cost)}.` : p.age < 18 ? " My parents paid for the gear." : ""}`, "good", { money: cost ? -cost : undefined });
  s.notices.push({ title: `New hobby: ${h.name}`, text: "Practice to level up. At 35+ you can compete, at 70+ it can pay.", emoji: h.emoji, tone: "good" });
}

export function quitHobby(s: GameState, id: string) {
  const h = hobbyById(id);
  if (!h || !s.player.hobbies) return;
  const next = { ...s.player.hobbies };
  delete next[id];
  s.player.hobbies = next;
  log(s, `I gave up ${h.name.toLowerCase()}. My ${h.emoji} gathers dust now.`);
}

registerActions([
  {
    id: "hobby-practice",
    label: "Practice",
    emoji: "🔁",
    group: "hobby",
    description: "Level up a hobby (4x per year per hobby)",
    when: (ctx) => typeof ctx.vars.hobby === "string" || Object.keys(ctx.p.hobbies ?? {}).length > 0,
    disabled: (ctx) => {
      const b = blocked(ctx);
      if (b) return b;
      const id = String(ctx.vars.hobby ?? Object.keys(ctx.p.hobbies ?? {})[0] ?? "");
      if (!hasHobby(ctx.p, id)) return "Pick up a hobby first";
      return (ctx.s.yearCounters[`hobby:${id}`] ?? 0) >= 4 ? "Practiced enough this year" : false;
    },
    run: (ctx) => {
      const { s, p } = ctx;
      const id = String(ctx.vars.hobby ?? Object.keys(p.hobbies ?? {})[0] ?? "");
      const h = hobbyById(id);
      if (!h || !hasHobby(p, id)) return;
      if ((s.yearCounters[`hobby:${id}`] ?? 0) >= 4) return;
      s.yearCounters[`hobby:${id}`] = (s.yearCounters[`hobby:${id}`] ?? 0) + 1;
      p.flags[`practiced:${id}`] = 1;
      const before = skillOf(p, id);
      const [lo, hi] = practiceGain(p, h, before);
      const after = clamp(before + int(s, lo, hi));
      setSkill(p, id, after);
      count(s, "practiceSessions");
      const effects = h.boosts.map((b) => (b.stat ? { stat: b.stat, d: b.d } : { hidden: b.hidden!, d: b.d }));
      result(ctx, { title: `${h.name} practice`, emoji: h.emoji, text: pick(s, h.practice), tone: "good", effects: [...effects, { stress: -3 }] });
      // milestones at 20 / 45 / 70 / 90
      const marks = [20, 45, 70, 90];
      marks.forEach((m, i) => {
        if (before < m && after >= m) {
          log(s, `⭐ ${h.milestones[i]} (${h.name}: ${skillTier(after)})`, "major");
          s.notices.push({ title: `${h.name}: ${skillTier(after)}!`, text: h.milestones[i], emoji: "⭐", tone: "major" });
          if (m >= 70) s.player.stats.happiness = clamp(s.player.stats.happiness + 5);
        }
      });
    },
  },
  {
    id: "hobby-compete",
    label: "Compete",
    emoji: "🏆",
    group: "hobby",
    description: "Enter a competition (once a year per hobby)",
    when: (ctx) => typeof ctx.vars.hobby === "string" || Object.keys(ctx.p.hobbies ?? {}).length > 0,
    disabled: (ctx) => {
      const b = blocked(ctx);
      if (b) return b;
      const id = String(ctx.vars.hobby ?? Object.keys(ctx.p.hobbies ?? {})[0] ?? "");
      if (!hasHobby(ctx.p, id)) return "Pick up a hobby first";
      if (skillOf(ctx.p, id) < COMPETE_MIN) return `Skill ${COMPETE_MIN}+`;
      return (ctx.s.yearCounters[`compete:${id}`] ?? 0) >= 1 ? "Already competed this year" : false;
    },
    run: (ctx) => {
      const { s, p } = ctx;
      const id = String(ctx.vars.hobby ?? Object.keys(p.hobbies ?? {})[0] ?? "");
      const h = hobbyById(id);
      if (!h || skillOf(p, id) < COMPETE_MIN || (s.yearCounters[`compete:${id}`] ?? 0) >= 1) return;
      s.yearCounters[`compete:${id}`] = 1;
      const odds = clamp(competeOdds(p, id) * karmaTilt(s, "good"), 0.03, 0.92);
      const sk = skillOf(p, id);
      if (chance(s, odds)) {
        const prize = Math.round((sk >= 85 ? int(s, 5000, 50000) : sk >= 60 ? int(s, 800, 8000) : int(s, 100, 1500)) * Math.max(0.5, countryById(p.country).wealth));
        count(s, "competitionsWon");
        setSkill(p, id, sk + int(s, 1, 4));
        result(ctx, {
          title: h.compete.name,
          emoji: h.compete.emoji,
          tone: "good",
          text: `${h.compete.win} Prize: ${fmtMoney(prize)}.`,
          effects: [{ money: prize }, { stat: "happiness", d: [6, 14] }, { fame: sk >= 85 ? [2, 6] : [0, 2] }, { followers: sk >= 70 ? [500, 15000] : [0, 300] }],
        });
      } else {
        result(ctx, { title: h.compete.name, emoji: h.compete.emoji, tone: "bad", text: h.compete.lose, effects: [{ stat: "happiness", d: [-6, -1] }, { stress: 4 }] });
      }
    },
  },
]);

registerYearly({
  id: "hobbies",
  order: 82,
  run: (s) => {
    const p = s.player;
    if (!p.hobbies) return;
    for (const [id, sk] of Object.entries(p.hobbies)) {
      const h = hobbyById(id);
      if (!h) continue;
      // skills fade a little if you skipped practice during the year that just ended
      const practicedLastYear = Number(p.flags[`practiced:${id}`]) === 1;
      if (!practicedLastYear && sk > 10 && !p.prison) setSkill(p, id, sk - int(s, 1, 3));
      delete p.flags[`practiced:${id}`];
      // side income for experts
      if (!p.prison && sk >= SIDE_MIN && p.age >= 16) {
        const [lo, hi] = h.side.perYear;
        const scale = (sk - SIDE_MIN) / (100 - SIDE_MIN);
        const pay = Math.round((lo + (hi - lo) * scale) * Math.max(0.4, countryById(p.country).wealth) * (0.7 + int(s, 0, 60) / 100));
        if (pay > 0) {
          addMoney(s, pay);
          count(s, "hobbyIncome", pay);
          log(s, `${h.emoji} My ${h.name.toLowerCase()} ${h.side.name} brought in ${fmtMoney(pay)} this year.`, "good", { money: pay });
        }
      }
    }
  },
});

registerAchievements([
  { id: "hobby-start", name: "New Hobby", emoji: "🧩", description: "Take up a hobby.", check: (s) => counter(s, "hobbiesStarted") >= 1 },
  { id: "hobby-expert", name: "Expert", emoji: "⭐", description: "Reach 70 skill in a hobby.", check: (s) => Object.values(s.player.hobbies ?? {}).some((v) => v >= 70) },
  { id: "hobby-master", name: "Master of One", emoji: "🥇", description: "Reach 95 skill in a hobby.", check: (s) => Object.values(s.player.hobbies ?? {}).some((v) => v >= 95) },
  { id: "renaissance", name: "Renaissance Soul", emoji: "🎭", description: "Get 3 hobbies to 50+.", check: (s) => Object.values(s.player.hobbies ?? {}).filter((v) => v >= 50).length >= 3 },
  { id: "champion", name: "Champion", emoji: "🏆", description: "Win 5 hobby competitions.", check: (s) => counter(s, "competitionsWon") >= 5 },
]);
