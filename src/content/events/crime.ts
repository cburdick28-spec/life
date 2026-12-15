// Event pack: crime, courts, heists and the underworld. Every line here is original writing.
import { addMoney, clamp, fmtMoney, parents } from "@/engine/core";
import { registerEvents } from "@/engine/registry";
import { int } from "@/engine/rng";
import {
  acquit,
  addNotoriety,
  arrest,
  chargeInfo,
  convict,
  finishHeist,
  getawayOdds,
  goOnTheRun,
  heistPayout,
  recapture,
  verdictText,
  type Defense,
  type GetawayId,
} from "@/engine/systems/crime";
import {
  FAMILIES,
  coupOdds,
  enterWitsec,
  familyById,
  joinFamily,
  leaveFamilyFlags,
  mobFamily,
  mobLoyalty,
  mobRank,
  promote,
} from "@/engine/systems/mafia";
import { LIFE, addStress } from "@/engine/systems/prison";
import type { ChoiceDef, Ctx, Effect, EventDef, OutcomeDef } from "@/engine/types";

const num = (ctx: Ctx, k: string) => Number(ctx.vars[k]) || 0;
const fn = (f: (ctx: Ctx) => void): Effect => ({ fn: f });

// ---------------- the trial ----------------

const ACQUIT_TEXT: Record<Defense, string> = {
  pd: "NOT GUILTY! My overworked public defender pulled off a miracle between sips of cold coffee.",
  budget: "NOT GUILTY! My budget lawyer, whose office is above a nail salon, absolutely crushed it.",
  top: "NOT GUILTY! My shark of a lawyer made the prosecutor question every life choice.",
  parents: "NOT GUILTY! The lawyer my parents paid for got me off. Now I owe them forever.",
  family: "NOT GUILTY! The family's lawyer smiled at the jury. Somehow, all twelve smiled back.",
  self: "NOT GUILTY! I represented myself and the jury bought it. I should have gone to law school.",
  plea: "",
};

function billLine(ctx: Ctx, costKey?: string): string {
  if (!costKey) return "";
  return ` Legal bill: ${fmtMoney(num(ctx, costKey))}.`;
}

function payLawyer(costKey?: string, parentsPay = false): Effect[] {
  if (!costKey) return [];
  return [
    fn((ctx) => {
      const cost = num(ctx, costKey);
      if (parentsPay) {
        const payer = parents(ctx.s)
          .filter((x) => x.money >= cost)
          .sort((a, b) => b.money - a.money)[0];
        if (payer) {
          payer.money -= cost;
          payer.relationship = clamp(payer.relationship - 10);
          return;
        }
      }
      addMoney(ctx.s, -cost);
    }),
  ];
}

function verdict(d: Defense, oddsKey: string, costKey?: string, parentsPay = false): OutcomeDef[] {
  return [
    {
      weight: (ctx) => num(ctx, oddsKey),
      text: (ctx) => ACQUIT_TEXT[d] + (parentsPay ? "" : billLine(ctx, costKey)),
      tone: "good",
      effects: [...payLawyer(costKey, parentsPay), fn((ctx) => acquit(ctx.s))],
    },
    {
      weight: (ctx) => 100 - num(ctx, oddsKey),
      text: (ctx) => verdictText(ctx.vars, d) + (d === "self" ? " Representing myself was a mistake." : "") + (parentsPay ? "" : billLine(ctx, costKey)),
      tone: "bad",
      effects: [...payLawyer(costKey, parentsPay), fn((ctx) => convict(ctx.s, ctx.vars, d))],
    },
  ];
}

function trialText(ctx: Ctx): string {
  const v = ctx.vars;
  const juv = num(ctx, "juv") === 1;
  const sent = num(ctx, "sent");
  const head = juv ? `I'm in juvenile court for ${v.crime}.` : `I'm on trial for ${v.crime}.`;
  const stakes =
    sent >= LIFE
      ? "The prosecutor is asking for life."
      : sent > 0
        ? `The prosecutor wants ${sent} year${sent === 1 ? "" : "s"}${juv ? " in juvie" : ""}.`
        : `It's probably a fine${num(ctx, "fine") ? ` (about ${fmtMoney(num(ctx, "fine"))})` : ""} and probation, but a record is a record.`;
  const odds = [`Public defender ${v.oPD}%`, `Budget lawyer (${fmtMoney(num(ctx, "cB"))}) ${v.oB}%`, `Top lawyer (${fmtMoney(num(ctx, "cT"))}) ${v.oT}%`, `Myself ${v.oS}%`];
  if (ctx.p.flags.mob && mobRank(ctx.p) >= 1) odds.push(`Family lawyer ${v.oF}%`);
  return `${head} ${stakes} Odds of walking free: ${odds.join(" · ")}. Pleading guilty guarantees a conviction but cuts the sentence in half.`;
}

const canParentsPay = (ctx: Ctx) => num(ctx, "juv") === 1 && parents(ctx.s).some((x) => x.money >= num(ctx, "cB"));

