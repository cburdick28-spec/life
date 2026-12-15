// Event pack: kids. Births, toddler chaos, school years, teen rebellion, empty nest, grandkids.
// All text original. Uses npc: "child" (my sons/daughters) plus grandkid roles.
import { registerEvents } from "@/engine/registry";
import { count, makeName } from "@/engine/core";
import { int, pick } from "@/engine/rng";
import type { Ctx, Effect, EventDef, Gender, OutcomeDef } from "@/engine/types";
import { addStress, babyName, createChild, currentPartner, num } from "@/engine/systems/relationships";
import { giftPet } from "@/engine/systems/pets";

const kidAge = (lo: number, hi: number) => (c: Ctx) => !!c.npc && c.npc.alive && c.npc.age >= lo && c.npc.age <= hi;
const stress = (d: [number, number]): Effect => ({ fn: (c: Ctx) => addStress(c.s, int(c.s, d[0], d[1])) });
const g = (v: unknown): Gender => (v === "male" ? "male" : "female");

// ---------------------------------------------------------------------------
// Birth (scheduled one year after a pregnancy starts)
// ---------------------------------------------------------------------------

function birthOutcome(style: "c" | "t" | "w", flavor: string): OutcomeDef {
  return {
    text: (c) => {
      const twins = num(c.vars.twins) > 0;
      const a = String(c.vars[`n1${style}`]);
      const b = String(c.vars[`n2${style}`]);
      return twins ? `Welcome to the world, ${a} and ${b}! ${flavor}` : `Welcome to the world, ${a}! ${flavor}`;
    },
    tone: "major",
    effects: [
      { stat: "happiness", d: [8, 16] },
      stress([6, 12]),
      {
        fn: (c) => {
          const s = c.s;
          const other = typeof c.vars.other === "string" && s.people[c.vars.other] ? c.vars.other : undefined;
          createChild(s, { gender: g(c.vars.g1), first: String(c.vars[`n1${style}`]), otherParentId: other });
          count(s, "kidsBorn");
          if (num(c.vars.twins) > 0) {
            createChild(s, { gender: g(c.vars.g2), first: String(c.vars[`n2${style}`]), otherParentId: other });
            count(s, "kidsBorn");
          }
          delete s.player.flags.pregnant;
          for (const n of Object.values(s.people)) if (n.meta.pregnant) delete n.meta.pregnant;
        },
      },
    ],
  };
}

const birth: EventDef = {
  id: "kids-birth",
  tag: "Family",
  title: "BABY!",
  emoji: "👶",
  manual: true,
  inPrison: true,
  when: (c) => {
    const carrier = String(c.vars.carrier ?? "");
    if (carrier !== "player" && carrier !== "surrogate" && !c.s.people[carrier]?.alive) return false;
    // pre-roll name ideas so the popup can show them and outcome text can use them
    if (!c.vars.n1c) {
      for (const i of [1, 2]) {
        const gg = g(c.vars[`g${i}`]);
        c.vars[`n${i}c`] = babyName(c.s, gg, "classic");
        c.vars[`n${i}t`] = babyName(c.s, gg, "trendy");
        c.vars[`n${i}w`] = babyName(c.s, gg, "wild");
      }
      if (c.vars.n2c === c.vars.n1c) c.vars.n2c = makeName(c.s, g(c.vars.g2)).first;
    }
    return true;
  },
  text: (c) => {
    const twins = num(c.vars.twins) > 0;
    const kind = twins ? (c.vars.g1 === c.vars.g2 ? (c.vars.g1 === "male" ? "twin boys" : "twin girls") : "twins, a boy and a girl") : c.vars.g1 === "male" ? "a boy" : "a girl";
    const carrier = String(c.vars.carrier);
    const other = typeof c.vars.other === "string" ? c.s.people[c.vars.other] : undefined;
    const who =
      carrier === "player"
        ? "After nine months and one very long night, I gave birth"
        : carrier === "surrogate"
          ? "The surrogate called: it's time! Our baby arrived"
          : `${other?.first ?? "My partner"} went into labor at 4am and delivered`;
    const ideas = twins
      ? `Name ideas: ${c.vars.n1c} & ${c.vars.n2c} (classic), ${c.vars.n1t} & ${c.vars.n2t} (trendy), or ${c.vars.n1w} & ${c.vars.n2w} (wild).`
      : `Name ideas: ${c.vars.n1c} (classic), ${c.vars.n1t} (trendy), or ${c.vars.n1w} (wild).`;
    return `${who}. It's ${kind}! ${ideas}`;
  },
  choices: [
    { label: "Classic name", emoji: "📜", outcomes: [birthOutcome("c", "A solid name. Grandma approves. Grandma cried.")] },
    { label: "Trendy name", emoji: "✨", outcomes: [birthOutcome("t", "Very modern. Three other kids in daycare will have the same name.")] },
    { label: "Something wild", emoji: "🎸", outcomes: [birthOutcome("w", "The nurse paused before writing it down. No regrets.")] },
  ],
};

