// Event pack: family. Parents, siblings, kids and spouses, via the `npc:` binding.
// All text is original writing for Lifespan.
import { addRel, clamp, createPerson } from "@/engine/core";
import { registerEvents } from "@/engine/registry";
import type { Ctx, Effect, EventDef, Role } from "@/engine/types";
import {
  cash, charm, crazy, disc, echoFx, hap, hasAny, hasCash, hp, karma, rel, smt, stress, tally, wHid, wStat, will,
} from "./echoes";

const PARENT_ROLES: Role[] = ["mother", "father", "stepmother", "stepfather"];
const ELDERS: Role[] = ["mother", "father", "grandmother", "grandfather", "stepmother", "stepfather"];

const first = (c: Ctx, role: Role) => Object.values(c.s.people).find((x) => x.alive && x.role === role);
const parentsTogether = (c: Ctx) => {
  const m = first(c, "mother");
  const f = first(c, "father");
  return !!m && !!f && !m.meta.separated && !f.meta.separated;
};
const lostAnElder = (c: Ctx) => Object.values(c.s.people).some((x) => !x.alive && ELDERS.includes(x.role));
const ageIn = (lo: number, hi: number) => ({ npc }: Ctx) => !!npc && npc.age >= lo && npc.age <= hi;

/** Adjust the relationship of the first living person with a role (no-op if none). */
const relRole = (role: Role, d: number): Effect => ({
  fn: (c) => {
    const x = first(c, role);
    if (x) addRel(x, d);
  },
});
const separateParents: Effect = {
  fn: (c) => {
    for (const r of ["mother", "father"] as Role[]) {
      const x = first(c, r);
      if (x) x.meta.separated = true;
    }
  },
};
/** The bound parent remarries: adds a step-parent of the other gender (once). */
const addStepParent: Effect = {
  fn: (c) => {
    if (!c.npc) return;
    const role: Role = c.npc.gender === "female" ? "stepfather" : "stepmother";
    if (first(c, role)) return;
    createPerson(c.s, { role, gender: role === "stepfather" ? "male" : "female", age: clamp(c.npc.age + 2, 25, 95), relationship: 45 });
  },
};