const TRIAL_CHOICES: ChoiceDef[] = [
  { label: "Public defender (free)", emoji: "📋", outcomes: verdict("pd", "oPD") },
  { label: "Hire a budget lawyer", emoji: "💼", when: (ctx) => ctx.p.money >= num(ctx, "cB"), outcomes: verdict("budget", "oB", "cB") },
  { label: "Hire a top lawyer", emoji: "🦈", when: (ctx) => ctx.p.money >= num(ctx, "cT"), outcomes: verdict("top", "oT", "cT") },
  { label: "Beg my parents to pay for a lawyer", emoji: "🙏", when: canParentsPay, outcomes: verdict("parents", "oB", "cB", true) },
  { label: "Let the family's lawyer handle it", emoji: "🕴️", when: (ctx) => !!ctx.p.flags.mob && mobRank(ctx.p) >= 1, outcomes: verdict("family", "oF") },
  {
    label: "Plead guilty",
    emoji: "🙇",
    outcomes: [{ text: (ctx) => `${verdictText(ctx.vars, "plea")} Taking the deal saved me some time.`, tone: "bad", effects: [fn((ctx) => convict(ctx.s, ctx.vars, "plea"))] }],
  },
  { label: "Represent myself", emoji: "🎤", outcomes: verdict("self", "oS") },
];

// ---------------- heist chain ----------------

function bump(k: string, d: number): Effect {
  return fn((ctx) => {
    ctx.vars[k] = (Number(ctx.vars[k]) || 0) + d;
  });
}
function set(k: string, v: number): Effect {
  return fn((ctx) => {
    ctx.vars[k] = v;
  });
}

function getawayChoice(g: GetawayId, label: string, emoji: string): ChoiceDef {
  return {
    label,
    emoji,
    outcomes: [
      {
        weight: (ctx) => getawayOdds(ctx.p, num(ctx, "prog"), g),
        text: (ctx) => `CLEAN GETAWAY. I hit ${ctx.vars.bank} and walked away with ${fmtMoney(heistPayout(ctx.vars))}${num(ctx, "crew") ? " after the crew's cut" : ""}. They'll make a movie about this. A bad one, but still.`,
        tone: "good",
        effects: [fn((ctx) => finishHeist(ctx.s, ctx.vars, true)), { stat: "happiness", d: [12, 25] }],
      },
      {
        weight: (ctx) => 100 - getawayOdds(ctx.p, num(ctx, "prog"), g),
        text: "The getaway fell apart. Spike strips, a helicopter, and a very smug officer. I'm going to trial.",
        tone: "bad",
        effects: [{ stat: "happiness", d: [-15, -6] }, fn((ctx) => finishHeist(ctx.s, ctx.vars, false))],
      },
    ],
  };
}

// ---------------- underworld helpers ----------------

const bossTitle = (ctx: Ctx) => {
  const f = mobFamily(ctx.p);
  return f ? f.boss[0] : "boss";
};
const famName = (ctx: Ctx) => mobFamily(ctx.p)?.name ?? "the family";
const inMob = (ctx: Ctx) => !!mobFamily(ctx.p) && !ctx.p.prison;
const loyaltyFx = (d: number): Effect => fn((ctx) => (ctx.p.flags.mobLoyalty = clamp(mobLoyalty(ctx.p) + d)));