const surpriseKid: EventDef = {
  id: "kids-surprise-kid",
  tag: "Family",
  title: "KNOCK KNOCK",
  emoji: "🚪",
  manual: true,
  when: (c) => {
    if (!c.vars.kid) {
      const gg: Gender = int(c.s, 0, 1) ? "male" : "female";
      c.vars.kg = gg;
      c.vars.kid = makeName(c.s, gg).first;
      c.vars.kage = Math.max(3, Math.min(17, c.p.age - num(c.vars.born, c.p.age - 8)));
    }
    return true;
  },
  text: (c) =>
    `A ${c.vars.kage}-year-old named ${c.vars.kid} is standing on my porch with ${c.vars.who ? `${c.vars.who}, someone I met one wild night years ago` : "a stranger"}. ${c.vars.kg === "male" ? "He" : "She"} has my nose. And my eyebrows. Oh no.`,
  choices: [
    {
      label: "Welcome them in",
      emoji: "🤗",
      outcomes: [
        {
          text: "I invited {kid} in for pizza. Turns out I'm a parent now. Surprise!",
          tone: "major",
          effects: [{ stat: "happiness", d: [2, 10] }, stress([8, 15]), { fn: (c) => void createChild(c.s, { gender: g(c.vars.kg), first: String(c.vars.kid), age: num(c.vars.kage, 8) }) }],
        },
      ],
    },
    {
      label: "DNA test first ($400)",
      emoji: "🧬",
      when: (c) => c.p.money >= 400,
      outcomes: [
        { weight: 7, text: "The DNA test came back: 99.9% mine. {kid} moved into the spare room. My life is a daytime talk show.", tone: "major", effects: [{ money: -400 }, stress([8, 15]), { fn: (c) => void createChild(c.s, { gender: g(c.vars.kg), first: String(c.vars.kid), age: num(c.vars.kage, 8) }) }] },
        { weight: 3, text: "The DNA test says {kid} isn't mine. The eyebrows were a coincidence. I sent them home with snacks.", effects: [{ money: -400 }] },
      ],
    },
    { label: "Close the door", emoji: "🚪", outcomes: [{ text: "I closed the door. I'll be thinking about {kid} for the rest of my life.", tone: "bad", effects: [{ hidden: "karma", d: [-10, -5] }, { stat: "happiness", d: [-8, -3] }] }] },
  ],
};

// ---------------------------------------------------------------------------
// Toddlers (1-4)
// ---------------------------------------------------------------------------

const toddlers: EventDef[] = [
  {
    id: "kids-toddler-marker",
    tag: "Parenting",
    title: "ART",
    emoji: "🖍️",
    npc: "child",
    minAge: 18,
    cooldown: 4,
    when: kidAge(2, 5),
    text: "{npc} drew a mural on the living room wall with permanent marker. It's a portrait of me. I have nine arms.",
    choices: [
      { label: "Frame it", emoji: "🖼️", outcomes: [{ text: "I put a frame around it. Now it's art. Guests are confused. {npc} is thrilled.", tone: "good", effects: [{ rel: [5, 10] }] }] },
      { label: "Scold them", emoji: "☝️", outcomes: [{ text: "I scolded {npc}. {He} cried, then drew a sad version of me on the other wall.", effects: [{ rel: [-5, -1] }] }] },
      { label: "Repaint ($300)", emoji: "🎨", when: (c) => c.p.money >= 300, outcomes: [{ text: "I repainted the wall. {npc} watched me the whole time. Planning round two.", effects: [{ money: -300 }] }] },
    ],
  },
  {
    id: "kids-toddler-tantrum",
    tag: "Parenting",
    title: "MELTDOWN",
    emoji: "😭",
    npc: "child",
    minAge: 18,
    cooldown: 3,
    when: kidAge(1, 5),
    text: "{npc} is lying face-down in the cereal aisle screaming because I said no to cereal shaped like dinosaurs. A crowd is forming.",
    choices: [
      { label: "Buy the dino cereal", emoji: "🦕", outcomes: [{ text: "I bought the cereal. Instant silence. I have taught {npc} that screaming works. Future me will suffer.", effects: [{ rel: [3, 6] }, { money: -6 }, { hidden: "discipline", d: -1 }] }] },
      { label: "Wait it out", emoji: "⏳", outcomes: [{ text: "I calmly waited it out. Twelve minutes. A stranger gave me a thumbs up. I've never felt so seen.", tone: "good", effects: [{ hidden: "discipline", d: [1, 2] }, stress([2, 5])] }] },
      { label: "Lie down and scream too", emoji: "🫠", outcomes: [{ text: "I lay down next to {npc} and screamed too. {He} was so confused {he} stopped. Parenting genius or breakdown? Both.", tone: "good", effects: [{ rel: [2, 6] }, { stat: "happiness", d: [1, 4] }] }] },
    ],
  },
  {
    id: "kids-toddler-first-word",
    tag: "Parenting",
    emoji: "🗣️",
    npc: "child",
    minAge: 18,
    cooldown: 20,
    when: kidAge(1, 2),
    text: (c) => `${c.npc!.first}'s first word was "${pick(c.s, ["taco", "no", "dog", "phone", "uh-oh", "wow"])}". Not "mama", not "dada". We're choosing to be proud anyway.`,
    effects: [{ stat: "happiness", d: [3, 7] }, { rel: [2, 4] }],
    tone: "good",
  },
  {
    id: "kids-toddler-crayon",
    tag: "Parenting",
    emoji: "🖍️",
    npc: "child",
    minAge: 18,
    cooldown: 6,
    when: kidAge(1, 4),
    text: "{npc} ate a blue crayon. Everything is fine. Tomorrow will be colorful.",
    effects: [{ stat: "happiness", d: [-1, 2] }, stress([1, 3])],
  },
  {
    id: "kids-toddler-bedtime",
    tag: "Parenting",
    title: "BEDTIME",
    emoji: "🌙",
    npc: "child",
    minAge: 18,
    cooldown: 3,
    when: kidAge(1, 5),
    text: "It's 11pm. {npc} is wide awake, demanding water, a different blanket, and a full explanation of where the sun goes.",
    choices: [
      { label: "One more story", emoji: "📖", outcomes: [{ text: "One more story turned into six. {npc} fell asleep on story five. I fell asleep on story three.", tone: "good", effects: [{ rel: [4, 8] }, { stat: "health", d: [-2, 0] }] }] },
      { label: "Drive around the block", emoji: "🚗", outcomes: [{ text: "I drove around the block eleven times. {npc} passed out. I listened to a podcast in the driveway for an hour. Bliss.", effects: [stress([-3, -1])] }] },
      { label: "Let them cry it out", emoji: "🎧", outcomes: [{ text: "I let {npc} cry it out. {He} won. {He} always wins.", tone: "bad", effects: [{ rel: [-3, 0] }, stress([3, 6])] }] },
    ],
  },
];

