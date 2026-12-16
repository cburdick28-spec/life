// Prison & juvenile detention: sentencing (hooks.sendToPrison), the yearly countdown,
// parole, release, and everything you can do from a cell.
import { addStat, clamp, count, createPerson, fmtMoney, hooks, log, peopleByRole } from "@/engine/core";
import { result } from "@/engine/effects";
import { queueEvent } from "@/engine/events";
import { registerActions, registerYearly } from "@/engine/registry";
import { chance, int, pick } from "@/engine/rng";
import type { Ctx, GameState, Player, PrisonState, SchoolStage } from "@/engine/types";

/** yearsLeft value that means "life". */
export const LIFE = 999;
export const SECURITY: PrisonState["security"][] = ["minimum", "medium", "maximum"];

export const isLife = (pr: PrisonState | null | undefined) => !!pr && pr.totalSentence >= LIFE;
export const isJuvie = (p: Player) => !!p.prison && !!p.flags.juvie;

export function addStress(p: Player, d: number) {
  const cur = Number.isFinite(p.stress) ? p.stress : 0;
  p.stress = clamp(cur + d);
}

export const behavior = (p: Player) => (p.flags.prisonBehavior === undefined ? 50 : Number(p.flags.prisonBehavior) || 0);
export function addBehavior(p: Player, d: number) {
  p.flags.prisonBehavior = clamp(behavior(p) + d);
}
export function addRespect(p: Player, d: number) {
  if (p.prison) p.prison.respect = clamp(p.prison.respect + d);
}

export function sentenceLabel(pr: PrisonState): string {
  if (isLife(pr)) return "Life";
  return `${pr.yearsLeft} yr${pr.yearsLeft === 1 ? "" : "s"} left`;
}

const SCHOOL_STAGES: SchoolStage[] = ["preschool", "elementary", "middle", "high", "university", "grad"];

function leaveSchool(s: GameState) {
  const p = s.player;
  const ed = p.education;
  if (!SCHOOL_STAGES.includes(ed.stage)) return;
  if (ed.stage === "university" || ed.stage === "grad") {
    log(s, `🎓 I got kicked out of ${ed.stage === "grad" ? "grad school" : "university"}. Turns out attendance matters.`, "bad");
  } else {
    p.flags.prisonSchool = ed.stage;
    log(s, "🏫 I won't be going back to my old school for a while.", "bad");
  }
  ed.stage = "none";
}

function restoreSchool(s: GameState) {
  const p = s.player;
  const stage = p.flags.prisonSchool;
  delete p.flags.prisonSchool;
  if (typeof stage !== "string") return;
  if (p.age < 19 && !p.education.highSchoolGrad) {
    p.education.stage = stage as SchoolStage;
    log(s, "🏫 I went back to school. Everyone suddenly has a lot of questions.", "neutral");
  } else if (!p.education.highSchoolGrad) {
    p.education.dropout = true;
  }
}

/**
 * The single entry point for locking the player up. Assigned to hooks.sendToPrison,
 * so `{ prison: years, crime }` effects from any pack land here.
 * Adds the criminal record entry itself.
 */
