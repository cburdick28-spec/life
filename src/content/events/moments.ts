// Event pack: moments. Small, specific slices of life across every stage: babies, school, work, money,
// family, adult romance, neighbors, travel, phones, weird luck and pets. A few choices echo years later.
// All text is original writing for Lifespan.
import { karmaTilt } from "@/engine/events";
import { registerEvents } from "@/engine/registry";
import { chance, int } from "@/engine/rng";
import type { Ctx, Effect, EventDef } from "@/engine/types";
import {
  ath, cash, charm, crazy, disc, E, echoFx, fillEcho, flag, hap, hasAny, hasCash, hp, karma, lks, persona, rel, smt, stress, tally, wHid, wStat, will,
} from "./echoes";

// ---------- local conditions ----------
const working = (c: Ctx) => !!c.p.career && !c.p.retired;
const fullTime = (c: Ctx) => working(c) && !c.p.career?.partTime && !c.p.career?.track;
const single = (c: Ctx) => !hasAny(c, ["partner", "fiance", "spouse"]);
const npcAge = (lo: number, hi: number) => (c: Ctx) => !!c.npc && c.npc.age >= lo && c.npc.age <= hi;

/**
 * A luck roll bent by karma (`base` chance × karmaTilt "good"). Rolled in `when`, because event text is
 * rendered before effects run: the text reads {luckCash} / vars.luck, and `payLuck` pays it out.
 */
const luckRoll = (base: number, money: [number, number]) => (c: Ctx): boolean => {
  if (c.vars.luck === undefined) {
    c.vars.luck = chance(c.s, Math.min(0.95, base * karmaTilt(c.s, "good"))) ? int(c.s, money[0], money[1]) : 0;
    c.vars.luckCash = `$${Number(c.vars.luck).toLocaleString("en-US")}`;
  }
  return true;
};
const lucky = (c: Ctx) => Number(c.vars.luck) > 0;
const payLuck: Effect = { fn: (c) => void (c.p.money += Math.max(0, Number(c.vars.luck) || 0)) };

// ---------- personas (stable made-up people for echoes) ----------
const GARDEN = persona("mo-tomato-neighbor", { ageOffset: [55, 70] });
const PAINTING = persona("mo-garage-buyer", { ageOffset: [10, 30] });
const CLOVER = persona("mo-clover-stranger", { ageOffset: [-5, 15] });
const LADDER = persona("mo-ladder-neighbor", { ageOffset: [-10, 20] });
const DATE = persona("mo-app-date", { ageOffset: [-3, 3] });