// ---------------------------------------------------------------------------
// School age (5-12)
// ---------------------------------------------------------------------------

const schoolKids: EventDef[] = [
  {
    id: "kids-school-play",
    tag: "Parenting",
    title: "SCHOOL PLAY",
    emoji: "🎭",
    npc: "child",
    minAge: 20,
    cooldown: 4,
    when: kidAge(5, 11),
    text: "{npc} got cast as \"Tree Number Four\" in the school play. {He} has been rehearsing {his} one line (a rustling sound) for weeks.",
    choices: [
      { label: "Front row, cheering", emoji: "👏", outcomes: [{ text: "I sat front row and gave Tree Number Four a standing ovation. {npc} waved mid-scene. Showstopper.", tone: "good", effects: [{ rel: [8, 14] }, { stat: "happiness", d: [3, 6] }] }] },
      { label: "Skip it for work", emoji: "💼", outcomes: [{ text: "I missed the play for a meeting that could have been an email. {npc} looked for me in the crowd.", tone: "bad", effects: [{ rel: [-12, -6] }, { stat: "happiness", d: [-4, -1] }] }] },
    ],
  },
  {
    id: "kids-science-fair",
    tag: "Parenting",
    title: "SCIENCE FAIR",
    emoji: "🌋",
    npc: "child",
    minAge: 20,
    cooldown: 4,
    when: kidAge(6, 13),
    text: "{npc}'s science fair project is due tomorrow. {He} just told me. It's 9pm. {He} wants to build a working volcano.",
    choices: [
      { label: "Help a little", emoji: "🤝", outcomes: [{ weight: 2, text: "We built it together. It erupted on cue. {npc} won second place and gave me a high five.", tone: "good", effects: [{ rel: [6, 12] }, { npcStat: "smarts", d: [2, 4] }] }, { weight: 1, text: "Our volcano erupted early, in the car. The car smells like vinegar forever.", effects: [{ rel: [2, 6] }] }] },
      { label: "Build it all myself", emoji: "🛠️", outcomes: [{ text: "I built a nuclear-grade volcano. {npc} won first place and learned nothing. The other parents know.", effects: [{ rel: [2, 5] }, { hidden: "karma", d: -1 }] }] },
      { label: "Make them do it alone", emoji: "📚", outcomes: [{ text: "{npc} built it alone. It was a lump of clay labeled \"volcano (dormant)\". Honest work.", effects: [{ npcStat: "smarts", d: [1, 3] }, { rel: [-3, 1] }] }] },
    ],
  },
  {
    id: "kids-want-pet",
    tag: "Parenting",
    title: "PLEASE PLEASE PLEASE",
    emoji: "🐶",
    npc: "child",
    minAge: 20,
    cooldown: 6,
    when: (c) => kidAge(5, 13)(c) && !c.p.prison,
    text: "{npc} has made a slideshow presentation titled \"Why We Need A Dog\". It has graphs.",
    choices: [
      { label: "Get a dog", emoji: "🐕", outcomes: [{ text: "We got a dog! {npc} swore to walk it every day. I walk it every day.", tone: "good", effects: [{ rel: [10, 16] }, { fn: (c) => void giftPet(c.s, "mutt") }] }] },
      { label: "Compromise: a hamster", emoji: "🐹", outcomes: [{ text: "We got a hamster. {npc} named it Dog. Point made.", effects: [{ rel: [3, 8] }, { fn: (c) => void giftPet(c.s, "hamster") }] }] },
      { label: "No", emoji: "🙅", outcomes: [{ text: "I said no. {npc} said \"fine\" and has been barking at me ever since.", effects: [{ rel: [-8, -3] }] }] },
    ],
  },
  {
    id: "kids-bullied",
    tag: "Parenting",
    title: "BULLY",
    emoji: "😢",
    npc: "child",
    minAge: 20,
    cooldown: 5,
    when: kidAge(6, 15),
    text: "{npc} came home upset. A kid at school has been taking {his} lunch money and calling {him} names.",
    choices: [
      { label: "Talk to the school", emoji: "🏫", outcomes: [{ weight: 3, text: "I met with the principal. The bully got detention and wrote {npc} an apology with three spelling errors.", tone: "good", effects: [{ rel: [6, 12] }] }, { weight: 1, text: "The principal said \"kids will be kids\". I said some words I can't repeat in a school.", effects: [{ rel: [2, 6] }, stress([2, 5])] }] },
      { label: "Teach them to stand tall", emoji: "🦁", outcomes: [{ text: "We practiced confidence in the mirror. {npc} stood up to the bully. The bully backed down. My kid is a legend.", tone: "good", effects: [{ rel: [5, 10] }, { npcStat: "happiness", d: [5, 10] }] }] },
      { label: "Let them handle it", emoji: "🤷", outcomes: [{ text: "I told {npc} to handle it. {He} handled it by never telling me anything again.", tone: "bad", effects: [{ rel: [-8, -3] }] }] },
    ],
  },
  {
    id: "kids-report-card",
    tag: "Parenting",
    title: "REPORT CARD",
    emoji: "📄",
    npc: "child",
    minAge: 20,
    cooldown: 3,
    when: kidAge(6, 17),
    text: "{npc}'s report card arrived. There's a lot of red. One teacher just wrote \"sigh\".",
    choices: [
      { label: "Hire a tutor ($1,000)", emoji: "👩‍🏫", when: (c) => c.p.money >= 1000, outcomes: [{ text: "I hired a tutor. {npc}'s grades went up. So did {his} vocabulary. {He} called me \"obtuse\" yesterday.", tone: "good", effects: [{ money: -1000 }, { npcStat: "smarts", d: [3, 8] }] }] },
      { label: "Study together", emoji: "📚", outcomes: [{ text: "We did homework together every night. I learned I don't remember fractions. We both improved.", tone: "good", effects: [{ rel: [4, 8] }, { npcStat: "smarts", d: [2, 5] }, { stat: "smarts", d: [0, 2] }] }] },
      { label: "Ground them", emoji: "🔒", outcomes: [{ text: "Grounded until the grades improve. {npc} now speaks to me only in sighs.", effects: [{ rel: [-8, -3] }, { npcStat: "smarts", d: [0, 3] }] }] },
    ],
  },
  {
    id: "kids-lost-tooth",
    tag: "Parenting",
    title: "TOOTH FAIRY",
    emoji: "🦷",
    npc: "child",
    minAge: 20,
    cooldown: 2,
    when: kidAge(5, 9),
    text: "{npc} lost a tooth and put it under {his} pillow. I am the tooth fairy. What's the going rate?",
    choices: [
      { label: "A shiny coin", emoji: "🪙", outcomes: [{ text: "One coin. {npc} found out {his} friend got twenty dollars. The tooth fairy is now considered cheap.", effects: [{ rel: [-2, 1] }] }] },
      { label: "Twenty bucks", emoji: "💵", when: (c) => c.p.money >= 20, outcomes: [{ text: "Twenty bucks. {npc} is now trying to pull out a second tooth. I've created a monster.", tone: "good", effects: [{ money: -20 }, { rel: [3, 6] }] }] },
      { label: "Forget entirely", emoji: "😬", outcomes: [{ text: "I forgot. {npc} woke up to a tooth and no money. I said the fairy was \"backed up\". {He} has trust issues now.", tone: "bad", effects: [{ rel: [-5, -2] }] }] },
    ],
  },
  {
    id: "kids-imaginary-friend",
    tag: "Parenting",
    emoji: "👻",
    npc: "child",
    minAge: 20,
    cooldown: 10,
    when: kidAge(3, 7),
    text: "{npc} has an imaginary friend named Gary. Gary needs his own seat at dinner. Gary does not like my cooking.",
    effects: [{ rel: [1, 3] }, { stat: "happiness", d: [0, 3] }],
  },
  {
    id: "kids-swear-word",
    tag: "Parenting",
    title: "LANGUAGE!",
    emoji: "🤬",
    npc: "child",
    minAge: 20,
    cooldown: 5,
    when: kidAge(3, 9),
    text: "{npc} said a very bad word at {his} grandmother's birthday. Everyone turned to look at me. {He} definitely learned it from me.",
    choices: [
      { label: "Take responsibility", emoji: "🙋", outcomes: [{ text: "I admitted it was me. Grandma said she wasn't surprised. Somehow that's worse.", effects: [{ hidden: "karma", d: 1 }] }] },
      { label: "Blame the TV", emoji: "📺", outcomes: [{ text: "I blamed television. {npc} said, \"No, you say it in the car.\" Betrayed by my own blood.", tone: "bad", effects: [{ stat: "happiness", d: [-3, 0] }] }] },
    ],
  },
  {
    id: "kids-parent-teacher",
    tag: "Parenting",
    title: "CONFERENCE",
    emoji: "🍎",
    npc: "child",
    minAge: 20,
    cooldown: 4,
    when: kidAge(6, 16),
    text: "{npc}'s teacher wants a parent-teacher conference. The email subject line is just \"So.\"",
    choices: [
      { label: "Go, notebook in hand", emoji: "📓", outcomes: [{ weight: 1, text: "Good news: {npc} is \"a natural leader\". Bad news: {he} leads the class in unrest.", effects: [{ rel: [0, 4] }] }, { weight: 1, text: "Turns out {npc} is doing great and the teacher just wanted to say so. I almost cried in a tiny chair.", tone: "good", effects: [{ rel: [4, 8] }, { stat: "happiness", d: [2, 5] }] }] },
      { label: "Reschedule forever", emoji: "📅", outcomes: [{ text: "I rescheduled four times. The teacher now sends emails directly to {npc}.", tone: "bad", effects: [{ rel: [-4, 0] }] }] },
    ],
  },
  {
    id: "kids-sleepover",
    tag: "Parenting",
    emoji: "🏕️",
    npc: "child",
    minAge: 20,
    cooldown: 4,
    when: kidAge(7, 13),
    text: "{npc} hosted a sleepover. Eight kids, zero sleep, one destroyed couch. I found a pancake on the ceiling.",
    effects: [{ rel: [3, 7] }, stress([2, 5])],
  },
];