const EVENTS: EventDef[] = [
  {
    id: "crime-trial",
    tag: "Justice",
    title: "COURTROOM",
    emoji: "⚖️",
    manual: true,
    inPrison: true,
    text: trialText,
    choices: TRIAL_CHOICES,
  },
  {
    id: "crime-cold-case",
    tag: "Crime",
    title: "KNOCK KNOCK",
    emoji: "🚪",
    manual: true,
    text: "Two detectives are on my doorstep asking about an old {crime} case. They seem very sure of themselves.",
    choices: [
      { label: "Go quietly", emoji: "🙌", outcomes: [{ text: "I held out my wrists. Time to lawyer up.", tone: "bad", effects: [fn((ctx) => arrest(ctx.s, String(ctx.vars.charge)))] }] },
      {
        label: "Run for it",
        emoji: "🏃",
        outcomes: [
          { weight: (ctx) => 25 + ctx.p.hidden.athleticism / 3, text: "I went out the back window and over three fences. I'm a fugitive now.", tone: "neutral", effects: [fn((ctx) => goOnTheRun(ctx.s, String(ctx.vars.charge)))] },
          { weight: 55, text: "I made it about ten feet. Resisting arrest is now also on the list.", tone: "bad", effects: [fn((ctx) => arrest(ctx.s, String(ctx.vars.charge), { extraYears: 1 }))] },
        ],
      },
      {
        label: "Play dumb",
        emoji: "🤷",
        outcomes: [
          { weight: (ctx) => 15 + ctx.p.stats.smarts / 3, text: "I acted so confused they started doubting their own notes. They left. For now.", tone: "good", effects: [fn((ctx) => (ctx.p.wanted = Math.max(0, ctx.p.wanted - 15)))] },
          { weight: 50, text: "They had photos. Lots of photos. I stopped playing dumb.", tone: "bad", effects: [fn((ctx) => arrest(ctx.s, String(ctx.vars.charge)))] },
        ],
      },
    ],
  },
  {
    id: "crime-fugitive-caught",
    tag: "Crime",
    title: "END OF THE ROAD",
    emoji: "🚓",
    manual: true,
    when: ({ p }) => !!p.flags.fugitive,
    text: "A patrol car pulled up next to me at a red light. The officer squinted, looked at his laptop, then looked back at me.",
    choices: [
      { label: "Surrender", emoji: "🙌", outcomes: [{ text: "I put my hands up. The run is over.", tone: "bad", effects: [fn((ctx) => recapture(ctx.s, int(ctx.s, 0, 1)))] }] },
      {
        label: "Floor it",
        emoji: "💨",
        outcomes: [
          { weight: (ctx) => 15 + ctx.p.hidden.athleticism / 4, text: "I lost them in a car wash. Still free. Still terrified.", tone: "good", effects: [fn((ctx) => addStress(ctx.p, 8))] },
          { weight: 60, text: "The chase lasted four blocks. They added time for the stunt.", tone: "bad", effects: [fn((ctx) => recapture(ctx.s, int(ctx.s, 1, 3)))] },
        ],
      },
    ],
  },
  {
    id: "crime-echo-cold-case",
    tag: "Crime",
    title: "PODCAST",
    emoji: "🎧",
    manual: true,
    when: ({ p }) => !!p.flags.coldMurder && !p.prison,
    text: "A true-crime podcast is digging into an old unsolved death. The host keeps saying 'someone close to the victim.' I know exactly who that is.",
    choices: [
      {
        label: "Lay low",
        emoji: "🫥",
        outcomes: [
          { weight: 60, text: "The podcast lost interest and moved on to a story about a haunted lighthouse. Phew.", tone: "good" },
          { weight: 40, text: "A listener found a detail the police missed. Detectives are at my door.", tone: "bad", effects: [fn((ctx) => arrest(ctx.s, "murder"))] },
        ],
      },
      {
        label: "Call in to the show anonymously",
        emoji: "📞",
        outcomes: [
          { weight: (ctx) => ctx.p.hidden.craziness, text: "I called in and steered them toward a totally wrong theory. Chaos agent.", tone: "neutral", effects: [{ hidden: "karma", d: -5 }] },
          { weight: 50, text: "They traced the call. That was a very dumb idea.", tone: "bad", effects: [fn((ctx) => arrest(ctx.s, "murder"))] },
        ],
      },
      { label: "Confess", emoji: "🙇", outcomes: [{ text: "I couldn't carry it anymore. I confessed.", tone: "bad", effects: [{ hidden: "karma", d: 10 }, fn((ctx) => arrest(ctx.s, "murder"))] }] },
    ],
  },

  // ----- bank heist chain -----
  {
    id: "heist-plan",
    tag: "Heist",
    title: "THE PLAN",
    emoji: "🗺️",
    manual: true,
    text: (ctx) => `Target: ${ctx.vars.bank}. Every great heist starts with a plan. (Current odds of a clean getaway: about ${clamp(num(ctx, "prog"), 3, 90)}%.)`,
    choices: [
      { label: "Hire a pro crew (they take 40%)", emoji: "👥", outcomes: [{ text: "I found a safecracker, a driver and a guy who just says 'it's go time'. We're set.", effects: [set("crew", 1), bump("prog", 15)], then: "heist-entry" }] },
      { label: "Go solo and keep it all", emoji: "🥷", outcomes: [{ text: "No crew, no snitches, no splitting. Just me and a duffel bag.", effects: [bump("prog", 0)], then: "heist-entry" }] },
      { label: "Call it off", emoji: "🛑", outcomes: [{ text: "I stared at the bank for an hour, then went home and made a sandwich. Wisest choice of my life.", tone: "neutral" }] },
    ],
  },
  {
    id: "heist-entry",
    tag: "Heist",
    title: "GETTING IN",
    emoji: "🚪",
    manual: true,
    text: "Night of the job. How do I get inside?",
    choices: [
      {
        label: "Tunnel in from the shop next door",
        emoji: "⛏️",
        outcomes: [
          { weight: 85, text: "Three weeks of digging, and I popped up right under the vault. Like a very rich gopher.", effects: [bump("prog", 12)], then: "heist-vault" },
          { weight: 15, text: "The tunnel caved in. I crawled out covered in dirt and abandoned the whole job.", tone: "bad", effects: [{ stat: "health", d: [-12, -4] }] },
        ],
      },
      { label: "Storm the lobby", emoji: "📢", outcomes: [{ text: "I burst in yelling. Everyone got on the floor. Subtle, it was not.", effects: [bump("prog", 2), bump("lootMul", 0.2)], then: "heist-vault" }] },
      {
        label: "Bribe the night guard ($25,000)",
        emoji: "💵",
        when: (ctx) => ctx.p.money >= 25000,
        outcomes: [{ text: "The guard took the envelope and suddenly needed a very long bathroom break.", effects: [{ money: -25000 }, bump("prog", 20)], then: "heist-vault" }],
      },
    ],
  },
  {
    id: "heist-vault",
    tag: "Heist",
    title: "THE VAULT",
    emoji: "🔐",
    manual: true,
    text: (ctx) => `I'm in the vault at ${ctx.vars.bank}. The clock is ticking. (Current getaway odds: about ${clamp(num(ctx, "prog"), 3, 90)}%.)`,
    choices: [
      { label: "Fill the bags and go", emoji: "💰", outcomes: [{ text: "I filled every bag I had and headed for the door.", effects: [bump("prog", 3)], then: "heist-getaway" }] },
      { label: "Crack the deep vault (greedy)", emoji: "🤑", outcomes: [{ text: "I cracked the deep vault. Gold bars. So many gold bars. Also: so much time wasted.", effects: [bump("lootMul", 1.5), bump("prog", -15)], then: "heist-getaway" }] },
      { label: "Grab one bag and bail", emoji: "🏃", outcomes: [{ text: "One bag. In and out. Greed is how people get caught.", effects: [set("lootMul", 0.4), bump("prog", 12)], then: "heist-getaway" }] },
    ],
  },
  {
    id: "heist-getaway",
    tag: "Heist",
    title: "SIRENS",
    emoji: "🚨",
    manual: true,
    text: (ctx) => {
      const prog = num(ctx, "prog");
      return `Sirens everywhere. Time to disappear. Odds: Floor it ${getawayOdds(ctx.p, prog, "floor")}% · Swap cars ${getawayOdds(ctx.p, prog, "swap")}% · Blend into a parade ${getawayOdds(ctx.p, prog, "parade")}%.`;
    },
    choices: [getawayChoice("floor", "Floor it (athleticism)", "🏎️"), getawayChoice("swap", "Swap cars in a parking garage (smarts)", "🅿️"), getawayChoice("parade", "Blend into a passing parade (charisma)", "🎺")],
  },

  // ----- underworld -----
  {
    id: "mob-recruit",
    tag: "Underworld",
    title: "AN OFFER",
    emoji: "🕴️",
    manual: true,
    when: ({ p }) => !p.flags.mob && !p.prison && p.age >= 18,
    text: "A stranger in a very expensive coat sat next to me on a park bench. \"{fam} has been watching your work. We run {turf}. We could use someone like you.\"",
    choices: [
      {
        label: "I'm in",
        emoji: "🤝",
        outcomes: [
          {
            text: "He shook my hand and said, \"Welcome. Don't make me regret this.\"",
            tone: "good",
            effects: [
              fn((ctx) => {
                const f = familyById(ctx.vars.family) ?? FAMILIES[0];
                if (!ctx.p.flags.mob) joinFamily(ctx.s, f);
              }),
            ],
          },
        ],
      },
      { label: "Not interested", emoji: "🙅", outcomes: [{ text: "He nodded, finished his coffee, and left without another word. Somehow that was scarier." }] },
      {
        label: "Report him to the police",
        emoji: "📞",
        outcomes: [
          { weight: 70, text: "I gave the police a description. Nothing came of it, but I sleep better.", tone: "good", effects: [{ hidden: "karma", d: 6 }, fn((ctx) => addNotoriety(ctx.p, -10))] },
          { weight: 30, text: "The police thanked me. A week later my mailbox was flattened. Message received.", tone: "bad", effects: [{ hidden: "karma", d: 6 }, { stat: "happiness", d: [-6, -2] }] },
        ],
      },
    ],
  },
  {
    id: "mob-succession",
    tag: "Underworld",
    title: "THE TOP SPOT",
    emoji: "👑",
    manual: true,
    when: (ctx) => inMob(ctx) && mobRank(ctx.p) === 3,
    text: (ctx) => `The ${bossTitle(ctx)} of ${famName(ctx)} is old and tired. Everyone knows I'm next. The question is how patient I am. (Coup odds: ${coupOdds(ctx.p)}%.)`,
    choices: [
      {
        label: "Wait my turn",
        emoji: "⏳",
        outcomes: [
          { weight: 35, text: "The old boss stepped down and handed me the keys to everything. Patience pays.", tone: "good", effects: [fn((ctx) => promote(ctx.s))] },
          { weight: 65, text: "The boss patted my cheek and said, \"Not yet, kid.\" Next year, maybe.", effects: [loyaltyFx(3)] },
        ],
      },
      {
        label: "Stage a coup",
        emoji: "🗡️",
        outcomes: [
          { weight: (ctx) => coupOdds(ctx.p), text: "The captains picked my side. By morning, the old boss had 'retired to the countryside'. The family is mine.", tone: "good", effects: [fn((ctx) => promote(ctx.s)), fn((ctx) => addNotoriety(ctx.p, 10))] },
          { weight: (ctx) => (100 - coupOdds(ctx.p)) / 2, text: "The captains picked the old boss. I got demoted to Soldier and handed a broom.", tone: "bad", effects: [fn((ctx) => ((ctx.p.flags.mobRank = 1), (ctx.p.flags.mobLoyalty = 20)))] },
          { weight: (ctx) => (100 - coupOdds(ctx.p)) / 2, text: "Someone tipped off the boss. I was invited for a 'chat' and never came home.", tone: "bad", effects: [{ die: "a mob hit" }] },
        ],
      },
      { label: "Forget I said anything", emoji: "🤐", outcomes: [{ text: "I kept my ambitions to myself. For now." }] },
    ],
  },
  {
    id: "mob-rat-found",
    tag: "Underworld",
    title: "THEY KNOW",
    emoji: "🐀",
    manual: true,
    when: (ctx) => !!ctx.p.flags.informant && !!mobFamily(ctx.p),
    text: "Someone in the family found out I've been talking to the feds. My phone keeps buzzing with 'we need to talk' texts.",
    choices: [
      {
        label: "Run to the feds right now",
        emoji: "🏃",
        outcomes: [
          { weight: (ctx) => 30 + (Number(ctx.p.flags.mobEvidence) || 0) / 2, text: "Two agents pulled me into an unmarked van just in time. Witness protection it is.", tone: "good", effects: [fn((ctx) => enterWitsec(ctx.s))] },
          { weight: 35, text: "I didn't make it to the feds. The family got to me first.", tone: "bad", effects: [{ die: "a mob hit" }] },
        ],
      },
      {
        label: "Deny everything",
        emoji: "🙅",
        outcomes: [
          { weight: (ctx) => 10 + mobLoyalty(ctx.p) / 2, text: "I swore on my grandmother's meatballs I was clean. They bought it. For now.", tone: "neutral", effects: [loyaltyFx(-20)] },
          { weight: 50, text: "They didn't buy it. The family took me for a long drive. I didn't come back.", tone: "bad", effects: [{ die: "a mob hit" }] },
        ],
      },
    ],
  },
  {
    id: "mob-case-ready",
    tag: "Underworld",
    title: "THE CASE",
    emoji: "📁",
    manual: true,
    when: (ctx) => !!ctx.p.flags.informant && !!mobFamily(ctx.p),
    text: "The feds have enough to bring down {fam}. Arrests go out tomorrow. They're offering witness protection.",
    choices: [
      { label: "Take witness protection", emoji: "🕶️", outcomes: [{ text: "New name. New city. New me. The old me never existed.", tone: "good", effects: [fn((ctx) => enterWitsec(ctx.s)), { hidden: "karma", d: 8 }] }] },
      {
        label: "Stay and take my chances",
        emoji: "🎲",
        outcomes: [
          {
            text: "The raids took down most of the family. I stayed in town, looking over my shoulder at every red light.",
            tone: "neutral",
            effects: [
              fn((ctx) => {
                leaveFamilyFlags(ctx.p);
                ctx.p.flags.mobBlacklist = true;
                addStress(ctx.p, 20);
              }),
              { schedule: "mob-revenge", inYears: [1, 6] },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "mob-revenge",
    tag: "Underworld",
    title: "PARKED OUTSIDE",
    emoji: "🚙",
    manual: true,
    when: ({ p }) => !p.prison && !p.flags.witsec,
    text: "A dark sedan has been parked outside my place for three days. Someone from the old family hasn't forgotten.",
    choices: [
      {
        label: "Move across the country",
        emoji: "📦",
        outcomes: [
          { weight: 80, text: "I packed in an hour and left town. The sedan didn't follow.", tone: "good", effects: [{ money: -5000 }, { stat: "happiness", d: [-6, -2] }] },
          { weight: 20, text: "They followed. They always follow.", tone: "bad", effects: [{ die: "a mob hit" }] },
        ],
      },
      {
        label: "Walk out and confront them",
        emoji: "😤",
        outcomes: [
          { weight: 45, text: "It was a guy I used to work with. We talked. He said, \"We're square,\" and drove off.", tone: "good" },
          { weight: 55, text: "That conversation did not go my way.", tone: "bad", effects: [{ die: "a mob hit" }] },
        ],
      },
    ],
  },
  {
    id: "mob-warning",
    tag: "Underworld",
    title: "A WORD",
    emoji: "👔",
    manual: true,
    when: inMob,
    text: "My captain called me into the back of the restaurant and very calmly straightened my collar. \"We worry about you,\" he said. \"Don't make us worry.\"",
    choices: [
      { label: "Promise to earn more", emoji: "🤞", outcomes: [{ text: "I swore I'd step it up. He smiled with his mouth only.", effects: [loyaltyFx(12)] }] },
      { label: "Hand over an envelope ($20,000)", emoji: "✉️", when: (ctx) => ctx.p.money >= 20000, outcomes: [{ text: "The envelope disappeared into his jacket. All is forgiven.", tone: "good", effects: [{ money: -20000 }, loyaltyFx(25)] }] },
      {
        label: "Shrug it off",
        emoji: "🤷",
        outcomes: [
          { weight: 55, text: "They kicked me out of the family. I'm alive, which is more than I expected.", tone: "bad", effects: [fn((ctx) => leaveFamilyFlags(ctx.p))] },
          { weight: 45, text: "Shrugging was a mistake. A permanent one.", tone: "bad", effects: [{ die: "a mob hit" }] },
        ],
      },
    ],
  },
  {
    id: "mob-coup-against-me",
    tag: "Underworld",
    title: "A RAT IN THE HOUSE",
    emoji: "🗡️",
    manual: true,
    when: (ctx) => inMob(ctx) && mobRank(ctx.p) === 4,
    text: (ctx) => `Word is one of my captains is plotting to take ${famName(ctx)} out from under me.`,
    choices: [
      {
        label: "Strike first",
        emoji: "⚡",
        outcomes: [
          { weight: (ctx) => 40 + ctx.p.hidden.craziness / 3, text: "The traitor was 'reassigned' to a fishing boat far, far away. Nobody plots against me twice.", tone: "good", effects: [fn((ctx) => addNotoriety(ctx.p, 8)), loyaltyFx(10)] },
          { weight: 30, text: "I moved too slow. The coup happened at my own dinner table.", tone: "bad", effects: [{ die: "a mob hit" }] },
        ],
      },
      { label: "Buy his loyalty ($100,000)", emoji: "💰", when: (ctx) => ctx.p.money >= 100000, outcomes: [{ text: "Money talks. He's my biggest fan now.", tone: "good", effects: [{ money: -100000 }, loyaltyFx(10)] }] },
      { label: "Step down gracefully", emoji: "🏖️", outcomes: [{ text: "I handed over the family and retired to a quiet villa. Being boss was exhausting anyway.", tone: "neutral", effects: [fn((ctx) => leaveFamilyFlags(ctx.p))] }] },
    ],
  },
  {
    id: "mob-package",
    tag: "Underworld",
    title: "HOLD THIS",
    emoji: "📦",
    cooldown: 3,
    weight: 14,
    when: inMob,
    text: (ctx) => `A captain from ${famName(ctx)} handed me a package. "Hold onto this. Don't open it."`,
    choices: [
      {
        label: "Hold it, no questions",
        emoji: "🤐",
        outcomes: [
          { weight: 85, text: "A week later someone picked it up and slipped me a thank-you envelope.", tone: "good", effects: [loyaltyFx(6), { money: [1000, 5000] }] },
          { weight: 15, text: "The police raided my place looking for something. They found it.", tone: "bad", effects: [fn((ctx) => arrest(ctx.s, "smuggling"))] },
        ],
      },
      { label: "Peek inside", emoji: "👀", outcomes: [{ text: "It was full of rubber ducks. I have so many questions and I'm allowed to ask none of them.", effects: [loyaltyFx(-6), { stat: "happiness", d: 2 }] }] },
      { label: "Refuse", emoji: "🙅", outcomes: [{ text: "The captain took it back with a look I'll remember for a while.", tone: "bad", effects: [loyaltyFx(-10)] }] },
    ],
  },
  {
    id: "mob-party",
    tag: "Underworld",
    title: "THE PARTY",
    emoji: "🎂",
    cooldown: 3,
    when: inMob,
    text: (ctx) => `The ${bossTitle(ctx)} is throwing a birthday party for their dog. Attendance is "optional".`,
    choices: [
      { label: "Bring a lavish gift ($5,000)", emoji: "🎁", when: (ctx) => ctx.p.money >= 5000, outcomes: [{ text: "I brought a diamond collar. The dog loved it. The boss loved it more.", tone: "good", effects: [{ money: -5000 }, loyaltyFx(10)] }] },
      { label: "Bring a squeaky toy", emoji: "🧸", outcomes: [{ text: "The dog loved it. The boss looked at it like it was an insult.", effects: [loyaltyFx(-2)] }] },
      { label: "Skip it", emoji: "🛋️", outcomes: [{ text: "Somebody noticed my empty chair. Somebody always notices.", tone: "bad", effects: [loyaltyFx(-10)] }] },
    ],
  },
  {
    id: "mob-rival-crew",
    tag: "Underworld",
    title: "TURF",
    emoji: "🧨",
    cooldown: 3,
    when: inMob,
    text: "A rival crew has started doing business on our turf. Bold of them.",
    choices: [
      {
        label: "Handle it personally",
        emoji: "💪",
        outcomes: [
          { weight: (ctx) => 30 + ctx.p.hidden.athleticism / 2, text: "I had a firm conversation with their leader. They relocated. Quickly.", tone: "good", effects: [loyaltyFx(10), fn((ctx) => addNotoriety(ctx.p, 4))] },
          { weight: 30, text: "They had more people than I expected. I limped home.", tone: "bad", effects: [{ stat: "health", d: [-20, -8] }, loyaltyFx(2)] },
        ],
      },
      { label: "Tell my captain", emoji: "📣", outcomes: [{ text: "My captain handled it. I got a nod, which counts as a medal around here.", effects: [loyaltyFx(3)] }] },
      { label: "Ignore it", emoji: "🙈", outcomes: [{ text: "Ignoring it made the family look weak, and they knew I knew.", tone: "bad", effects: [loyaltyFx(-6)] }] },
    ],
  },

  // ----- street-level random events -----
  {
    id: "crime-detective",
    tag: "Crime",
    title: "BUSINESS CARD",
    emoji: "🕵️",
    minAge: 12,
    cooldown: 4,
    weight: (ctx) => (ctx.p.wanted >= 30 && !ctx.p.flags.fugitive ? 20 : 0),
    when: ({ p }) => p.wanted >= 30 && typeof p.flags.unsolved === "string" && !p.flags.fugitive,
    text: "A detective left a business card in my door with CALL ME underlined twice.",
    choices: [
      {
        label: "Ignore it",
        emoji: "🗑️",
        outcomes: [
          { weight: 70, text: "I threw the card away. Nobody followed up. Yet.", effects: [{ stat: "happiness", d: -2 }] },
          { weight: 30, text: "Ignoring it made them more curious. They came back with a warrant.", tone: "bad", effects: [fn((ctx) => arrest(ctx.s, String(ctx.p.flags.unsolved ?? "shoplift")))] },
        ],
      },
      { label: "Skip town for a few months ($2,000)", emoji: "🧳", when: (ctx) => ctx.p.money >= 2000 && ctx.p.age >= 16, outcomes: [{ text: "I spent a few months at a cousin's farm. Things cooled off.", tone: "good", effects: [{ money: -2000 }, fn((ctx) => (ctx.p.wanted = Math.max(0, ctx.p.wanted - 25)))] }] },
      { label: "Put a lawyer on retainer ($5,000)", emoji: "💼", when: (ctx) => ctx.p.money >= 5000 && ctx.p.age >= 18, outcomes: [{ text: "My lawyer sent the detective a very strongly worded letter. Heat's down.", tone: "good", effects: [{ money: -5000 }, fn((ctx) => (ctx.p.wanted = Math.max(0, ctx.p.wanted - 15)))] }] },
    ],
  },
  {
    id: "crime-dare",
    tag: "Crime",
    title: "DOUBLE DARE",
    emoji: "🍫",
    minAge: 11,
    maxAge: 16,
    once: true,
    npc: "anyfriend",
    text: "{npc} dared me to swipe a candy bar from the gas station. {He} is already filming.",
    choices: [
      {
        label: "Do it",
        emoji: "😈",
        outcomes: [
          { weight: 70, text: "I strolled out with the candy bar. {npc}'s video got 40 views. Legend.", tone: "good", effects: [{ rel: 8 }, { stat: "happiness", d: [3, 6] }, { hidden: "karma", d: -2 }, fn((ctx) => addNotoriety(ctx.p, 1))] },
          { weight: 30, text: "The cashier grabbed my hood before I reached the door.", tone: "bad", effects: [{ rel: 3 }, fn((ctx) => arrest(ctx.s, "shoplift"))] },
        ],
      },
      { label: "Nope", emoji: "🙅", outcomes: [{ text: "I said no. {npc} called me a chicken all week, but my record is spotless.", effects: [{ rel: -4 }, { hidden: "karma", d: 2 }] }] },
    ],
  },
  {
    id: "crime-wallet",
    tag: "Crime",
    title: "FINDERS KEEPERS?",
    emoji: "👛",
    minAge: 8,
    cooldown: 10,
    text: "I found a wallet on the sidewalk. There's cash inside and a driver's license with a very sad photo.",
    choices: [
      { label: "Return it", emoji: "😇", outcomes: [{ text: "I mailed it back. The owner sent a thank-you card with a drawing of a cat.", tone: "good", effects: [{ hidden: "karma", d: [3, 6] }, { stat: "happiness", d: [2, 5] }] }] },
      { label: "Keep the cash", emoji: "💵", outcomes: [{ text: "I kept the cash and dropped the wallet in a mailbox. Half-honest.", effects: [{ money: [20, 300] }, { hidden: "karma", d: -3 }] }] },
    ],
  },
  {
    id: "crime-witness",
    tag: "Crime",
    title: "WITNESS",
    emoji: "👁️",
    minAge: 14,
    cooldown: 8,
    text: "I watched someone smash a car window and grab a bag off the seat.",
    choices: [
      { label: "Call the police", emoji: "📞", outcomes: [{ text: "I gave a statement. The officer said I'd make a great witness. Thrilling.", tone: "good", effects: [{ hidden: "karma", d: [3, 6] }] }] },
      { label: "Chase the thief", emoji: "🏃", outcomes: [
        { weight: (ctx) => 20 + ctx.p.hidden.athleticism / 2, text: "I tackled the thief and got the bag back. The owner hugged me. Hero moment.", tone: "good", effects: [{ hidden: "karma", d: 6 }, { stat: "happiness", d: [5, 10] }] },
        { weight: 40, text: "The thief was faster. I pulled a hamstring.", tone: "bad", effects: [{ stat: "health", d: [-6, -2] }] },
      ] },
      { label: "Mind my own business", emoji: "🙈", outcomes: [{ text: "I kept walking. Not my car, not my problem.", effects: [{ hidden: "karma", d: -1 }] }] },
    ],
  },
  {
    id: "crime-fence",
    tag: "Crime",
    title: "A BUYER",
    emoji: "🧥",
    minAge: 16,
    cooldown: 6,
    when: ({ s, p }) => (Number(s.player.flags.crimeSuccess) || 0) >= 2 && !p.flags.mob,
    text: "A guy who goes by 'Uncle Pockets' offered to buy anything I can get my hands on. No questions asked.",
    choices: [
      { label: "Do a few jobs for him", emoji: "🤝", outcomes: [
        { weight: 70, text: "I moved some hot merchandise through Uncle Pockets. Easy money.", tone: "good", effects: [{ money: [1500, 8000] }, { hidden: "karma", d: -3 }, fn((ctx) => addNotoriety(ctx.p, 3))] },
        { weight: 30, text: "Uncle Pockets was wearing a wire. Of course he was.", tone: "bad", effects: [fn((ctx) => arrest(ctx.s, "theft"))] },
      ] },
      { label: "Pass", emoji: "🙅", outcomes: [{ text: "Anyone named Uncle Pockets is a hard pass. Good instincts." }] },
    ],
  },
  {
    id: "crime-old-accomplice",
    tag: "Crime",
    title: "OLD FRIEND",
    emoji: "😏",
    minAge: 16,
    cooldown: 6,
    when: ({ p }) => p.wanted > 0 && typeof p.flags.unsolved === "string" && !p.prison && !p.flags.fugitive,
    text: (ctx) => `Someone who knows about my ${chargeInfo(String(ctx.p.flags.unsolved)).label} wants ${fmtMoney(5000)} to keep quiet.`,
    choices: [
      { label: "Pay up ($5,000)", emoji: "💸", when: (ctx) => ctx.p.money >= 5000, outcomes: [{ text: "I paid. Silence is expensive.", effects: [{ money: -5000 }, fn((ctx) => (ctx.p.wanted = Math.max(0, ctx.p.wanted - 10)))] }] },
      {
        label: "Tell them to get lost",
        emoji: "🖕",
        outcomes: [
          { weight: 60, text: "They were bluffing. I never heard from them again.", tone: "good" },
          { weight: 40, text: "They weren't bluffing. They went straight to the cops.", tone: "bad", effects: [fn((ctx) => arrest(ctx.s, String(ctx.p.flags.unsolved ?? "theft")))] },
        ],
      },
      {
        label: "Threaten them back",
        emoji: "😠",
        outcomes: [
          { weight: (ctx) => 20 + ctx.p.hidden.craziness / 2, text: "I described, in detail, everything I knew about THEM. Mutually assured silence.", tone: "good", effects: [{ hidden: "karma", d: -2 }] },
          { weight: 35, text: "They recorded my threats and handed them to the police. Two crimes for the price of one.", tone: "bad", effects: [fn((ctx) => arrest(ctx.s, String(ctx.p.flags.unsolved ?? "theft"), { extraYears: 1 }))] },
        ],
      },
    ],
  },
  {
    id: "crime-record-rejection",
    tag: "Crime",
    title: "BACKGROUND CHECK",
    emoji: "📄",
    minAge: 19,
    cooldown: 5,
    when: ({ p }) => p.criminalRecord.length > 0 && !p.career && !p.retired,
    text: "Another job offer vanished after the background check. My record follows me everywhere. (Expungement could fix that.)",
    tone: "bad",
    effects: [{ stat: "happiness", d: [-5, -2] }],
  },
  {
    id: "crime-reformed",
    tag: "Crime",
    title: "GIVING BACK",
    emoji: "🧑‍🏫",
    minAge: 22,
    once: true,
    when: ({ p }) => p.criminalRecord.length > 0 && !p.prison && !p.flags.mob && p.age - (Number(p.flags.lastReleaseAge) || 0) >= 5,
    text: "A youth center asked me to talk to kids about staying out of trouble. I've got stories.",
    choices: [
      { label: "Do it", emoji: "🎤", outcomes: [{ text: "One kid said I was the realest adult she'd ever met. I'm not crying, you're crying.", tone: "good", effects: [{ hidden: "karma", d: [5, 10] }, { stat: "happiness", d: [5, 10] }] }] },
      { label: "Not ready", emoji: "🙅", outcomes: [{ text: "I said no. Maybe someday." }] },
    ],
  },
];

registerEvents(EVENTS);