export function sendToPrison(s: GameState, yearsIn: number, crime: string) {
  const p = s.player;
  if (!p.alive) return;
  const label = String(crime || "a crime");
  let years = Math.round(Number(yearsIn) || 0);
  if (years >= LIFE) years = LIFE;
  if (years <= 0) {
    p.criminalRecord.push({ crime: label, age: p.age, sentence: 0 });
    log(s, `⚖️ I got off with probation for ${label}.`, "bad");
    return;
  }
  p.criminalRecord.push({ crime: label, age: p.age, sentence: years });
  addStress(p, 20);
  // already inside: stack the time
  if (p.prison) {
    const pr = p.prison;
    if (years >= LIFE || isLife(pr)) {
      pr.yearsLeft = LIFE;
      pr.totalSentence = LIFE;
      log(s, `⛓️ A new conviction for ${label}. My sentence is now life.`, "bad");
    } else {
      pr.yearsLeft += years;
      pr.totalSentence += years;
      log(s, `⛓️ ${years} more year${years === 1 ? "" : "s"} for ${label}. ${pr.yearsLeft} to go.`, "bad");
    }
    return;
  }
  const juv = p.age < 18;
  const security: PrisonState["security"] = juv ? "minimum" : years >= 15 ? "maximum" : years >= 5 ? "medium" : "minimum";
  p.prison = {
    yearsLeft: years,
    totalSentence: years,
    security,
    crime: label,
    respect: clamp(10 + Math.round(p.hidden.athleticism / 5)),
    escapeAttemptedThisYear: false,
    appealed: false,
  };
  p.flags.prisonBehavior = 50;
  if (juv) p.flags.juvie = true;
  else delete p.flags.juvie;
  delete p.flags.fugitive;
  delete p.flags.fugitiveYears;
  delete p.flags.fugitiveYearsLeft;
  delete p.flags.fugitiveCharge;
  delete p.flags.unsolved;
  delete p.flags.lifeServed;
  p.wanted = 0;
  const where = juv ? "juvenile detention" : `${security}-security prison`;
  if (years >= LIFE) log(s, `⛓️ I was sentenced to life in ${where} for ${label}.`, "major");
  else log(s, `⛓️ I was sent to ${where} for ${years} year${years === 1 ? "" : "s"} for ${label}.`, "major");
  if (p.career) {
    log(s, `💼 I lost my job as ${p.career.title || "an employee"}. Hard to clock in from a cell.`, "bad");
    p.career = null;
  }
  leaveSchool(s);
  // a new roommate
  createPerson(s, {
    role: "cellmate",
    gender: p.gender,
    age: juv ? int(s, Math.max(12, p.age - 1), 17) : int(s, Math.max(18, p.age - 10), p.age + 15),
    relationship: int(s, 25, 60),
    craziness: int(s, 20, 100),
  });
}
hooks.sendToPrison = sendToPrison;

export type ReleaseHow = "served" | "parole" | "appeal" | "escape" | "pardon" | "bribe";

export function releaseFromPrison(s: GameState, how: ReleaseHow) {
  const p = s.player;
  const pr = p.prison;
  if (!pr) return;
  const served = isLife(pr) ? Number(p.flags.lifeServed) || 0 : Math.max(0, pr.totalSentence - pr.yearsLeft);
  const where = p.flags.juvie ? "juvie" : "prison";
  const lines: Record<ReleaseHow, string> = {
    served: `🔓 I was released from ${where} after serving my time. The sky is enormous.`,
    parole: `🔓 I was granted parole after ${served} year${served === 1 ? "" : "s"}. Good behavior pays off.`,
    appeal: "🔓 My conviction was overturned on appeal! I walked out a free person.",
    escape: `🏃 I escaped from ${where}! Now I'm a fugitive.`,
    pardon: "🔓 I was pardoned and released. Somebody up there likes me.",
    bribe: "🔓 A few envelopes changed hands and my paperwork 'cleared early'.",
  };
  if (how === "escape") {
    p.flags.fugitive = true;
    p.flags.fugitiveYears = 0;
    p.flags.fugitiveYearsLeft = isLife(pr) ? 30 : Math.max(1, pr.yearsLeft);
    addStress(p, 15);
  } else {
    p.flags.lastReleaseAge = p.age;
    addStress(p, -15);
  }
  p.prison = null;
  delete p.flags.juvie;
  delete p.flags.prisonBehavior;
  delete p.flags.crewSize;
  delete p.flags.crewLead;
  delete p.flags.lifeServed;
  delete p.flags.lawBooks;
  delete p.flags.contraband;
  log(s, lines[how], how === "escape" ? "major" : "good");
  addStat(s, "happiness", int(s, 8, 20));
  restoreSchool(s);
  // cellmates: good ones become friends, the rest fade out of my life
  for (const c of peopleByRole(s, "cellmate")) {
    if (c.relationship >= 60) {
      c.role = "friend";
      log(s, `My old cellmate ${c.first} and I stayed friends.`, "good");
    } else {
      delete s.people[c.id];
    }
  }
}

// ---------------- yearly ----------------