// ---------------------------------------------------------------------------
// Teens (13-17)
// ---------------------------------------------------------------------------

const teens: EventDef[] = [
  {
    id: "kids-teen-curfew",
    tag: "Parenting",
    title: "CURFEW",
    emoji: "🕐",
    npc: "child",
    minAge: 28,
    cooldown: 3,
    when: kidAge(14, 17),
    text: "It's 2am. {npc}'s curfew was 11. {He} just tiptoed in carrying {his} shoes like a cartoon burglar.",
    choices: [
      { label: "Ground them", emoji: "🔒", outcomes: [{ text: "Grounded for two weeks. {npc} said I'm \"literally a prison warden\". I'm fine with that.", effects: [{ rel: [-8, -3] }] }] },
      { label: "Calm talk in the morning", emoji: "☕", outcomes: [{ weight: 2, text: "We talked over pancakes. {npc} actually apologized. I didn't know {he} could.", tone: "good", effects: [{ rel: [3, 8] }] }, { weight: 1, text: "We talked. {npc} nodded at everything, then snuck out again the next weekend.", effects: [{ rel: [-2, 2] }] }] },
      { label: "Pretend I was asleep", emoji: "😴", outcomes: [{ text: "I pretended I didn't notice. {npc} pretended {he} didn't notice me noticing. Peace through mutual denial.", effects: [{ rel: [0, 3] }, { hidden: "discipline", d: -1 }] }] },
    ],
  },
  {
    id: "kids-teen-tattoo",
    tag: "Parenting",
    title: "INK",
    emoji: "🖋️",
    npc: "child",
    minAge: 28,
    cooldown: 5,
    when: kidAge(15, 17),
    text: "{npc} wants a tattoo of a flaming skull riding a skateboard. On {his} neck. For {his} birthday.",
    choices: [
      { label: "Absolutely not", emoji: "🙅", outcomes: [{ text: "Absolutely not. {npc} drew it on with a marker instead. It's been there for a week.", effects: [{ rel: [-6, -2] }] }] },
      { label: "Compromise: a temporary one", emoji: "🩹", outcomes: [{ text: "We got a temporary tattoo. It washed off in two days and so did {his} interest. Parenting win.", tone: "good", effects: [{ rel: [2, 6] }] }] },
      { label: "Get matching ones", emoji: "🤝", outcomes: [{ text: "I said I'd sign if we got matching tattoos. {npc} was so horrified {he} dropped the whole idea.", tone: "good", effects: [{ rel: [3, 7] }, { stat: "happiness", d: [2, 5] }] }] },
    ],
  },
  {
    id: "kids-teen-car",
    tag: "Parenting",
    title: "WHEELS",
    emoji: "🚗",
    npc: "child",
    minAge: 32,
    cooldown: 6,
    when: kidAge(16, 18),
    text: "{npc} passed {his} driving test and is now looking at me with car eyes. Big, hopeful car eyes.",
    choices: [
      { label: "Brand new car ($30,000)", emoji: "🚙", when: (c) => c.p.money >= 30000, outcomes: [{ text: "I bought {npc} a brand-new car. {He} hugged me for the first time in three years. The car got a dent in four days.", tone: "good", effects: [{ money: -30000 }, { rel: [15, 25] }] }] },
      { label: "Old beater ($3,000)", emoji: "🚘", when: (c) => c.p.money >= 3000, outcomes: [{ text: "I bought {npc} a beat-up hatchback with 200,000 miles. {He} named it \"The Tetanus\". {He} loves it.", tone: "good", effects: [{ money: -3000 }, { rel: [6, 12] }] }] },
      { label: "Bus pass", emoji: "🚌", outcomes: [{ text: "I bought {npc} a bus pass and said it builds character. {npc} says it builds resentment.", effects: [{ money: -60 }, { rel: [-6, -2] }] }] },
    ],
  },
  {
    id: "kids-teen-embarrassing",
    tag: "Parenting",
    emoji: "🙄",
    npc: "child",
    minAge: 28,
    cooldown: 4,
    when: kidAge(13, 17),
    text: "{npc} asked me to drop {him} off a full block from school so nobody sees me. I waved anyway. Out the window. Both arms.",
    effects: [{ rel: [-3, 0] }, { stat: "happiness", d: [1, 4] }],
  },
  {
    id: "kids-teen-party",
    tag: "Parenting",
    title: "HOUSE PARTY",
    emoji: "🎉",
    npc: "child",
    minAge: 30,
    cooldown: 5,
    when: kidAge(15, 17),
    text: "I came home a day early from my trip and there's a party in my house. Someone is in the pool fully clothed. {npc} has gone very pale.",
    choices: [
      { label: "Shut it down", emoji: "🚨", outcomes: [{ text: "I turned on the lights and said \"party's over\" in my scariest voice. Forty teens fled in eleven seconds. Impressive, honestly.", effects: [{ rel: [-10, -5] }, { money: -500 }] }] },
      { label: "Make them clean everything", emoji: "🧹", outcomes: [{ text: "I let everyone stay, on the condition that they cleaned. The house has never been cleaner. {npc} has never been more embarrassed.", tone: "good", effects: [{ rel: [-2, 4] }] }] },
      { label: "Join the party", emoji: "🕺", outcomes: [{ text: "I joined in and showed everyone my dance moves. {npc} will need years of therapy.", tone: "bad", effects: [{ rel: [-15, -8] }, { stat: "happiness", d: [3, 7] }] }] },
    ],
  },
  {
    id: "kids-teen-crush",
    tag: "Parenting",
    title: "ADVICE",
    emoji: "💌",
    npc: "child",
    minAge: 28,
    cooldown: 4,
    when: kidAge(13, 17),
    text: "{npc} awkwardly asked me how to tell someone at school that {he} likes them. {He} is staring at the floor so hard it might crack.",
    choices: [
      { label: "Give heartfelt advice", emoji: "💗", outcomes: [{ text: "I told {npc} to just be honest and kind. {He} did. It worked! {He} pretends I had nothing to do with it.", tone: "good", effects: [{ rel: [6, 12] }] }] },
      { label: "Tell my own embarrassing story", emoji: "😂", outcomes: [{ text: "I told {npc} about my first crush disaster. {He} laughed so hard {he} forgot to be nervous.", tone: "good", effects: [{ rel: [5, 10] }] }] },
      { label: "Tease them", emoji: "😜", outcomes: [{ text: "I said \"ooooh\" in a sing-song voice. {npc} left the room and will never ask me anything again.", tone: "bad", effects: [{ rel: [-8, -4] }] }] },
    ],
  },
  {
    id: "kids-teen-job",
    tag: "Parenting",
    emoji: "🍔",
    npc: "child",
    minAge: 28,
    cooldown: 6,
    when: kidAge(15, 17),
    text: "{npc} got a part-time job flipping burgers. {He} comes home smelling like fryer oil and explains capitalism to me.",
    effects: [{ rel: [1, 4] }, { stat: "happiness", d: [2, 4] }, { fn: (c) => void (c.npc && (c.npc.money += int(c.s, 800, 3000))) }],
    tone: "good",
  },
  {
    id: "kids-teen-influencer",
    tag: "Parenting",
    title: "BIG DREAMS",
    emoji: "📱",
    npc: "child",
    minAge: 30,
    once: true,
    weight: 4,
    when: kidAge(15, 17),
    text: "{npc} announced {he} is dropping out of high school to become a full-time video creator. {He} has 212 followers.",
    choices: [
      { label: "Finish school first", emoji: "🎓", outcomes: [{ text: "I said school first, dreams after. {npc} called me a dream crusher. {He} graduated anyway.", effects: [{ rel: [-6, -2] }, { npcStat: "smarts", d: [2, 5] }] }] },
      { label: "Support it, with a deadline", emoji: "⏱️", outcomes: [{ weight: 1, text: "I gave {npc} a year to make it. {He} hit 50,000 followers. I'm now a recurring character. I hate it. I love it.", tone: "good", effects: [{ rel: [8, 14] }] }, { weight: 2, text: "I gave {npc} a year. {He} reached 400 followers and quietly re-enrolled.", effects: [{ rel: [3, 6] }] }] },
    ],
  },
];

