// Politics: school board → mayor → governor → head of state. Campaigns with visible odds, elections,
// approval, term limits, comedic policies. Strictly apolitical: every party and policy is fictional.
// Owned by the Careers builder (see CLAUDE.md).
import { clamp, count, fmtMoney, log } from "@/engine/core";
import { result } from "@/engine/effects";
import { queueEvent } from "@/engine/events";
import { registerActions, registerEvents, registerYearly } from "@/engine/registry";
import { chance, int, pick } from "@/engine/rng";
import type { GameState, Player } from "@/engine/types";
import { countryById } from "@/engine/world";
import { endCareer, payNet, registerTrack, startTrack } from "./career";
import { isFugitive } from "./crime";
import { addStress, hasDegree, hasFelony, isStudent, majorsHeld, scaled, an } from "./education";

export interface OfficeDef {
  id: string;
  title: string;
  minAge: number;
  term: number;
  /** salary in USD before country scaling */
  salary: number;
  /** campaign budgets (USD before scaling): shoestring / standard / war chest */
  budgets: [number, number, number];
  emoji: string;
}
export const OFFICES: OfficeDef[] = [
  { id: "board", title: "School Board Member", minAge: 18, term: 4, salary: 22_000, budgets: [1_000, 8_000, 40_000], emoji: "🏫" },
  { id: "mayor", title: "Mayor", minAge: 25, term: 4, salary: 115_000, budgets: [20_000, 120_000, 600_000], emoji: "🏙️" },
  { id: "governor", title: "Governor", minAge: 30, term: 4, salary: 175_000, budgets: [200_000, 1_500_000, 6_000_000], emoji: "🏛️" },
  { id: "head", title: "President", minAge: 35, term: 4, salary: 400_000, budgets: [2_000_000, 20_000_000, 80_000_000], emoji: "🎖️" },
];
export const officeById = (id: unknown) => OFFICES.find((o) => o.id === id);
export const officeIndex = (id: unknown) => OFFICES.findIndex((o) => o.id === id);
/** "President" in republics, "Prime Minister" in monarchies. */
export function officeTitle(s: GameState, o: OfficeDef): string {
  if (o.id === "head") return countryById(s.player.country).monarchy ? "Prime Minister" : "President";
  if (o.id === "governor" && !["us", "br", "mx", "ar", "au", "in", "ng"].includes(s.player.country)) return "Regional Governor";
  return o.title;
}

export const PARTIES = [
  { id: "sandwich", name: "The Sensible Sandwich Party", emoji: "🥪" },
  { id: "moderate", name: "Party of Moderate Enthusiasm", emoji: "😐" },
  { id: "weekend", name: "Coalition for Longer Weekends", emoji: "🛌" },
  { id: "bookclub", name: "The Independent Thinkers' Book Club", emoji: "📚" },
  { id: "middlelane", name: "The Middle Lane Movement", emoji: "🛣️" },
  { id: "dogs", name: "Dogs Deserve Better Alliance", emoji: "🐕" },
] as const;
export const partyById = (id: unknown) => PARTIES.find((x) => x.id === id);

export const POLICIES = [
  "Declare Friday afternoons a national nap time",
  "Fund a giant statue of a local pigeon",
  "Replace all parking meters with tip jars",
  "Ban reply-all emails in government offices",
  "Make potholes a protected historic landmark",
  "Install hold music in every public building",
  "Give every library a resident cat",
  "Require public fountains to dispense lemonade on Tuesdays",
  "Rename the main bridge after my childhood dog",
  "Put free sunscreen at every beach and bus stop",
  "Make Mondays optional on a trial basis",
  "Plant a tree for every pothole that gets fixed",
  "Mandate high-fives at city council meetings",
  "Build a second, slightly nicer town hall next to the first one",
];

export const BUDGET_LABELS = ["Shoestring", "Standard", "War chest"] as const;

const highest = (p: Player) => (p.flags.highestOffice === undefined ? -1 : Number(p.flags.highestOffice));

