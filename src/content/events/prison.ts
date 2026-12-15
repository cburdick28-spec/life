// Event pack: prison & juvie life. Every event is inPrison + gated on p.prison. All writing original.
import { clamp, createPerson, log, peopleByRole } from "@/engine/core";
import { registerEvents } from "@/engine/registry";
import { int } from "@/engine/rng";
import { mobFamily } from "@/engine/systems/mafia";
import {
  PRISON_CREWS,
  addBehavior,
  addRespect,
  addStress,
  behavior,
  escapeFailed,
  escapeSucceeded,
  fightOdds,
  isLife,
  releaseFromPrison,
} from "@/engine/systems/prison";
import type { Ctx, Effect, EventDef } from "@/engine/types";

const fn = (f: (ctx: Ctx) => void): Effect => ({ fn: f });
const jailed = (ctx: Ctx) => !!ctx.p.prison;
const juvie = (ctx: Ctx) => !!ctx.p.prison && !!ctx.p.flags.juvie;
const adultCell = (ctx: Ctx) => !!ctx.p.prison && !ctx.p.flags.juvie;
const respect = (d: number): Effect => fn((ctx) => addRespect(ctx.p, d));
const behave = (d: number): Effect => fn((ctx) => addBehavior(ctx.p, d));
const addYears = (n: number): Effect =>
  fn((ctx) => {
    const pr = ctx.p.prison;
    if (!pr || isLife(pr)) return;
    pr.yearsLeft += n;
    pr.totalSentence += n;
  });
const cutYears = (n: number): Effect =>
  fn((ctx) => {
    const pr = ctx.p.prison;
    if (!pr || isLife(pr)) return;
    pr.yearsLeft = Math.max(1, pr.yearsLeft - n);
  });
/** deterministic crew name for the current year (no RNG during text rendering) */
const crewOf = (ctx: Ctx) => PRISON_CREWS[ctx.p.age % PRISON_CREWS.length];

const P = (e: Omit<EventDef, "inPrison" | "tag">): EventDef => {
  const extra = e.when;
  return { tag: "Prison", ...e, inPrison: true, when: (ctx) => jailed(ctx) && (!extra || extra(ctx)) };
};