// ---------------------------------------------------------------------------
// Adult kids & empty nest
// ---------------------------------------------------------------------------

const adultKids: EventDef[] = [
  {
    id: "kids-empty-nest",
    tag: "Family",
    title: "EMPTY NEST",
    emoji: "🪺",
    npc: "child",
    minAge: 36,
    cooldown: 8,
    when: (c) => kidAge(18, 20)(c) && !!c.npc!.meta.movedOut,
    text: "{npc}'s bedroom is empty now. It still smells like {his} body spray. What do I do with it?",
    choices: [
      { label: "Turn it into a home gym", emoji: "🏋️", outcomes: [{ text: "I turned it into a gym. I've used it twice. Mostly I hang laundry on the treadmill.", effects: [{ stat: "health", d: [0, 3] }] }] },
      { label: "Keep it exactly as it is", emoji: "🛏️", outcomes: [{ text: "I kept it exactly the same. Sometimes I sit in there. That's normal. Probably.", effects: [{ stat: "happiness", d: [-3, 2] }, { rel: [2, 5] }] }] },
      { label: "Rent it out", emoji: "💰", outcomes: [{ text: "I rented it to a quiet grad student. {npc} found out and called it \"replacement\". It's a little bit replacement.", effects: [{ money: [2000, 6000] }, { rel: [-6, -2] }] }] },
    ],
  },
  {
    id: "kids-boomerang",
    tag: "Family",
    title: "BOOMERANG",
    emoji: "🪃",
    npc: "child",
    minAge: 40,
    cooldown: 8,
    when: kidAge(20, 35),
    text: "{npc} called. {He} lost {his} apartment and wants to move back home \"just for a few weeks\". There are three suitcases already in the car.",
    choices: [
      { label: "Welcome back", emoji: "🏠", outcomes: [{ text: "{npc} moved back in. A few weeks became a year. I'm doing {his} laundry again. I don't hate it.", tone: "good", effects: [{ rel: [8, 14] }, stress([2, 5])] }] },
      { label: "Yes, but they pay rent", emoji: "📝", outcomes: [{ text: "I charged {npc} a small rent. {He} paid it in cash, coins and one gift card. Life lessons.", effects: [{ rel: [-2, 3] }, { money: [600, 2400] }] }] },
      { label: "No, tough love", emoji: "🧱", outcomes: [{ text: "I said no. {npc} slept on a friend's couch and figured it out. {He} hasn't fully forgiven me.", effects: [{ rel: [-12, -6] }, { npcStat: "happiness", d: [-8, -2] }] }] },
    ],
  },
  {
    id: "kids-loan",
    tag: "Family",
    title: "A LOAN",
    emoji: "💸",
    npc: "child",
    minAge: 40,
    cooldown: 5,
    when: kidAge(20, 60),
    text: "{npc} asked to borrow $5,000 for \"a business opportunity\". {He} won't say what it is. {He} keeps saying \"crypto-adjacent\".",
    choices: [
      { label: "Give it", emoji: "💵", when: (c) => c.p.money >= 5000, outcomes: [{ weight: 1, text: "I gave {npc} the money. The business worked! {He} paid me back with interest and a fruit basket.", tone: "good", effects: [{ money: 1000 }, { rel: [8, 14] }] }, { weight: 2, text: "I gave {npc} the money. The business is \"pivoting\". The money is gone.", tone: "bad", effects: [{ money: -5000 }, { rel: [4, 8] }] }] },
      { label: "Refuse", emoji: "🙅", outcomes: [{ text: "I said no. {npc} said I never believed in {him}. Then {he} asked if I'd cosign a loan.", effects: [{ rel: [-8, -3] }] }] },
    ],
  },
  {
    id: "kids-wedding",
    tag: "Family",
    title: "THEIR WEDDING",
    emoji: "💒",
    npc: "child",
    minAge: 40,
    cooldown: 10,
    when: (c) => {
      if (!kidAge(22, 45)(c) || Object.values(c.s.people).some((x) => x.alive && x.meta.spouseOf === c.npc!.id)) return false;
      if (!c.vars.fiance) c.vars.fiance = makeName(c.s, int(c.s, 0, 1) ? "female" : "male").first;
      return true;
    },
    text: "{npc} is getting married to someone named {fiance}! They're asking if I can help pay for the wedding.",
    choices: [
      { label: "Pay for everything ($30,000)", emoji: "💰", when: (c) => c.p.money >= 30000, outcomes: [{ text: "I paid for the whole thing. My toast made everyone cry. I'm the best parent at any wedding, ever.", tone: "good", effects: [{ money: -30000 }, { rel: [12, 20] }, { stat: "happiness", d: [6, 12] }] }] },
      { label: "Chip in ($5,000)", emoji: "🎁", when: (c) => c.p.money >= 5000, outcomes: [{ text: "I chipped in for the flowers and the cake. The cake had my face on it. Nobody can explain why.", tone: "good", effects: [{ money: -5000 }, { rel: [6, 12] }, { stat: "happiness", d: [3, 8] }] }] },
      { label: "Just show up", emoji: "🙂", outcomes: [{ text: "I just showed up with a card. {npc} smiled, but I saw the side-eye.", effects: [{ rel: [-3, 2] }, { stat: "happiness", d: [2, 5] }] }] },
    ],
  },
  {
    id: "kids-holidays",
    tag: "Family",
    emoji: "🦃",
    npc: "child",
    minAge: 45,
    cooldown: 4,
    when: (c) => kidAge(18, 80)(c) && c.npc!.relationship >= 50,
    text: "{npc} came home for the holidays. We argued about board game rules for three hours. It was perfect.",
    effects: [{ rel: [4, 8] }, { stat: "happiness", d: [3, 7] }, stress([-4, -1])],
    tone: "good",
  },
  {
    id: "kids-forgot-birthday",
    tag: "Family",
    emoji: "🎂",
    npc: "child",
    minAge: 45,
    cooldown: 6,
    when: kidAge(20, 70),
    text: "{npc} forgot my birthday. Then posted a photo of {his} brunch. Then remembered at 11:58pm. The text said \"hbd\".",
    effects: [{ rel: [-4, -1] }, { stat: "happiness", d: [-4, -1] }],
  },
  {
    id: "kids-success",
    tag: "Family",
    emoji: "🏆",
    npc: "child",
    minAge: 45,
    cooldown: 8,
    when: (c) => kidAge(24, 60)(c) && !!c.npc!.jobTitle,
    text: "{npc} got a big promotion! {He} took me out to dinner and paid. I didn't know how to handle it. I tried to pay twice.",
    effects: [{ rel: [4, 8] }, { stat: "happiness", d: [4, 8] }, { fn: (c) => void (c.npc && ((c.npc.salary = Math.round(num(c.npc.salary, 40000) * 1.2)), (c.npc.money += int(c.s, 5000, 30000)))) }],
    tone: "good",
  },
  {
    id: "kids-retirement-home",
    tag: "Family",
    title: "THE BROCHURE",
    emoji: "🏡",
    npc: "child",
    minAge: 75,
    once: true,
    weight: 5,
    when: kidAge(40, 90),
    text: "{npc} left a glossy brochure on my kitchen table: \"Sunny Meadows Senior Living — Bingo Every Night!\" {He} is pretending {he} doesn't know how it got there.",
    choices: [
      { label: "Give it a try", emoji: "🎲", outcomes: [{ text: "I moved in. I'm undefeated at bingo and have three new friends and a nemesis named Harold. Thriving.", tone: "good", effects: [{ stat: "happiness", d: [3, 8] }, { stat: "health", d: [1, 4] }, { rel: [3, 6] }] }] },
      { label: "Absolutely not", emoji: "🙅", outcomes: [{ text: "I told {npc} I'll leave this house in a box and not a day sooner. {He} took the brochure back. For now.", effects: [{ rel: [-5, 0] }] }] },
    ],
  },
  {
    id: "kids-grandkid-news",
    tag: "Family",
    emoji: "🍼",
    npc: "child",
    minAge: 40,
    cooldown: 10,
    weight: 3,
    when: (c) => kidAge(21, 44)(c) && Object.values(c.s.people).some((x) => x.alive && x.meta.spouseOf === c.npc!.id),
    text: "{npc} handed me a tiny pair of socks at dinner. It took me a full minute to get it. Then I screamed. A grandkid might be on the way someday soon!",
    effects: [{ rel: [5, 10] }, { stat: "happiness", d: [4, 8] }],
    tone: "good",
  },
];