/** Why the player can't run for this office (false = can run). */
export function runReason(s: GameState, o: OfficeDef): string | false {
  const p = s.player;
  if (p.prison) return "Not from a cell";
  if (isFugitive(p)) return "Wanted by the police";
  if (p.flags.campaignOffice) return "Already campaigning";
  if (p.age < o.minAge) return `Age ${o.minAge}+`;
  if (isStudent(p)) return "Finish school first";
  const idx = officeIndex(o.id);
  if (p.career?.track === "politics") {
    const cur = officeIndex(p.career.meta.office);
    if (idx <= cur) return "Already hold this or higher";
    const left = Number(p.career.meta.termLeft) || 0;
    if (left > 1) return `Finish your term first (${left} yrs left)`;
  }
  const held = Math.max(highest(p), p.career?.track === "politics" ? officeIndex(p.career.meta.office) : -1);
  if (idx >= 1 && held < idx - 1) {
    const lawPath = idx === 1 && (hasDegree(p, "JD") || majorsHeld(p).includes("Political Science"));
    if (!lawPath) return `Serve as ${OFFICES[idx - 1].title} first${idx === 1 ? " (or hold a JD / Political Science degree)" : ""}`;
  }
  if (idx >= 1 && !p.education.highSchoolGrad) return "High school diploma or GED";
  if (Number(p.flags[`termsAs_${o.id}`]) >= 2) return "Term-limited (2 terms max)";
  return false;
}

export function campaignCost(s: GameState, o: OfficeDef, budget: number): number {
  return scaled(s, o.budgets[clamp(Math.round(budget), 0, 2)]);
}

/** Win chance (0..1). Pure. `budget` 0-2. */
export function electionOdds(s: GameState, o: OfficeDef, budget = 1, bonus = 0): number {
  const p = s.player;
  const idx = officeIndex(o.id);
  let c = 0.32 - idx * 0.06;
  c += (p.hidden.charisma - 50) / 220;
  c += (p.stats.smarts - 50) / 450;
  c += (p.stats.looks - 50) / 600;
  c += p.fame.fame / 300;
  c += clamp(budget, 0, 2) * 0.1;
  c += bonus;
  if (p.career?.track === "politics") c += ((Number(p.career.meta.approval) || 50) - 50) / 200;
  else if (p.flags.lastApproval !== undefined) c += (Number(p.flags.lastApproval) - 50) / 300;
  if (p.criminalRecord.length) c -= hasFelony(p) ? 0.25 : 0.1;
  if (p.hidden.karma < 25) c -= 0.05;
  return clamp(c, 0.03, 0.92);
}

/** Start a campaign; the election is decided at the next birthday. */
export function launchCampaign(s: GameState, officeId: string, budget: number, partyId?: string): boolean {
  const p = s.player;
  const o = officeById(officeId);
  if (!o) return false;
  const why = runReason(s, o);
  const cost = campaignCost(s, o, budget);
  if (why || p.money < cost) {
    s.notices.push({ title: "Campaign", emoji: "🗳️", text: why || `Need ${fmtMoney(cost)} for that budget`, tone: "neutral" });
    return false;
  }
  const party = partyById(partyId) ?? pick(s, PARTIES);
  p.money -= cost;
  p.flags.campaignOffice = o.id;
  p.flags.campaignBudget = clamp(Math.round(budget), 0, 2);
  p.flags.campaignParty = party.id;
  p.flags.campaignBonus = 0;
  addStress(s, int(s, 4, 10));
  result(
    { s, p, vars: {} },
    {
      title: "Campaign launched",
      emoji: "🗳️",
      tone: "major",
      text: `I'm running for ${officeTitle(s, o)} with ${party.name}!${cost > 0 ? ` I put ${fmtMoney(cost)} into the campaign.` : ""} Election day is next year. Current odds: ${Math.round(electionOdds(s, o, budget) * 100)}%.`,
    },
  );
  queueEvent(s, "pol-debate");
  return true;
}

function leaveOffice(s: GameState, line: string) {
  const p = s.player;
  const c = p.career;
  if (!c || c.track !== "politics") return;
  p.flags.lastApproval = Number(c.meta.approval) || 50;
  endCareer(s, "quit");
  log(s, line, "neutral");
}

function winOffice(s: GameState, o: OfficeDef) {
  const p = s.player;
  const idx = officeIndex(o.id);
  const party = partyById(p.flags.campaignParty);
  if (p.career?.track === "politics") {
    p.flags.lastApproval = Number(p.career.meta.approval) || 50;
  } else if (p.career) {
    endCareer(s, "replaced", `I resigned as ${an(p.career.title)} to take office.`);
  }
  startTrack(s, "politics", {
    title: officeTitle(s, o),
    company: o.id === "board" ? `${p.city} School Board` : o.id === "mayor" ? `City of ${p.city}` : o.id === "governor" ? "Governor's Office" : `Government of ${countryById(p.country).name}`,
    salary: scaled(s, o.salary),
    level: idx,
    performance: 55,
    meta: { office: o.id, approval: int(s, 48, 62), termLeft: o.term, party: party?.name ?? "Independent", policies: 0 },
  });
  p.flags.highestOffice = Math.max(highest(p), idx);
  p.flags[`termsAs_${o.id}`] = (Number(p.flags[`termsAs_${o.id}`]) || 0) + 1;
  count(s, "promotions");
  count(s, "electionsWon");
}