export const MOMENT_EVENTS: EventDef[] = [
  // ═══════════════════════════ BABY (0-2) ═══════════════════════════
  { id: "mo-baby-ceiling-fan", tag: "Baby", minAge: 0, maxAge: 1, once: true, weight: 8, text: "I stared at the ceiling fan for forty minutes straight. It's my best friend. It does not know I exist.", effects: [hap(2)] },
  { id: "mo-baby-sock-escape", tag: "Baby", minAge: 0, maxAge: 2, once: true, weight: 8, text: "I removed my left sock 212 times this year. My record is four seconds. The adults keep putting it back. I keep winning.", effects: [hap(3), will(2)] },
  { id: "mo-baby-lemon", tag: "Baby", minAge: 1, maxAge: 2, once: true, weight: 6, text: "Somebody gave me a lemon slice so the family could film my face. The video went around the family group chat 40 times. I will remember this. I won't, actually, but I'll FEEL it.", effects: [hap(-2), crazy(1)] },
  { id: "mo-baby-peekaboo", tag: "Baby", minAge: 0, maxAge: 2, once: true, weight: 7, text: "Peekaboo destroyed me again today. Faces just VANISH and come BACK. Nobody else seems worried about this.", effects: [hap(4), smt(1)], tone: "good" },
  { id: "mo-baby-box", tag: "Baby", minAge: 1, maxAge: 2, once: true, weight: 6, text: "I got an expensive toy for my birthday. I played with the box it came in for three weeks. The toy is still in the box's shadow.", effects: [hap(3), smt(1)] },

  // ═══════════════════════════ CHILD (3-12) ═══════════════════════════
  { id: "mo-kid-cardboard-rocket", tag: "Play", minAge: 4, maxAge: 9, once: true, weight: 7, text: "I built a rocket out of a fridge box and a colander helmet. I reached outer space twice before dinner. Mission control (my sock puppet) was very proud.", effects: [hap(5), smt(1), crazy(1)], tone: "good" },
  { id: "mo-kid-walkie-talkie", tag: "Play", minAge: 6, maxAge: 11, once: true, weight: 6, text: "My walkie-talkie picked up a truck driver's channel. I learned eleven new words and how to say 'what's your twenty.' I say it to my teacher now.", effects: [hap(3), smt(1)] },
  { id: "mo-kid-dino-phase", tag: "Play", minAge: 4, maxAge: 8, once: true, weight: 7, text: "I'm in my dinosaur phase. I correct adults on pronunciation. I've made a waiter cry over the word 'pterodactyl.'", effects: [smt(2), charm(-1)] },
  { id: "mo-kid-math-trick", tag: "School", minAge: 8, maxAge: 12, once: true, weight: 6, when: (c) => c.p.stats.smarts >= 45, text: "I learned the trick for multiplying by nine on my fingers. I feel like a wizard. A small, ten-fingered wizard.", effects: [smt(3), hap(2)], tone: "good" },
  { id: "mo-kid-pillow-fort", tag: "Play", minAge: 5, maxAge: 11, once: true, weight: 6, text: "I built a pillow fort so structurally sound that my family ate dinner around it for a week rather than knock it down.", effects: [hap(5), smt(1)], tone: "good" },
  {
    id: "mo-kid-worms",
    tag: "Nature",
    title: "WORM RESCUE",
    emoji: "🪱",
    minAge: 5,
    maxAge: 10,
    once: true,
    weight: 7,
    text: "It rained all night and the sidewalk to school is covered in stranded worms. Hundreds. They look like they're having a very bad morning.",
    choices: [
      { label: "Rescue every single one", emoji: "🦸", outcomes: [{ text: "I moved 63 worms back to the grass, one by one. I was 40 minutes late to school. My note said 'worm emergency.' My teacher accepted it.", effects: [karma(4), hap(4), { stat: "smarts", d: -1 }], tone: "good" }] },
      { label: "Start a worm museum", emoji: "🏛️", outcomes: [
        { weight: 2, text: "I opened a worm museum in a shoebox and charged other kids a pencil each. I'm now rich in pencils.", effects: [smt(2), hap(3), charm(1)], tone: "good" },
        { weight: 1, text: "My worm museum was discovered in my backpack. By my teacher. During reading time. Exhibit closed.", effects: [hap(-3)], tone: "bad" },
      ]},
      { label: "Step carefully and go", emoji: "🚶", outcomes: [{ text: "I hopscotched past them. I thought about those worms all day. I'm a worm person now, I think.", effects: [hap(-1)] }] },
    ],
  },
  {
    id: "mo-kid-bake-sale",
    tag: "School",
    title: "BAKE SALE",
    emoji: "🧁",
    minAge: 6,
    maxAge: 12,
    once: true,
    weight: 7,
    text: "Our class bake sale is tomorrow. Everyone has to bring something homemade. It is 9 p.m. and I have just remembered.",
    choices: [
      { label: "Bake something, badly", emoji: "👩‍🍳", outcomes: [
        { weight: wStat("smarts"), text: "My lopsided cupcakes sold out first. People called them 'rustic.' I'll take it.", effects: [hap(6), smt(1)], tone: "good" },
        { weight: 1, text: "My cookies were technically cookies. A dad bought one out of pity and used it as a coaster.", effects: [hap(-2), will(1)] },
      ]},
      { label: "Buy some and call them homemade", emoji: "🛒", outcomes: [
        { weight: 2, text: "I scraped the store label off and smudged the frosting for authenticity. Teacher said they were 'suspiciously perfect.' I said I'm gifted.", effects: [karma(-2), hap(2)] },
        { weight: 1, text: "Another kid's mom bought my 'homemade' muffins and recognized them from her own grocery bag. Public shaming at age {age}.", effects: [karma(-2), hap(-5)], tone: "bad" },
      ]},
      { label: "Eat the ingredients instead", emoji: "🍫", outcomes: [{ text: "I ate the chocolate chips while 'planning.' I showed up with nothing and a stomachache. Zero regrets.", effects: [hap(3), hp(-1)] }] },
    ],
  },
  {
    id: "mo-kid-class-election",
    tag: "School",
    title: "CLASS ELECTION",
    emoji: "🗳️",
    minAge: 8,
    maxAge: 12,
    once: true,
    weight: 6,
    text: "I'm running for class treasurer. The treasury is a coffee can with $4 in it. The stakes have never been higher.",
    choices: [
      { label: "Promise longer recess", emoji: "⏰", outcomes: [
        { weight: 2, text: "I promised 20 extra minutes of recess. I won in a landslide. I have no power to give anyone recess. Nobody has asked yet.", effects: [hap(6), charm(2), karma(-1), flag("moRecessPromise"), { schedule: "mo-echo-recess-promise", inYears: [15, 30] }], tone: "good" },
        { weight: 1, text: "I promised longer recess. My opponent promised a class hamster. You can't beat a hamster.", effects: [hap(-3)] },
      ]},
      { label: "Run an honest campaign", emoji: "📊", outcomes: [
        { weight: wStat("smarts"), text: "My platform was 'responsible stewardship of the coffee can.' I won by two votes. The $4 is safe.", effects: [smt(2), karma(2), hap(5)], tone: "good" },
        { weight: 1, text: "I gave a speech about budgets. Three kids fell asleep. I lost to a boy who can burp the alphabet.", effects: [hap(-3), smt(1)] },
      ]},
    ],
  },
  {
    id: "mo-kid-tomato-sitting",
    tag: "Neighbors",
    title: "TOMATO DUTY",
    emoji: "🍅",
    minAge: 8,
    maxAge: 12,
    once: true,
    weight: 6,
    text: GARDEN.t("My elderly neighbor {who} is going away for two weeks and asked me to water {who_his} prize tomatoes. {Who_he} looked me dead in the eye and said 'they are my children.'"),
    choices: [
      { label: "Water them every day", emoji: "💧", outcomes: [{ text: GARDEN.t("I watered them every single day and talked to them about my problems. {who} came home to the best tomatoes of {who_his} life and paid me in a whole pie."), effects: [karma(4), hap(4), disc(3), cash(20), GARDEN.echo("mo-echo-tomato-neighbor", [15, 25])], tone: "good" }] },
      { label: "Water them... mostly", emoji: "🤷", outcomes: [{ text: GARDEN.t("I forgot four days in a row and then drowned them out of guilt. {who} came home, stared at the garden and said 'interesting.' I will hear that word forever."), effects: [karma(-1), hap(-3)] }] },
    ],
  },
  {
    id: "mo-kid-pet-escape",
    tag: "Pets",
    title: "THE GREAT ESCAPE",
    emoji: "🚪",
    minAge: 5,
    maxAge: 15,
    cooldown: 8,
    weight: 6,
    npc: "pet",
    text: "I left the gate open and {npc} escaped. The whole neighborhood is now an open-world game and {npc} is the main character.",
    choices: [
      { label: "Search all night with a flashlight", emoji: "🔦", outcomes: [
        { weight: 3, text: "I found {npc} at 1 a.m. sitting on a stranger's porch like {he} paid rent there. We both cried. Only one of us admits it.", effects: [rel(10), hap(4), will(2)], tone: "good" },
        { weight: 1, text: "No luck all night. {npc} strolled home at breakfast covered in mud and smelling like a pizza. No explanation was given.", effects: [hap(1), rel(3)] },
      ]},
      { label: "Make posters with a terrible drawing", emoji: "🖍️", outcomes: [{ text: "My poster looked like a potato with legs. A neighbor called: 'I think I have your potato.' It was {npc}.", effects: [hap(4), rel(6), smt(1)], tone: "good" }] },
    ],
  },

  // ═══════════════════════════ TEEN (13-17) ═══════════════════════════
  { id: "mo-teen-muted-chat", tag: "Phone", minAge: 13, maxAge: 17, once: true, weight: 6, text: "I muted the family group chat. I found out three weeks later that a cousin had a baby, got a dog, and moved to {country}'s other coast. In that order.", effects: [hap(1), charm(-1)] },
  { id: "mo-teen-first-paycheck", tag: "Money", minAge: 14, maxAge: 17, once: true, weight: 6, text: "I got my first real paycheck. Then I met taxes. We are not friends.", effects: [cash([80, 220]), smt(1), hap(2)] },
  { id: "mo-teen-thanks-mom", tag: "School", minAge: 13, maxAge: 17, once: true, weight: 7, text: "I emailed my teacher about an assignment and signed off with 'thanks mom.' I've considered changing schools. And names.", effects: [hap(-3), charm(-1)] },
  { id: "mo-teen-calculator", tag: "School", minAge: 13, maxAge: 17, once: true, weight: 5, text: "I spent all of math class writing words with upside-down numbers on my calculator. I learned nothing about math and a lot about myself.", effects: [hap(2), smt(-1)] },
  { id: "mo-teen-overslept", tag: "School", minAge: 14, maxAge: 17, once: true, weight: 5, text: "I slept through my alarm on exam day and sprinted to school in slippers. I made it with one minute to spare. My slippers are now legend.", effects: [hap(1), ath(1), stress(4)] },
  {
    id: "mo-teen-learners-permit",
    tag: "Driving",
    title: "DRIVING LESSON",
    emoji: "🚗",
    minAge: 15,
    maxAge: 17,
    once: true,
    weight: 6,
    npc: "parent",
    text: "{npc} agreed to teach me to drive. {He} has gripped the door handle so hard it's now permanently shaped like {his} hand.",
    choices: [
      { label: "Drive like a grandparent", emoji: "🐢", outcomes: [{ text: "I drove 12 under the speed limit for an hour. A cyclist passed us. {npc} said I was 'very safe' in the tone of someone being very kind.", effects: [rel(6), disc(2), smt(1)], tone: "good" }] },
      { label: "Show off a little", emoji: "😎", outcomes: [
        { weight: 1, text: "I took one corner with some confidence. {npc} made a noise I've only heard from geese. Lesson over.", effects: [rel(-6), hap(2)], tone: "bad" },
        { weight: 1, text: "I parallel parked on the first try. {npc} took a picture of the curb. We don't talk about how it was a very big space.", effects: [rel(4), hap(5)], tone: "good" },
      ]},
    ],
  },
  {
    id: "mo-teen-thrift-jacket",
    tag: "Money",
    title: "POCKET MONEY",
    emoji: "🧥",
    minAge: 13,
    maxAge: 17,
    once: true,
    weight: 6,
    text: "I bought a vintage jacket at a thrift shop for $6. In the inside pocket: a folded $100 bill and a note that says 'for emergencies, love, Mom.'",
    choices: [
      { label: "Take it back to the shop", emoji: "🔁", outcomes: [
        { weight: 1, text: "The shop owner tracked down the donor. She cried and made me keep half. Her son had been looking for that jacket for years.", effects: [karma(5), cash(50), hap(5)], tone: "good" },
        { weight: 1, text: "The shop owner put it in the charity jar and gave me a free scarf. It's a hideous scarf. I wear it with pride.", effects: [karma(4), hap(3)], tone: "good" },
      ]},
      { label: "This is my emergency now", emoji: "💵", outcomes: [{ text: "I spent it on snacks and a phone case. Every time I wear the jacket, I hear 'love, Mom.' Not my mom. Somebody's.", effects: [cash(100), karma(-3), hap(1)] }] },
    ],
  },
  {
    id: "mo-teen-lab-partner",
    tag: "School",
    title: "LAB PARTNER",
    emoji: "🧪",
    minAge: 13,
    maxAge: 17,
    once: true,
    weight: 6,
    npc: "classmate",
    text: "My lab partner {npc} has contributed exactly one thing to our project: a drawing of a beaker with a face. The report is due Friday.",
    choices: [
      { label: "Do the whole thing myself", emoji: "📝", outcomes: [{ text: "I did everything. {npc} presented it like a big-stage keynote. We both got an A. I am a martyr with good grades.", effects: [smt(3), stress(5), hap(-1), rel(4)] }] },
      { label: "Tell {npc} to pull their weight", emoji: "🗣️", outcomes: [
        { weight: wHid("charisma"), text: "I gave {npc} a speech about teamwork. {He} actually did the graphs. They were incredible. The beaker face was a hint of hidden talent all along.", effects: [rel(8), smt(2), charm(2)], tone: "good" },
        { weight: 1, text: "{npc} said 'chill' and went back to doodling. I did it all anyway, but now with resentment.", effects: [rel(-6), smt(2), stress(3)], tone: "bad" },
      ]},
      { label: "Let it fail", emoji: "🔥", outcomes: [{ text: "We turned in the beaker drawing. The teacher wrote 'bold.' And then a D.", effects: [smt(-1), hap(-2), rel(-2)], tone: "bad" }] },
    ],
  },
  {
    id: "mo-teen-playlist",
    tag: "Crush",
    title: "THE PLAYLIST",
    emoji: "🎧",
    minAge: 13,
    maxAge: 17,
    once: true,
    weight: 6,
    npc: "classmate",
    text: "I spent nine hours making a playlist for {npc}. Every song was chosen to say something I can't say out loud. It's called 'songs i like (no reason).'",
    choices: [
      { label: "Send it", emoji: "📤", outcomes: [
        { weight: wStat("looks"), text: "{npc} listened to the whole thing and sent one back. {His} was called 'also no reason.' I've never been so happy.", effects: [hap(10), rel(15)], tone: "good" },
        { weight: 1, text: "{npc} said 'cool, thanks' and then asked if I could send it to {his} friend too. I died quietly.", effects: [hap(-5), will(1)], tone: "bad" },
      ]},
      { label: "Keep it forever, unsent", emoji: "🔒", outcomes: [{ text: "I never sent it. I still listen to it sometimes. It's the best thing I've ever made for nobody.", effects: [hap(-1), smt(1)] }] },
    ],
  },

  // ═══════════════════════════ YOUNG ADULT (18-30) ═══════════════════════════
  { id: "mo-ya-curb-couch", tag: "Home", minAge: 18, maxAge: 28, once: true, weight: 6, text: "I got a free couch off the curb. It had a smell. Then it had MY smell. Now it's the best couch in {city}.", effects: [hap(4), hp(-1)] },
  { id: "mo-ya-fridge-labels", tag: "Home", minAge: 18, maxAge: 30, once: true, weight: 5, text: "My roommates and I now label every item in the fridge. Someone labeled a single grape. The house has entered a cold war.", effects: [hap(-1), stress(3), crazy(1)] },
  { id: "mo-ya-phone-call", tag: "Adulting", minAge: 18, maxAge: 26, once: true, weight: 6, text: "I made a doctor's appointment by phone, all by myself. I rehearsed it three times and still said 'you too' when the receptionist said 'see you Tuesday.'", effects: [will(2), hap(1)] },
  { id: "mo-ya-meal-prep", tag: "Health", minAge: 19, maxAge: 35, once: true, weight: 6, text: "I meal-prepped seven identical containers of chicken and rice. By Wednesday I would've traded one for a stranger's gum.", effects: [hp(2), hap(-2), disc(2)] },
  { id: "mo-ya-mirror-gym", tag: "Health", minAge: 18, maxAge: 35, once: true, weight: 5, text: "I made eye contact with myself in the gym mirror mid-rep and we both looked away. Awkward for everyone in there.", effects: [hp(1), lks(1)] },
  {
    id: "mo-ya-side-hustle",
    tag: "Money",
    title: "SIDE HUSTLE",
    emoji: "🕯️",
    minAge: 19,
    maxAge: 40,
    once: true,
    weight: 6,
    text: "My hand-poured candles are a hit with my friends. Someone said 'you should sell these' and I heard it as a prophecy.",
    choices: [
      { label: "Go big: buy $500 of wax", emoji: "📦", when: hasCash(500), outcomes: [
        { weight: wStat("smarts"), text: "Sold out at three markets. My candle 'Damp Forest Morning' has a waiting list. I smell permanently of vanilla.", effects: [cash([1500, 4000]), hap(8), charm(1)], tone: "good" },
        { weight: 1, text: "I now own 600 candles and zero customers. I will never buy another candle in my life. Nor will my descendants.", effects: [cash(-500), hap(-5)], tone: "bad" },
      ]},
      { label: "Keep it a hobby", emoji: "🕯️", outcomes: [{ text: "I make one batch a month and give them away. Everybody loves me. Nobody knows what 'Bitter Lemon Regret' is supposed to smell like.", effects: [hap(4), karma(1)] }] },
    ],
  },
  {
    id: "mo-ya-bridesmaid",
    tag: "Friends",
    title: "WEDDING PARTY",
    emoji: "💐",
    minAge: 21,
    maxAge: 40,
    cooldown: 8,
    weight: 6,
    npc: "anyfriend",
    text: "{npc} is getting married and asked me to be in the wedding party. The outfit costs $400. It is the color of a cough drop.",
    choices: [
      { label: "Say yes and wear the cough drop", emoji: "💚", when: hasCash(400), outcomes: [{ text: "I gave a toast that made {npc}'s grandmother laugh so hard she lost an earring. I looked like a lozenge. I've never been more loved.", effects: [cash(-400), rel(15), hap(6), charm(1)], tone: "good" }] },
      { label: "Say yes, wear a cheaper copy", emoji: "🪡", outcomes: [{ text: "My knockoff outfit was two shades off. In every photo I look like I'm from a different, sadder wedding. {npc} didn't notice. Or pretended.", effects: [cash(-80), rel(6), hap(1)] }] },
      { label: "Politely decline", emoji: "🙏", outcomes: [{ text: "{npc} said 'totally fine!' in the voice people use when it is not totally fine. I'm on the B-list for the baby shower.", effects: [rel(-10), hap(-1)] }] },
    ],
  },
  {
    id: "mo-ya-dating-app",
    tag: "Dating",
    title: "IT'S A MATCH",
    emoji: "📱",
    minAge: 20,
    maxAge: 55,
    once: true,
    weight: 6,
    when: (c) => single(c) && !c.p.prison,
    text: DATE.t("I matched with {who} on a dating app. {Who_his} whole profile is a photo of a fish and the bio 'ask me about the fish.'"),
    choices: [
      { label: "Ask about the fish", emoji: "🐟", outcomes: [
        { weight: 2, text: DATE.t("The fish story took 45 minutes and was genuinely amazing. We went out for dinner. No fish was ordered. We still text about fish facts."), effects: [hap(8), charm(1), will(1)], tone: "good" },
        { weight: 1, text: DATE.t("{who} explained the fish for an hour. It was not about a fish. It was about a boat {who_he} wants to sell me. Unmatched."), effects: [hap(-3), smt(1)], tone: "bad" },
      ]},
      { label: "Unmatch, too fishy", emoji: "❌", outcomes: [{ text: "I unmatched. I'll never know about the fish. It haunts me at 2 a.m. sometimes.", effects: [hap(-1), crazy(1)] }] },
    ],
  },

  // ═══════════════════════════ WORK ═══════════════════════════
  { id: "mo-work-printer", tag: "Work", minAge: 18, cooldown: 6, weight: 6, when: working, text: "I'm the only person at work the printer obeys. Colleagues line up at my desk holding papers like offerings. I have become the printer's priest.", effects: [hap(2), charm(1)] },
  { id: "mo-work-wrong-meeting", tag: "Work", minAge: 20, once: true, weight: 6, when: fullTime, text: "I sat through 50 minutes of a meeting for a completely different department before anyone noticed. I left with an action item. I'm doing it. I'm one of them now.", effects: [smt(1), stress(3), hap(-1)] },
  { id: "mo-work-autocorrect", tag: "Work", minAge: 20, once: true, weight: 6, when: working, text: "Autocorrect changed my sign-off from 'Regards' to 'Regrets' on an email to the whole company. Three people replied 'same.'", effects: [hap(2), charm(1)] },
  { id: "mo-work-standing-desk", tag: "Work", minAge: 25, once: true, weight: 5, when: fullTime, text: "I got a standing desk. I stood for one glorious week. It's now a sitting desk that's very tall, and I'm on a bar stool.", effects: [hp(1), hap(1)] },
  {
    id: "mo-work-dead-laptop",
    tag: "Work",
    title: "BIG PRESENTATION",
    emoji: "💻",
    minAge: 20,
    cooldown: 10,
    weight: 6,
    when: fullTime,
    text: "My laptop died five minutes before the biggest presentation of my year. The slides are in there. Somewhere. Trapped.",
    choices: [
      { label: "Wing it with a whiteboard", emoji: "🖊️", outcomes: [
        { weight: wHid("charisma"), text: "I drew my charts by hand, badly but with passion. The client called it 'refreshingly human.' I'm told my pie chart looked like a pizza. They loved the pizza.", effects: [hap(8), charm(2), { fn: ({ p }) => { if (p.career) p.career.performance = Math.min(100, p.career.performance + 10); } }], tone: "good" },
        { weight: 1, text: "I drew one axis and froze. I said 'imagine a graph' and then described it like a nature documentary. Silence.", effects: [hap(-6), stress(8), { fn: ({ p }) => { if (p.career) p.career.performance = Math.max(0, p.career.performance - 8); } }], tone: "bad" },
      ]},
      { label: "Ask to reschedule", emoji: "📅", outcomes: [{ text: "We moved it to next week. My boss said 'no worries' with a face full of worries.", effects: [stress(4), hap(-1)] }] },
    ],
  },
  {
    id: "mo-work-expenses",
    tag: "Work",
    title: "CREATIVE ACCOUNTING",
    emoji: "🧾",
    minAge: 22,
    once: true,
    weight: 5,
    npc: "coworker",
    when: fullTime,
    text: "{npc} expensed a jet ski as 'team-building equipment' and needs me to co-sign the report. {He} is smiling the whole time.",
    choices: [
      { label: "Sign it, not my jet ski", emoji: "✍️", outcomes: [{ text: "I signed. {npc} bought me lunch. The jet ski has been seen at a lake. I have a bad feeling about this.", effects: [rel(10), karma(-3), echoFx("mo-echo-expense-audit", [2, 5], "npc", { path: "signed" })] }] },
      { label: "Report it", emoji: "🚨", outcomes: [{ text: "I told finance. {npc} now looks at me like I ran over {his} jet ski. Which, technically, I did.", effects: [rel(-25), karma(3), echoFx("mo-echo-expense-audit", [2, 5], "npc", { path: "reported" })] }] },
      { label: "Pretend I never saw it", emoji: "🙈", outcomes: [{ text: "I said I was 'swamped' and walked away very fast. Somebody else signed it. I'm a coward, but a coward with clean hands.", effects: [stress(3)] }] },
    ],
  },
  {
    id: "mo-work-gift-exchange",
    tag: "Work",
    title: "GIFT SWAP",
    emoji: "🎁",
    minAge: 20,
    cooldown: 6,
    weight: 6,
    npc: "boss",
    when: working,
    text: "I drew my boss {npc} in the office gift exchange. The limit is $25. The pressure is infinite.",
    choices: [
      { label: "Something nice and sensible", emoji: "☕", outcomes: [{ text: "A good mug and fancy coffee. {npc} said 'oh, practical!' and used it every day. Safe. Boring. Correct.", effects: [cash(-25), rel(6)] }] },
      { label: "A joke gift", emoji: "🤡", outcomes: [
        { weight: 1, text: "I got {npc} a 'World's Okayest Boss' mug. {He} laughed so hard {he} had to sit down. It's on {his} desk now. I'm a legend.", effects: [cash(-15), rel(12), hap(5)], tone: "good" },
        { weight: 1, text: "I got {npc} a 'World's Okayest Boss' mug. {He} read it twice and said 'okay.' My next review felt very 'okay.'", effects: [cash(-15), rel(-8), hap(-3)], tone: "bad" },
      ]},
      { label: "Something handmade", emoji: "🧶", outcomes: [{ text: "I knitted {npc} a scarf. It's uneven. One end is wider than the other. {He} wore it in the office all winter anyway.", effects: [rel(10), hap(3), disc(1)], tone: "good" }] },
    ],
  },

  // ═══════════════════════════ MONEY ═══════════════════════════
  { id: "mo-money-vending", tag: "Luck", minAge: 8, cooldown: 10, weight: 6, text: "The vending machine dropped two snacks instead of one. I looked around like I'd robbed a bank. I ate both. Felony-level joy.", effects: [hap(3)], tone: "good" },
  { id: "mo-money-free-trial", tag: "Money", minAge: 18, cooldown: 8, weight: 6, text: "I forgot to cancel a 'free trial' and paid for 11 months of a meditation app I opened once. Very calming, financially.", effects: [cash([-150, -60]), hap(-2), stress(2)], tone: "bad" },
  { id: "mo-money-coat-pocket", tag: "Luck", minAge: 16, cooldown: 6, weight: 6, text: "I found $40 in a winter coat I hadn't worn since last year. Past me is a hero. Past me also left a mystery receipt for 30 eggs.", effects: [cash(40), hap(3)], tone: "good" },
  {
    id: "mo-money-garage-sale",
    tag: "Money",
    title: "GARAGE SALE",
    emoji: "🏷️",
    minAge: 25,
    maxAge: 85,
    once: true,
    weight: 6,
    text: PAINTING.t("I held a garage sale. A quiet stranger named {who} keeps circling an ugly old painting of a cow that came with the house."),
    choices: [
      { label: "Sell the cow for $5", emoji: "🐄", outcomes: [{ text: PAINTING.t("{who} paid $5 and carried the cow painting away very, very carefully. Like it was a baby. Huh."), effects: [cash(5), hap(1), PAINTING.echo("mo-echo-garage-painting", [3, 8])] }] },
      { label: "Haggle hard", emoji: "🤑", outcomes: [
        { weight: 1, text: PAINTING.t("I said $200 with a straight face. {who} paid instantly. Too instantly. I'm now worried I undersold a cow."), effects: [cash(200), hap(3), PAINTING.echo("mo-echo-garage-painting", [3, 8])] },
        { weight: 1, text: PAINTING.t("I asked $500. {who} left. The cow stays. It watches me eat breakfast."), effects: [crazy(1)] },
      ]},
      { label: "Keep the cow", emoji: "🖼️", outcomes: [{ text: "Something told me to keep it. I hung the cow over my fireplace. Guests compliment it to be polite. I've started to love the cow.", effects: [hap(2), flag("moKeptCow")] }] },
    ],
  },
  {
    id: "mo-money-bill-error",
    tag: "Money",
    title: "THE CHECK",
    emoji: "🍝",
    minAge: 18,
    cooldown: 10,
    weight: 6,
    text: "The restaurant forgot to charge me for three of the dishes. The total is suspiciously tiny. The server is clearly having a terrible night.",
    choices: [
      { label: "Point it out", emoji: "☝️", outcomes: [{ text: "I pointed it out. The server looked at me like I'd rescued a kitten. The dessert was free. Karma is a dessert.", effects: [cash(-60), karma(3), hap(3)], tone: "good" }] },
      { label: "Pay and leave a big tip", emoji: "💸", outcomes: [{ text: "I paid the small bill and tipped the difference. Everyone wins except the restaurant's accountant.", effects: [cash(-60), karma(2), hap(2)] }] },
      { label: "Pay the tiny bill and run", emoji: "🏃", outcomes: [{ text: "I paid the tiny bill and speed-walked out. I've been too nervous to go back. It was my favorite restaurant.", effects: [karma(-3), hap(-1)] }] },
    ],
  },

  // ═══════════════════════════ FAMILY ═══════════════════════════
  {
    id: "mo-fam-parent-phone",
    tag: "Family",
    title: "NEW PHONE, WHO DIS",
    emoji: "👍",
    minAge: 20,
    maxAge: 60,
    once: true,
    weight: 6,
    npc: "parent",
    when: npcAge(50, 100),
    text: "{npc} got a new smartphone and now replies to everything with the thumbs-up emoji. I told {him} Grandma was sick. 👍.",
    choices: [
      { label: "Teach {him} patiently", emoji: "🧑‍🏫", outcomes: [{ text: "Two hours later {npc} can send photos, voice notes and, unfortunately, GIFs. {He} sends me 14 a day. I created a monster and I love it.", effects: [rel(12), hap(4), will(1)], tone: "good" }] },
      { label: "Send thumbs back forever", emoji: "👍", outcomes: [{ text: "We now communicate entirely in thumbs. Birthdays, holidays, a minor car accident: 👍. It's honestly efficient.", effects: [rel(2), hap(1)] }] },
    ],
  },
  { id: "mo-fam-kid-sun", tag: "Kids", minAge: 22, cooldown: 10, weight: 6, npc: "child", when: npcAge(3, 7), text: "My kid {npc} asked where the sun goes at night. I said 'to bed.' {He} asked where its bed is. I panicked and said 'the ocean.' {He} now refuses to swim.", effects: [hap(3), rel(3)] },
  { id: "mo-fam-kid-diagnosis", tag: "Kids", minAge: 22, cooldown: 10, weight: 5, npc: "child", when: npcAge(4, 9), text: "My kid {npc} played doctor and diagnosed me with 'too many birthdays.' {He} prescribed cake. I'm following doctor's orders.", effects: [hap(4), rel(4)], tone: "good" },
  {
    id: "mo-fam-volcano",
    tag: "Kids",
    title: "SCIENCE PROJECT",
    emoji: "🌋",
    minAge: 25,
    cooldown: 8,
    weight: 6,
    npc: "child",
    when: npcAge(6, 12),
    text: "At 9 p.m. my kid {npc} informed me that the science project is due tomorrow. It is a volcano. We have baking soda and despair.",
    choices: [
      { label: "Build it together", emoji: "🧪", outcomes: [
        { weight: 2, text: "We built it together at the kitchen table. The eruption hit the ceiling. {npc} got second place and I got a permanent stain I'm weirdly proud of.", effects: [rel(12), hap(6), stress(3)], tone: "good" },
        { weight: 1, text: "Our volcano erupted early, in the car, on the way to school. {npc} calls it 'the incident.' The car still fizzes when it rains.", effects: [rel(6), hap(2)] },
      ]},
      { label: "Build it myself after bedtime", emoji: "🌙", outcomes: [{ text: "I built a museum-grade volcano at 2 a.m. The teacher knew instantly. {npc} got a B for 'parental enthusiasm.'", effects: [rel(3), stress(6), hp(-1)] }] },
      { label: "Let {npc} learn about deadlines", emoji: "⏳", outcomes: [{ text: "{npc} made a volcano out of a cereal box and toothpaste. It did not erupt. {He} learned a lesson. I think. {He} learned something.", effects: [rel(-4), disc(1)] }] },
    ],
  },
  {
    id: "mo-fam-sibling-trip",
    tag: "Family",
    title: "SIBLING TRIP",
    emoji: "🏕️",
    minAge: 25,
    maxAge: 75,
    cooldown: 12,
    weight: 6,
    npc: "sibling",
    when: npcAge(20, 90),
    text: "{npc} wants to do a sibling camping trip 'like when we were kids.' When we were kids, we fought the entire time and {he} pushed me into a lake.",
    choices: [
      { label: "Go camping", emoji: "⛺", outcomes: [
        { weight: 2, text: "We told old stories around the fire until 3 a.m. Nobody got pushed in a lake. {npc} pushed me into a bush, which is growth.", effects: [rel(15), hap(8), hp(1)], tone: "good" },
        { weight: 1, text: "Rain, a broken tent and one sleeping bag. We argued about the exact same thing we argued about when we were nine. Some traditions never die.", effects: [rel(-4), hap(-3), stress(3)], tone: "bad" },
      ]},
      { label: "Suggest a hotel instead", emoji: "🏨", outcomes: [{ text: "We 'camped' at a hotel with a pool. Same old stories, better pillows. {npc} called me soft. I called room service.", effects: [cash(-300), rel(8), hap(5)] }] },
    ],
  },

  // ═══════════════════════════ LOVE (adults only) ═══════════════════════════
  { id: "mo-love-flatpack", tag: "Love", minAge: 20, cooldown: 10, weight: 6, npc: "romantic", text: "{npc} and I assembled a flat-pack wardrobe together. Four hours, two arguments, one leftover screw. Our relationship survived. The wardrobe leans.", effects: [rel(4), stress(2), hap(1)] },
  { id: "mo-love-coffee", tag: "Love", minAge: 20, cooldown: 8, weight: 5, npc: "romantic", when: (c) => !!c.npc && c.npc.relationship >= 50, text: "Every morning {npc} brings me coffee exactly how I like it. I've never told {him} how I like it. That's love. Or surveillance.", effects: [rel(5), hap(4)], tone: "good" },
  {
    id: "mo-love-sweaters",
    tag: "Love",
    title: "MATCHING SWEATERS",
    emoji: "🧶",
    minAge: 20,
    cooldown: 12,
    weight: 6,
    npc: "romantic",
    text: "{npc} bought us matching holiday sweaters. Mine has a reindeer whose eyes light up. {He} has already planned the photoshoot.",
    choices: [
      { label: "Commit fully", emoji: "🦌", outcomes: [{ text: "We wore them to every party in {city}. The reindeer eyes blinked in sync. Strangers took pictures. I've never been so embarrassed or so happy.", effects: [rel(12), hap(6)], tone: "good" }] },
      { label: "'Accidentally' shrink mine", emoji: "🧺", outcomes: [
        { weight: 1, text: "I shrank it on hot. {npc} bought a second one the next day, in a bigger size. With MORE lights.", effects: [rel(2), hap(-2)] },
        { weight: 1, text: "{npc} found the laundry tag on the hot setting. {He} said nothing. {He} didn't need to.", effects: [rel(-10), karma(-1)], tone: "bad" },
      ]},
    ],
  },

  // ═══════════════════════════ NEIGHBORS ═══════════════════════════
  { id: "mo-nbr-wifi-name", tag: "Neighbors", minAge: 18, once: true, weight: 6, text: "My neighbor renamed their Wi-Fi network 'TURN DOWN THE BASS, APT 3.' I live in apartment 3. I renamed mine 'NO.'", effects: [hap(2), crazy(1)] },
  { id: "mo-nbr-cat-visitor", tag: "Neighbors", minAge: 6, once: true, weight: 6, text: "A neighbor's cat has started visiting me every afternoon. It sits on my windowsill and judges my choices. I've named it 'The Inspector.'", effects: [hap(3)] },
  { id: "mo-nbr-drum-kid", tag: "Neighbors", minAge: 25, once: true, weight: 5, text: "The kid next door got a drum kit. Six months in, I can hear real improvement. I'm almost proud. Almost.", effects: [hap(-1), stress(2), will(1)] },
  {
    id: "mo-nbr-package",
    tag: "Neighbors",
    title: "WRONG DOORSTEP",
    emoji: "📦",
    minAge: 18,
    cooldown: 10,
    weight: 6,
    text: "A package for my neighbor was left on my doorstep. It's heavy. It rattles. It says FRAGILE in four languages.",
    choices: [
      { label: "Deliver it next door", emoji: "🚶", outcomes: [
        { weight: 2, text: "My neighbor hugged me. It was a replacement for a vase that had broken twice in shipping. I got a plate of cookies and a new friend.", effects: [karma(3), hap(4), { addPerson: { role: "friend", relationship: 55 } }], tone: "good" },
        { weight: 1, text: "My neighbor took it, said 'took you long enough' and shut the door. I delivered it 40 minutes after it arrived.", effects: [karma(2), hap(-2)] },
      ]},
      { label: "Peek inside first", emoji: "🔍", outcomes: [{ text: "I peeked. It was 300 rubber ducks. I resealed it badly. My neighbor now thinks the ducks were tampered with. They were.", effects: [karma(-2), crazy(2)] }] },
    ],
  },
  {
    id: "mo-nbr-ladder",
    tag: "Neighbors",
    title: "THE LADDER",
    emoji: "🪜",
    minAge: 28,
    once: true,
    weight: 5,
    text: LADDER.t("My neighbor {who} borrowed my ladder three years ago. I can see it in {who_his} yard. {Who_he} waves at me from it."),
    choices: [
      { label: "Ask for it back", emoji: "🙋", outcomes: [
        { weight: wHid("charisma"), text: LADDER.t("{who} said 'oh my gosh, YOUR ladder!' and returned it with a bottle of wine. Genuinely forgot. We're friendly now."), effects: [hap(3), karma(1)], tone: "good" },
        { weight: 1, text: LADDER.t("{who} said 'I thought you gave it to me.' I did not. {Who_he} still has it. We are now ladder enemies."), effects: [hap(-3), stress(3)], tone: "bad" },
      ]},
      { label: "Take it back at night", emoji: "🌙", outcomes: [{ text: LADDER.t("I tiptoed over at 1 a.m. and took it back. The next morning {who} was outside looking for 'the ladder thief.' I offered to help look."), effects: [karma(-2), hap(4), crazy(2)] }] },
      { label: "Buy a new ladder", emoji: "🛒", outcomes: [{ text: LADDER.t("I bought a new ladder. Two months later {who} borrowed that one too. I'm a ladder library now."), effects: [cash(-120), karma(2), hap(-1)] }] },
    ],
  },

  // ═══════════════════════════ TRAVEL ═══════════════════════════
  { id: "mo-travel-middle-seat", tag: "Travel", minAge: 12, cooldown: 8, weight: 5, text: "I got the middle seat on a six-hour flight, between a man eating a tuna sandwich and a woman narrating her own dreams. I know everything about both of them now.", effects: [hap(-3), stress(3)], tone: "bad" },
  { id: "mo-travel-upgrade", tag: "Travel", minAge: 18, once: true, weight: 4, when: hasCash(500), text: "The hotel upgraded me to a suite because the receptionist misread my name as someone important. I didn't correct them. I ordered a fruit plate like a diplomat.", effects: [hap(6), lks(1)], tone: "good" },
  { id: "mo-travel-souvenir-magnet", tag: "Travel", minAge: 30, once: true, weight: 5, text: "My fridge now has more souvenir magnets than visible fridge. Each one has a story. Most of the stories are 'the airport sold magnets.'", effects: [hap(2)] },
  {
    id: "mo-travel-wrong-train",
    tag: "Travel",
    title: "WRONG TRAIN",
    emoji: "🚆",
    minAge: 16,
    cooldown: 12,
    weight: 6,
    text: "I fell asleep on the train and woke up three stops past the end of the line, in a town I've never heard of, with 8% battery.",
    choices: [
      { label: "Explore the town", emoji: "🗺️", outcomes: [
        { weight: 2, text: "Best accidental day ever. Tiny bakery, a castle ruin, a dog who walked me around for an hour. I go back every year now.", effects: [hap(8), smt(1), cash(-40)], tone: "good" },
        { weight: 1, text: "The town had one café. It was closed. I sat on a bench for four hours. A goose kept me company. It was not friendly.", effects: [hap(-3), will(2)] },
      ]},
      { label: "Panic and grab a taxi home", emoji: "🚕", outcomes: [{ text: "The taxi cost more than my last vacation. The driver told me about his divorce in great detail. I'm home now. Different, somehow.", effects: [cash([-180, -90]), stress(4)], tone: "bad" }] },
    ],
  },

  // ═══════════════════════════ TECH & PHONES ═══════════════════════════
  { id: "mo-tech-smart-fridge", tag: "Tech", minAge: 30, once: true, weight: 5, when: hasCash(2000), text: "My smart fridge installed an update overnight and now displays 'Are you sure?' every time I open it after 10 p.m. I am being bullied by an appliance.", effects: [hap(-1), hp(1)] },
  { id: "mo-tech-password", tag: "Tech", minAge: 14, cooldown: 10, weight: 6, text: "I reset my password. The new one couldn't be any of my last ten. I made a new one. I've already forgotten it. I'm locked out of my own life.", effects: [stress(4), hap(-2)], tone: "bad" },
  { id: "mo-tech-voice-assistant", tag: "Tech", minAge: 20, once: true, weight: 5, text: "My voice assistant misheard 'play some jazz' and ordered 40 pounds of rice. I've decided to keep the rice. I respect its confidence.", effects: [cash(-45), hap(1), crazy(1)] },
  { id: "mo-tech-screen-time", tag: "Tech", minAge: 13, once: true, weight: 6, text: "My phone's weekly report says I averaged 9 hours of screen time a day. It said it 'with concern.' I read it on my phone.", effects: [hap(-2), smt(-1), hp(-1)] },
  {
    id: "mo-tech-toilet-phone",
    tag: "Tech",
    title: "SPLASHDOWN",
    emoji: "🚽",
    minAge: 13,
    cooldown: 15,
    weight: 6,
    text: "My phone slipped out of my back pocket and made a perfect dive into the toilet. Clean water. Ten out of ten form. Zero out of ten outcome.",
    choices: [
      { label: "Bury it in rice", emoji: "🍚", outcomes: [
        { weight: 1, text: "Two days in rice and it turned back on. Every photo was saved. The phone now smells faintly of risotto.", effects: [hap(5)], tone: "good" },
        { weight: 1, text: "Two days in rice. The phone is dead. The rice is now ruined too. Two casualties.", effects: [hap(-4), cash([-400, -200])], tone: "bad" },
      ]},
      { label: "Buy a new one immediately", emoji: "📱", outcomes: [{ text: "I bought the newest one. It's exactly like the old one, but $900 and with a better camera for photographing my bad decisions.", effects: [cash([-900, -500]), hap(2)] }] },
      { label: "Live phone-free for a while", emoji: "🌳", outcomes: [{ text: "I went without a phone for a month. I read two books, called people by landline and learned birds exist. Then I bought a phone.", effects: [smt(3), hap(4), stress(-6)], tone: "good" }] },
    ],
  },

  // ═══════════════════════════ WEIRD LUCK ═══════════════════════════
  { id: "mo-luck-bird", tag: "Luck", minAge: 8, once: true, weight: 6, when: luckRoll(0.5, [20, 80]), text: (c) => (lucky(c) ? "A bird hit me square on the head. Three strangers told me it's lucky. That night I found {luckCash} in an old wallet. The bird was right." : "A bird hit me square on the head. Three strangers told me it's lucky. All day I waited for the luck. Nothing. Just the bird thing."), effects: [hap(-2), payLuck] },
  { id: "mo-luck-wrong-party", tag: "Luck", minAge: 18, once: true, weight: 5, text: "I walked into the wrong birthday party at a restaurant and stayed for cake before anyone noticed. They sang to me twice. I don't know these people. I love these people.", effects: [hap(6), charm(1)], tone: "good" },
  { id: "mo-luck-umbrella", tag: "Luck", minAge: 16, once: true, weight: 5, text: "I grabbed the wrong umbrella from a café stand. Mine was a broken $3 one. This one is wood-handled, silk and probably owned by a duke. I'm keeping it.", effects: [hap(3), karma(-1)] },
  { id: "mo-luck-green-lights", tag: "Luck", minAge: 18, once: true, weight: 5, when: (c) => c.p.driversLicense, text: "I hit every single green light on the way across {city}. Eleven in a row. I felt chosen. I've been trying to recreate it ever since.", effects: [hap(5), crazy(1)], tone: "good" },
  { id: "mo-luck-double-yolk", tag: "Luck", minAge: 10, cooldown: 15, weight: 5, when: luckRoll(0.25, [50, 300]), text: (c) => (lucky(c) ? "Every egg in the carton had a double yolk. Twelve out of twelve. The next day I won {luckCash} on a raffle ticket I forgot I bought." : "Every egg in the carton had a double yolk. Twelve out of twelve. I've told everyone I know. None of them care like I care."), effects: [hap(3), payLuck] },
  {
    id: "mo-luck-clover",
    tag: "Luck",
    title: "FOUR LEAVES",
    emoji: "🍀",
    minAge: 10,
    once: true,
    weight: 6,
    text: CLOVER.t("I found a real four-leaf clover in the park. Right then, a stranger named {who} sat down on the next bench and started crying into a sandwich."),
    choices: [
      { label: "Give {who} the clover", emoji: "🎁", outcomes: [{ text: CLOVER.t("I handed {who} the clover and said 'I think this is yours.' {Who_he} laughed through the tears. We talked for an hour. I never got {who_his} last name."), effects: [karma(5), hap(5), CLOVER.echo("mo-echo-clover", [5, 15])], tone: "good" }] },
      { label: "Keep it and make a wish", emoji: "✨", outcomes: [
        { weight: 1, text: "I pressed it in a book and made a wish. A week later a forgotten tax refund showed up. Thank you, clover.", effects: [hap(4), cash([100, 900])], tone: "good" },
        { weight: 1, text: "I pressed it in a book and made a wish. Nothing happened. I'm still waiting. It's a slow clover.", effects: [hap(1)] },
      ]},
    ],
  },

  // ═══════════════════════════ PETS ═══════════════════════════
  { id: "mo-pet-zoomies", tag: "Pets", minAge: 4, cooldown: 6, weight: 6, npc: "pet", text: "{npc} got the zoomies at 3 a.m. and did eleven laps of the house, bouncing off two walls and my face. Then {he} slept until noon.", effects: [hap(2), hp(-1), rel(2)] },
  { id: "mo-pet-sandwich", tag: "Pets", minAge: 4, cooldown: 8, weight: 6, npc: "pet", text: "I turned around for two seconds and {npc} stole my entire sandwich. {He} didn't even run. {He} ate it while maintaining eye contact.", effects: [hap(1), rel(1)] },
  { id: "mo-pet-birthday", tag: "Pets", minAge: 10, once: true, weight: 5, npc: "pet", text: "I threw {npc} a birthday party with a tiny hat. {He} ate the hat. Best party of the year.", effects: [hap(5), rel(6), cash(-20)], tone: "good" },
  {
    id: "mo-pet-sock",
    tag: "Pets",
    title: "THE SOCK",
    emoji: "🧦",
    minAge: 12,
    cooldown: 10,
    weight: 6,
    npc: "pet",
    text: "{npc} ate a sock. A whole sock. {He} seems fine, but the vet says it 'could become a situation.'",
    choices: [
      { label: "Pay for the procedure", emoji: "🏥", when: hasCash(800), outcomes: [{ text: "$1,200 later, the vet handed me the sock in a jar. I framed it. {npc} was back to eating socks within the week.", effects: [cash(-1200), rel(10), hap(2)], tone: "good" }] },
      { label: "Wait and watch", emoji: "👀", outcomes: [
        { weight: 3, text: "Three tense days later, the sock... emerged. Naturally. I don't want to talk about it. {npc} is fine.", effects: [hap(-1), stress(4)] },
        { weight: 1, text: "{npc} got really sick and we ended up at the emergency vet anyway. It cost double. I learned my lesson about socks.", effects: [cash([-2400, -1600]), hap(-6), rel(4)], tone: "bad" },
      ]},
    ],
  },
  {
    id: "mo-pet-famous",
    tag: "Pets",
    title: "PET INFLUENCER",
    emoji: "📸",
    minAge: 13,
    once: true,
    weight: 5,
    npc: "pet",
    text: "I posted a photo of {npc} making a weird face and it got 200,000 likes overnight. Brands are already in my messages.",
    choices: [
      { label: "Make {npc} a star", emoji: "🌟", outcomes: [
        { weight: 1, text: "{npc} now has a manager, a merch line and more followers than me. {He} gets free food. I get to hold the camera.", effects: [cash([2000, 9000]), { followers: [20_000, 80_000] }, hap(6), rel(4), tally("posts")], tone: "good" },
        { weight: 1, text: "The fame lasted three weeks. A llama with sunglasses took over the internet. {npc} handled it better than I did.", effects: [{ followers: [2_000, 8_000] }, hap(-2)] },
      ]},
      { label: "Keep {npc} private", emoji: "🔐", outcomes: [{ text: "I said no to every brand. {npc} does not need the pressure of fame. {He} needs a nap. {He} took one.", effects: [hap(2), rel(6), karma(1)] }] },
    ],
  },

  // ═══════════════════════════ ELDER (65+) ═══════════════════════════
  { id: "mo-elder-recliner", tag: "Home", minAge: 65, once: true, weight: 6, text: "I bought a recliner with fourteen settings. I've used one of them. The other thirteen frighten me.", effects: [hap(4), hp(1)], tone: "good" },
  { id: "mo-elder-crossword", tag: "Life", minAge: 65, once: true, weight: 5, text: "I've been doing the newspaper crossword in pen for 40 years. Today I needed an eraser. I told no one. I bought a pencil in disguise.", effects: [smt(1), hap(-1)] },
  { id: "mo-elder-garden-club", tag: "Social", minAge: 65, once: true, weight: 5, text: "I joined the {city} garden club. It's 30 percent gardening and 70 percent a bitter rivalry over who grew the biggest zucchini. I've chosen a side.", effects: [hap(4), hp(1), charm(1)] },
  { id: "mo-elder-speed-text", tag: "Tech", minAge: 70, once: true, weight: 5, text: "I learned voice-to-text. My messages now include every cough, my opinion of the weather and, once, my entire conversation with the mailman.", effects: [hap(2), crazy(1)] },
  {
    id: "mo-elder-dance-video",
    tag: "Family",
    title: "GOING VIRAL",
    emoji: "💃",
    minAge: 65,
    once: true,
    weight: 6,
    npc: "grandson",
    when: npcAge(12, 30),
    text: "My grandson {npc} wants to film me doing a dance trend for the internet. He showed me the dance. I think he's trying to injure me.",
    choices: [
      { label: "Nail the dance", emoji: "🕺", outcomes: [
        { weight: wHid("athleticism"), text: "I nailed it. Two million views. Strangers call me 'icon.' {npc} is famous at school because of me. As it should be.", effects: [hap(10), rel(12), { followers: [10_000, 60_000] }], tone: "good" },
        { weight: 1, text: "I did one move and heard my hip say a word. The video still went viral, but under 'grandparent fails.' I'm a meme. A sore meme.", effects: [hp(-3), hap(2), rel(6)] },
      ]},
      { label: "Teach him MY dance instead", emoji: "🎶", outcomes: [{ text: "I taught {npc} a dance from my youth. He posted it. Now kids at his school are doing it and calling it 'new.' Nothing is new.", effects: [hap(8), rel(10), charm(1)], tone: "good" }] },
    ],
  },
  {
    id: "mo-elder-letter-past",
    tag: "Life",
    title: "DEAR YOUNGER ME",
    emoji: "✉️",
    minAge: 65,
    once: true,
    weight: 6,
    text: "The library is collecting letters from seniors 'to their younger selves' for a display. I've been staring at a blank page for an hour.",
    choices: [
      { label: "Write something wise", emoji: "🦉", outcomes: [{ text: "I wrote 'It will be okay, but wear sunscreen and call your mother.' A teenager read it at the display and called her mother. I saw it happen.", effects: [hap(8), karma(3), smt(1)], tone: "good" }] },
      { label: "Write something petty", emoji: "😤", outcomes: [{ text: "I wrote 'Do NOT lend Gary the lawnmower.' The librarian asked who Gary is. Gary knows who Gary is.", effects: [hap(5), crazy(2)] }] },
      { label: "Write a list of regrets", emoji: "📜", outcomes: [{ text: "I wrote a list. It was shorter than I expected. That surprised me more than anything this year.", effects: [hap(4), will(2)] }] },
    ],
  },

  // ═══════════════════════════ MORE CHOICES ═══════════════════════════
  {
    id: "mo-kid-wrong-bus",
    tag: "School",
    title: "WRONG BUS",
    emoji: "🚌",
    minAge: 6,
    maxAge: 11,
    once: true,
    weight: 6,
    text: "I got on the wrong school bus. Everyone on it is a stranger. The driver hasn't noticed. The bus is heading toward the edge of {city}.",
    choices: [
      { label: "Tell the driver", emoji: "🙋", outcomes: [{ text: "I told the driver. She radioed the school, bought me a juice box at a gas station and delivered me home personally. I've never felt so important.", effects: [hap(3), will(2)], tone: "good" }] },
      { label: "Ride it out", emoji: "🎢", outcomes: [
        { weight: 1, text: "I rode the whole route and saw parts of {city} I didn't know existed. The driver dropped me home last. My parents had called everyone. I was grounded and also a legend.", effects: [hap(2), smt(1), crazy(1)] },
        { weight: 1, text: "I ended up at the bus depot at 5 p.m., eating crackers in the office with a mechanic named Sal. Sal taught me a card game. Worth it.", effects: [hap(4), charm(1)] },
      ]},
    ],
  },
  {
    id: "mo-nbr-block-party",
    tag: "Neighbors",
    title: "BLOCK PARTY",
    emoji: "🎈",
    minAge: 25,
    maxAge: 80,
    once: true,
    weight: 6,
    text: "The neighbors want a block party and somebody has to organize it. Everyone has slowly turned to look at me.",
    choices: [
      { label: "Organize it", emoji: "📋", outcomes: [
        { weight: wHid("charisma"), text: "Bouncy castle, a grill-off and a three-legged race the grandparents won. People still call it 'the good year.' I'm a local hero.", effects: [cash(-200), hap(8), charm(2), karma(2), { addPerson: { role: "friend", relationship: 60 } }], tone: "good" },
        { weight: 1, text: "It rained, the grill caught a tablecloth and a dog ate the cake. Everyone said it was 'memorable.' It was. For the fire department.", effects: [cash(-200), hap(-4), stress(6)], tone: "bad" },
      ]},
      { label: "Volunteer someone else", emoji: "👉", outcomes: [{ text: "I said 'I think Pat would be AMAZING at this.' Pat agreed. Pat now looks at me like I put Pat in a sack.", effects: [hap(1), karma(-1)] }] },
    ],
  },
  {
    id: "mo-money-raffle-car",
    tag: "Luck",
    title: "YOU WON A CAR",
    emoji: "🚙",
    minAge: 18,
    once: true,
    weight: 4,
    text: "I bought a $5 raffle ticket at a school fundraiser and won the grand prize: a used car painted the exact green of a highlighter, with the school mascot on the hood.",
    choices: [
      { label: "Drive it proudly", emoji: "😎", outcomes: [{ text: "I drive the highlighter car everywhere. People honk. I wave. Kids from the school chant when I pass. I'm a celebrity of the parking lot.", effects: [hap(7), charm(1), cash(-300)], tone: "good" }] },
      { label: "Sell it", emoji: "💰", outcomes: [{ text: "I sold it to a man who said 'I've been looking for exactly this.' I believe him. I don't want to know why.", effects: [cash([3000, 6000]), hap(3)], tone: "good" }] },
      { label: "Donate it back to the school", emoji: "🏫", outcomes: [{ text: "I gave it back so they could raffle it again. They put my name on a tiny plaque in the gym. It's next to the fire extinguisher. I visit sometimes.", effects: [karma(5), hap(5)], tone: "good" }] },
    ],
  },
  {
    id: "mo-elder-scooter",
    tag: "Life",
    title: "NEW WHEELS",
    emoji: "🛵",
    minAge: 72,
    once: true,
    weight: 5,
    when: hasCash(1500),
    text: "I bought a mobility scooter. Top speed: 8 miles per hour. My neighbor across the street has one too. {city} has never seen what's about to happen.",
    choices: [
      { label: "Challenge the neighbor to a race", emoji: "🏁", outcomes: [
        { weight: wHid("craziness"), text: "We raced to the post office at full throttle. I won by a basket length. The mail carrier was the referee. A rematch is scheduled.", effects: [cash(-1500), hap(10), crazy(2)], tone: "good" },
        { weight: 1, text: "I took the corner too fast and gently tipped into a hedge. I lost the race but won the crowd. My dignity is in that hedge somewhere.", effects: [cash(-1500), hp(-2), hap(3)], tone: "bad" },
      ]},
      { label: "Drive it responsibly", emoji: "🦺", outcomes: [{ text: "I signal at every turn and wave at every dog. My grandkids call it 'the slow-mobile.' I get my groceries myself again. That's everything.", effects: [cash(-1500), hap(6), hp(1)], tone: "good" }] },
    ],
  },

  // ═══════════════════════════ ECHOES (manual) ═══════════════════════════
  {
    id: "mo-echo-tomato-neighbor",
    manual: true,
    tag: "Echo",
    title: "SEEDS",
    emoji: "🌱",
    text: E("A small package arrived from a lawyer. Inside: a jar of tomato seeds and a note from {who}, my old neighbor. 'For the only kid who listened to my tomatoes. They're yours now.' I sat on my steps for a long time."),
    choices: [
      { label: "Plant them", emoji: "🪴", outcomes: [{ text: E("I planted them. They grew huge and ridiculous. I talk to them about my problems, just like {thenAge}-year-old me did."), effects: [hap(8), hp(2), karma(2)], tone: "good" }] },
      { label: "Keep the jar as is", emoji: "🫙", outcomes: [{ text: "I put the jar on my kitchen shelf. Some things you don't plant. You just keep.", effects: [hap(5)] }] },
    ],
  },
  {
    id: "mo-echo-expense-audit",
    manual: true,
    tag: "Echo",
    title: "THE AUDIT",
    emoji: "🕵️",
    text: (c) =>
      c.vars.path === "signed"
        ? fillEcho("The company audit found the jet ski. My signature is on the report right next to {who}'s. HR has asked to 'have a quick chat,' which is never quick and never a chat.", c)
        : fillEcho("The company audit found the jet ski. The report I filed against {who} {ago} years ago was the first page of the file. HR wants to talk to me about 'integrity in leadership.'", c),
    choices: [
      { label: "Face the music", emoji: "🎻", outcomes: [
        { weight: (c) => (c.vars.path === "signed" ? 0 : 1), text: "They promoted me to oversee expense reports. I now see everyone's lunch receipts. It's a dark power and I use it gently.", effects: [hap(8), karma(2), { fn: ({ p }) => { if (p.career) p.career.performance = Math.min(100, p.career.performance + 15); } }], tone: "good" },
        { weight: (c) => (c.vars.path === "signed" ? 1 : 0), text: "I got a formal warning and a mandatory ethics seminar. The seminar had a quiz. I failed the quiz. Ethically.", effects: [hap(-6), stress(8), { fn: ({ p }) => { if (p.career) p.career.performance = Math.max(0, p.career.performance - 20); } }], tone: "bad" },
      ]},
      { label: "Blame the jet ski", emoji: "🚤", outcomes: [{ text: "I said 'the jet ski was a team decision.' Nobody laughed. Somehow it still mostly worked out. Mostly.", effects: [hap(-2), stress(4), charm(1)] }] },
    ],
  },
  {
    id: "mo-echo-garage-painting",
    manual: true,
    tag: "Echo",
    title: "THE COW",
    emoji: "🐄",
    text: E("I was watching an antiques show on TV and there it was: my cow painting. {who_full} was holding it. The appraiser said it's a lost work by a famous landscape painter. It's worth a fortune. {Who_he} looked straight into the camera, like {who_he} knew I was watching."),
    effects: [hap(-6), crazy(2), smt(1)],
    tone: "bad",
  },
  {
    id: "mo-echo-clover",
    manual: true,
    tag: "Echo",
    title: "THE CLOVER",
    emoji: "🍀",
    text: E("A letter came from {who}, the crying stranger from the park bench {ago} years ago. Inside: the four-leaf clover, laminated, and a check. 'That was the worst day of my life. You made it the turning point. Now it's your turn for some luck.'"),
    effects: [hap(10), karma(2), cash([1000, 5000])],
    tone: "good",
  },
  {
    id: "mo-echo-recess-promise",
    manual: true,
    tag: "Echo",
    title: "CAMPAIGN PROMISE",
    emoji: "⏰",
    text: "An old classmate spotted me at the grocery store and shouted across three aisles: 'WHERE'S OUR EXTRA RECESS?' Decades later, I'm still being held accountable for my one campaign promise.",
    effects: [hap(3), charm(1)],
  },
];

registerEvents(MOMENT_EVENTS);