export const FAMILY_EVENTS: EventDef[] = [
  // ---------------- passive ----------------
  { id: "family-dad-joke", tag: "Family", minAge: 5, maxAge: 40, cooldown: 6, npc: "father", text: "My {role} {npc} told the same joke about cheese at every single meal this year. I laughed every time. I'm not sure who's winning.", effects: [hap(2), rel(3)] },
  { id: "family-mom-voicemail", tag: "Family", minAge: 18, maxAge: 60, cooldown: 5, npc: "mother", text: "My {role} {npc} left me a four-minute voicemail that began 'It's your mother' and ended with a recipe. I saved it forever.", effects: [hap(3), rel(4)] },
  { id: "family-tech-support", tag: "Family", minAge: 25, maxAge: 70, cooldown: 3, npc: "parent", when: ageIn(55, 110), text: "I spent my entire visit fixing {npc}'s printer, phone and a TV remote {he} had 'accidentally' programmed into a foreign language.", effects: [hap(-1), rel(5), smt(1)] },
  { id: "family-parent-retires", tag: "Family", minAge: 18, maxAge: 60, once: true, npc: "parent", when: ageIn(60, 75), text: "My {role} {npc} retired and immediately became obsessed with birds. {He} calls me daily with sightings. I now know what a nuthatch is.", effects: [hap(2), rel(5), smt(1)] },
  { id: "family-kid-first-word", tag: "Family", minAge: 18, once: true, npc: "child", when: ageIn(1, 2), text: "My {role} {npc} said {his} first word. It was my first name. Not 'mom,' not 'dad.' My actual name. Disrespectful. Hilarious.", effects: [hap(8), rel(5)], tone: "good" },
  { id: "family-kid-drawing", tag: "Family", minAge: 20, cooldown: 4, npc: "child", when: ageIn(3, 8), text: "{npc} drew a family portrait. I have seven fingers and appear to be on fire. It's on the fridge. It's the best thing on the fridge.", effects: [hap(5), rel(4)], tone: "good" },
  { id: "family-spouse-cooking", tag: "Love", minAge: 20, cooldown: 4, npc: "spouse", text: "My {role} {npc} tried a new recipe. It was technically food. I ate all of it and said 'wow.' That's love.", effects: [hap(2), rel(5), karma(1)] },
  { id: "family-sibling-text", tag: "Family", minAge: 16, cooldown: 4, npc: "sibling", text: "My {role} {npc} sent me a meme at 2 a.m. with no context. We haven't talked in weeks. This counts as talking.", effects: [hap(3), rel(4)] },
  { id: "family-grandpa-stories", tag: "Family", minAge: 5, maxAge: 25, cooldown: 4, npc: "grandfather", text: "Grandpa {npc} told me about the summer he 'wrestled a bear.' Last year it was a large dog. Next year it'll be a dragon. I'll be there.", effects: [hap(4), rel(6)] },
  { id: "family-grandma-sweater", tag: "Family", minAge: 3, maxAge: 30, cooldown: 5, npc: "grandmother", text: "Grandma {npc} knitted me a sweater with my name on it. Spelled wrong. I wore it anyway, proudly, to everything.", effects: [hap(4), rel(8)], tone: "good" },
  { id: "family-dna-surprise", tag: "Family", minAge: 18, maxAge: 70, once: true, weight: 4, text: "My mail-in DNA test says I'm two percent 'unidentified coastal people' and have a third cousin who's a professional yodeler. I need to sit down.", effects: [hap(2), crazy(2), smt(1)] },
  { id: "family-kid-graduates", tag: "Family", minAge: 30, once: true, npc: "child", when: ageIn(17, 19), text: "My {role} {npc} graduated high school. I brought a sign with {his} baby photo on it. {He} pretended not to know me. I cried loud enough for both of us.", effects: [hap(10), rel(6)], tone: "good" },

  // ---------------- choices ----------------
  {
    id: "family-parents-fighting",
    tag: "Family",
    title: "THE DISHWASHER WAR",
    emoji: "🍽️",
    minAge: 5,
    maxAge: 17,
    cooldown: 3,
    when: parentsTogether,
    text: "My parents are fighting about how to load the dishwasher again. Voices are raised. A spatula has been pointed.",
    choices: [
      { label: "Hide in my room", emoji: "🎧", outcomes: [{ text: "I put on headphones and built a pillow fort. The fort held. The dishwasher remains a contested territory.", effects: [hap(-3)] }] },
      {
        label: "Mediate",
        emoji: "🕊️",
        outcomes: [
          { weight: wHid("charisma"), text: "I walked in and said 'Let's all calm down.' They looked at me, looked at each other and burst out laughing. Crisis averted by child.", effects: [hap(5), charm(3), relRole("mother", 5), relRole("father", 5)], tone: "good" },
          { weight: 1, text: "I tried to mediate. Now they're both mad at me. That's technically teamwork.", effects: [hap(-4)] },
        ],
      },
      { label: "Load it myself, perfectly", emoji: "🧽", outcomes: [{ text: "While they argued, I quietly loaded the dishwasher with military precision. They stopped mid-sentence. I bowed and left.", effects: [hap(4), disc(3), relRole("mother", 4), relRole("father", 4)], tone: "good" }] },
    ],
  },
  {
    id: "family-parents-divorce",
    tag: "Family",
    title: "THE KITCHEN TABLE",
    emoji: "💔",
    minAge: 4,
    maxAge: 25,
    once: true,
    weight: 3,
    when: parentsTogether,
    text: "My parents sat me down at the kitchen table, which is never good. They're getting divorced. Dad is getting the grill. Mom is getting the good knives. I am, apparently, a shared custody item.",
    choices: [
      { label: "Stay mostly with Mom", emoji: "👩", outcomes: [{ text: "I moved in with Mom. Dad's place has a futon and a fridge full of condiments. I visit on weekends and eat mustard.", effects: [hap(-8), separateParents, relRole("mother", 10), relRole("father", -5)], tone: "bad" }] },
      { label: "Stay mostly with Dad", emoji: "👨", outcomes: [{ text: "I moved in with Dad. We eat cereal for dinner and it's honestly fine. Mom calls every night and asks if I've seen a vegetable.", effects: [hap(-8), separateParents, relRole("father", 10), relRole("mother", -5)], tone: "bad" }] },
      { label: "Split time evenly", emoji: "🔁", outcomes: [{ text: "Two houses, two toothbrushes, two birthdays. It's exhausting. It's also two birthdays.", effects: [hap(-5), separateParents, will(3)], tone: "bad" }] },
    ],
  },
  {
    id: "family-parent-remarries",
    tag: "Family",
    title: "NEW SPOUSE",
    emoji: "💒",
    minAge: 6,
    maxAge: 45,
    once: true,
    weight: 5,
    npc: "parent",
    when: (c) => !!c.npc && (c.npc.role === "mother" || c.npc.role === "father") && !!c.npc.meta.separated && c.npc.age < 75,
    text: "My {role} {npc} is getting remarried, to someone who owns three boats and calls everybody 'champ.' Including me. Including {npc}.",
    choices: [
      { label: "Welcome them warmly", emoji: "🤗", outcomes: [{ text: "I said 'Welcome to the family, champ.' Everyone laughed. The boats are nice. I've been invited on all three.", effects: [hap(6), karma(3), rel(10), addStepParent], tone: "good" }] },
      { label: "Object at the wedding", emoji: "🙋", outcomes: [{ text: "I objected. Nobody objects at real weddings. Everyone stared. {npc} still got married, and now I'm 'the difficult one.'", effects: [hap(-4), rel(-15), crazy(3), addStepParent], tone: "bad" }] },
      {
        label: "Give a toast",
        emoji: "🥂",
        outcomes: [
          { weight: wHid("charisma"), text: "My toast had three jokes and one tear. The new spouse hugged me and said 'champ' with real feeling. I'm in.", effects: [hap(8), charm(3), rel(12), addStepParent], tone: "good" },
          { weight: 1, text: "My toast included the phrase 'the first marriage was better.' I meant the cake. Nobody believed me.", effects: [hap(-5), rel(-10), addStepParent], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "family-sibling-loan",
    tag: "Money",
    title: "FAMILY LOAN",
    emoji: "💸",
    minAge: 18,
    maxAge: 70,
    once: true,
    npc: "sibling",
    when: (c) => !!c.npc && c.npc.age >= 18 && c.p.money >= 1500,
    text: "My {role} {npc} called. {He} needs to borrow money for 'a sure thing.' {He} promises to pay me back 'super soon.' Those are my two least favorite words.",
    choices: [
      { label: "Lend it", emoji: "🤝", outcomes: [{ text: "I lent {npc} the money. {He} hugged me so hard my back cracked and said I'd see it again 'before you know it.' We'll see.", effects: [cash([-1500, -500]), rel(12), karma(3), echoFx("echo-sibling-loan", [2, 8], "npc")] }] },
      { label: "Say no", emoji: "🙅", outcomes: [{ text: "I said no. {npc} said 'wow, okay' in a tone that will come up at every holiday dinner until I die.", effects: [rel(-12), will(3)], tone: "bad" }] },
      {
        label: "Ask what the 'sure thing' is",
        emoji: "🔍",
        outcomes: [
          { weight: wStat("smarts"), text: "It was a food truck that only sells soup in summer. I talked {npc} out of it. {He}'s grateful now. Very, very grateful.", effects: [rel(6), smt(2)], tone: "good" },
          { weight: 1, text: "{He} explained it for an hour and I somehow ended up lending double. I'm not sure what happened.", effects: [cash([-2000, -1000]), rel(15), crazy(2), echoFx("echo-sibling-loan", [2, 8], "npc")] },
        ],
      },
    ],
  },
  {
    id: "family-report-card",
    tag: "Parenting",
    title: "REPORT CARD",
    emoji: "📉",
    minAge: 22,
    cooldown: 3,
    npc: "child",
    when: ageIn(7, 17),
    text: "My {role} {npc} brought home a report card with a D in math. {He} has written 'it's a D for Delightful' on a sticky note and attached it.",
    choices: [
      { label: "Lose my temper", emoji: "😡", outcomes: [{ text: "I yelled. {npc} stormed off. The sticky note stayed on the counter, judging me.", effects: [hap(-4), rel(-10), stress(4)], tone: "bad" }] },
      {
        label: "Sit down and help",
        emoji: "📐",
        outcomes: [
          { weight: wStat("smarts"), text: "We did math together every night. {npc}'s next report card had a B and a new sticky note: 'B for Because of you.'", effects: [hap(8), rel(12), smt(2)], tone: "good" },
          { weight: 1, text: "I tried to help and realized I've forgotten all of math. We hired a tutor. We both learned something.", effects: [hap(1), rel(5), smt(1)] },
        ],
      },
      { label: "Bribe them for an A", emoji: "🍕", outcomes: [{ text: "I offered pizza for every A. {npc} now has three A's and a business plan. I've created a monster. A smart monster.", effects: [hap(4), rel(5), karma(-1)] }] },
    ],
  },
  {
    id: "family-inlaws-visit",
    tag: "Family",
    title: "THE IN-LAWS",
    emoji: "🧳",
    minAge: 22,
    cooldown: 4,
    npc: "spouse",
    text: "My {role} {npc}'s parents are visiting 'for three days.' They brought six suitcases and a bread machine.",
    choices: [
      {
        label: "Charm them",
        emoji: "😊",
        outcomes: [
          { weight: wHid("charisma"), text: "I complimented the bread machine. That was the secret. They now love me more than they love {npc}.", effects: [hap(5), charm(2), rel(8)], tone: "good" },
          { weight: 1, text: "I tried to charm them. They asked when I'm getting a 'real job.' I have a real job.", effects: [hap(-4), stress(4)], tone: "bad" },
        ],
      },
      { label: "Hide at work", emoji: "🏢", outcomes: [{ text: "I worked late every night of the visit. All seventeen nights of it. {npc} has noticed.", effects: [hap(1), rel(-8)] }] },
      { label: "Plan a big day out", emoji: "🗺️", when: hasCash(200), outcomes: [{ text: "I planned a full day: museum, lunch, a boat ride. They complained the whole time and said it was the best trip they've ever had.", effects: [cash([-300, -100]), hap(4), rel(10), karma(2)], tone: "good" }] },
    ],
  },
  {
    id: "family-road-trip",
    tag: "Family",
    title: "FAMILY ROAD TRIP",
    emoji: "🚐",
    minAge: 5,
    maxAge: 17,
    cooldown: 4,
    npc: "parent",
    text: "Family road trip. Nine hours in the car. {npc} has made a playlist called 'Fun Times' and it is all one band.",
    choices: [
      { label: "Sing along", emoji: "🎶", outcomes: [{ text: "I sang every song. By hour six the whole car was harmonizing. We're a band now. We're terrible.", effects: [hap(7), rel(8)], tone: "good" }] },
      { label: "Sulk in the back", emoji: "😒", outcomes: [{ text: "I sulked with my headphones on for nine hours. The view was nice. Allegedly.", effects: [hap(-2), rel(-3)] }] },
      {
        label: "Navigate",
        emoji: "🗺️",
        outcomes: [
          { weight: wStat("smarts"), text: "I navigated us around a traffic jam and found a diner with legendary pie. {npc} called me 'the captain' for the rest of the trip.", effects: [hap(6), smt(2), rel(8)], tone: "good" },
          { weight: 1, text: "I navigated us to a different state. Not the one we wanted. We saw a giant fiberglass cow, so not a total loss.", effects: [hap(1), crazy(2)] },
        ],
      },
    ],
  },
  {
    id: "family-inheritance-squabble",
    tag: "Family",
    title: "THE CLOCK",
    emoji: "🕰️",
    minAge: 20,
    once: true,
    weight: 6,
    npc: "sibling",
    when: (c) => !!c.npc && c.npc.age >= 16 && lostAnElder(c),
    text: "Sorting through the late family member's things, my {role} {npc} and I both reached for the old grandfather clock at the same time. {He} hasn't let go. Neither have I.",
    choices: [
      {
        label: "Fight for it",
        emoji: "🤼",
        outcomes: [
          { weight: wHid("willpower"), text: "We argued for three hours. I won the clock. I lost a sibling for a while. The clock ticks very loudly now.", effects: [hap(-1), rel(-20), will(2)], tone: "bad" },
          { weight: 1, text: "{npc} won. {He} put the clock in {his} garage. It doesn't even work in there. It's the principle.", effects: [hap(-5), rel(-10)], tone: "bad" },
        ],
      },
      { label: "Let them have it", emoji: "🕊️", outcomes: [{ text: "I let go first. {npc} burst into tears and told me a story about the clock I'd never heard. It belonged with {him}. I'm glad I let go.", effects: [hap(3), karma(5), rel(15)], tone: "good" }] },
      { label: "Flip a coin", emoji: "🪙", outcomes: [{ text: "We flipped a coin. I lost. Then we laughed because we both remembered flipping coins for the front seat as kids. Some things don't change.", effects: [hap(3), rel(8)] }] },
    ],
  },
  {
    id: "family-holiday-dinner",
    tag: "Family",
    title: "HOLIDAY DINNER",
    emoji: "🦃",
    minAge: 8,
    cooldown: 3,
    weight: 8,
    text: "At the big family holiday dinner, an uncle has started explaining his 'theory' about the moon. Everyone has gone very quiet. Someone is chewing extremely loudly.",
    choices: [
      { label: "Argue with him", emoji: "🌕", outcomes: [{ text: "I argued. He argued back with a napkin diagram. Two hours later neither of us had moved an inch and the pie was gone.", effects: [hap(-3), smt(1), crazy(2)] }] },
      {
        label: "Change the subject",
        emoji: "🔀",
        outcomes: [
          { weight: wHid("charisma"), text: "I asked my aunt about her new kayak. The whole table pivoted to kayaks. I'm a hero. The uncle is sulking into the gravy.", effects: [hap(5), charm(3)], tone: "good" },
          { weight: 1, text: "I tried to change the subject to the weather. The uncle has a theory about the weather too.", effects: [hap(-2)] },
        ],
      },
      { label: "Eat in silence", emoji: "🍗", outcomes: [{ text: "I ate three plates in total silence and left with leftovers. The best way to survive family is to be full.", effects: [hap(3), hp(-1)] }] },
    ],
  },
  {
    id: "family-sibling-rivalry",
    tag: "Family",
    title: "THE GOLDEN CHILD",
    emoji: "🏆",
    minAge: 10,
    maxAge: 40,
    cooldown: 5,
    npc: "sibling",
    when: ageIn(8, 60),
    text: "My {role} {npc} just got another award, and our parents framed it next to my participation ribbon from third grade. The ribbon looks scared.",
    choices: [
      { label: "Congratulate them", emoji: "👏", outcomes: [{ text: "I congratulated {npc} and meant it. {He} looked surprised, then hugged me. We stayed up late talking. Rivalry: retired.", effects: [hap(4), karma(3), rel(12)], tone: "good" }] },
      {
        label: "Compete harder",
        emoji: "🔥",
        outcomes: [
          { weight: wHid("discipline"), text: "I worked so hard I won an award of my own. It's now framed on the other side of the ribbon. The ribbon is surrounded.", effects: [hap(6), disc(3), smt(2), rel(-3)], tone: "good" },
          { weight: 1, text: "I competed harder and burned out. {npc} won another award while I was napping.", effects: [hap(-5), hp(-2), stress(5)], tone: "bad" },
        ],
      },
      { label: "Hide the award", emoji: "🫣", outcomes: [{ text: "I hid the award behind the couch. It was found within an hour. I was not subtle. I was never subtle.", effects: [hap(-2), rel(-8), karma(-2)], tone: "bad" }] },
    ],
  },
  {
    id: "family-baby-photo-post",
    tag: "Family",
    title: "BATH TIME ARCHIVES",
    emoji: "🛁",
    minAge: 14,
    maxAge: 40,
    cooldown: 5,
    npc: "parent",
    text: "My {role} {npc} posted a baby photo of me online. In the bath. With a caption that says 'My little bubble monster!!' It has 200 likes from people I went to school with.",
    choices: [
      { label: "Laugh it off", emoji: "😂", outcomes: [{ text: "I commented 'the bubble monster has risen.' It got more likes than the photo. Victory through embracing shame.", effects: [hap(4), charm(2), rel(3)], tone: "good" }] },
      { label: "Demand it be deleted", emoji: "🗑️", outcomes: [{ text: "{npc} deleted it, then posted a different one, from my awkward phase, saying 'is this better?' It was not better.", effects: [hap(-4), rel(-3)], tone: "bad" }] },
      { label: "Post one of them", emoji: "📸", outcomes: [{ text: "I found {npc}'s old school photo, mullet and all, and posted it. We're at war. The family group chat is thriving.", effects: [hap(6), crazy(2), rel(2)] }] },
    ],
  },
  {
    id: "family-parent-hospital",
    tag: "Health",
    title: "THE CALL",
    emoji: "🏥",
    minAge: 18,
    maxAge: 70,
    once: true,
    weight: 5,
    npc: "parent",
    when: ageIn(55, 110),
    text: "My {role} {npc} is in the hospital after a scare. {He} says it's 'nothing.' The doctors used longer words.",
    choices: [
      { label: "Visit every day", emoji: "🌷", outcomes: [{ text: "I visited every day with crossword puzzles and contraband pudding. {npc} recovered and told every nurse I'm {his} favorite.", effects: [hap(3), rel(18), karma(4), { npcStat: "health", d: [5, 12] }], tone: "good" }] },
      { label: "Send flowers and call", emoji: "📞", outcomes: [{ text: "I sent flowers and called twice a day. {npc} put me on speaker so the nurses could hear me nag. Love, from a distance.", effects: [hap(1), rel(8)] }] },
      { label: "Bury myself in work", emoji: "💼", outcomes: [{ text: "I told myself I was too busy. {npc} came home fine. I didn't visit. That one's going to sit with me.", effects: [hap(-5), rel(-12), karma(-3)], tone: "bad" }] },
    ],
  },
  {
    id: "family-parent-moves-in",
    tag: "Family",
    title: "MOVING IN",
    emoji: "📦",
    minAge: 35,
    maxAge: 75,
    once: true,
    weight: 6,
    npc: "parent",
    when: ageIn(72, 110),
    text: "My {role} {npc} can't really live alone anymore. {He} has hinted about moving in with me fourteen times this month. Subtly. With a packed suitcase.",
    choices: [
      { label: "Move them in", emoji: "🏠", outcomes: [{ text: "{npc} moved in, reorganized my kitchen on day one and teaches me card games every night. I'm losing a lot of money to my own parent.", effects: [hap(4), rel(18), karma(5), stress(4)], tone: "good" }] },
      { label: "Find a nice retirement home", emoji: "🏡", when: hasCash(2000), outcomes: [{ text: "I found a lovely place with a pool and a bingo hall. {npc} complained for a month, then became the queen of bingo.", effects: [cash([-3000, -1500]), hap(2), rel(3)] }] },
      { label: "Hire a home nurse", emoji: "🩺", when: hasCash(3000), outcomes: [{ text: "I hired a nurse to help at {his} place. {npc} and the nurse now gossip about me constantly. That's a win for everyone.", effects: [cash([-4000, -2000]), hap(2), rel(6)] }] },
      { label: "Say I can't", emoji: "😔", outcomes: [{ text: "I said I couldn't do it right now. {npc} said 'I understand' in the voice that means {he} does not understand.", effects: [hap(-5), rel(-15)], tone: "bad" }] },
    ],
  },
  {
    id: "family-kid-wants-pet",
    tag: "Parenting",
    title: "PLEASE PLEASE PLEASE",
    emoji: "🐹",
    minAge: 22,
    once: true,
    npc: "child",
    when: ageIn(5, 13),
    text: "My {role} {npc} has made a slideshow titled 'Why We Need A Hamster.' Slide 4 is just the word PLEASE in 72-point font.",
    choices: [
      { label: "Get the hamster", emoji: "🐹", outcomes: [{ text: "We got a hamster named Sir Chompsalot. {npc} takes care of him perfectly. Sir Chompsalot bites only me. It's personal.", effects: [hap(6), rel(15), { addPerson: { role: "pet", species: "hamster", age: 1, relationship: 60 } }, tally("petsOwned")], tone: "good" }] },
      { label: "Say no", emoji: "🙅", outcomes: [{ text: "I said no. {npc} named a sock 'Hamster' and carries it around to make me feel guilty. It's working.", effects: [hap(-2), rel(-8)] }] },
      { label: "Negotiate: a fish first", emoji: "🐟", outcomes: [{ text: "We compromised on a fish. {npc} named it 'Not A Hamster.' The fish seems to understand its role in this.", effects: [hap(3), rel(4), smt(1)] }] },
    ],
  },
  {
    id: "family-teen-attitude",
    tag: "Parenting",
    title: "YOU'RE SO EMBARRASSING",
    emoji: "🙄",
    minAge: 28,
    cooldown: 4,
    npc: "child",
    when: ageIn(13, 17),
    text: "My {role} {npc} told me I'm 'so embarrassing' because I said 'hello' to {his} friends. With my mouth. In public.",
    choices: [
      { label: "Lean into it", emoji: "🕺", outcomes: [{ text: "I danced in the driveway when {his} friends came over. {npc} was mortified. {His} friends think I'm hilarious. Long game.", effects: [hap(6), crazy(2), rel(-2)] }] },
      { label: "Give them space", emoji: "🚪", outcomes: [{ text: "I backed off. A week later {npc} sat next to me on the couch without being asked. Small victories.", effects: [hap(3), rel(8)], tone: "good" }] },
      { label: "Confiscate the phone", emoji: "📵", outcomes: [{ text: "I took the phone for a week. {npc} read three books out of spite. Spite reading counts.", effects: [hap(1), rel(-8), smt(1)] }] },
    ],
  },
  {
    id: "family-adult-kid-money",
    tag: "Money",
    title: "THE BANK OF ME",
    emoji: "🏦",
    minAge: 40,
    cooldown: 4,
    npc: "child",
    when: (c) => !!c.npc && c.npc.age >= 20 && c.p.money >= 1000,
    text: "My grown {role} {npc} called. It started with 'How are you?' and ended with 'Could I borrow some money?' The middle part was very short.",
    choices: [
      { label: "Give it, no strings", emoji: "🎁", outcomes: [{ text: "I sent the money. {npc} sent back a photo of what it paid for: a security deposit on a tiny apartment with a big window. Worth it.", effects: [cash([-2000, -500]), rel(15), karma(3), { fn: (c) => { if (c.npc) c.npc.money += 1000; } }], tone: "good" }] },
      { label: "Loan it with interest", emoji: "📈", outcomes: [{ text: "I drew up a loan agreement with 2% interest. {npc} signed it and called me 'the bank.' Fine. The bank has rules.", effects: [cash([-1000, -500]), rel(-2), smt(1)] }] },
      { label: "Say no, offer advice", emoji: "🧭", outcomes: [{ text: "I said no but offered to help make a budget. {npc} sighed for six minutes straight, then actually listened.", effects: [rel(-5), smt(2), will(2)] }] },
    ],
  },
  {
    id: "family-anniversary",
    tag: "Love",
    title: "THE ANNIVERSARY",
    emoji: "💐",
    minAge: 20,
    cooldown: 3,
    npc: "spouse",
    text: "It's our anniversary. I remembered at 4:45 p.m. My {role} {npc} has been smiling at me all day in a way that suggests {he} remembered at 4:45 a.m.",
    choices: [
      { label: "Fancy dinner, last minute", emoji: "🍷", when: hasCash(150), outcomes: [{ text: "I begged a fancy restaurant for a table and got one next to the kitchen door. {npc} didn't care. We laughed every time it swung open.", effects: [cash([-250, -120]), hap(6), rel(10)], tone: "good" }] },
      {
        label: "Handmade gift",
        emoji: "✂️",
        outcomes: [
          { weight: wHid("charisma"), text: "I made a coupon book: 'One free foot rub,' 'One night without snoring (attempted).' {npc} laughed so hard {he} cried. Nailed it.", effects: [hap(6), rel(12)], tone: "good" },
          { weight: 1, text: "I made a card out of printer paper. {npc} recognized the drawing from last year's card. Busted.", effects: [hap(-3), rel(-6)], tone: "bad" },
        ],
      },
      { label: "Admit I forgot", emoji: "🙇", outcomes: [{ text: "I confessed. {npc} said 'I know, I watched you panic all afternoon. It was the best gift.' I married a sadist. I love it.", effects: [hap(3), rel(4), karma(2)] }] },
    ],
  },
  {
    id: "family-spouse-snoring",
    tag: "Love",
    title: "CHAINSAW",
    emoji: "😴",
    minAge: 25,
    once: true,
    npc: "spouse",
    text: "My {role} {npc} snores like a chainsaw fighting another, smaller chainsaw. I haven't slept properly in months.",
    choices: [
      { label: "Earplugs", emoji: "🔇", outcomes: [{ text: "I bought industrial earplugs. I sleep like a baby now. I also didn't hear the smoke alarm test. Trade-offs.", effects: [hp(3), hap(3)] }] },
      { label: "Record it as evidence", emoji: "🎙️", outcomes: [{ text: "I played {npc} the recording at breakfast. {He} denied it was {him}. I played it again. {He} booked a doctor's appointment.", effects: [hap(4), rel(-2), hp(2)] }] },
      { label: "Separate bedrooms", emoji: "🛏️", outcomes: [{ text: "Separate bedrooms. Best sleep of my life. We text each other goodnight from across the hall like teenagers.", effects: [hp(4), hap(2), rel(-3)] }] },
    ],
  },
  {
    id: "family-spouse-hobby",
    tag: "Love",
    title: "THE BAGPIPES",
    emoji: "🎵",
    minAge: 25,
    once: true,
    npc: "spouse",
    text: "My {role} {npc} has taken up the bagpipes. Indoors. Every evening. The neighbors have started leaving notes.",
    choices: [
      { label: "Be supportive", emoji: "📣", outcomes: [{ text: "I said 'I'm proud of you' and bought earmuffs. {npc} played at the neighborhood block party. It was loud. It was also kind of beautiful.", effects: [hap(2), rel(12), karma(2)], tone: "good" }] },
      { label: "Hide the bagpipes", emoji: "🫣", outcomes: [{ text: "I hid them in the attic. {npc} found them in four minutes and played a single long note of betrayal.", effects: [hap(-3), rel(-8), crazy(2)], tone: "bad" }] },
      { label: "Learn the drums and join", emoji: "🥁", outcomes: [{ text: "I joined on drums. We're a duo now. We've been asked to stop playing at two separate parks.", effects: [hap(8), rel(15), crazy(3)], tone: "good" }] },
    ],
  },
  {
    id: "family-meet-the-parents",
    tag: "Love",
    title: "MEET THE PARENTS",
    emoji: "🍝",
    minAge: 18,
    maxAge: 45,
    once: true,
    npc: "romantic",
    when: (c) => hasAny(c, PARENT_ROLES),
    text: "My {role} {npc} is meeting my parents tonight. {He} has practiced three conversation topics. My parents have practiced zero.",
    choices: [
      {
        label: "Prep everyone",
        emoji: "📋",
        outcomes: [
          { weight: wStat("smarts"), text: "I briefed both sides like a diplomat. Dinner was smooth. My dad and {npc} now text each other memes without me.", effects: [hap(8), rel(10), smt(1)], tone: "good" },
          { weight: 1, text: "I prepped everyone so hard that dinner felt like a job interview. Everyone shook hands at the end. Nobody hugged.", effects: [hap(-2), rel(-2)] },
        ],
      },
      {
        label: "Wing it",
        emoji: "🎲",
        outcomes: [
          { weight: 1, text: "My parents showed {npc} my baby photos within four minutes. {npc} loved every one of them. I've never felt so exposed.", effects: [hap(4), rel(8)], tone: "good" },
          { weight: 1, text: "My mom asked {npc} about 'long-term plans' before the bread arrived. {npc} choked on water. We left early.", effects: [hap(-4), rel(-4)], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "family-sibling-wedding-speech",
    tag: "Family",
    title: "THE TOAST",
    emoji: "🥂",
    minAge: 18,
    once: true,
    npc: "sibling",
    when: ageIn(20, 70),
    text: "My {role} {npc} is getting married and asked me to give a speech. In front of two hundred people. With a microphone.",
    choices: [
      {
        label: "Heartfelt",
        emoji: "🥲",
        outcomes: [
          { weight: wHid("charisma"), text: "I talked about growing up with {npc}. The room cried. The caterer cried. {npc} hugged me so hard my boutonniere fell off.", effects: [hap(10), rel(15), charm(2)], tone: "good" },
          { weight: 1, text: "I started heartfelt, got nervous and finished with a fun fact about octopuses. People clapped, confused.", effects: [hap(-2), crazy(2)] },
        ],
      },
      { label: "Embarrassing story", emoji: "🤭", outcomes: [{ text: "I told the story about {npc} getting stuck in a doggy door at age nine. Everyone howled. {npc} has started plotting revenge for my wedding.", effects: [hap(6), rel(-2), charm(2)] }] },
      { label: "Full roast", emoji: "🔥", outcomes: [{ text: "I roasted {npc} for six minutes. Grandma laughed. The new in-laws did not. I'm now 'the funny one' or 'the problem,' depending on the side.", effects: [hap(4), rel(-6), crazy(3)] }] },
    ],
  },
  {
    id: "family-mom-advice",
    tag: "Family",
    title: "UNSOLICITED",
    emoji: "📞",
    minAge: 16,
    maxAge: 55,
    cooldown: 4,
    npc: "mother",
    text: "My {role} {npc} called to give me advice about my life, my hair and my 'posture lately.' I didn't ask. {He} doesn't need me to ask.",
    choices: [
      { label: "Listen patiently", emoji: "👂", outcomes: [{ text: "I listened for forty minutes. Two pieces of advice were genuinely good. One was about my posture. She's right. I'm sitting up now.", effects: [hap(2), rel(8), hp(1)] }] },
      { label: "Argue back", emoji: "🗯️", outcomes: [{ text: "I argued. She argued better. She's had decades of practice and the home-field advantage of having raised me.", effects: [hap(-3), rel(-6)] }] },
      { label: "Promise to call more", emoji: "🤞", outcomes: [{ text: "I promised to call more often. I actually did, every Sunday. Turns out she's pretty funny when she's not critiquing my posture.", effects: [hap(4), rel(12), disc(2)], tone: "good" }] },
    ],
  },
  {
    id: "family-reunion-picnic",
    tag: "Family",
    title: "FAMILY REUNION",
    emoji: "🧺",
    minAge: 8,
    cooldown: 6,
    weight: 7,
    text: "The extended family reunion picnic is this weekend. There will be a three-legged race, potato salad of uncertain age and at least one cousin I've never met.",
    choices: [
      {
        label: "Enter the three-legged race",
        emoji: "🦵",
        outcomes: [
          { weight: wHid("athleticism"), text: "My cousin and I won the three-legged race by a full foot. We took a victory lap, still tied together. Family legends.", effects: [hap(7), hp(1)], tone: "good" },
          { weight: 1, text: "My partner and I fell in the first three seconds and rolled into the potato salad. It was worse for the potato salad.", effects: [hap(-1), hp(-2), crazy(2)] },
        ],
      },
      { label: "Bring a famous dish", emoji: "🥧", outcomes: [{ text: "I brought a pie that disappeared in six minutes. An aunt asked for the recipe. I'm taking it to my grave.", effects: [hap(6), charm(2)], tone: "good" }] },
      { label: "Hide by the cooler", emoji: "🧊", outcomes: [{ text: "I stood by the cooler all day and met the cousin I'd never met. She was also hiding by the cooler. We're best friends now.", effects: [hap(5), { addPerson: { role: "friend", relationship: 65 } }], tone: "good" }] },
    ],
  },
  {
    id: "family-parent-secret",
    tag: "Family",
    title: "THE SHOEBOX",
    emoji: "📼",
    minAge: 12,
    maxAge: 60,
    once: true,
    weight: 5,
    npc: "parent",
    text: "In the attic I found a shoebox of old photos: my {role} {npc}, decades younger, in leather pants, onstage in a band called 'Thunder Mustache.'",
    choices: [
      { label: "Ask about it", emoji: "🎸", outcomes: [{ text: "{npc} turned red, then told me stories until 2 a.m. {He} even played me a song. Thunder Mustache was, honestly, pretty good.", effects: [hap(8), rel(12)], tone: "good" }] },
      { label: "Frame the best photo", emoji: "🖼️", outcomes: [{ text: "I framed the best leather-pants photo and hung it in the hallway. {npc} pretends to hate it. {He} dusts it every week.", effects: [hap(6), rel(6), crazy(1)] }] },
      { label: "Put it back and say nothing", emoji: "🤐", outcomes: [{ text: "I put the box back. Some secrets are a gift. This one has leather pants. I will hold it forever.", effects: [hap(3), will(1)] }] },
    ],
  },
  {
    id: "family-sibling-moves-in",
    tag: "Family",
    title: "ROOMMATE, BUT RELATED",
    emoji: "🛋️",
    minAge: 20,
    maxAge: 45,
    once: true,
    npc: "sibling",
    when: ageIn(18, 50),
    text: "My {role} {npc} broke up with someone and needs a place to stay. {He} is already in my doorway holding a lamp and a single sad houseplant.",
    choices: [
      { label: "Let them stay", emoji: "🏠", outcomes: [{ text: "{npc} moved in. We stayed up late like kids, ate cereal for dinner and fought over the bathroom. Best and worst six months ever.", effects: [hap(5), rel(15), karma(3)], tone: "good" }] },
      { label: "Help them find a place", emoji: "🔑", outcomes: [{ text: "I spent a week helping {npc} apartment hunt. We found a place with a balcony. {He} gave me the sad houseplant as thanks. It's thriving.", effects: [hap(3), rel(8), smt(1)] }] },
      { label: "Say no", emoji: "🚫", outcomes: [{ text: "I said no. {npc} slept on a friend's futon and posted about 'finding out who's really there for you.' Subtle.", effects: [hap(-3), rel(-12)], tone: "bad" }] },
    ],
  },
  {
    id: "family-grandparent-babysit",
    tag: "Parenting",
    title: "THE BABYSITTER",
    emoji: "🧸",
    minAge: 25,
    cooldown: 4,
    npc: "child",
    when: (c) => !!c.npc && c.npc.age <= 8 && hasAny(c, ["mother", "father"]),
    text: "My parents offered to babysit my {role} {npc} for the weekend. Last time, they let {him} eat birthday cake for breakfast and taught {him} to play poker.",
    choices: [
      { label: "Accept, enjoy the weekend", emoji: "🛀", outcomes: [{ text: "I slept for fourteen hours. {npc} came home with a new poker face and a deep love of cake. Worth it.", effects: [hap(8), hp(3), relRole("mother", 4), relRole("father", 4)], tone: "good" }] },
      { label: "Accept, with a rulebook", emoji: "📕", outcomes: [{ text: "I left a three-page rulebook. They used it as a coaster. {npc} had the best weekend of {his} life. I chose not to ask.", effects: [hap(4), crazy(1)] }] },
      { label: "Decline", emoji: "🙅", outcomes: [{ text: "I declined. My parents looked heartbroken. {npc} looked more heartbroken. I'm the villain now.", effects: [hap(-3), rel(-3), relRole("mother", -4), relRole("father", -4)] }] },
    ],
  },
];

registerEvents(FAMILY_EVENTS);

