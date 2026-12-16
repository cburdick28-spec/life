// Event pack: childhood (ages 1-12). Toddlers are mostly passive; kids get choices.
// All text is original writing for Lifespan.
import { registerEvents } from "@/engine/registry";
import type { EventDef } from "@/engine/types";
import {
  ath, cash, charm, crazy, disc, echoFx, flag, hap, hasAny, hasCash, hp, karma, lks, persona, rel, smt, vary, wHid, wStat, will,
} from "./echoes";

const BULLY = persona("kid-bully", { ageOffset: [0, 2] });
const NEWKID = persona("kid-new-kid");
const DOG = persona("kid-stray-dog", { pet: true });
const NEIGHBOR = persona("kid-broken-window", { ageOffset: [55, 70] });
const PAL = persona("kid-pinky-promise");

const PARENTS = ["mother", "father", "stepmother", "stepfather"] as const;

export const CHILDHOOD_EVENTS: EventDef[] = [
  // ---------------- toddlers (passive) ----------------
  {
    id: "kid-first-word",
    tag: "Milestone",
    minAge: 1,
    maxAge: 2,
    once: true,
    weight: 30,
    text: (c) =>
      vary(c, "firstword", [
        "My first word was 'no.' Everyone agrees it set the tone for the rest of my life.",
        "My first word was 'uh-oh.' I have said it before every disaster since.",
        "My first word was 'cookie.' My priorities were locked in from day one.",
        "My first word was 'dog,' shouted at a mail carrier. He took it personally.",
        "My first word was 'why.' Nobody in this house has had a quiet day since.",
      ]),
    effects: [hap(3), smt(1)],
    tone: "good",
  },
  { id: "kid-first-steps", tag: "Milestone", minAge: 1, maxAge: 2, once: true, weight: 25, text: "I took my first steps, straight into a coffee table. Walking is overrated, but I'm committed now.", effects: [ath(2), hap(2)] },
  { id: "kid-houseplant", tag: "Toddler", minAge: 1, maxAge: 3, once: true, text: "I ate a leaf off the houseplant when nobody was looking. It tasted like a salad that hated me.", effects: [crazy(1), hap(-1)] },
  { id: "kid-toilet-flush", tag: "Toddler", minAge: 2, maxAge: 5, once: true, text: "I flushed the car keys down the toilet to see where they'd go. Now the whole family knows: nowhere good.", effects: [crazy(2), hap(2)] },
  { id: "kid-tantrum", tag: "Toddler", minAge: 2, maxAge: 5, cooldown: 2, text: "I threw a tantrum in the cereal aisle so epic that a stranger offered to pay for the cereal just to make it stop.", effects: [hap(2), crazy(1)] },
  { id: "kid-daycare-bite", tag: "Toddler", minAge: 2, maxAge: 5, once: true, text: "I bit a kid at daycare. In my defense, he had my blue truck. The note sent home used the word 'concerning' twice.", effects: [karma(-2), crazy(2)] },
  { id: "kid-imaginary-friend", tag: "Childhood", minAge: 3, maxAge: 7, once: true, text: "I have an imaginary friend named Mr. Wobbles. He's a seven-foot lizard with a briefcase and strong opinions about bedtime.", effects: [hap(5), crazy(3), charm(1)], tone: "good" },
  { id: "kid-head-stuck", tag: "Toddler", minAge: 2, maxAge: 7, once: true, text: "I got my head stuck between the railings on the stairs. It took two adults, a bottle of cooking oil and a lot of pep talk to get me out.", effects: [hap(-2), lks(-1)] },
  { id: "kid-swallowed-coin", tag: "Health", minAge: 2, maxAge: 6, once: true, weight: 6, text: "I swallowed a coin. Everybody panicked. Two days later it was officially 'back in circulation.' We don't discuss the details.", effects: [hp(-1), crazy(2)] },
  { id: "kid-sticker-chart", tag: "Childhood", minAge: 4, maxAge: 8, once: true, text: "I earned a gold sticker for not biting anyone all week. I have never been prouder of anything.", effects: [disc(2), hap(3)], tone: "good" },
  // ---------------- kids (passive) ----------------
  { id: "kid-bike-learned", tag: "Milestone", minAge: 5, maxAge: 9, once: true, weight: 14, text: "I learned to ride a bike without training wheels. Fell eleven times. Got up eleven times. Twelfth time: pure freedom.", effects: [hap(5), ath(3), will(2)], tone: "good" },
  { id: "kid-first-tooth", tag: "Milestone", minAge: 5, maxAge: 8, once: true, weight: 14, text: "My first tooth fell out during a spelling quiz. The tooth fairy paid up. I'm already planning which teeth go next.", effects: [cash([1, 5]), hap(4)], tone: "good" },
  { id: "kid-chickenpox", tag: "Health", minAge: 3, maxAge: 10, once: true, weight: 7, text: "I got chickenpox and looked like a connect-the-dots puzzle for two weeks. I was told not to scratch. I scratched.", effects: [hp(-3), lks(-1), hap(-3)], tone: "bad" },
  { id: "kid-goldfish", tag: "Pets", minAge: 4, maxAge: 9, once: true, text: "I won a goldfish at the school fair and named him Sir Bubbles. He lasted four days. Sir Bubbles the Second showed up suspiciously fast.", effects: [hap(-1), smt(1)] },
  { id: "kid-clown", tag: "Childhood", minAge: 3, maxAge: 7, once: true, text: "A party clown made me a balloon animal. It was supposed to be a dog. It looked like a cry for help. I've been suspicious of clowns ever since.", effects: [hap(-1), crazy(1)] },
  { id: "kid-nightmare", tag: "Childhood", minAge: 3, maxAge: 9, cooldown: 3, weight: 6, text: "I dreamed my teeth were jelly beans and my teacher was eating them. I slept in my parents' bed and kicked everyone all night.", effects: [hap(-2)] },
  { id: "kid-mystery-meat", tag: "School", minAge: 6, maxAge: 12, cooldown: 4, weight: 6, text: "The cafeteria served 'meat surprise.' The surprise was that nobody could name the animal. I ate it anyway. My stomach filed a complaint.", effects: [hp(-1), hap(-1)] },
  { id: "kid-overdue-book", tag: "School", minAge: 7, maxAge: 12, once: true, weight: 5, when: hasCash(3), text: "I found a library book under my bed that was due two years ago. The fine was small. The shame was enormous.", effects: [cash([-3, -1]), disc(1)] },
  { id: "kid-ant-farm", tag: "Childhood", minAge: 6, maxAge: 11, once: true, weight: 6, text: "I got an ant farm for my birthday and named every ant. They escaped into the kitchen and formed a government.", effects: [hap(3), smt(1), crazy(1)] },
  { id: "kid-hide-seek", tag: "Childhood", minAge: 5, maxAge: 10, once: true, text: "I hid so well in hide-and-seek that everyone gave up and went home. I stayed under the laundry pile for another hour out of principle.", effects: [will(2), hap(1)] },
  { id: "kid-pet-rock", tag: "Childhood", minAge: 5, maxAge: 9, once: true, weight: 6, text: "I adopted a pet rock and named him Gerald. Gerald is loyal, quiet and has never once disappointed me.", effects: [hap(4)], tone: "good" },
  { id: "kid-growth-spurt", tag: "Health", minAge: 9, maxAge: 12, once: true, text: "I grew three inches this year. My pants are capris now. My knees ache at night. I'm basically a baby giraffe.", effects: [lks(2), hp(1)] },
  { id: "kid-outside-summer", tag: "Health", minAge: 5, maxAge: 12, cooldown: 3, weight: 8, text: "I spent the entire summer outside: bikes, creeks, a fort made of sticks and bad decisions. I came home each night filthy and happy.", effects: [hp([2, 4]), ath(1), hap(3)], tone: "good" },
  { id: "kid-scraped-knee", tag: "Health", minAge: 4, maxAge: 10, cooldown: 3, weight: 6, text: "I wiped out on the playground and scraped both knees. I showed everyone the scabs like war medals.", effects: [hp(-1), hap(1), ath(1)] },

  // ---------------- toddler choice ----------------
  {
    id: "kid-crayon-wall",
    tag: "Toddler",
    title: "BLANK CANVAS",
    emoji: "🖍️",
    minAge: 2,
    maxAge: 4,
    once: true,
    text: "I found a purple crayon and a big, beautiful, empty wall.",
    choices: [
      { label: "Make art on the wall", emoji: "🎨", outcomes: [{ text: "I covered the whole hallway in a purple masterpiece. My family did not appreciate modern art.", effects: [hap(5), crazy(2)] }] },
      { label: "Eat the crayon", emoji: "😋", outcomes: [{ text: "Purple tastes like wax and regret. I ate the whole thing anyway.", effects: [hp(-1), hap(2)] }] },
      { label: "Draw on paper like a good kid", emoji: "📄", outcomes: [{ text: "I drew a dog on paper and it went on the fridge. I'm basically a professional now.", effects: [hap(4), smt(1), disc(1)], tone: "good" }] },
    ],
  },

  // ---------------- kids (choices) ----------------
  {
    id: "kid-bully",
    tag: "School",
    title: "PLAYGROUND TYRANT",
    emoji: "😠",
    minAge: 6,
    maxAge: 12,
    once: true,
    weight: 12,
    text: BULLY.t("{who_full}, a kid built like a vending machine, has decided my lunch money is now a tax. {Who_he} collects daily at the monkey bars."),
    choices: [
      {
        label: "Stand up to them",
        emoji: "✊",
        outcomes: [
          { weight: wHid("athleticism"), text: BULLY.t("I shoved {who} into the sandbox in front of everyone. {Who_he} cried. Recess was never the same again."), effects: [hap(8), ath(2), will(4), flag("stoodUpToBully"), BULLY.meet("enemy", { relationship: 10 }), BULLY.echo("echo-bully-returns", [14, 28])], tone: "good" },
          { weight: 1.5, text: BULLY.t("I stood up to {who}. {Who_he} sat me right back down. In a puddle. Still, I said my piece."), effects: [hap(-5), hp(-3), will(4), flag("stoodUpToBully"), BULLY.meet("enemy", { relationship: 5 }), BULLY.echo("echo-bully-returns", [14, 28])], tone: "bad" },
        ],
      },
      {
        label: "Tell a teacher",
        emoji: "🧑‍🏫",
        outcomes: [
          { weight: 2, text: BULLY.t("{who} got detention. Now {who_he} calls me 'Snitch,' which is honestly a step up from 'Lunch.'"), effects: [hap(3), karma(2), BULLY.meet("enemy", { relationship: 15 }), BULLY.echo("echo-bully-returns", [16, 30])] },
          { weight: 1, text: "The teacher said 'kids will be kids' and went back to her coffee. Kids will apparently also be robbed.", effects: [hap(-4), flag("bullied")], tone: "bad" },
        ],
      },
      { label: "Pay the tax", emoji: "💸", outcomes: [{ text: "I paid. Every single day. I understood taxes years before anyone else in my class.", effects: [hap(-5), will(-3), flag("bullied")], tone: "bad" }] },
      {
        label: "Offer to share my lunch",
        emoji: "🥪",
        outcomes: [
          { weight: wHid("charisma"), text: BULLY.t("{who} stared at my half-sandwich like it was a trap. Then {who_he} ate it. Next day {who_he} brought me a cookie. We're friends now? I think?"), effects: [hap(6), karma(5), BULLY.meet("friend", { relationship: 60 }), BULLY.echo("echo-bully-redeemed", [15, 30])], tone: "good" },
          { weight: 1, text: BULLY.t("{who} took the whole lunch, and the bag. Kindness: 0. {who}: 1."), effects: [hap(-4), karma(2), flag("bullied")], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "kid-new-kid",
    tag: "School",
    title: "THE NEW KID",
    emoji: "🧃",
    minAge: 6,
    maxAge: 11,
    once: true,
    text: NEWKID.t("A new kid named {who} is eating lunch alone at the end of the table, very slowly, like {who_he}'s trying to make it last until the bell."),
    choices: [
      { label: "Sit with them", emoji: "🍮", outcomes: [{ text: NEWKID.t("I sat down and gave {who} my pudding cup. {Who_he} said it was {who_his} best day since moving here. I said 'it's just pudding.' It wasn't just pudding."), effects: [hap(6), karma(6), flag("kindKid"), NEWKID.echo("echo-lonely-kid", [18, 30])], tone: "good" }] },
      { label: "Wave from my table", emoji: "👋", outcomes: [{ text: NEWKID.t("I waved. {who} waved back. That's something. My table was busy debating whether worms have feelings."), effects: [hap(1), karma(1)] }] },
      { label: "Ignore them", emoji: "🙈", outcomes: [{ text: "I kept my head down so the cool table wouldn't notice me. They didn't notice me anyway. Everybody lost.", effects: [hap(-2), karma(-3)] }] },
    ],
  },
  {
    id: "kid-stranger-candy",
    tag: "Danger",
    title: "FREE CANDY",
    emoji: "🚐",
    minAge: 5,
    maxAge: 10,
    once: true,
    weight: 6,
    text: "A man in a windowless van outside the park offered me candy. The van had a sticker on it that said 'FUN.' Nothing about this felt fun.",
    choices: [
      { label: "Run and tell a grown-up", emoji: "🏃", outcomes: [{ text: "I ran home at speeds science can't explain. The police came. Turns out 'FUN' stood for nothing good. I'm the hero of the block.", effects: [hap(2), smt(3), karma(2), ath(1)], tone: "good" }] },
      { label: "Ask what kind of candy", emoji: "🤔", outcomes: [{ text: "Before he could answer, a crossing guard blew her whistle so hard he peeled out. She walked me home and lectured me the entire way.", effects: [smt(2), hap(-1)] }] },
      { label: "Grab the candy and bolt", emoji: "🍬", outcomes: [{ text: "I snatched it and ran without stopping. It was a box of raisins. The real crime.", effects: [hap(-2), crazy(3), ath(1)] }] },
    ],
  },
  {
    id: "kid-found-money",
    tag: "Money",
    title: "SIDEWALK FORTUNE",
    emoji: "💵",
    minAge: 5,
    maxAge: 12,
    cooldown: 4,
    text: "I found a crumpled bill on the sidewalk outside the corner store. Nobody around. My heart is beating like a hummingbird's.",
    choices: [
      { label: "Keep it", emoji: "🤑", outcomes: [{ text: "Finders keepers. I bought so many gummy worms that I saw colors that don't exist.", effects: [cash([5, 20]), hap(4), hp(-1), karma(-1)] }] },
      {
        label: "Turn it in at the store",
        emoji: "🙋",
        outcomes: [
          { weight: 3, text: "The shopkeeper said nobody would ever claim it, let me keep it, and threw in a free popsicle for honesty.", effects: [cash([5, 20]), karma(3), hap(5)], tone: "good" },
          { weight: 1, text: "The shopkeeper thanked me warmly and put it in his own pocket. I learned a lot about adults today.", effects: [karma(3), hap(-3), smt(1)] },
        ],
      },
      { label: "Buy candy for the whole block", emoji: "🍭", outcomes: [{ text: "I bought candy for every kid on the street. For one glorious afternoon I was a legend.", effects: [hap(8), karma(2), charm(3)], tone: "good" }] },
    ],
  },
  {
    id: "kid-monster-bed",
    tag: "Childhood",
    title: "UNDER THE BED",
    emoji: "👹",
    minAge: 4,
    maxAge: 8,
    once: true,
    text: "Something is under my bed. I heard it breathe. It might be the heater. It is definitely a monster.",
    choices: [
      {
        label: "Check under the bed",
        emoji: "🔦",
        outcomes: [
          { weight: wHid("willpower"), text: "I looked. Dust bunnies and a sock I lost in kindergarten. I am the bravest person who has ever lived.", effects: [hap(4), will(4)], tone: "good" },
          { weight: 1, text: "Two glowing eyes. It was the neighbor's cat, somehow. I screamed so loud the porch lights came on down the street.", effects: [hap(-2), crazy(2)] },
        ],
      },
      { label: "Hide under the covers", emoji: "🛌", outcomes: [{ text: "I built a blanket fortress so airtight I nearly passed out. The monster respected the fort.", effects: [hap(-1)] }] },
      { label: "Befriend the monster", emoji: "🍪", outcomes: [{ text: "I left a cookie under the bed and introduced myself. By morning the cookie was gone. I have a monster friend now. Don't tell me it was a mouse.", effects: [hap(5), crazy(3), charm(1)], tone: "good" }] },
    ],
  },
  {
    id: "kid-loose-tooth",
    tag: "Childhood",
    title: "HANGING BY A THREAD",
    emoji: "🦷",
    minAge: 5,
    maxAge: 8,
    once: true,
    text: "My front tooth is hanging on by a thread. I can spin it like a doorknob. Everyone at dinner is begging me to stop.",
    choices: [
      {
        label: "Door-and-string method",
        emoji: "🚪",
        outcomes: [
          { weight: 2, text: "I tied it to the doorknob and slammed the door. The tooth flew across the kitchen and landed in the butter. The tooth fairy paid a drama bonus.", effects: [cash([1, 5]), hap(4)], tone: "good" },
          { weight: 1, text: "The string snapped, the tooth stayed, and the door bounced back into my face. Two problems now.", effects: [hp(-3), hap(-3)], tone: "bad" },
        ],
      },
      { label: "Let nature take its course", emoji: "🌱", outcomes: [{ text: "It fell out in my sandwich and I almost ate it. Nature is disgusting.", effects: [cash([1, 3]), hap(1)] }] },
      { label: "Sell it to a classmate", emoji: "🤝", outcomes: [{ text: "I sold it at recess to a kid who 'collects teeth.' I have questions. I also have money.", effects: [cash([1, 6]), crazy(3), smt(1)] }] },
    ],
  },
  {
    id: "kid-stray-dog",
    tag: "Pets",
    title: "FOLLOWED HOME",
    emoji: "🐶",
    minAge: 6,
    maxAge: 12,
    once: true,
    text: DOG.t("A scruffy, one-eared mutt followed me home from school and sat on the porch like it pays rent. I'm already calling it {who} in my head."),
    choices: [
      {
        label: "Beg to keep it",
        emoji: "🥺",
        outcomes: [
          { weight: 3, text: DOG.t("I begged for three straight days. My parents caved. {who} is officially family and has already eaten a shoe."), effects: [hap(12), karma(4), flag("rescuedAnimal"), DOG.meet("pet", { relationship: 90 }), DOG.echo("echo-pet-hero", [3, 8])], tone: "good" },
          { weight: 1, text: DOG.t("The answer was no. I walked {who} to the shelter myself and visited every Saturday until {who_he} got adopted."), effects: [hap(-3), karma(5), flag("rescuedAnimal")] },
        ],
      },
      { label: "Take it to the shelter", emoji: "🏠", outcomes: [{ text: DOG.t("I walked {who} to the shelter. The volunteer promised {who_he}'d get adopted fast. I've chosen to believe her."), effects: [karma(3), hap(-1), flag("rescuedAnimal")] }] },
      { label: "Shoo it away", emoji: "🙅", outcomes: [{ text: DOG.t("I said 'go home.' {who} looked at me like I'd said something unforgivable. It was raining. I still think about it."), effects: [karma(-4), hap(-3)], tone: "bad" }] },
    ],
  },
  {
    id: "kid-time-capsule",
    tag: "School",
    title: "TIME CAPSULE",
    emoji: "⏳",
    minAge: 7,
    maxAge: 12,
    once: true,
    text: "My class is burying a time capsule behind the gym. We each get to put in one thing. I am overthinking this so hard.",
    choices: [
      { label: "Something meaningful", emoji: "💎", outcomes: [{ text: "I buried my favorite rock and a letter to future me. The letter took four drafts. The rock was easy.", effects: [hap(4), smt(1), echoFx("echo-time-capsule", [18, 28])], tone: "good" }] },
      { label: "A sandwich", emoji: "🥪", outcomes: [{ text: "I buried a tuna sandwich. Someone in the future is in for a very specific surprise.", effects: [hap(5), crazy(3)] }] },
    ],
  },
  {
    id: "kid-broken-window",
    tag: "Childhood",
    title: "CRASH",
    emoji: "⚾",
    minAge: 6,
    maxAge: 12,
    once: true,
    text: NEIGHBOR.t("My baseball just went straight through old {who_full}'s front window. The crash was so loud a dog three streets over started howling."),
    choices: [
      { label: "Knock and confess", emoji: "🚪", outcomes: [{ text: NEIGHBOR.t("I knocked with the ball in my hand. {who} stared at me and said nobody had ever confessed before. I mowed {who_his} lawn for a month to pay it off."), effects: [karma(6), hap(2), disc(3), flag("honestKid"), NEIGHBOR.echo("echo-window-honest", [15, 30])], tone: "good" }] },
      {
        label: "Run!",
        emoji: "💨",
        outcomes: [
          { weight: wHid("athleticism"), text: "I sprinted home and hid in the bathtub for two hours. Nobody came for me. The guilt did, though.", effects: [karma(-4), hap(-2), NEIGHBOR.echo("echo-window-liar", [15, 30])] },
          { weight: 1, text: NEIGHBOR.t("{who} caught me by the collar on the sidewalk and called my parents. Grounded, AND I lost the ball."), effects: [hap(-6), karma(-2)], tone: "bad" },
        ],
      },
      { label: "Blame another kid", emoji: "👉", outcomes: [{ text: NEIGHBOR.t("I told {who} a kid named Steve did it. There is no Steve. {who} nodded like {who_he} believed me. {Who_he} did not."), effects: [karma(-6), crazy(2), NEIGHBOR.echo("echo-window-liar", [15, 30])], tone: "bad" }] },
    ],
  },
  {
    id: "kid-pinky-promise",
    tag: "Friends",
    title: "PINKY SWEAR",
    emoji: "🤙",
    minAge: 8,
    maxAge: 12,
    once: true,
    text: PAL.t("My best friend {who} is moving across the country next week. We're sitting on the swings, pretending it isn't happening."),
    choices: [
      { label: "Swear to meet again", emoji: "🤞", outcomes: [{ text: PAL.t("We swore it: in exactly twenty years, under the old oak by the playground. We spat on our hands too. It's legally binding now."), effects: [hap(-2), karma(3), PAL.echo("echo-pinky-promise", 20)] }] },
      { label: "Give them my favorite toy", emoji: "🧸", outcomes: [{ text: PAL.t("I gave {who} my favorite action figure so {who_he}'d have a piece of me. {Who_he} gave me half a granola bar. It's the thought that counts."), effects: [hap(-3), karma(5)] }] },
      { label: "Act like I don't care", emoji: "😶", outcomes: [{ text: "I said 'whatever' and walked home. Then I cried into my pillow for an hour. The pillow understood.", effects: [hap(-6), will(2)], tone: "bad" }] },
    ],
  },
  {
    id: "kid-swing-jump",
    tag: "Playground",
    title: "THE DARE",
    emoji: "🛝",
    minAge: 6,
    maxAge: 12,
    cooldown: 3,
    text: "The big kids dared me to jump off the swing at the very top of the arc. A crowd has formed. Someone is holding a juice box like a microphone.",
    choices: [
      {
        label: "Jump!",
        emoji: "🦅",
        outcomes: [
          { weight: wHid("athleticism"), text: "I flew. I landed. I stuck it like a gymnast at a big competition. Kids will be talking about this for years.", effects: [hap(8), ath(3), charm(2)], tone: "good" },
          { weight: 1, text: "I flew. I did not land so much as arrive. My arm now bends in a brand-new direction.", effects: [hp(-5), hap(-5), { disease: "brokenarm" }], tone: "bad" },
        ],
      },
      { label: "Chicken out", emoji: "🐔", outcomes: [{ text: "I said I had a stomachache. Nobody bought it. A first grader called me 'Chicken Nugget' and it stuck for a whole year.", effects: [hap(-4)], tone: "bad" }] },
      {
        label: "Dare a big kid instead",
        emoji: "😏",
        outcomes: [
          { weight: wHid("charisma"), text: "I said 'You first.' The big kid went first, ate dirt, and I became the new ruler of recess.", effects: [hap(6), charm(3)], tone: "good" },
          { weight: 1, text: "The big kid jumped, nailed it, and then every head turned back to me. I walked home. Fast.", effects: [hap(-3)] },
        ],
      },
    ],
  },
  {
    id: "kid-sibling-toy",
    tag: "Family",
    title: "HOSTAGE SITUATION",
    emoji: "🧸",
    minAge: 4,
    maxAge: 12,
    cooldown: 3,
    npc: "sibling",
    when: ({ npc }) => !!npc && npc.age >= 2 && npc.age <= 17,
    text: "My {role} {npc} took my favorite toy and is holding it hostage. {His} demands are unclear but they involve my dessert.",
    choices: [
      {
        label: "Tackle them",
        emoji: "🤼",
        outcomes: [
          { weight: wHid("athleticism"), text: "I won the toy and the war. {npc} told on me. Grounded, but victorious.", effects: [hap(3), rel(-6), ath(2)] },
          { weight: 1, text: "{npc} won. {He} sat on me for ten minutes and narrated it like a sports announcer.", effects: [hap(-5), rel(-3)], tone: "bad" },
        ],
      },
      { label: "Tell a parent", emoji: "📣", outcomes: [{ text: "A parent made us share it, which ruined the toy for both of us. Justice is a dull blade.", effects: [hap(-1), rel(-2)] }] },
      {
        label: "Negotiate",
        emoji: "🤝",
        outcomes: [
          { weight: wStat("smarts"), text: "I traded {npc} half a cookie and a promise to do {his} chores 'someday.' Someday will never come. I'm a genius.", effects: [hap(5), smt(2), rel(2)], tone: "good" },
          { weight: 1, text: "{npc} took the cookie AND kept the toy. Lesson learned: never negotiate with a sibling.", effects: [hap(-4)], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "kid-lemonade-stand",
    tag: "Money",
    title: "LEMONAID",
    emoji: "🍋",
    minAge: 6,
    maxAge: 11,
    once: true,
    text: "I set up a lemonade stand on the corner. The sign says LEMONAID. Business is about to boom.",
    choices: [
      {
        label: "Fair prices",
        emoji: "🪙",
        outcomes: [
          { weight: 2, text: "I sold out by noon. A jogger tipped me. I am a business person now.", effects: [cash([5, 25]), hap(6), smt(1)], tone: "good" },
          { weight: 1, text: "One customer all day: a wasp. It did not pay.", effects: [hap(-3)] },
        ],
      },
      {
        label: "Charge a fortune",
        emoji: "💎",
        outcomes: [
          { weight: wHid("charisma"), text: "I charged a ridiculous price and called it 'artisanal.' People paid it. I'm worried about what that says about society.", effects: [cash([15, 40]), hap(5), charm(2)], tone: "good" },
          { weight: 1.5, text: "Nobody paid it. I drank the entire pitcher myself and had a stomachache until dinner.", effects: [hp(-2), hap(-3)] },
        ],
      },
      { label: "Add a secret ingredient", emoji: "🌶️", outcomes: [{ text: "I added hot sauce. One customer cried. Another asked for a refill. Mixed reviews.", effects: [cash([1, 10]), crazy(3), hap(2)] }] },
    ],
  },
  {
    id: "kid-science-fair",
    tag: "School",
    title: "SCIENCE FAIR",
    emoji: "🌋",
    minAge: 8,
    maxAge: 12,
    cooldown: 3,
    text: "The science fair is next week and I've done nothing. It's either a baking-soda volcano or a potato that powers a light bulb.",
    choices: [
      {
        label: "The volcano",
        emoji: "🌋",
        outcomes: [
          { weight: wStat("smarts"), text: "Honorable mention! The volcano erupted perfectly and only slightly onto the principal.", effects: [smt(4), hap(5)], tone: "good" },
          { weight: 1, text: "The volcano didn't erupt. It just sort of sighed, like it was disappointed in me.", effects: [hap(-3), smt(1)] },
        ],
      },
      {
        label: "The potato battery",
        emoji: "🥔",
        outcomes: [
          { weight: wStat("smarts", 20), text: "My potato lit a tiny bulb and the judges gasped. First place! The potato has an agent now.", effects: [smt(6), hap(8)], tone: "good" },
          { weight: 1.2, text: "My potato did nothing. I named it Gary and presented it as 'a study in failure.' The judges did not get it.", effects: [smt(2), hap(-2)] },
        ],
      },
      { label: "A last-minute shark poster", emoji: "🦈", outcomes: [{ text: "I drew a shark wearing a top hat. It had nothing to do with science. I got a participation ribbon and a concerned look.", effects: [hap(1), crazy(2)] }] },
    ],
  },
  {
    id: "kid-spelling-bee",
    tag: "School",
    title: "SPELLING BEE",
    emoji: "🐝",
    minAge: 7,
    maxAge: 12,
    once: true,
    weight: 7,
    text: "I made the final round of the spelling bee. My word is 'onomatopoeia.' I can hear my own heartbeat.",
    choices: [
      {
        label: "Spell it slowly",
        emoji: "🔤",
        outcomes: [
          { weight: wStat("smarts", 15), text: "O-N-O-M-A-T-O-P-O-E-I-A. Champion! The trophy is taller than my little cousin.", effects: [smt(5), hap(10), flag("spellingChamp")], tone: "good" },
          { weight: 1.5, text: "I got to the second P and my brain left my body. Second place. The prize was a pencil.", effects: [smt(2), hap(-3)] },
        ],
      },
      { label: "Stall for time", emoji: "⏱️", outcomes: [{ text: "I asked for the definition, the origin, a sentence and its favorite color. The judge said 'please spell the word.' I didn't.", effects: [hap(-2), crazy(2)] }] },
    ],
  },
  {
    id: "kid-school-play",
    tag: "School",
    title: "TREE #3",
    emoji: "🌳",
    minAge: 6,
    maxAge: 11,
    once: true,
    text: "I got cast in the school play as 'Tree #3.' I have no lines. I have one branch. I intend to make the most of it.",
    choices: [
      { label: "Stay perfectly still", emoji: "🧘", outcomes: [{ text: "I was the stillest tree in school history. A bird could have nested in me. My family gave me a standing ovation, alone.", effects: [hap(5), disc(3)], tone: "good" }] },
      {
        label: "Improvise",
        emoji: "🎭",
        outcomes: [
          { weight: wHid("charisma"), text: "In act two, Tree #3 developed a tragic backstory and a monologue. The audience loved it. The drama teacher did not.", effects: [hap(8), charm(4)], tone: "good" },
          { weight: 1, text: "I ad-libbed a line and the lead forgot theirs. Everybody cried, for different reasons.", effects: [hap(-4)], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "kid-lunch-trade",
    tag: "School",
    title: "THE DEAL",
    emoji: "🍪",
    minAge: 6,
    maxAge: 11,
    cooldown: 3,
    weight: 8,
    text: "At lunch a kid offered me two cookies for my sandwich. This is the biggest financial decision of my life.",
    choices: [
      { label: "Take the deal", emoji: "✅", outcomes: [{ text: "Two cookies, zero sandwich. By 2 p.m. I was vibrating and could hear colors. Worth it.", effects: [hap(4), hp(-1)] }] },
      {
        label: "Counter: three cookies",
        emoji: "📈",
        outcomes: [
          { weight: wHid("charisma"), text: "Three cookies. My negotiating skills were noted by the entire table.", effects: [hap(5), charm(2)], tone: "good" },
          { weight: 1, text: "The kid walked away. I sat there with my sandwich and my pride.", effects: [hap(-1)] },
        ],
      },
      { label: "Keep my sandwich", emoji: "🥪", outcomes: [{ text: "I kept the sandwich. Responsible. Boring. Nutritionally sound.", effects: [hp(1), disc(2)] }] },
    ],
  },
  {
    id: "kid-field-trip-lost",
    tag: "School",
    title: "LOST IN THE MUSEUM",
    emoji: "🏛️",
    minAge: 6,
    maxAge: 11,
    once: true,
    text: "On the museum field trip I stopped to stare at a mummy, and when I turned around my entire class had vanished.",
    choices: [
      { label: "Find a security guard", emoji: "👮", outcomes: [{ text: "The guard walked me back, then radioed in: 'Found another one.' Apparently I wasn't the only one.", effects: [smt(2), hap(1)] }] },
      {
        label: "Explore alone",
        emoji: "🗺️",
        outcomes: [
          { weight: 2, text: "Best two hours of my life. I saw dinosaur bones, the gift shop and a 'STAFF ONLY' room full of mannequins. They found me napping under the whale.", effects: [hap(8), smt(3), crazy(2)], tone: "good" },
          { weight: 1, text: "I got so lost I ended up in the parking garage. My teacher's face turned a color I've never seen since.", effects: [hap(-4)], tone: "bad" },
        ],
      },
      { label: "Cry loudly", emoji: "😭", outcomes: [{ text: "I cried so loudly that four tour groups stopped to help. My teacher came running. Crying works.", effects: [hap(-1)] }] },
    ],
  },
  {
    id: "kid-sleepover",
    tag: "Friends",
    title: "SLEEPOVER",
    emoji: "🏕️",
    minAge: 7,
    maxAge: 12,
    once: true,
    text: "I'm at my first sleepover. It's 11 p.m. Someone just suggested a scary movie.",
    choices: [
      {
        label: "Watch it",
        emoji: "🎬",
        outcomes: [
          { weight: wHid("willpower"), text: "I watched the whole thing without blinking. I'm basically an adult now. (I slept with the lights on for a month.)", effects: [hap(4), will(3)] },
          { weight: 1, text: "Twenty minutes in, I called home and asked to be picked up. In my pajamas. In front of everyone.", effects: [hap(-5)], tone: "bad" },
        ],
      },
      {
        label: "Prank whoever sleeps first",
        emoji: "🖊️",
        outcomes: [
          { weight: 2, text: "We drew a magnificent mustache on the first sleeper. It was a masterpiece. The kid's parents were less impressed.", effects: [hap(7), crazy(3), charm(2)], tone: "good" },
          { weight: 1, text: "I was planning the prank and accidentally fell asleep first. I woke up with a permanent-marker mustache that lasted a week.", effects: [lks(-2), hap(-3)], tone: "bad" },
        ],
      },
      { label: "Go to sleep early", emoji: "😴", outcomes: [{ text: "I fell asleep at 9:30 like a tiny grandparent. I was the only one not cranky in the morning.", effects: [hp(2), disc(2)] }] },
    ],
  },
  {
    id: "kid-diy-haircut",
    tag: "Looks",
    title: "THE VISION",
    emoji: "✂️",
    minAge: 5,
    maxAge: 12,
    once: true,
    text: "I found the kitchen scissors and had a vision for my hair. The vision was bold.",
    choices: [
      { label: "Give myself bangs", emoji: "💇", outcomes: [{ text: "I gave myself bangs. Diagonal bangs. School picture day was the next morning, because of course it was.", effects: [lks(-5), hap(-2), crazy(2)], tone: "bad" }] },
      { label: "Put the scissors down", emoji: "🛑", outcomes: [{ text: "I put the scissors down. Someday I'll be ready. Today is not that day.", effects: [disc(2)] }] },
      { label: "Cut a doll's hair instead", emoji: "🪆", outcomes: [{ text: "I gave my doll a mohawk. She looks fierce. I look relieved.", effects: [hap(3), crazy(1)] }] },
    ],
  },
  {
    id: "kid-bike-ramp",
    tag: "Playground",
    title: "THE RAMP",
    emoji: "🚲",
    minAge: 7,
    maxAge: 12,
    once: true,
    text: "I built a bike ramp out of plywood and a cinder block. It looks deadly. It looks beautiful.",
    choices: [
      {
        label: "Full speed",
        emoji: "💨",
        outcomes: [
          { weight: wHid("athleticism"), text: "I flew. Real air. The neighborhood kids rated it ten out of ten. One kid saluted.", effects: [hap(9), ath(3)], tone: "good" },
          { weight: 1.5, text: "I flew. Then I met the pavement face-first. My helmet earned its paycheck today.", effects: [hp([-8, -3]), hap(-3), lks(-2)], tone: "bad" },
          { weight: 0.4, text: "I flew, the bike didn't, and I woke up on the lawn with three neighbors looking down at me.", effects: [hp(-8), { disease: "concussion" }], tone: "bad" },
        ],
      },
      { label: "Make a friend go first", emoji: "🧪", outcomes: [{ text: "My friend went first and wiped out spectacularly. I took notes, then went home. Science.", effects: [hap(3), smt(1), karma(-2)] }] },
      { label: "Admire it from afar", emoji: "🖼️", outcomes: [{ text: "I put it in the garage. It's a sculpture now.", effects: [hap(1)] }] },
    ],
  },
  {
    id: "kid-snow-day",
    tag: "Childhood",
    title: "SNOW DAY",
    emoji: "❄️",
    minAge: 5,
    maxAge: 12,
    cooldown: 2,
    text: "Snow day! School's cancelled and the whole neighborhood is outside. The big hill is calling my name.",
    choices: [
      {
        label: "Sled the big hill",
        emoji: "🛷",
        outcomes: [
          { weight: wHid("athleticism"), text: "I shot down that hill like a missile wearing mittens. Best day of the year.", effects: [hap(8), hp(2)], tone: "good" },
          { weight: 1, text: "I hit a tree. The tree won. I limped home crying with snow in places snow shouldn't be.", effects: [hp(-5), hap(-3)], tone: "bad" },
        ],
      },
      {
        label: "Start a snowball war",
        emoji: "☃️",
        outcomes: [
          { weight: wHid("charisma"), text: "I led the east side of the street to total victory. Our fort had two floors and a flag.", effects: [hap(7), charm(2)], tone: "good" },
          { weight: 1, text: "I took a snowball to the face with a solid ice core. I could taste the betrayal.", effects: [hp(-2), hap(-2)] },
        ],
      },
      { label: "Stay in with hot cocoa", emoji: "☕", outcomes: [{ text: "I watched cartoons wrapped in a blanket burrito while everyone else got frostbite. A strategic win.", effects: [hap(5)] }] },
    ],
  },
  {
    id: "kid-class-hamster",
    tag: "Pets",
    title: "PROFESSOR NIBBLES",
    emoji: "🐹",
    minAge: 6,
    maxAge: 10,
    once: true,
    weight: 7,
    text: "I got to take the class hamster, Professor Nibbles, home for the weekend. It's a huge honor. He's also very slippery.",
    choices: [
      {
        label: "Let him roam my room",
        emoji: "🐾",
        outcomes: [
          { weight: 2, text: "We had the best weekend. He ran laps on my bed and I fed him one grape. We understand each other now.", effects: [hap(6), karma(1)], tone: "good" },
          { weight: 1, text: "Professor Nibbles escaped into the walls. I told my teacher he was 'on sabbatical.' He turned up three weeks later in a boot, fatter.", effects: [hap(-2), crazy(3)] },
        ],
      },
      { label: "Keep him in the cage", emoji: "🔒", outcomes: [{ text: "He ran on his wheel all weekend while I gave him a full report on my life. He seemed bored. Rude.", effects: [hap(3), disc(2)] }] },
    ],
  },
  {
    id: "kid-hidden-presents",
    tag: "Childhood",
    title: "TOP SHELF",
    emoji: "🎁",
    minAge: 5,
    maxAge: 11,
    once: true,
    text: "I found the hiding spot. My birthday presents are on the top shelf of the hall closet, wrapped and whispering my name.",
    choices: [
      { label: "Peek", emoji: "👀", outcomes: [{ text: "I peeled back one corner. Socks. Another corner. More socks. I ruined my own birthday for socks.", effects: [hap(-3), crazy(2)], tone: "bad" }] },
      { label: "Shake them gently", emoji: "🫨", outcomes: [{ text: "One rattled. One sloshed. One made a noise like a tiny sigh. I closed the closet and decided to trust the process.", effects: [hap(3), crazy(1)] }] },
      { label: "Walk away", emoji: "🚶", outcomes: [{ text: "I closed the closet and walked away. On my birthday I was genuinely surprised. My willpower is enormous.", effects: [will(4), hap(4)], tone: "good" }] },
    ],
  },
  {
    id: "kid-bad-word",
    tag: "Childhood",
    title: "NEW VOCABULARY",
    emoji: "🤬",
    minAge: 5,
    maxAge: 9,
    once: true,
    mature: true,
    text: "I learned a brand-new word from a construction worker who dropped a hammer on his foot. I don't know what it means, but it sounds powerful.",
    choices: [
      { label: "Use it at dinner", emoji: "🍽️", outcomes: [{ text: "I said it during dinner. A fork hit a plate. Silence. Then one snort from across the table. I was sent to my room before dessert.", effects: [hap(-3), crazy(3)] }] },
      { label: "Teach it to my class", emoji: "📢", outcomes: [{ text: "By lunch the whole class knew it. By 2 p.m. the principal knew who taught them. Worth it? Unclear.", effects: [hap(2), charm(2), karma(-2), disc(-2)] }] },
      { label: "Save it for later", emoji: "🔐", outcomes: [{ text: "I'm saving it for a special occasion, like stubbing my toe as an adult.", effects: [will(2)] }] },
    ],
  },
  {
    id: "kid-raccoon",
    tag: "Animals",
    title: "TRASH BANDIT",
    emoji: "🦝",
    minAge: 6,
    maxAge: 12,
    once: true,
    text: "There's a raccoon in our trash can eating our leftovers with its tiny hands. We're making eye contact.",
    choices: [
      {
        label: "Befriend it",
        emoji: "🍇",
        outcomes: [
          { weight: wHid("karma"), text: "I offered a grape. It took the grape and, I swear, bowed. I have a raccoon friend now.", effects: [hap(6), crazy(2)], tone: "good" },
          { weight: 1, text: "The raccoon hissed, stole my shoe and climbed onto the roof with it. I will never see that shoe again.", effects: [hap(-3)] },
        ],
      },
      { label: "Chase it off with a broom", emoji: "🧹", outcomes: [{ text: "I swung. It dodged. On its way out it knocked over a second trash can, just to make a point.", effects: [hap(-1), ath(1)] }] },
      { label: "Feed it the leftovers", emoji: "🍗", outcomes: [{ text: "I fed it everything in the fridge. It came back with friends. We have five raccoons now. They have names.", effects: [hap(4), crazy(4), karma(1)] }] },
    ],
  },
  {
    id: "kid-talent-show",
    tag: "School",
    title: "TALENT SHOW",
    emoji: "🎤",
    minAge: 7,
    maxAge: 12,
    once: true,
    text: "The school talent show is Friday. I signed up. I have not picked an act.",
    choices: [
      {
        label: "Sing",
        emoji: "🎶",
        outcomes: [
          { weight: (c) => 0.3 + c.p.hidden.charisma / 25 + (c.p.talent === "Musical" ? 3 : 0), text: "I sang so well a teacher cried. Not even the teacher who usually cries.", effects: [hap(9), charm(3), { fame: [0, 1] }], tone: "good" },
          { weight: 1.5, text: "My voice cracked on the high note and kept cracking all the way down. A first grader covered his ears.", effects: [hap(-6)], tone: "bad" },
        ],
      },
      {
        label: "Magic trick",
        emoji: "🪄",
        outcomes: [
          { weight: wStat("smarts"), text: "I made a coin vanish, then pulled it out of the principal's ear. Standing ovation.", effects: [hap(8), charm(2), smt(1)], tone: "good" },
          { weight: 1, text: "I dropped the rabbit. It was a stuffed rabbit. Somehow that was worse.", effects: [hap(-4)], tone: "bad" },
        ],
      },
      {
        label: "Stand-up comedy",
        emoji: "😂",
        outcomes: [
          { weight: (c) => 0.3 + c.p.hidden.charisma / 25 + (c.p.talent === "Comedic" ? 3 : 0), text: "I did seven minutes on cafeteria pizza. The lunch lady heckled me. I destroyed her. Comedy is war.", effects: [hap(9), charm(4)], tone: "good" },
          { weight: 1.5, text: "Silence. One cough. Then my teacher started clapping, slowly, out of pity.", effects: [hap(-5)], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "kid-tryouts",
    tag: "Sports",
    title: "TRYOUTS",
    emoji: "⚽",
    minAge: 8,
    maxAge: 12,
    once: true,
    text: "Youth soccer tryouts are this weekend. Half my class is going. The coach has a whistle and no soul.",
    choices: [
      {
        label: "Give it everything",
        emoji: "🔥",
        outcomes: [
          { weight: (c) => 0.3 + c.p.hidden.athleticism / 25 + (c.p.talent === "Athletic" ? 3 : 0), text: "I made the team! The coach says I have 'a motor.' I'll take it.", effects: [hap(8), ath(5), hp(3), flag("youthSports")], tone: "good" },
          { weight: 1.2, text: "I tried so hard I threw up during cone drills. I didn't make the team, but I left a legend.", effects: [hap(-4), ath(2)], tone: "bad" },
        ],
      },
      { label: "Just eat the orange slices", emoji: "🍊", outcomes: [{ text: "I came for the orange slices. I stayed for the orange slices.", effects: [hap(3), hp(-1)] }] },
    ],
  },
  {
    id: "kid-chores",
    tag: "Money",
    title: "THE CHORE CHART",
    emoji: "🧽",
    minAge: 7,
    maxAge: 12,
    once: true,
    when: (c) => hasAny(c, [...PARENTS]),
    text: "My parents offered me an allowance if I do chores. There is a chart. The chart has stickers. I'm being recruited.",
    choices: [
      { label: "Do the chores", emoji: "🧺", outcomes: [{ text: "I vacuumed, folded and took out the trash every week. I'm rich now. Relatively. Compared to the dog.", effects: [cash([20, 60]), disc(5), hap(2)], tone: "good" }] },
      {
        label: "Negotiate a raise",
        emoji: "📊",
        outcomes: [
          { weight: wHid("charisma"), text: "I gave a presentation on inflation with charts. They doubled my allowance just to make it stop.", effects: [cash([40, 100]), charm(3), smt(2)], tone: "good" },
          { weight: 1, text: "I asked for a raise. They gave me more chores. I understand labor history now.", effects: [hap(-3), disc(2)], tone: "bad" },
        ],
      },
      { label: "Hire a sibling", emoji: "🤵", when: (c) => hasAny(c, ["brother", "sister"]), outcomes: [{ text: "I outsourced my chores to my sibling for half my allowance. Middle management at this age.", effects: [cash([10, 30]), smt(2), karma(-1)] }] },
    ],
  },
  {
    id: "kid-tree-climb",
    tag: "Playground",
    title: "THE BIG OAK",
    emoji: "🌲",
    minAge: 6,
    maxAge: 12,
    once: true,
    text: "There's a giant oak in the park that no kid has ever climbed to the top. Until today, maybe.",
    choices: [
      {
        label: "Climb to the top",
        emoji: "🧗",
        outcomes: [
          { weight: wHid("athleticism"), text: "I made it to the very top and could see the whole neighborhood. I've never felt so tall.", effects: [hap(9), ath(3), will(2)], tone: "good" },
          { weight: 1, text: "I made it to the top, then realized I had no plan for getting down. The fire department came. They were very nice about it.", effects: [hap(-3), crazy(2)] },
          { weight: 0.6, text: "A branch snapped. So did my wrist.", effects: [hp(-8), hap(-4), { disease: "brokenarm" }], tone: "bad" },
        ],
      },
      { label: "Climb halfway", emoji: "🐿️", outcomes: [{ text: "Halfway was plenty. I ate a granola bar on a branch like a very content squirrel.", effects: [hap(4)] }] },
    ],
  },
  {
    id: "kid-fake-sick",
    tag: "School",
    title: "SUDDENLY ILL",
    emoji: "🤒",
    minAge: 6,
    maxAge: 12,
    cooldown: 3,
    weight: 8,
    text: "There's a math test today and I am not ready. I could be sick. Very, very sick.",
    choices: [
      {
        label: "Fake a fever",
        emoji: "🌡️",
        outcomes: [
          { weight: wHid("charisma"), text: "I warmed the thermometer on a lamp. It read a temperature usually found inside volcanoes. Somehow it worked. Day off!", effects: [hap(5), crazy(2), karma(-1)] },
          { weight: 1.3, text: "My acting was so bad that my parent laughed out loud and drove me to school early. I still had to take the test.", effects: [hap(-4)], tone: "bad" },
        ],
      },
      {
        label: "Go and wing it",
        emoji: "🪽",
        outcomes: [
          { weight: wStat("smarts"), text: "I winged it and got a B. Turns out I knew stuff. Who knew? Not me.", effects: [smt(3), hap(4)], tone: "good" },
          { weight: 1, text: "I winged it. The wings fell off. D minus.", effects: [smt(1), hap(-4)], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "kid-grandparent-visit",
    tag: "Family",
    title: "GRANDPARENT DAY",
    emoji: "👵",
    minAge: 4,
    maxAge: 12,
    cooldown: 4,
    npc: "grandmother",
    text: "My grandmother {npc} is babysitting me for the weekend. She has hard candy, strong opinions and no bedtime rules.",
    choices: [
      { label: "Ask for old stories", emoji: "📖", outcomes: [{ text: "{npc} told me about the time she outran a goose and a police officer on the same day. I believe every word.", effects: [hap(6), smt(2), rel(8)], tone: "good" }] },
      { label: "Stay up until midnight", emoji: "🌙", outcomes: [{ text: "We watched old movies until midnight and ate cereal out of the box. {npc} fell asleep first. I tucked her in.", effects: [hap(7), rel(10), hp(-1)], tone: "good" }] },
      { label: "Ask for money", emoji: "🪙", outcomes: [{ text: "{npc} pulled a coin from behind my ear, then a bill from her shoe. I'll never understand that woman's filing system.", effects: [cash([5, 20]), hap(4), rel(2)] }] },
    ],
  },
  {
    id: "kid-tooth-fairy-scam",
    tag: "Money",
    title: "COUNTERFEIT TOOTH",
    emoji: "🧚",
    minAge: 6,
    maxAge: 9,
    once: true,
    weight: 6,
    when: (c) => c.s.eventHistory["kid-first-tooth"] !== undefined || c.s.eventHistory["kid-loose-tooth"] !== undefined,
    text: "The tooth fairy pays cash, no questions asked. I've got a corn kernel that looks a lot like a molar if you squint.",
    choices: [
      {
        label: "Try the corn kernel",
        emoji: "🌽",
        outcomes: [
          { weight: wHid("charisma"), text: "It worked. I woke up to a coin and no follow-up questions. The tooth fairy has very lax standards.", effects: [cash([1, 3]), hap(5), crazy(2), karma(-1)] },
          { weight: 1, text: "I woke up to a note in suspiciously familiar handwriting: 'Nice try. Brush your teeth.'", effects: [hap(-2), smt(1)] },
        ],
      },
      { label: "Run an honest operation", emoji: "😇", outcomes: [{ text: "I decided not to defraud a magical being. I'm saving my felonies for adulthood.", effects: [karma(2), disc(1)] }] },
    ],
  },
];

registerEvents(CHILDHOOD_EVENTS);