/** Yearly (order 31): decide pending elections. */
function politicsYear(s: GameState) {
  const p = s.player;
  const officeId = p.flags.campaignOffice;
  if (officeId === undefined) return;
  const o = officeById(officeId);
  const budget = Number(p.flags.campaignBudget) || 0;
  const bonus = Number(p.flags.campaignBonus) || 0;
  delete p.flags.campaignOffice;
  delete p.flags.campaignBudget;
  delete p.flags.campaignBonus;
  if (!o) return;
  if (p.prison) {
    log(s, `My campaign for ${officeTitle(s, o)} ended when I went to prison. My yard signs are collectors' items now.`, "bad");
    return;
  }
  const odds = electionOdds(s, o, budget, bonus);
  const pct = int(s, 40, 60);
  if (chance(s, odds)) {
    winOffice(s, o);
    log(s, `🗳️ I WON the election for ${officeTitle(s, o)} with ${Math.max(pct, 51)}% of the vote!`, "major");
  } else {
    p.flags.electionsLost = (Number(p.flags.electionsLost) || 0) + 1;
    const mine = Math.min(pct, 49);
    log(s, `🗳️ I lost the race for ${officeTitle(s, o)}, ${mine}% to ${100 - mine}%. My concession speech was gracious and very short.`, "bad");
  }
}

registerYearly({ id: "politics", order: 31, run: politicsYear });

/** First office the player could run for right now (for odds on the grid). */
export const nextOffice = (s: GameState) => OFFICES.find((o) => !runReason(s, o));

registerTrack({
  id: "politics",
  name: "Politics",
  emoji: "🏛️",
  blurb: "School board → mayor → governor → head of state",
  hint: "18+ for school board. Each office unlocks the next.",
  startReason: (s) => (nextOffice(s) ? false : runReason(s, OFFICES[0]) || "No office available right now"),
  startOdds: (s) => electionOdds(s, nextOffice(s) ?? OFFICES[0], 1),
  startAction: "pol-run",
  startLabel: "Run for office",
  group: "track:politics",
  yearly: (s) => {
    const p = s.player;
    const c = p.career!;
    const o = officeById(c.meta.office) ?? OFFICES[0];
    c.yearsInRole += 1;
    c.yearsTotal += 1;
    count(s, "yearsWorked");
    let approval = Number(c.meta.approval) || 50;
    approval = clamp(approval + int(s, -7, 3) + (Number(c.meta.effort) || 0) * 2);
    c.meta.effort = 0;
    c.meta.approval = approval;
    c.performance = approval;
    addStress(s, int(s, 2, 2 + officeIndex(o.id) * 2));
    payNet(s, c.salary, (net) => `My salary as ${c.title} was ${fmtMoney(net)} after taxes.`);
    if (approval <= 15 && chance(s, 0.3)) {
      leaveOffice(s, `With ${approval}% approval, I was recalled from office. Even my mom signed the petition.`);
      return;
    }
    const left = (Number(c.meta.termLeft) || 1) - 1;
    c.meta.termLeft = left;
    if (left > 0) {
      if (chance(s, 0.2)) queueEvent(s, "pol-crisis");
      return;
    }
    const terms = Number(p.flags[`termsAs_${o.id}`]) || 1;
    if (terms >= 2) {
      leaveOffice(s, `My second term as ${c.title} ended. Term limits! I left office with ${approval}% approval.`);
      return;
    }
    if (chance(s, clamp(approval / 100 + 0.1, 0.05, 0.95))) {
      p.flags[`termsAs_${o.id}`] = terms + 1;
      c.meta.termLeft = o.term;
      log(s, `🗳️ I was re-elected as ${c.title} with ${approval}% approval!`, "major");
    } else {
      leaveOffice(s, `I lost my re-election bid as ${c.title}. The voters wanted someone with fewer pigeon statues.`);
    }
  },
  bars: (s) => [{ label: "Approval", value: Number(s.player.career?.meta.approval) || 0, emoji: "👍" }],
  info: (s) => {
    const m = s.player.career?.meta ?? {};
    return [`${m.party ?? "Independent"}`, `Term: ${Number(m.termLeft) || 0} yrs left · Policies passed: ${Number(m.policies) || 0}`];
  },
  order: 8,
});