const EVENTS: EventDef[] = [
  P({
    id: "prison-contraband",
    title: "CONTRABAND",
    emoji: "📱",
    cooldown: 4,
    text: "An inmate named Slick offered me a smuggled phone for $500. It has one bar of signal and a cracked screen.",
    choices: [
      { label: "Buy it ($500)", emoji: "💵", when: (ctx) => ctx.p.money >= 500, outcomes: [{ text: "I spent my nights texting the outside world from under a blanket. Worth it.", tone: "good", effects: [{ money: -500 }, { stat: "happiness", d: [4, 9] }, { flag: "contraband" }] }] },
      { label: "Report Slick", emoji: "🚨", outcomes: [{ text: "Slick got sent to solitary. The warden liked me more. Everyone else liked me less.", effects: [behave(10), respect(-10)] }] },
      { label: "Pass", emoji: "🙅", outcomes: [{ text: "I passed. Slick shrugged and moved on to the next sucker." }] },
    ],
  }),
  P({
    id: "prison-dessert-tax",
    title: "DESSERT TAX",
    emoji: "🍮",
    cooldown: 4,
    text: "A very large inmate informed me that my pudding cup now belongs to him. Every day. Forever.",
    choices: [
      {
        label: "Fight for the pudding",
        emoji: "🥊",
        outcomes: [
          { weight: (ctx) => fightOdds(ctx.p) * 100, text: "I won. I ate the pudding slowly, in front of everyone. Respect.", tone: "good", effects: [respect(15), behave(-8), { stat: "health", d: [-5, 0] }] },
          { weight: (ctx) => 100 - fightOdds(ctx.p) * 100, text: "I lost the fight and the pudding. A double tragedy.", tone: "bad", effects: [respect(-5), behave(-8), { stat: "health", d: [-15, -5] }] },
        ],
      },
      { label: "Hand it over", emoji: "🫴", outcomes: [{ text: "I handed over my pudding. Pudding is temporary. Teeth are forever.", effects: [respect(-6), { stat: "happiness", d: -3 }] }] },
      {
        label: "Make him laugh",
        emoji: "😂",
        outcomes: [
          { weight: (ctx) => ctx.p.hidden.charisma, text: "I did a ten-minute bit about the cafeteria meatloaf. He laughed so hard he forgot about the pudding.", tone: "good", effects: [respect(8)] },
          { weight: 40, text: "He did not laugh. He took the pudding AND my cornbread.", tone: "bad", effects: [respect(-4)] },
        ],
      },
    ],
  }),
  P({
    id: "prison-letter",
    title: "MAIL CALL",
    emoji: "✉️",
    cooldown: 2,
    npc: "family",
    text: "My {role} {npc} wrote me a long letter. Mostly gossip about people I barely remember, but I read it ten times.",
    tone: "good",
    effects: [{ stat: "happiness", d: [4, 9] }, { rel: [2, 5] }],
  }),
  P({
    id: "prison-hunger-strike",
    title: "HUNGER STRIKE",
    emoji: "🍽️",
    cooldown: 6,
    when: adultCell,
    text: "The whole block is going on a hunger strike to protest the 'mystery stew'. Am I in?",
    choices: [
      { label: "Join the strike", emoji: "✊", outcomes: [
        { weight: 60, text: "We won! The mystery stew has been replaced by a slightly less mysterious stew.", tone: "good", effects: [respect(10), behave(-5), { stat: "health", d: [-6, -2] }] },
        { weight: 40, text: "The strike fizzled after two days. I was very hungry for nothing.", effects: [{ stat: "health", d: [-8, -3] }] },
      ] },
      { label: "Keep eating", emoji: "🥄", outcomes: [{ text: "I ate the stew. Loudly. The strikers will remember this.", tone: "bad", effects: [respect(-8), behave(4)] }] },
    ],
  }),
  P({
    id: "prison-tattoo",
    title: "INK",
    emoji: "🖋️",
    once: true,
    when: adultCell,
    text: "My cellmate built a tattoo gun out of a cassette motor and a ballpoint pen. He's offering me a 'masterpiece'.",
    choices: [
      { label: "Get a tattoo", emoji: "🐉", outcomes: [
        { weight: 60, text: "I got a dragon on my forearm. It looks more like a confused lizard, but it's MY confused lizard.", tone: "good", effects: [respect(8), { stat: "looks", d: [-3, 2] }] },
        { weight: 40, text: "It got infected. The nurse just sighed and handed me a bandage.", tone: "bad", effects: [{ stat: "health", d: [-10, -4] }] },
      ] },
      { label: "No thanks", emoji: "🙅", outcomes: [{ text: "I kept my skin un-arted. He seemed personally offended." }] },
    ],
  }),
  P({
    id: "prison-guard-spy",
    title: "AN ARRANGEMENT",
    emoji: "👮",
    cooldown: 5,
    text: "A guard pulled me aside: \"Tell me who's running contraband on your block, and I'll make your life easier.\"",
    choices: [
      { label: "Become his eyes and ears", emoji: "👀", outcomes: [
        { weight: 70, text: "I fed him small stuff. My parole file got a nice little gold star.", tone: "good", effects: [behave(15), respect(-5)] },
        { weight: 30, text: "Someone saw me talking to him. I spent the month watching my back.", tone: "bad", effects: [respect(-15), { stat: "health", d: [-10, -3] }] },
      ] },
      { label: "Refuse", emoji: "🤐", outcomes: [{ text: "I said I don't know anything about anything. The guard sighed.", effects: [respect(4)] }] },
    ],
  }),
  P({
    id: "prison-chess",
    title: "CHESS CLUB",
    emoji: "♟️",
    cooldown: 4,
    text: "The prison chess club is short a player. The current champion has been undefeated for nine years.",
    choices: [
      { label: "Challenge the champ", emoji: "♟️", outcomes: [
        { weight: (ctx) => ctx.p.stats.smarts / 2, text: "Checkmate. The champion stared at the board for an hour. I'm a legend now.", tone: "good", effects: [respect(10), { stat: "smarts", d: [2, 4] }] },
        { weight: 50, text: "I lost in eleven moves. He didn't even look up from his sandwich.", effects: [{ stat: "smarts", d: [1, 3] }] },
      ] },
      { label: "Just watch", emoji: "👀", outcomes: [{ text: "I watched and learned. Chess is basically prison politics with horses.", effects: [{ stat: "smarts", d: [1, 2] }] }] },
    ],
  }),
  P({
    id: "prison-ged",
    title: "GED PROGRAM",
    emoji: "🎓",
    once: true,
    when: ({ p }) => p.age >= 16 && !p.education.highSchoolGrad,
    text: "The prison runs a GED program. A volunteer teacher says I'm smarter than I act.",
    choices: [
      { label: "Earn my GED", emoji: "📝", outcomes: [
        {
          weight: (ctx) => 40 + ctx.p.stats.smarts / 2,
          text: "I passed! I have a high school diploma now. My mom framed it.",
          tone: "good",
          effects: [fn((ctx) => {
            ctx.p.education.highSchoolGrad = true;
            ctx.p.education.dropout = false;
          }), { stat: "smarts", d: [3, 6] }, behave(10), { stat: "happiness", d: [5, 10] }],
        },
        { weight: 25, text: "I failed the math section by two points. The teacher says try again.", effects: [{ stat: "smarts", d: [1, 3] }] },
      ] },
      { label: "Skip it", emoji: "😴", outcomes: [{ text: "School wasn't for me outside. It's not for me inside either." }] },
    ],
  }),
  P({
    id: "prison-partner-visit",
    title: "VISITING HOURS",
    emoji: "💔",
    cooldown: 3,
    npc: "romantic",
    text: "{npc} came to visit. {He} pressed {his} hand against the glass and asked, \"What happens to us?\"",
    choices: [
      { label: "Ask {him} to wait for me", emoji: "🙏", outcomes: [
        { weight: (ctx) => ctx.npc?.relationship ?? 50, text: "{npc} promised to wait. I have something to live for.", tone: "good", effects: [{ rel: [5, 10] }, { stat: "happiness", d: [5, 12] }] },
        { weight: (ctx) => (ctx.p.prison && isLife(ctx.p.prison) ? 90 : 45), text: "{npc} cried and said {he} can't do this. We're over.", tone: "bad", effects: [{ endRelationship: true }, { stat: "happiness", d: [-15, -6] }] },
      ] },
      { label: "Tell {him} to move on", emoji: "🕊️", outcomes: [{ text: "I told {npc} to live {his} life. It was the hardest and kindest thing I've ever done.", tone: "neutral", effects: [{ endRelationship: true }, { hidden: "karma", d: 5 }, { stat: "happiness", d: [-10, -4] }] }] },
    ],
  }),
  P({
    id: "prison-riot-erupts",
    title: "RIOT",
    emoji: "🔥",
    cooldown: 6,
    when: adultCell,
    text: "Someone flipped a cafeteria table and suddenly the whole block is rioting.",
    choices: [
      { label: "Hide under a table", emoji: "🫣", outcomes: [{ text: "I hid under a table eating someone's abandoned tater tots until it was over. Unharmed and slightly full.", effects: [{ stat: "happiness", d: -2 }] }] },
      { label: "Join in", emoji: "😤", outcomes: [
        { weight: 60, text: "I threw a chair with conviction. The yard will tell stories about me.", tone: "good", effects: [respect(12), behave(-20), { stat: "health", d: [-8, 0] }] },
        { weight: 37, text: "I got tear-gassed and blamed as a ringleader. Extra time.", tone: "bad", effects: [behave(-25), addYears(1), { stat: "health", d: [-15, -5] }] },
        { weight: 3, text: "I didn't make it out of the riot.", tone: "bad", effects: [{ die: "a prison riot" }] },
      ] },
      { label: "Protect a guard", emoji: "🛡️", outcomes: [{ text: "I pulled a guard into a supply closet and kept him safe. The warden personally thanked me.", tone: "good", effects: [behave(25), respect(-10), cutYears(1), { hidden: "karma", d: 8 }] }] },
    ],
  }),
  P({
    id: "prison-lockdown",
    title: "LOCKDOWN",
    emoji: "🔒",
    cooldown: 3,
    text: "The whole prison went on lockdown for a week. I ate cereal with a spork and reflected on my choices.",
    effects: [{ stat: "happiness", d: [-4, -1] }],
  }),
  P({
    id: "prison-crew-invite",
    title: "AN INVITATION",
    emoji: "🤝",
    cooldown: 4,
    when: (ctx) => !ctx.p.prison?.gang,
    text: (ctx) => `${crewOf(ctx)} sent someone to ask if I want in. Membership comes with protection, obligations and a nickname I don't get to pick.`,
    choices: [
      {
        label: "Join them",
        emoji: "✅",
        outcomes: [
          {
            text: (ctx) => `I'm with ${crewOf(ctx)} now. They call me 'Toast'. I don't know why and I'm afraid to ask.`,
            tone: "good",
            effects: [fn((ctx) => {
              if (!ctx.p.prison) return;
              ctx.p.prison.gang = crewOf(ctx);
              ctx.p.flags.crewSize = 8 + (ctx.p.age % 12);
              ctx.p.flags.crewLead = false;
            }), respect(10), behave(-5)],
          },
        ],
      },
      { label: "Stay independent", emoji: "🐺", outcomes: [{ text: "I said thanks but no thanks. Lone wolf. Slightly nervous lone wolf.", effects: [respect(2)] }] },
    ],
  }),
  P({
    id: "prison-protection",
    title: "PAY UP",
    emoji: "📝",
    cooldown: 4,
    text: "Someone slid a note under my door: 'Protection costs $1,000. Or else.'",
    choices: [
      { label: "Pay ($1,000)", emoji: "💵", when: (ctx) => ctx.p.money >= 1000, outcomes: [{ text: "I paid. Nothing bad happened, which is apparently what I paid for.", effects: [{ money: -1000 }] }] },
      { label: "Ignore it", emoji: "🗑️", outcomes: [
        { weight: (ctx) => 30 + (ctx.p.prison?.respect ?? 0) / 2, text: "Nothing happened. Turns out my reputation does the talking.", tone: "good", effects: [respect(5)] },
        { weight: 45, text: "Ignoring it was a mistake. I spent a week in the infirmary.", tone: "bad", effects: [{ stat: "health", d: [-20, -8] }, respect(-5)] },
      ] },
      { label: "Tell a guard", emoji: "👮", outcomes: [{ text: "The guards moved me to a different block. Safe, but everyone knows why.", effects: [behave(8), respect(-10)] }] },
    ],
  }),
  P({
    id: "prison-talent-show",
    title: "TALENT SHOW",
    emoji: "🎤",
    cooldown: 5,
    text: "The prison is holding a talent show. First prize is a carton of honey buns, which is basically currency in here.",
    choices: [
      { label: "Perform", emoji: "🎶", outcomes: [
        { weight: (ctx) => 30 + ctx.p.hidden.charisma / 2, text: "I sang a ballad that made a guard cry. I won the honey buns. I am rich in here.", tone: "good", effects: [respect(10), { stat: "happiness", d: [6, 12] }] },
        { weight: 40, text: "I forgot every word. Someone threw a shoe. A whole shoe.", tone: "bad", effects: [respect(-5), { stat: "happiness", d: [-6, -2] }] },
      ] },
      { label: "Watch from the back", emoji: "👏", outcomes: [{ text: "A guy juggled oranges while reciting poetry. Genuinely moving.", effects: [{ stat: "happiness", d: [2, 5] }] }] },
    ],
  }),
  P({
    id: "prison-hooch",
    title: "HOMEBREW",
    emoji: "🧃",
    cooldown: 4,
    when: adultCell,
    text: "My cellmate is fermenting fruit cocktail in a trash bag under the bunk. He calls it 'Chateau Cellblock'.",
    choices: [
      { label: "Have a sip", emoji: "🥤", outcomes: [
        { weight: 70, text: "It tasted like regret and grapefruit. I had a great night.", tone: "good", effects: [{ stat: "happiness", d: [4, 9] }, { stat: "health", d: [-4, -1] }] },
        { weight: 30, text: "The guards found it mid-sip. A week in solitary for both of us.", tone: "bad", effects: [behave(-15), { stat: "happiness", d: [-10, -4] }] },
      ] },
      { label: "Report it", emoji: "🚨", outcomes: [{ text: "The guards confiscated it. My cellmate now sleeps with one eye open, facing me.", effects: [behave(10), respect(-8), fn((ctx) => peopleByRole(ctx.s, "cellmate").forEach((c) => (c.relationship = clamp(c.relationship - 25))))] }] },
      { label: "Help brew the next batch", emoji: "🧪", outcomes: [{ text: "Our second vintage was a hit. We're the most popular cell on the block.", tone: "good", effects: [respect(8), behave(-6), fn((ctx) => peopleByRole(ctx.s, "cellmate").forEach((c) => (c.relationship = clamp(c.relationship + 15))))] }] },
    ],
  }),
  P({
    id: "prison-parole-hearing",
    title: "PAROLE BOARD",
    emoji: "🧑‍⚖️",
    manual: true,
    when: (ctx) => !!ctx.p.prison && !isLife(ctx.p.prison),
    text: (ctx) => `My parole hearing is today. Three tired people in cardigans are about to decide my future. (Behavior score: ${behavior(ctx.p)}.)`,
    choices: [
      { label: "Show genuine remorse", emoji: "🙏", outcomes: [
        { weight: (ctx) => behavior(ctx.p) * 0.6 + ctx.p.hidden.karma * 0.2, text: "I told them I've changed, and I meant it. Parole granted.", tone: "good", effects: [fn((ctx) => releaseFromPrison(ctx.s, "parole"))] },
        { weight: 45, text: "They said 'not yet'. I'll keep working on myself.", tone: "bad", effects: [{ stat: "happiness", d: [-6, -2] }] },
      ] },
      { label: "Crack a joke to break the ice", emoji: "😅", outcomes: [
        { weight: 12, text: "One board member snorted. Then they all laughed. Then they let me out!", tone: "good", effects: [fn((ctx) => releaseFromPrison(ctx.s, "parole"))] },
        { weight: 88, text: "Nobody laughed. Denied. Someone wrote 'joker' in my file.", tone: "bad", effects: [behave(-5)] },
      ] },
      { label: "Say nothing", emoji: "😶", outcomes: [
        { weight: (ctx) => behavior(ctx.p) * 0.3, text: "My record spoke for itself. Parole granted.", tone: "good", effects: [fn((ctx) => releaseFromPrison(ctx.s, "parole"))] },
        { weight: 60, text: "Silence read as defiance. Denied.", tone: "bad" },
      ] },
    ],
  }),
  P({
    id: "prison-new-cellmate",
    title: "NEW ROOMMATE",
    emoji: "🛏️",
    cooldown: 3,
    when: (ctx) => peopleByRole(ctx.s, "cellmate").length === 0,
    text: "They moved a new inmate into my cell. The snoring started immediately, in three different keys.",
    effects: [
      fn((ctx) => {
        const p = ctx.p;
        createPerson(ctx.s, { role: "cellmate", gender: p.gender, age: p.flags.juvie ? Math.min(17, Math.max(12, p.age)) : Math.max(18, p.age + int(ctx.s, -8, 12)), relationship: int(ctx.s, 25, 55) });
      }),
    ],
  }),
  P({
    id: "prison-parent-visit",
    title: "VISITOR",
    emoji: "🍪",
    cooldown: 3,
    npc: "parent",
    text: "My {role} {npc} visited with homemade cookies. The guards inspected them by eating half.",
    tone: "good",
    effects: [{ stat: "happiness", d: [5, 10] }, { rel: [3, 8] }],
  }),
  P({
    id: "prison-book-cart",
    title: "BOOK CART",
    emoji: "📖",
    cooldown: 2,
    text: "The book cart came by. I grabbed a 900-page fantasy novel and lost a whole month to it.",
    tone: "good",
    effects: [{ stat: "smarts", d: [1, 4] }, { stat: "happiness", d: [1, 4] }],
  }),
  P({
    id: "prison-tunnel",
    title: "THE TUNNEL",
    emoji: "🕳️",
    once: true,
    when: adultCell,
    text: "My neighbor has been digging a tunnel behind a poster of a beach for six years. He says it's finally done and there's room for two.",
    choices: [
      { label: "Go through it", emoji: "🏃", outcomes: [
        { weight: 40, text: "I crawled through a hundred feet of dirt and popped up in a cornfield. FREE.", tone: "good", effects: [fn((ctx) => escapeSucceeded(ctx.s))] },
        { weight: 60, text: "The tunnel came up right under the guard tower. Of course it did.", tone: "bad", effects: [fn((ctx) => void escapeFailed(ctx.s))] },
      ] },
      { label: "Tell the warden", emoji: "🐀", outcomes: [{ text: "The warden was impressed by the tunnel and grateful for the tip. My sentence got shorter.", tone: "good", effects: [behave(15), respect(-15), cutYears(1)] }] },
      { label: "Pretend I saw nothing", emoji: "🙈", outcomes: [{ text: "A week later my neighbor was gone. The poster stayed. I salute it every morning." }] },
    ],
  }),
  P({
    id: "prison-dentist",
    title: "DENTIST",
    emoji: "🦷",
    cooldown: 5,
    text: "The prison dentist has an opening. His certificate is written in crayon.",
    choices: [
      { label: "Go", emoji: "😬", outcomes: [
        { weight: 50, text: "Surprisingly decent cleaning. My smile is back.", tone: "good", effects: [{ stat: "health", d: [2, 5] }, { stat: "looks", d: [1, 3] }] },
        { weight: 50, text: "He pulled the wrong tooth. He apologized by pulling another wrong tooth.", tone: "bad", effects: [{ stat: "health", d: [-6, -2] }, { stat: "looks", d: [-4, -1] }] },
      ] },
      { label: "Skip", emoji: "🙅", outcomes: [{ text: "I decided to brush harder instead." }] },
    ],
  }),
  P({
    id: "prison-technicality",
    title: "TECHNICALITY",
    emoji: "📜",
    once: true,
    when: ({ p }) => (Number(p.flags.lawBooks) || 0) >= 4,
    text: "Reading law books paid off: I found a procedural error in my case. My next appeal will be a lot stronger.",
    tone: "good",
    effects: [fn((ctx) => (ctx.p.flags.lawBooks = 10)), { stat: "happiness", d: [4, 8] }],
  }),
  P({
    id: "prison-pen-pal",
    title: "PEN PAL",
    emoji: "📮",
    once: true,
    text: "A stranger from a church program started writing me letters. Her handwriting is beautiful and her opinions on soup are strong.",
    choices: [
      {
        label: "Write back",
        emoji: "✍️",
        outcomes: [
          {
            text: "We traded letters all year. I have a friend on the outside now.",
            tone: "good",
            effects: [fn((ctx) => void createPerson(ctx.s, { role: "friend", gender: "female", age: ctx.p.age + int(ctx.s, 5, 30), relationship: 65 })), { stat: "happiness", d: [4, 8] }],
          },
        ],
      },
      { label: "Don't bother", emoji: "🙅", outcomes: [{ text: "I didn't write back. The letters stopped. I kind of miss them." }] },
    ],
  }),
  P({
    id: "prison-juvie-class",
    title: "JUVIE CLASS",
    emoji: "✏️",
    cooldown: 2,
    when: juvie,
    text: "My juvie teacher says I have 'real potential'. She says it to everyone, but she seems to mean it with me.",
    choices: [
      { label: "Actually study", emoji: "📚", outcomes: [{ text: "I aced a history test. First A of my life.", tone: "good", effects: [{ stat: "smarts", d: [3, 6] }, behave(8)] }] },
      { label: "Sleep in class", emoji: "😴", outcomes: [{ text: "I slept through fractions. Again.", effects: [behave(-3)] }] },
    ],
  }),
  P({
    id: "prison-juvie-counselor",
    title: "COUNSELOR",
    emoji: "🛋️",
    cooldown: 2,
    when: juvie,
    text: "I had weekly sessions with the juvie counselor. We talked about anger, choices, and why I thought that was a good idea.",
    tone: "good",
    effects: [{ stat: "happiness", d: [2, 6] }, { hidden: "craziness", d: [-4, -1] }, behave(5)],
  }),
  P({
    id: "prison-juvie-parents",
    title: "FAMILY DAY",
    emoji: "👪",
    cooldown: 2,
    when: juvie,
    npc: "parent",
    text: "My {role} {npc} came for family day. {He} didn't yell. {He} just looked at me. That was worse.",
    choices: [
      { label: "Apologize", emoji: "🥺", outcomes: [{ text: "I said sorry and meant it. {npc} hugged me through the whole visit.", tone: "good", effects: [{ rel: [8, 15] }, { hidden: "karma", d: 3 }] }] },
      { label: "Act tough", emoji: "😒", outcomes: [{ text: "I acted like I didn't care. {npc} left early.", tone: "bad", effects: [{ rel: [-10, -4] }] }] },
    ],
  }),
  P({
    id: "prison-cell-search",
    title: "SHAKEDOWN",
    emoji: "🔦",
    cooldown: 3,
    text: (ctx) =>
      ctx.p.flags.contraband
        ? "The guards tossed my cell and found my smuggled phone. Solitary, plus a note in my file."
        : "The guards tossed my cell at 3 a.m. They found nothing but a very sad sock collection.",
    tone: "neutral",
    effects: [
      fn((ctx) => {
        if (!ctx.p.flags.contraband) return;
        delete ctx.p.flags.contraband;
        addBehavior(ctx.p, -15);
        const pr = ctx.p.prison;
        if (pr && !isLife(pr)) {
          pr.yearsLeft += 1;
          pr.totalSentence += 1;
        }
        log(ctx.s, "⛓️ One more year added for contraband.", "bad");
      }),
    ],
  }),
  P({
    id: "prison-flu",
    title: "OUTBREAK",
    emoji: "🤧",
    cooldown: 4,
    text: "A flu tore through the cell block. Four hundred people sharing one sneeze.",
    tone: "bad",
    effects: [{ disease: "flu" }],
  }),
  P({
    id: "prison-old-timer",
    title: "OLD TIMER",
    emoji: "👴",
    once: true,
    when: adultCell,
    text: "An old lifer named Augustus sat next to me in the yard. \"Do your time,\" he said. \"Don't let it do you.\" Then he went back to feeding pigeons.",
    tone: "good",
    effects: [{ stat: "happiness", d: [3, 7] }, behave(4), fn((ctx) => addStress(ctx.p, -6))],
  }),
  P({
    id: "prison-family-lawyer",
    title: "A FRIEND OF THE FAMILY",
    emoji: "🕴️",
    cooldown: 3,
    when: (ctx) => !!mobFamily(ctx.p),
    text: (ctx) => `${mobFamily(ctx.p)?.name ?? "The family"} sent a lawyer in a very expensive suit to check on me. "We take care of our own," he said.`,
    choices: [
      { label: "Ask him to work on my case", emoji: "⚖️", outcomes: [
        { weight: 25, text: "Two weeks later, key evidence went 'missing'. I'm free!", tone: "good", effects: [fn((ctx) => releaseFromPrison(ctx.s, "appeal"))] },
        { weight: 75, text: "He did what he could. Mostly he brought cigars.", effects: [{ stat: "happiness", d: [2, 5] }] },
      ] },
      { label: "Tell him I'm keeping quiet", emoji: "🤐", outcomes: [{ text: "He nodded approvingly. The family will remember my silence.", tone: "good", effects: [fn((ctx) => (ctx.p.flags.mobLoyalty = clamp((Number(ctx.p.flags.mobLoyalty) || 0) + 10)))] }] },
    ],
  }),
  P({
    id: "prison-crew-war",
    title: "CREW WAR",
    emoji: "⚔️",
    cooldown: 4,
    when: (ctx) => !!ctx.p.prison?.gang,
    text: (ctx) => `A rival crew wants war with ${ctx.p.prison?.gang ?? "my crew"}. Everyone is looking at me.`,
    choices: [
      { label: "Fight", emoji: "🥊", outcomes: [
        { weight: (ctx) => 20 + (Number(ctx.p.flags.crewSize) || 0) * 2, text: "We won the yard. Nobody is messing with us for a while.", tone: "good", effects: [respect(15), behave(-15), fn((ctx) => (ctx.p.flags.crewSize = (Number(ctx.p.flags.crewSize) || 0) + 2))] },
        { weight: 40, text: "We lost. Half my crew ended up in the infirmary, me included.", tone: "bad", effects: [{ stat: "health", d: [-20, -8] }, behave(-15), fn((ctx) => (ctx.p.flags.crewSize = Math.max(0, (Number(ctx.p.flags.crewSize) || 0) - 3)))] },
      ] },
      { label: "Negotiate a truce", emoji: "🕊️", outcomes: [
        { weight: (ctx) => ctx.p.hidden.charisma, text: "I brokered a truce over commissary ramen. Diplomacy!", tone: "good", effects: [respect(8), behave(5)] },
        { weight: 40, text: "They took my peace offering and laughed. We look weak now.", tone: "bad", effects: [respect(-8)] },
      ] },
    ],
  }),
  P({
    id: "prison-birthday-cake",
    title: "SMALL MERCIES",
    emoji: "🎂",
    cooldown: 6,
    text: "A guard noticed it was my birthday and slipped me a slice of cake from the break room. Humanity, in frosting form.",
    tone: "good",
    effects: [{ stat: "happiness", d: [3, 8] }],
  }),
  P({
    id: "prison-lifer-reflection",
    title: "FOUR WALLS",
    emoji: "🪟",
    cooldown: 8,
    when: (ctx) => !!ctx.p.prison && isLife(ctx.p.prison) && ctx.p.age >= 45,
    text: "I've spent more birthdays in here than out there. I know every crack in this ceiling by name.",
    tone: "neutral",
    effects: [{ stat: "happiness", d: [-6, -2] }, { hidden: "karma", d: 2 }],
  }),
  P({
    id: "prison-child-visit",
    title: "VISITOR",
    emoji: "🧒",
    cooldown: 3,
    npc: "child",
    text: "My {role} {npc} visited. {He} told me all about {his} life out there. I hung on every word.",
    tone: "good",
    effects: [{ stat: "happiness", d: [6, 12] }, { rel: [4, 8] }],
  }),
];

registerEvents(EVENTS);