// ---------------------------------------------------------------------------
// Grandkids
// ---------------------------------------------------------------------------

function grandkidEvents(role: "grandson" | "granddaughter"): EventDef[] {
  return [
    {
      id: `kids-${role}-babysit`,
      tag: "Family",
      title: "BABYSITTING",
      emoji: "🧸",
      npc: role,
      minAge: 40,
      cooldown: 4,
      when: (c) => kidAge(1, 10)(c) && !c.p.prison,
      text: "My kid dropped {npc} off for the weekend with a three-page list of rules. I'm not following a single one.",
      choices: [
        { label: "Sugar and cartoons", emoji: "🍬", outcomes: [{ text: "We had ice cream for breakfast and stayed up late. {npc} says I'm the best. The parents say otherwise.", tone: "good", effects: [{ rel: [8, 14] }, { stat: "happiness", d: [4, 8] }] }] },
        { label: "Teach them a life skill", emoji: "🎣", outcomes: [{ text: "I taught {npc} how to fish. We caught nothing. We talked for six hours. Best weekend of my year.", tone: "good", effects: [{ rel: [6, 12] }, { npcStat: "smarts", d: [1, 3] }, { stat: "happiness", d: [3, 6] }] }] },
        { label: "Nap through it", emoji: "😴", outcomes: [{ text: "I fell asleep in my chair. {npc} painted my nails. Purple. I've decided I like it.", effects: [{ rel: [2, 6] }] }] },
      ],
    },
    {
      id: `kids-${role}-drawing`,
      tag: "Family",
      emoji: "🖍️",
      npc: role,
      minAge: 40,
      cooldown: 6,
      when: kidAge(3, 9),
      text: "{npc} drew a picture of me. I'm very round and have a cape. It's on my fridge forever.",
      effects: [{ rel: [3, 6] }, { stat: "happiness", d: [3, 6] }],
      tone: "good",
    },
    {
      id: `kids-${role}-teen-visit`,
      tag: "Family",
      emoji: "📱",
      npc: role,
      minAge: 55,
      cooldown: 5,
      when: kidAge(13, 19),
      text: "{npc} visited and set up my phone so I can send stickers. I've sent 400 stickers since. {He} has muted me.",
      effects: [{ rel: [2, 5] }, { stat: "happiness", d: [2, 5] }],
    },
  ];
}