const inOffice = (p: Player) => p.career?.track === "politics";
const officeReason = (p: Player) => (p.prison ? "Not from a cell" : !inOffice(p) ? "Office holders only" : false);
function approve(p: Player, d: number) {
  if (p.career?.track === "politics") {
    p.career.meta.approval = clamp((Number(p.career.meta.approval) || 50) + d);
    p.career.performance = Number(p.career.meta.approval);
  }
}
function campaignBonus(p: Player, d: number) {
  p.flags.campaignBonus = (Number(p.flags.campaignBonus) || 0) + d;
}

registerActions([
  {
    id: "pol-run",
    label: "Run for office",
    emoji: "🗳️",
    group: "special",
    minAge: 18,
    perYear: 1,
    description: "Pick an office and a budget",
    disabled: ({ s }) => (nextOffice(s) ? false : runReason(s, OFFICES[0]) || "No office available"),
    run: ({ s, vars }) => {
      const open = OFFICES.filter((o) => !runReason(s, o));
      const o = open.find((x) => x.id === vars.office) ?? open[0];
      if (!o) return;
      let budget = vars.budget === undefined ? 0 : clamp(Math.round(Number(vars.budget) || 0), 0, 2);
      while (budget > 0 && s.player.money < campaignCost(s, o, budget)) budget -= 1;
      launchCampaign(s, o.id, budget, typeof vars.party === "string" ? vars.party : undefined);
    },
  },
  {
    id: "pol-canvass",
    label: "Knock on doors",
    emoji: "🚪",
    group: "campaign",
    perYear: 2,
    when: ({ p }) => !!p.flags.campaignOffice,
    disabled: ({ p }) => (p.prison ? "Not from a cell" : p.flags.campaignOffice ? false : "Not campaigning"),
    run: (ctx) => {
      const { s, p } = ctx;
      const good = chance(s, 0.65);
      campaignBonus(p, good ? 0.04 : -0.01);
      result(
        ctx,
        good
          ? { title: "Canvassing", emoji: "🚪", tone: "good", text: "I knocked on 200 doors. 30 people listened, 4 offered me lemonade, 1 dog bit me. Net positive." }
          : { title: "Canvassing", emoji: "🚪", tone: "bad", text: "I knocked on doors all day. Someone yelled at me about a pothole from 1994. I promised to fix it.", effects: [{ stat: "happiness", d: [-4, -1] }] },
      );
    },
  },
  {
    id: "pol-babies",
    label: "Work the county fair",
    emoji: "🎡",
    group: "campaign",
    perYear: 1,
    when: ({ p }) => !!p.flags.campaignOffice,
    disabled: ({ p }) => (p.prison ? "Not from a cell" : p.flags.campaignOffice ? false : "Not campaigning"),
    run: (ctx) => {
      const { s, p } = ctx;
      const good = chance(s, 0.7);
      campaignBonus(p, good ? 0.05 : -0.02);
      result(
        ctx,
        good
          ? { title: "County fair", emoji: "🎡", tone: "good", text: "I judged a pie contest, petted a prize pig and rode a mechanical bull for democracy. Polls ticked up." }
          : { title: "County fair", emoji: "🎡", tone: "bad", text: "I got launched off the mechanical bull on live local news. The clip has 2 million views." },
      );
    },
  },
  {
    id: "pol-attack-ad",
    label: "Run an attack ad",
    emoji: "📺",
    group: "campaign",
    perYear: 1,
    when: ({ p }) => !!p.flags.campaignOffice,
    disabled: ({ s, p }) => (p.prison ? "Not from a cell" : !p.flags.campaignOffice ? "Not campaigning" : p.money < scaled(s, 5_000) ? `Need ${fmtMoney(scaled(s, 5_000))}` : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const good = chance(s, 0.5);
      campaignBonus(p, good ? 0.08 : -0.05);
      result(
        ctx,
        good
          ? { title: "Attack ad", emoji: "📺", tone: "good", text: "My ad revealed my opponent once returned a library book three years late. They're finished.", effects: [{ money: -scaled(s, 5_000) }, { hidden: "karma", d: -3 }] }
          : { title: "Attack ad", emoji: "📺", tone: "bad", text: "My attack ad backfired. Turns out the library book was about grief. I look like a monster.", effects: [{ money: -scaled(s, 5_000) }, { hidden: "karma", d: -3 }] },
      );
    },
  },
  {
    id: "pol-speech",
    label: "Give a speech",
    emoji: "🎤",
    group: "track:politics",
    perYear: 2,
    when: ({ p }) => inOffice(p),
    disabled: ({ p }) => officeReason(p),
    run: (ctx) => {
      const { s, p } = ctx;
      if (p.career) p.career.meta.effort = (Number(p.career.meta.effort) || 0) + 1;
      if (chance(s, 0.4 + p.hidden.charisma / 250)) {
        approve(p, int(s, 3, 8));
        result(ctx, { title: "Speech", emoji: "🎤", tone: "good", text: pick(s, ["I gave a speech so moving that a reporter put down his sandwich.", "I gave a rousing speech about sidewalks. People clapped. For sidewalks!"]) });
      } else {
        approve(p, -int(s, 2, 6));
        result(ctx, { title: "Speech", emoji: "🎤", tone: "bad", text: pick(s, ["My teleprompter froze and I improvised a ten-minute story about my cousin's boat.", "I mispronounced the name of the place I govern. Twice."]) });
      }
    },
  },
  {
    id: "pol-policy",
    label: "Sign a policy",
    emoji: "✒️",
    group: "track:politics",
    perYear: 2,
    when: ({ p }) => inOffice(p),
    disabled: ({ p }) => officeReason(p),
    run: (ctx) => {
      const { s, p, vars } = ctx;
      const policy = typeof vars.policy === "string" && POLICIES.includes(vars.policy) ? vars.policy : pick(s, POLICIES);
      if (p.career) p.career.meta.policies = (Number(p.career.meta.policies) || 0) + 1;
      const d = int(s, -8, 12);
      approve(p, d);
      const verdict = d >= 4 ? "Voters loved it." : d >= 0 ? "Voters shrugged in approval." : "Voters did not love it. There were signs. Angry signs.";
      result(ctx, { title: "New policy", emoji: "✒️", tone: d >= 0 ? "good" : "bad", text: `I signed a policy to ${policy.charAt(0).toLowerCase()}${policy.slice(1)}. ${verdict} (Approval ${d >= 0 ? "+" : ""}${d})` });
    },
  },
  {
    id: "pol-presser",
    label: "Hold a press conference",
    emoji: "🎙️",
    group: "track:politics",
    perYear: 1,
    when: ({ p }) => inOffice(p),
    disabled: ({ p }) => officeReason(p),
    run: (ctx) => {
      const { s, p } = ctx;
      const d = int(s, -5, 7);
      approve(p, d);
      result(ctx, {
        title: "Press conference",
        emoji: "🎙️",
        tone: d >= 0 ? "good" : "bad",
        text: d >= 0 ? "I answered every question at the press conference without saying anything at all. Masterful." : "A reporter asked me a simple question and I answered a completely different one. Live.",
        effects: [{ fame: [0, 2] }],
      });
    },
  },
  {
    id: "pol-ribbon",
    label: "Cut a ribbon",
    emoji: "✂️",
    group: "track:politics",
    perYear: 1,
    when: ({ p }) => inOffice(p),
    disabled: ({ p }) => officeReason(p),
    run: (ctx) => {
      const { s, p } = ctx;
      approve(p, int(s, 1, 4));
      result(ctx, { title: "Ribbon cutting", emoji: "✂️", tone: "good", text: `I cut the ribbon at ${pick(s, ["a new dog park", "the world's slowest escalator", "a fully renovated public restroom", "a roundabout nobody asked for"])} with giant scissors. Peak public service.` });
    },
  },
  {
    id: "pol-bribe",
    label: "Accept a 'donation'",
    emoji: "💼",
    group: "track:politics",
    perYear: 1,
    when: ({ p }) => inOffice(p),
    disabled: ({ p }) => officeReason(p),
    run: (ctx) => {
      const { s, p } = ctx;
      const lvl = Math.max(0, officeIndex(p.career?.meta.office));
      const amount = scaled(s, int(s, 10, 50) * 1000 * Math.pow(6, lvl));
      if (chance(s, 0.25)) {
        approve(p, -int(s, 20, 35));
        result(ctx, { title: "Scandal!", emoji: "💼", tone: "bad", text: "I took a briefcase of cash from a 'concerned citizen.' The citizen was a journalist. It's on every front page.", effects: [{ record: "bribery" }, { hidden: "karma", d: -8 }, { stat: "happiness", d: [-12, -5] }] });
      } else {
        result(ctx, { title: "Donation", emoji: "💼", text: `A developer 'donated' ${fmtMoney(amount)} to my 'library fund.' The library is my boat.`, effects: [{ money: amount }, { hidden: "karma", d: -6 }] });
      }
    },
  },
  {
    id: "pol-resign",
    label: "Resign from office",
    emoji: "🏳️",
    group: "track:politics",
    when: ({ p }) => inOffice(p),
    disabled: ({ p }) => officeReason(p),
    run: (ctx) => {
      const { s, p } = ctx;
      const title = p.career?.title ?? "office";
      leaveOffice(s, `I resigned as ${title}. I said I want to spend more time with my family. My family has questions.`);
      addStress(s, -15);
      s.notices.push({ title: "Resigned", emoji: "🏳️", text: `I stepped down as ${title}.`, tone: "neutral" });
    },
  },
]);