registerYearly({
  id: "prison",
  order: 60,
  run: (s) => {
    const p = s.player;
    const pr = p.prison;
    if (!pr) return;
    count(s, "prisonYears");
    pr.escapeAttemptedThisYear = false;
    if (pr.appealed && p.age - (Number(p.flags.appealAge) || 0) >= 3) pr.appealed = false;
    addStat(s, "happiness", -int(s, 1, 5));
    addStress(p, int(s, 2, 6));
    // juvie -> adult transfer
    if (p.flags.juvie && p.age >= 18) {
      delete p.flags.juvie;
      if (pr.yearsLeft > 1 || isLife(pr)) {
        log(s, "🚐 I turned 18 in juvie, so they transferred me to an adult prison. Gulp.", "bad");
      }
    }
    if (isLife(pr)) {
      const served = (Number(p.flags.lifeServed) || 0) + 1;
      p.flags.lifeServed = served;
      if (served >= 25 && behavior(p) >= 80 && chance(s, 0.12)) releaseFromPrison(s, "parole");
      return;
    }
    pr.yearsLeft = Math.max(0, pr.yearsLeft - 1);
    if (pr.yearsLeft <= 0) {
      releaseFromPrison(s, "served");
      return;
    }
    const served = pr.totalSentence - pr.yearsLeft;
    if (served >= pr.totalSentence / 2 && behavior(p) >= 70 && chance(s, 0.35)) {
      releaseFromPrison(s, "parole");
      return;
    }
    // a mid-sentence hearing for model inmates (choice popup)
    if (served >= pr.totalSentence / 2 && behavior(p) >= 55 && chance(s, 0.25)) queueEvent(s, "prison-parole-hearing");
  },
});

// ---------------- prison crews ----------------

export const PRISON_CREWS = ["The Laundry Room Lords", "Cell Block Saints", "The Commissary Cartel", "The Quiet Ones", "The Yard Crows", "The Library Card Gang"];
const CREW_ADJ = ["Iron", "Midnight", "Velvet", "Concrete", "Lucky", "Rusty", "Silent", "Neon"];
const CREW_NOUN = ["Spoons", "Wolves", "Lifers", "Bricks", "Moths", "Kings", "Ghosts", "Hornets"];

export const crewSize = (p: Player) => Number(p.flags.crewSize) || 0;

// ---------------- odds (pure, shown in UI) ----------------

const ath01 = (p: Player) => (p.hidden.athleticism - 50) / 50;
const karma01 = (p: Player) => ((clamp(p.hidden.karma) - 50) / 50) * 0.08;

export function escapeOdds(p: Player): number {
  const pr = p.prison;
  if (!pr) return 0;
  const base = pr.security === "minimum" ? 0.45 : pr.security === "medium" ? 0.3 : 0.18;
  const x =
    base + ath01(p) * 0.1 + ((p.stats.smarts - 50) / 50) * 0.08 + karma01(p) - (Number(p.flags.escapeFails) || 0) * 0.02 + escapeTools(p) * 0.06 + (p.prison?.gang ? 0.05 : 0);
  return clamp(x, 0.05, 0.9);
}

/** Contraband that helps an escape (stolen in the workshop). Each = one distraction in the maze. */
export const escapeTools = (p: Player) => Math.min(3, Number(p.flags.escapeTools) || 0);

/** Distractions available in the maze: one free, +1 with a crew, +1 per smuggled tool. */
export function escapeDistractions(p: Player): number {
  return 1 + (p.prison?.gang ? 1 : 0) + escapeTools(p);
}

export function riotOdds(p: Player): { success: number; death: number } {
  const size = crewSize(p);
  const success = clamp(0.15 + size * 0.022 + karma01(p) + ath01(p) * 0.05, 0.05, 0.75);
  const death = clamp(0.06 - size * 0.001, 0.02, 0.06);
  return { success, death };
}

export function bribeCost(pr: PrisonState): number {
  return pr.security === "minimum" ? 3000 : pr.security === "medium" ? 10000 : 25000;
}
export function bribeOdds(p: Player): number {
  return clamp(0.5 + ((p.hidden.charisma - 50) / 50) * 0.15 + karma01(p), 0.1, 0.85);
}

export const APPEAL_TIERS = {
  pd: { label: "Public defender", emoji: "📋", cost: 0, base: 0.08 },
  budget: { label: "Budget appellate lawyer", emoji: "💼", cost: 8000, base: 0.2 },
  top: { label: "Star appellate lawyer", emoji: "🦈", cost: 60000, base: 0.38 },
} as const;
export type AppealTier = keyof typeof APPEAL_TIERS;