// ---------------------------------------------------------------------------
// Misc parenting
// ---------------------------------------------------------------------------

const misc: EventDef[] = [
  {
    id: "kids-sleep-deprived",
    tag: "Parenting",
    emoji: "☕",
    npc: "child",
    minAge: 18,
    cooldown: 4,
    when: kidAge(0, 1),
    text: "I haven't slept more than two hours in a row since {npc} was born. I put my phone in the fridge and the milk in my pocket today.",
    effects: [{ stat: "health", d: [-3, -1] }, stress([4, 8]), { rel: [2, 4] }],
  },
  {
    id: "kids-coparent-drama",
    tag: "Family",
    title: "CO-PARENTING",
    emoji: "📅",
    npc: "child",
    minAge: 20,
    cooldown: 5,
    when: (c) => {
      if (!kidAge(2, 17)(c)) return false;
      const other = typeof c.npc!.meta.otherParentId === "string" ? c.s.people[c.npc!.meta.otherParentId] : undefined;
      return !!other && other.alive && (other.role === "ex" || other.role === "exspouse");
    },
    text: "{npc}'s other parent and I are fighting over who gets the holidays this year. {npc} just wants everyone to stop yelling.",
    choices: [
      { label: "Compromise", emoji: "🤝", outcomes: [{ text: "We split the holidays down the middle. {npc} got two dinners and twice the presents. Winning.", tone: "good", effects: [{ rel: [4, 8] }] }] },
      { label: "Fight for every day", emoji: "⚖️", outcomes: [{ text: "I hired a lawyer to fight over Thanksgiving. I won a turkey and lost a lot of money.", tone: "bad", effects: [{ money: -2500 }, { rel: [-6, -2] }, stress([5, 10])] }] },
    ],
  },
  {
    id: "kids-stepkid",
    tag: "Family",
    emoji: "🧩",
    npc: "child",
    minAge: 25,
    cooldown: 8,
    when: (c) => {
      if (!kidAge(4, 17)(c)) return false;
      const sp = currentPartner(c.s);
      return !!sp && sp.role === "spouse" && c.npc!.meta.otherParentId !== sp.id;
    },
    text: "My spouse and {npc} still haven't quite clicked. {npc} keeps reminding everyone that \"you're not my real parent\".",
    choices: [
      { label: "Plan a family day", emoji: "🎡", outcomes: [{ weight: 2, text: "We went to the fair together. My spouse won {npc} a giant stuffed banana. Ice: broken.", tone: "good", effects: [{ rel: [4, 8] }] }, { weight: 1, text: "Family day ended with {npc} refusing to get off the carousel. Progress is slow.", effects: [{ rel: [0, 3] }] }] },
      { label: "Give it time", emoji: "⏳", outcomes: [{ text: "We gave it time. Slowly, {npc} started saving my spouse a seat at dinner.", effects: [{ rel: [1, 4] }] }] },
    ],
  },
];

registerEvents([birth, surpriseKid, ...toddlers, ...schoolKids, ...teens, ...adultKids, ...grandkidEvents("grandson"), ...grandkidEvents("granddaughter"), ...misc]);