registerEvents([
  {
    id: "pol-debate",
    manual: true,
    tag: "Campaign",
    title: "THE DEBATE",
    emoji: "🎙️",
    when: ({ p }) => !!p.flags.campaignOffice,
    text: "It's debate night. My opponent just accused me of 'not caring enough about bridges.' The moderator turns to me.",
    choices: [
      {
        label: "Deliver a zinger",
        emoji: "⚡",
        outcomes: [
          { weight: (c) => 1 + c.p.hidden.charisma / 50, text: "I said the only bridge my opponent ever built was to nowhere. The crowd went feral. Polls jumped.", tone: "good", effects: [{ fn: ({ p }) => campaignBonus(p, 0.08) }] },
          { weight: 1, text: "My zinger came out as 'you're a bridge.' Nobody knows what I meant. Including me.", tone: "bad", effects: [{ fn: ({ p }) => campaignBonus(p, -0.05) }] },
        ],
      },
      {
        label: "Talk policy details",
        emoji: "📊",
        outcomes: [
          { weight: (c) => 1 + c.p.stats.smarts / 50, text: "I explained my 14-point infrastructure plan. Experts loved it. Normal people fell asleep, happily.", tone: "good", effects: [{ fn: ({ p }) => campaignBonus(p, 0.05) }] },
          { weight: 1, text: "I lost my place on point 9 and just said 'and so on.' It wasn't great.", effects: [{ fn: ({ p }) => campaignBonus(p, -0.02) }] },
        ],
      },
      { label: "Talk about my dog", emoji: "🐕", outcomes: [{ text: "I pivoted to a story about my childhood dog. Not a dry eye in the house. Unclear what it had to do with bridges.", effects: [{ fn: ({ p }) => campaignBonus(p, 0.03) }] }] },
    ],
  },
  {
    id: "pol-crisis",
    manual: true,
    tag: "Politics",
    title: "CRISIS",
    emoji: "🚨",
    when: ({ p }) => p.career?.track === "politics",
    text: "A flock of extremely aggressive geese has seized the main park. Residents are hiding in cafés. Everyone is looking at me.",
    choices: [
      {
        label: "Take charge on the scene",
        emoji: "🦺",
        outcomes: [
          { weight: 2, text: "I showed up in a hard hat and negotiated with the geese, or at least stood near the people who did. Approval up.", tone: "good", effects: [{ fn: ({ s, p }) => approve(p, int(s, 4, 9)) }] },
          { weight: 1, text: "I showed up and a goose chased me across a live news broadcast. Approval down.", tone: "bad", effects: [{ fn: ({ s, p }) => approve(p, -int(s, 4, 9)) }] },
        ],
      },
      { label: "Form a committee", emoji: "🗂️", outcomes: [{ text: "I formed a committee to study the geese. The committee formed a subcommittee. Approval dipped slightly.", effects: [{ fn: ({ s, p }) => approve(p, -int(s, 0, 4)) }] }] },
      {
        label: "Blame my predecessor",
        emoji: "👉",
        outcomes: [
          { weight: 1, text: "I blamed my predecessor for the geese. It worked. Politics is a strange machine.", tone: "good", effects: [{ fn: ({ s, p }) => approve(p, int(s, 1, 5)) }, { hidden: "karma", d: -2 }] },
          { weight: 1, text: "I blamed my predecessor. My predecessor held a press conference with a goose. It went badly for me.", tone: "bad", effects: [{ fn: ({ s, p }) => approve(p, -int(s, 5, 10)) }] },
        ],
      },
    ],
  },
]);