export function appealOdds(p: Player, tier: AppealTier): number {
  const pr = p.prison;
  if (!pr) return 0;
  const books = Math.min(10, Number(p.flags.lawBooks) || 0) / 100;
  const violent = /murder|assault|attack|hire/i.test(pr.crime) ? 0.06 : 0;
  return clamp(APPEAL_TIERS[tier].base + books - violent + karma01(p) / 2, 0.02, 0.7);
}

export function fightOdds(p: Player): number {
  return clamp(0.35 + ath01(p) * 0.3 + (p.prison ? p.prison.respect / 400 : 0) + karma01(p) / 2, 0.08, 0.85);
}

export function crewJoinOdds(p: Player): number {
  return clamp(0.35 + (p.prison ? p.prison.respect / 200 : 0) + ath01(p) * 0.1, 0.1, 0.9);
}

export function snitchOdds(p: Player): { cut: number; exposed: number } {
  return { cut: 0.5, exposed: clamp(0.3 - ((p.stats.smarts - 50) / 50) * 0.1 - (p.prison?.gang ? 0 : 0.05), 0.08, 0.5) };
}

/** Apply a failed escape: more time, tighter security. Returns years added and whether security went up. */
export function escapeFailed(s: GameState): { add: number; moved: boolean } {
  const p = s.player;
  delete p.flags.escapeTools;
  const pr = p.prison;
  if (!pr) return { add: 0, moved: false };
  const add = isLife(pr) ? 0 : int(s, 1, 3);
  pr.yearsLeft += add;
  pr.totalSentence += add;
  const i = SECURITY.indexOf(pr.security);
  const moved = i < SECURITY.length - 1 && !p.flags.juvie;
  if (moved) pr.security = SECURITY[i + 1];
  addBehavior(p, -20);
  addRespect(p, 6);
  p.flags.escapeFails = (Number(p.flags.escapeFails) || 0) + 1;
  addStress(p, 10);
  return { add, moved };
}

/** Apply a successful escape. */
export function escapeSucceeded(s: GameState) {
  const p = s.player;
  count(s, "escapes");
  p.flags.notoriety = clamp((Number(p.flags.notoriety) || 0) + 10);
  delete p.flags.escapeFails;
  delete p.flags.escapeTools;
  releaseFromPrison(s, "escape");
}

// ---------------- actions ----------------

const inPrison = (ctx: Ctx): string | false => (!ctx.p.prison ? "Only behind bars" : false);

registerActions([
  {
    id: "prison-smuggle-tool",
    label: "Smuggle Escape Gear",
    emoji: "🪛",
    group: "prison",
    description: "Pocket something useful from the workshop (helps your escape)",
    perYear: 2,
    disabled: (ctx) => inPrison(ctx) || (escapeTools(ctx.p) >= 3 ? "My mattress is full of contraband already" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const caughtChance = clamp(0.25 - ((p.stats.smarts - 50) / 50) * 0.1 - (p.prison?.gang ? 0.08 : 0), 0.05, 0.4);
      if (chance(s, caughtChance)) {
        addBehavior(p, -10);
        result(ctx, {
          title: "SHAKEDOWN",
          emoji: "🔦",
          tone: "bad",
          text: pick(s, [
            "A guard found the spoon I'd sharpened into a key. It was not a key. It was barely a spoon.",
            "Cell search. They confiscated my contraband and my dignity.",
          ]),
          effects: [{ stat: "happiness", d: [-6, -2] }, { stress: 8 }],
        });
        delete p.flags.escapeTools;
        return;
      }
      const item = pick(s, ["a screwdriver", "a guard's spare keycard", "a bag of pepper (for the dogs)", "a homemade smoke bomb", "a map of the vents", "a fake fire alarm trigger"]);
      p.flags.escapeTools = escapeTools(p) + 1;
      result(ctx, {
        title: "CONTRABAND",
        emoji: "🪛",
        tone: "good",
        text: `I smuggled ${item} back to my cell. Escape plan: loading.`,
        effects: [{ stat: "happiness", d: [1, 3] }],
      });
    },
  },
  {
    id: "prison-workout",
    label: "Work Out in the Yard",
    emoji: "🏋️",
    group: "prison",
    description: "Push-ups, pull-ups, intimidating stares",
    perYear: 3,
    disabled: inPrison,
    run: (ctx) => {
      addRespect(ctx.p, int(ctx.s, 1, 4));
      count(ctx.s, "gymVisits");
      result(ctx, {
        title: "YARD TIME",
        emoji: "🏋️",
        text: pick(ctx.s, [
          "I did push-ups until my arms filed a complaint.",
          "I benched a weight bar made of two buckets and a broom handle. Respect earned.",
          "I ran laps around the yard. The yard is small. I ran a lot of laps.",
        ]),
        tone: "good",
        effects: [{ stat: "health", d: [2, 5] }, { hidden: "athleticism", d: [1, 3] }, { stat: "happiness", d: [0, 3] }],
      });
    },
  },
  {
    id: "prison-library",
    label: "Visit the Library",
    emoji: "📚",
    group: "prison",
    description: "Read, study law books, behave",
    perYear: 3,
    disabled: inPrison,
    run: (ctx) => {
      const law = chance(ctx.s, 0.4);
      addBehavior(ctx.p, 4);
      if (law) ctx.p.flags.lawBooks = Math.min(10, (Number(ctx.p.flags.lawBooks) || 0) + 2);
      result(ctx, {
        title: "LIBRARY",
        emoji: "📚",
        text: law
          ? "I read a stack of dusty law books and found a few arguments for my appeal. (Appeal odds up a little.)"
          : pick(ctx.s, ["I read a thick novel about a sailor. I've never seen the sea, but now I miss it.", "I taught myself some algebra. Prison is weird."]),
        tone: "good",
        effects: [{ stat: "smarts", d: [2, 5] }, { stat: "happiness", d: [0, 3] }],
      });
    },
  },
  {
    id: "prison-job",
    label: "Work a Prison Job",
    emoji: "🧺",
    group: "prison",
    description: "Laundry, kitchen, license plates. Pennies an hour.",
    perYear: 1,
    disabled: inPrison,
    run: (ctx) => {
      const pr = ctx.p.prison!;
      const job = pick(ctx.s, ["folding laundry", "scrubbing pots in the kitchen", "stamping license plates", "cutting hair in the barbershop", "mopping the cell block"]);
      const pay = pr.security === "minimum" ? int(ctx.s, 300, 900) : int(ctx.s, 150, 600);
      addBehavior(ctx.p, 6);
      ctx.vars.job = job;
      ctx.vars.pay = fmtMoney(pay);
      result(ctx, { title: "PRISON JOB", emoji: "🧺", text: "I spent the year {job}. Total earnings: {pay}. Don't spend it all at once.", tone: "neutral", effects: [{ money: pay }, { stat: "happiness", d: [-1, 2] }] });
    },
  },
  {
    id: "prison-behave",
    label: "Keep My Head Down",
    emoji: "😇",
    group: "prison",
    description: "Model inmate. Helps parole.",
    perYear: 1,
    disabled: inPrison,
    run: (ctx) => {
      addBehavior(ctx.p, 10);
      result(ctx, { title: "MODEL INMATE", emoji: "😇", text: "I followed every rule, said 'yes, officer' a lot, and stayed out of trouble. The parole board will hear about this.", tone: "good", effects: [{ stat: "happiness", d: [-3, 0] }, { hidden: "karma", d: [1, 2] }] });
    },
  },
  {
    id: "prison-crew-join",
    label: "Join a Crew",
    emoji: "🤝",
    group: "prison",
    description: "Safety in numbers",
    perYear: 1,
    disabled: (ctx) => inPrison(ctx) || (ctx.p.prison?.gang ? "Already in a crew" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const pr = p.prison!;
      const crew = pick(s, PRISON_CREWS);
      ctx.vars.crew = crew;
      if (chance(s, crewJoinOdds(p))) {
        pr.gang = crew;
        p.flags.crewSize = int(s, 6, 22);
        p.flags.crewLead = false;
        addRespect(p, 10);
        addBehavior(p, -5);
        result(ctx, { title: "CREW", emoji: "🤝", text: "{crew} let me in. I now have friends, enemies, and a secret handshake.", tone: "good", effects: [{ stat: "happiness", d: [3, 8] }] });
      } else {
        addRespect(p, -5);
        result(ctx, { title: "REJECTED", emoji: "🤕", text: "I asked to join {crew}. Their answer was a very firm 'no', delivered physically.", tone: "bad", effects: [{ stat: "health", d: [-12, -4] }, { stat: "happiness", d: [-6, -2] }] });
      }
    },
  },
  {
    id: "prison-crew-start",
    label: "Start My Own Crew",
    emoji: "🚩",
    group: "prison",
    description: "Needs respect 30+",
    perYear: 1,
    disabled: (ctx) => inPrison(ctx) || (ctx.p.prison?.gang ? "Already in a crew" : (ctx.p.prison?.respect ?? 0) < 30 ? "Need respect 30+" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const name = `The ${pick(s, CREW_ADJ)} ${pick(s, CREW_NOUN)}`;
      p.prison!.gang = name;
      p.flags.crewSize = int(s, 2, 4);
      p.flags.crewLead = true;
      addRespect(p, 8);
      ctx.vars.crew = name;
      result(ctx, { title: "NEW CREW", emoji: "🚩", text: "I founded {crew}. Membership is small but extremely loyal. Mostly.", tone: "good", effects: [{ stat: "happiness", d: [4, 10] }] });
    },
  },
  {
    id: "prison-crew-recruit",
    label: "Recruit for My Crew",
    emoji: "📣",
    group: "prison",
    description: "Grow the crew (riots need 8+)",
    perYear: 2,
    disabled: (ctx) => inPrison(ctx) || (!ctx.p.flags.crewLead ? "Only crew leaders" : crewSize(ctx.p) >= 40 ? "Crew is maxed out" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const n = int(s, 1, 3) + (p.hidden.charisma >= 60 ? int(s, 0, 2) : 0) + Math.floor((p.prison?.respect ?? 0) / 40);
      p.flags.crewSize = Math.min(40, crewSize(p) + n);
      ctx.vars.n = n;
      ctx.vars.size = crewSize(p);
      result(ctx, { title: "RECRUITING", emoji: "📣", text: "I recruited {n} new members with promises of protection and extra pudding. Crew size: {size}.", tone: "good", effects: [{ stat: "happiness", d: [1, 4] }] });
    },
  },
  {
    id: "prison-riot",
    label: "Start a Riot",
    emoji: "🔥",
    group: "prison",
    description: "Needs a crew of 8+. Chaos is a ladder.",
    perYear: 1,
    disabled: (ctx) => inPrison(ctx) || (!ctx.p.prison?.gang ? "Need a crew" : crewSize(ctx.p) < 8 ? `Crew too small (${crewSize(ctx.p)}/8)` : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const o = riotOdds(p);
      addBehavior(p, -25);
      if (chance(s, o.death)) {
        result(ctx, { title: "RIOT", emoji: "🔥", text: "The riot spun out of control. I didn't make it out.", tone: "bad" });
        hooks.kill(s, "a prison riot");
        return;
      }
      if (chance(s, o.success)) {
        addRespect(p, 20);
        if (chance(s, 0.45)) {
          result(ctx, { title: "RIOT", emoji: "🔥", text: "In the chaos, my crew propped open a service door. I walked right out.", tone: "good" });
          escapeSucceeded(s);
        } else {
          result(ctx, { title: "RIOT", emoji: "🔥", text: "We took the cafeteria for six glorious hours and won better food. Legend status.", tone: "good", effects: [{ stat: "happiness", d: [6, 14] }] });
        }
        return;
      }
      const add = int(s, 1, 4);
      const pr = p.prison!;
      if (!isLife(pr)) {
        pr.yearsLeft += add;
        pr.totalSentence += add;
      }
      p.flags.crewSize = Math.max(0, crewSize(p) - int(s, 2, 5));
      ctx.vars.add = isLife(pr) ? "solitary" : `${add} more year${add === 1 ? "" : "s"}`;
      result(ctx, { title: "RIOT CRUSHED", emoji: "🚨", text: "The guards crushed the riot in minutes. I got {add} and a lot of bruises.", tone: "bad", effects: [{ stat: "health", d: [-25, -10] }, { stat: "happiness", d: [-10, -4] }] });
    },
  },
  {
    id: "prison-bribe",
    label: "Bribe a Guard",
    emoji: "💵",
    group: "prison",
    description: "Cash for a softer sentence",
    perYear: 1,
    disabled: (ctx) => {
      const pr = ctx.p.prison;
      if (!pr) return "Only behind bars";
      return ctx.p.money < bribeCost(pr) ? `Need ${fmtMoney(bribeCost(pr))}` : false;
    },
    run: (ctx) => {
      const { s, p } = ctx;
      const pr = p.prison!;
      const cost = bribeCost(pr);
      ctx.vars.cost = fmtMoney(cost);
      if (chance(s, bribeOdds(p))) {
        if (!isLife(pr) && pr.yearsLeft > 1) {
          const cut = Math.min(pr.yearsLeft - 1, int(s, 1, 2));
          pr.yearsLeft -= cut;
          ctx.vars.what = `${cut} year${cut === 1 ? "" : "s"} vanished from my file`;
        } else if (pr.security !== "minimum") {
          pr.security = SECURITY[SECURITY.indexOf(pr.security) - 1];
          ctx.vars.what = `I got moved to ${pr.security} security`;
        } else {
          ctx.vars.what = "I got a better cell with a window";
        }
        result(ctx, { title: "BRIBE", emoji: "💵", text: "I slipped a guard {cost}. Somehow {what}.", tone: "good", effects: [{ money: -cost }, { stat: "happiness", d: [3, 8] }, { hidden: "karma", d: -3 }] });
        return;
      }
      if (!isLife(pr)) {
        pr.yearsLeft += 1;
        pr.totalSentence += 1;
      }
      addBehavior(p, -15);
      result(ctx, { title: "BRIBE FAILED", emoji: "🚫", text: "The guard took my {cost}, then reported me. Extra time and a very awkward hearing.", tone: "bad", effects: [{ money: -cost }, { stat: "happiness", d: [-8, -3] }] });
    },
  },
  {
    id: "prison-appeal",
    label: "File an Appeal",
    emoji: "⚖️",
    group: "prison",
    description: "A lawyer, a long shot, a way out",
    perYear: 1,
    disabled: (ctx) => {
      const pr = ctx.p.prison;
      if (!pr) return "Only behind bars";
      if (pr.appealed) return "Appeal pending (wait 3 yrs)";
      const tier = (typeof ctx.vars.tier === "string" && ctx.vars.tier in APPEAL_TIERS ? ctx.vars.tier : "pd") as AppealTier;
      return ctx.p.money < APPEAL_TIERS[tier].cost ? `Need ${fmtMoney(APPEAL_TIERS[tier].cost)}` : false;
    },
    run: (ctx) => {
      const { s, p } = ctx;
      const pr = p.prison!;
      const tier = (typeof ctx.vars.tier === "string" && ctx.vars.tier in APPEAL_TIERS ? ctx.vars.tier : "pd") as AppealTier;
      const t = APPEAL_TIERS[tier];
      if (p.money < t.cost) return;
      const odds = appealOdds(p, tier);
      pr.appealed = true;
      p.flags.appealAge = p.age;
      ctx.vars.lawyer = t.label.toLowerCase();
      const costFx = t.cost ? [{ money: -t.cost }] : [];
      if (chance(s, odds)) {
        // overturned: drop the conviction for this sentence
        const i = p.criminalRecord.map((r) => r.crime).lastIndexOf(pr.crime);
        if (i >= 0) p.criminalRecord.splice(i, 1);
        result(ctx, { title: "APPEAL WON", emoji: "⚖️", text: "My {lawyer} found a mistake in my trial. Conviction overturned!", tone: "good", effects: [...costFx, { stat: "happiness", d: [15, 30] }] });
        releaseFromPrison(s, "appeal");
        return;
      }
      result(ctx, { title: "APPEAL DENIED", emoji: "⚖️", text: "My {lawyer} gave it everything. The court gave it nothing. I can try again in 3 years.", tone: "bad", effects: [...costFx, { stat: "happiness", d: [-8, -3] }] });
    },
  },
  {
    id: "prison-snitch",
    label: "Snitch on Inmates",
    emoji: "🐀",
    group: "prison",
    description: "Trade secrets for time off. Risky.",
    perYear: 1,
    disabled: inPrison,
    run: (ctx) => {
      const { s, p } = ctx;
      const pr = p.prison!;
      const o = snitchOdds(p);
      addBehavior(p, 8);
      p.hidden.karma = clamp(p.hidden.karma - 2);
      let cut = 0;
      if (!isLife(pr) && pr.yearsLeft > 1 && chance(s, o.cut)) {
        cut = Math.min(pr.yearsLeft - 1, int(s, 1, 2));
        pr.yearsLeft -= cut;
      }
      ctx.vars.cut = cut ? `The warden shaved ${cut} year${cut === 1 ? "" : "s"} off my sentence.` : "The warden said 'thanks' and nothing else.";
      if (chance(s, o.exposed)) {
        addRespect(p, -25);
        if (pr.gang) {
          delete pr.gang;
          p.flags.crewSize = 0;
          p.flags.crewLead = false;
        }
        result(ctx, { title: "SNITCH", emoji: "🐀", text: "I told the guards about a contraband ring. {cut} Then word got out about who talked. It was a rough week.", tone: "bad", effects: [{ stat: "health", d: [-20, -8] }, { stat: "happiness", d: [-12, -5] }] });
        return;
      }
      result(ctx, { title: "SNITCH", emoji: "🐀", text: "I quietly told the guards about a contraband ring. {cut} Nobody knows it was me.", tone: cut ? "good" : "neutral" });
    },
  },
  {
    id: "prison-fight",
    label: "Pick a Fight",
    emoji: "🥊",
    group: "prison",
    description: "Earn respect the hard way",
    perYear: 2,
    disabled: inPrison,
    run: (ctx) => {
      const { s, p } = ctx;
      const foe = pick(s, ["a guy named Tiny who is not tiny", "the self-appointed king of the TV room", "an inmate who cut in the lunch line", "a loudmouth from cell block C", "the chess champion (sore loser)"]);
      ctx.vars.foe = foe;
      addBehavior(p, -10);
      if (chance(s, fightOdds(p))) {
        addRespect(p, int(s, 8, 18));
        result(ctx, { title: "FIGHT", emoji: "🥊", text: "I squared up with {foe} and won. Nobody cuts in front of me anymore.", tone: "good", effects: [{ stat: "health", d: [-5, 0] }, { stat: "happiness", d: [2, 6] }] });
        return;
      }
      addRespect(p, -4);
      const solitary = chance(s, 0.2);
      result(ctx, {
        title: "FIGHT",
        emoji: "🤕",
        text: solitary ? "I picked a fight with {foe} and lost. Then the guards tossed me in solitary for a month." : "I picked a fight with {foe}. I lost. Badly. My ego needs stitches.",
        tone: "bad",
        effects: [{ stat: "health", d: [-18, -5] }, { stat: "happiness", d: solitary ? [-15, -8] : [-6, -2] }],
      });
    },
  },
  {
    id: "prison-escape",
    label: "Escape",
    emoji: "🏃",
    group: "prison-special",
    description: "One shot per year. Outsmart the guard.",
    perYear: 1,
    disabled: (ctx) => inPrison(ctx) || (ctx.p.prison?.escapeAttemptedThisYear ? "Already tried this year" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const pr = p.prison!;
      pr.escapeAttemptedThisYear = true;
      const played = Number(ctx.vars.played) === 1;
      const won = played ? Number(ctx.vars.won) === 1 : chance(s, escapeOdds(p));
      if (won) {
        result(ctx, { title: "ESCAPE!", emoji: "🏃", text: p.flags.juvie ? "I climbed the fence of juvie and ran until my lungs gave up. I'm out!" : "I slipped past the guard, through the gate and into the night. I'm out!", tone: "good", effects: [{ stat: "happiness", d: [10, 20] }] });
        escapeSucceeded(s);
        return;
      }
      const f = escapeFailed(s);
      const add = f.add ? `${f.add} more year${f.add === 1 ? "" : "s"}` : "a very stern talking-to";
      ctx.vars.what = f.moved ? `${add} and a transfer to ${pr.security} security` : add;
      result(ctx, { title: "CAUGHT", emoji: "🚨", text: "The guard caught me halfway out. I got {what}.", tone: "bad", effects: [{ stat: "happiness", d: [-12, -5] }] });
    },
  },
]);
