// Event pack: adult (ages 18-64). Roommates, landlords, scams, jury duty, road rage, midlife crises.
// All text is original writing for Lifespan. Celebrities here are fictional.
import { registerEvents } from "@/engine/registry";
import type { Ctx, EventDef } from "@/engine/types";
import {
  ath, cash, charm, crazy, disc, echoFx, flag, hap, hasAny, hasCash, hp, karma, lks, persona, smt, stress, tally, wBroke, wCash, wHid, wStat, will,
} from "./echoes";

const working = (c: Ctx) => !!c.p.career && !c.p.retired;
const single = (c: Ctx) => !hasAny(c, ["partner", "fiance", "spouse"]);

const JUROR = persona("adult-jury-duty");
const RAGER = persona("adult-road-rage");
const GURU = persona("adult-sketchy-investment");
const OWNER = persona("adult-found-wallet");
const THIEF = persona("adult-credit-thief");
const LOUD = persona("adult-neighbor-feud", { ageOffset: [-5, 15] });
const TROLL = persona("adult-online-argument");
const STRANDED = persona("adult-flat-tire");
const HUN = persona("adult-mlm", { ageOffset: [0, 0] });
const COUCH = persona("adult-couch-guest", { ageOffset: [-2, 2] });

export const ADULT_EVENTS: EventDef[] = [
  // ---------------- passive ----------------
  { id: "adult-first-gray", tag: "Looks", minAge: 28, maxAge: 40, once: true, weight: 8, text: "I found my first gray hair. I named it Gary and plucked it. Gary came back with friends.", effects: [hap(-2), lks(-1)] },
  { id: "adult-back-sneeze", tag: "Health", minAge: 30, maxAge: 60, once: true, weight: 8, text: "I threw out my back. Not lifting anything heavy. Sneezing. This is what aging is.", effects: [hp(-3), hap(-2)], tone: "bad" },
  { id: "adult-hangover", tag: "Health", minAge: 21, maxAge: 45, cooldown: 5, mature: true, weight: 6, text: "I woke up with a hangover so bad my eyelashes hurt. I swore off drinking forever. Forever lasted until Thursday.", effects: [hp(-2), hap(-2), tally("nightsOut")] },
  { id: "adult-gym-membership", tag: "Health", minAge: 20, maxAge: 60, once: true, weight: 7, when: hasCash(400), text: "I bought a yearly gym membership. I went twice. Once was to cancel it.", effects: [cash([-400, -200]), hap(-1)] },
  { id: "adult-taxes", tag: "Money", minAge: 22, maxAge: 64, cooldown: 5, weight: 6, text: "I did my taxes myself. I either owe nothing or I'm going to prison. The software won't tell me which.", effects: [hap(-2), smt(1), stress(3)] },
  { id: "adult-cactus", tag: "Home", minAge: 20, maxAge: 50, once: true, weight: 6, text: "I killed a cactus. A CACTUS. The plant that survives deserts could not survive my apartment.", effects: [hap(-1)] },
  { id: "adult-delivery", tag: "Money", minAge: 20, maxAge: 45, cooldown: 3, weight: 6, when: hasCash(600), text: "I spent more on food delivery this year than on my car. The delivery guy knows my middle name and asked about my mother.", effects: [cash([-600, -200]), hap(1)] },
  { id: "adult-wrong-name", tag: "Work", minAge: 22, maxAge: 60, once: true, weight: 6, when: working, text: "I've called a coworker by the wrong name for three years. It's too late now. His name is Kevin, whether he likes it or not.", effects: [hap(1), crazy(1)] },
  { id: "adult-reply-all", tag: "Work", minAge: 22, maxAge: 60, once: true, weight: 6, when: working, text: "I hit reply-all on a message meant for one person. Four thousand employees now know my honest opinion of the office potluck.", effects: [hap(-5), stress(6)], tone: "bad" },
  { id: "adult-sourdough", tag: "Home", minAge: 22, maxAge: 55, once: true, weight: 6, text: "I started a sourdough starter. Named it. Fed it daily. It's the most stable relationship I've ever had.", effects: [hap(4), disc(2)], tone: "good" },
  { id: "adult-fraud-alert", tag: "Money", minAge: 20, maxAge: 60, once: true, weight: 5, text: "My bank froze my card for suspicious activity. The activity was me buying forty rolls of toilet paper at 3 a.m. Fair.", effects: [hap(-1), crazy(1)] },
  { id: "adult-pothole", tag: "Money", minAge: 18, maxAge: 64, cooldown: 6, weight: 6, when: hasCash(300), text: "I hit a pothole so deep it had its own ecosystem. The new tire cost more than my dignity.", effects: [cash([-300, -120]), hap(-2)], tone: "bad" },
  { id: "adult-allergy", tag: "Health", minAge: 25, maxAge: 50, once: true, weight: 4, text: "Surprise: my body decided to become allergic to pollen in my thirties. I sneeze at trees now. Trees I trusted. Antihistamines are my personality now.", effects: [hp(-1), hap(-2)] },
  { id: "adult-luggage", tag: "Travel", minAge: 25, maxAge: 64, once: true, weight: 5, text: "The airline lost my luggage. It went to a different continent without me. I hope it's living its best life.", effects: [hap(-3)] },
  { id: "adult-power-outage", tag: "Home", minAge: 18, maxAge: 64, cooldown: 6, weight: 5, text: "A three-day power outage taught me to play cards by candlelight and that my entire personality lives in my freezer.", effects: [hap(-2), smt(1)] },
  { id: "adult-dentist", tag: "Health", minAge: 20, maxAge: 64, cooldown: 5, weight: 5, text: "My dentist said I have 'the gums of a much older person.' I said thank you. I don't know why.", effects: [hap(-1), crazy(1)] },
  { id: "adult-warranty-calls", tag: "Tech", minAge: 20, maxAge: 64, cooldown: 4, weight: 5, text: "I got four hundred calls this year about my car's extended warranty. I don't have a car. I'm starting to think I should get one, just to make it stop.", effects: [hap(-1), stress(2)] },
  { id: "adult-insomnia", tag: "Health", minAge: 25, maxAge: 64, once: true, weight: 4, text: "Three a.m. is now my most productive hour for staring at the ceiling and remembering something embarrassing from middle school.", effects: [hp(-1), stress(4)] },
  { id: "adult-nostalgia", tag: "Life", minAge: 30, maxAge: 50, once: true, weight: 6, text: "A song from high school came on in the grocery store and I had to sit down on the floor of the cereal aisle for a minute.", effects: [hap(2), crazy(1)] },
  { id: "adult-mystery-charge", tag: "Money", minAge: 20, maxAge: 64, once: true, weight: 5, when: hasCash(400), text: "I found a mystery monthly charge on my card: a meditation app I signed up for in a panic four years ago. Inner peace cost me a few hundred bucks.", effects: [cash([-400, -150]), smt(1)] },
  { id: "adult-video-call", tag: "Work", minAge: 22, maxAge: 64, once: true, weight: 5, when: working, text: "My camera turned on during a video meeting while I was in a bathrobe holding an entire rotisserie chicken. My boss said 'Morning.' I said 'Morning.' We never spoke of it again.", effects: [hap(-3), crazy(2)] },
  { id: "adult-bird", tag: "Weird", minAge: 18, maxAge: 64, once: true, mature: true, weight: 4, text: "A pigeon scored a direct hit on my shoulder right before a job interview. People say that's good luck. I didn't get the job.", effects: [hap(-3), lks(-1)] },
  { id: "adult-parking-ticket", tag: "Money", minAge: 18, maxAge: 64, cooldown: 4, weight: 6, when: hasCash(100), text: "I got a parking ticket while I was standing right next to the car, feeding the meter. The officer said 'too late' like a movie villain.", effects: [cash([-90, -30]), hap(-2)] },
  { id: "adult-cholesterol", tag: "Health", minAge: 40, maxAge: 64, once: true, weight: 6, text: "My doctor said my cholesterol 'has ambitions.' She recommended salad. I recommended a second opinion.", effects: [hp(-2), hap(-1)] },
  { id: "adult-reading-glasses", tag: "Health", minAge: 40, maxAge: 55, once: true, weight: 7, text: "I now hold restaurant menus at arm's length and squint like I'm judging a wine. Reading glasses are next. I can feel them coming.", effects: [lks(-1), smt(1)] },
  { id: "adult-walking-habit", tag: "Health", minAge: 20, maxAge: 64, cooldown: 5, weight: 8, text: "I started taking the long way everywhere on foot. Ten thousand steps a day. My podcast queue is empty and my calves are threatening people.", effects: [hp([2, 4]), hap(2), disc(1)], tone: "good" },
  { id: "adult-good-sleep", tag: "Health", minAge: 20, maxAge: 64, cooldown: 4, weight: 7, text: "I went to bed at a reasonable hour for an entire month. I feel like a new person. The old person was very tired.", effects: [hp([2, 3]), hap(3), stress(-4)], tone: "good" },
  { id: "adult-big-three-oh", tag: "Milestone", minAge: 30, maxAge: 30, once: true, weight: 20, text: "I turned thirty. My back now makes a sound when I stand up, and I've started saying 'oof' when I sit down. I'm whole.", effects: [hap(-1), smt(1)] },

  // ---------------- choices ----------------
  {
    id: "adult-roommate",
    tag: "Home",
    title: "THE YOGURT INCIDENT",
    emoji: "🥛",
    minAge: 18,
    maxAge: 30,
    once: true,
    text: "My roommate keeps eating my labeled food. Yesterday I found my yogurt with a sticky note on it that said 'sorry :)'. It was empty.",
    choices: [
      {
        label: "Confront them",
        emoji: "🗣️",
        outcomes: [
          { weight: wHid("charisma"), text: "We had a real talk. They cried, I cried, they bought groceries. We're a functional household now.", effects: [hap(5), charm(2)], tone: "good" },
          { weight: 1, text: "They said 'food is communal energy.' I'm living with a philosopher who steals yogurt.", effects: [hap(-4), stress(3)], tone: "bad" },
        ],
      },
      { label: "Passive-aggressive notes", emoji: "📝", outcomes: [{ text: "I escalated to laminated signs. They responded with a whiteboard. Our fridge is now a debate stage.", effects: [hap(-2), crazy(3)] }] },
      { label: "Eat their food", emoji: "🧀", outcomes: [{ text: "I ate their fancy cheese. They ate my leftovers. Mutually assured destruction. Peace through fear.", effects: [hap(3), karma(-2)] }] },
    ],
  },
  {
    id: "adult-landlord",
    tag: "Home",
    title: "NO HEAT",
    emoji: "🥶",
    minAge: 18,
    maxAge: 45,
    cooldown: 6,
    text: "My landlord won't fix the heater. Four weeks now. I'm sleeping in a ski jacket and having conversations with my own breath clouds.",
    choices: [
      {
        label: "Send a legal letter",
        emoji: "⚖️",
        outcomes: [
          { weight: wStat("smarts"), text: "I looked up tenant law and sent a very firm letter. Fixed in two days. Knowledge is power. Heat is also power.", effects: [hap(6), smt(2)], tone: "good" },
          { weight: 1, text: "He fixed the heater and then 'reviewed my lease.' Our relationship has a chill the heater can't touch.", effects: [hap(-3), stress(6)] },
        ],
      },
      {
        label: "Fix it myself",
        emoji: "🔧",
        outcomes: [
          { weight: wStat("smarts"), text: "Three videos, one screwdriver and a prayer later, I fixed it. I am a god of warm air.", effects: [hap(6), smt(2)], tone: "good" },
          { weight: 1, text: "I 'fixed' it. It only blows hot air in July now.", effects: [hap(-3)], tone: "bad" },
        ],
      },
      { label: "Buy a space heater", emoji: "🔥", when: hasCash(60), outcomes: [{ text: "I bought a space heater and sat in front of it like a lizard on a rock. Problem solved. Landlord unbothered.", effects: [cash(-60), hap(2)] }] },
      { label: "Just suffer", emoji: "🧣", outcomes: [{ text: "I wore three hats indoors until spring. I have become extremely tough and slightly feral.", effects: [hp(-2), will(3)] }] },
    ],
  },
  {
    id: "adult-phone-scam",
    tag: "Money",
    title: "OFFICIAL CALL",
    emoji: "☎️",
    minAge: 25,
    maxAge: 64,
    once: true,
    when: hasCash(300),
    text: "A man from the 'National Tax Bureau' says I'll be arrested in one hour unless I pay my back taxes in gift cards. He sounds very official. There's a rooster in the background.",
    choices: [
      {
        label: "Pay him",
        emoji: "🎁",
        outcomes: [
          { weight: wCash(1500, 2), text: "I read him the gift card numbers. The rooster crowed. The line went dead. I understood what I'd done while standing in the gift card aisle.", effects: [cash([-1500, -600]), hap(-8), smt(1), flag("scammed"), echoFx("echo-scammer-caught", [3, 10])], tone: "bad" },
          { weight: wBroke(1500, 2), text: "I sent him most of my savings in gift cards. The rooster crowed. The line went dead. I sat in my car for an hour.", effects: [cash([-300, -100]), hap(-8), smt(1), flag("scammed"), echoFx("echo-scammer-caught", [3, 10])], tone: "bad" },
        ],
      },
      { label: "Hang up", emoji: "📵", outcomes: [{ text: "I hung up. He called back four times. On the fifth call I answered as the rooster.", effects: [hap(3), smt(2)], tone: "good" }] },
      {
        label: "Waste his time",
        emoji: "🐓",
        outcomes: [
          { weight: wHid("charisma"), text: "I kept him on for forty-five minutes, insisting my gift cards were in a safe in Belgium. He gave up. He actually quit.", effects: [hap(8), charm(2), karma(2)], tone: "good" },
          { weight: 1, text: "I tried to troll him and accidentally confirmed my birthday. I changed every password I own before dinner.", effects: [hap(-3), stress(5)] },
        ],
      },
    ],
  },
  {
    id: "adult-jury-duty",
    tag: "Civic",
    title: "JURY DUTY",
    emoji: "⚖️",
    minAge: 21,
    maxAge: 64,
    once: true,
    weight: 7,
    text: JUROR.t("I got jury duty. The defendant, {who_full}, is accused of stealing a vending machine. The whole machine. The other jurors are already arguing about lunch."),
    choices: [
      { label: "Vote not guilty", emoji: "🕊️", outcomes: [{ text: JUROR.t("The security footage was mostly a pigeon. Reasonable doubt. We acquitted, and {who} mouthed 'thank you' at me on the way out."), effects: [karma(2), smt(2), JUROR.echo("echo-jury-letter", [4, 12], { vote: "innocent" })] }] },
      { label: "Vote guilty", emoji: "🔨", outcomes: [{ text: JUROR.t("The evidence included a receipt for a dolly and a photo of {who} hugging the vending machine. Guilty. I felt powerful and slightly ill."), effects: [smt(2), JUROR.echo("echo-jury-letter", [4, 12], { vote: "guilty" })] }] },
      {
        label: "Try to get dismissed",
        emoji: "🔮",
        outcomes: [
          { weight: wHid("charisma"), text: "I told the judge I can 'see guilt in people's auras.' I was excused immediately.", effects: [hap(4), crazy(3)] },
          { weight: 1, text: JUROR.t("I said I was biased against vending machines. The judge said 'noted' and seated me anyway. Then I got made foreperson. We convicted {who}."), effects: [hap(-3), smt(2), JUROR.echo("echo-jury-letter", [4, 12], { vote: "guilty" })] },
        ],
      },
    ],
  },
  {
    id: "adult-road-rage",
    tag: "Driving",
    title: "ROAD RAGE",
    emoji: "🚗",
    minAge: 18,
    maxAge: 64,
    once: true,
    text: "Somebody cut me off on the highway, braked hard, then gave me a very specific hand gesture. My blood is carbonated.",
    choices: [
      { label: "Scream at them", emoji: "🤬", outcomes: [{ text: "At the next light I rolled down my window and screamed things I'd never say in front of my mother. The driver looked right at me, memorizing my face. I felt amazing for six minutes.", effects: [hap(2), crazy(3), karma(-2), RAGER.echo("echo-road-rage", [2, 8])] }] },
      {
        label: "Tailgate them",
        emoji: "😤",
        outcomes: [
          { weight: 2, text: "I rode their bumper for three exits. We both missed our turns. Nobody won.", effects: [hap(-3), crazy(3), RAGER.echo("echo-road-rage", [2, 8])] },
          { weight: 0.6, text: "They brake-checked me. Now we both have dented cars and a phone call with insurance in our future.", effects: [hp(-3), hap(-6), stress(8), RAGER.echo("echo-road-rage", [2, 8])], tone: "bad" },
        ],
      },
      { label: "Breathe and let it go", emoji: "🐋", outcomes: [{ text: "I took a deep breath and turned up a podcast about whales. The whales understood.", effects: [will(4), hap(1)], tone: "good" }] },
    ],
  },
  {
    id: "adult-sketchy-investment",
    tag: "Money",
    title: "THE OPPORTUNITY",
    emoji: "📈",
    minAge: 22,
    maxAge: 60,
    once: true,
    when: hasCash(1000),
    text: GURU.t("At a barbecue, {who_full} pulled me aside with a burger in one hand and a laminated chart in the other. It's an 'opportunity.' The chart only goes up."),
    choices: [
      {
        label: "Invest",
        emoji: "💸",
        outcomes: [
          { weight: wCash(3000, 2), text: GURU.t("I handed over a chunk of my savings. {who} winked at me. I've never been winked at so expensively."), effects: [cash([-3000, -1000]), hap(-1), GURU.echo("echo-pyramid-fallout", [2, 6])] },
          { weight: wBroke(3000, 2), text: GURU.t("I put in everything I could spare. {who} said 'you're going to thank me.' {Who_he} said it with a lot of teeth."), effects: [cash([-900, -400]), hap(-1), GURU.echo("echo-pyramid-fallout", [2, 6])] },
        ],
      },
      {
        label: "Ask hard questions",
        emoji: "🧐",
        outcomes: [
          { weight: wStat("smarts"), text: GURU.t("I asked where the money actually goes. {who} said 'the blockchain of trust.' I took a second burger and left."), effects: [smt(3), hap(2)], tone: "good" },
          { weight: 1, text: GURU.t("{who} answered every question with another question. I somehow agreed to attend a 'seminar.' I did not attend. I may need to move."), effects: [hap(-1), crazy(2)] },
        ],
      },
      { label: "Walk away", emoji: "🍔", outcomes: [{ text: "I walked away and ate my burger in peace. My wallet sighed with relief.", effects: [will(2), hap(1)] }] },
    ],
  },
  {
    id: "adult-found-wallet",
    tag: "Money",
    title: "FINDERS KEEPERS?",
    emoji: "👛",
    minAge: 18,
    maxAge: 64,
    once: true,
    text: OWNER.t("I found a wallet on a park bench: a driver's license for {who_full}, three credit cards and an alarming amount of cash."),
    choices: [
      { label: "Return it untouched", emoji: "📮", outcomes: [{ text: "I mailed it back with everything inside and a note: 'Nice photo.' I felt like a superhero with a stamp.", effects: [karma(8), hap(4), flag("honest"), OWNER.echo("echo-wallet-reward", [2, 8])], tone: "good" }] },
      { label: "Keep the cash, mail the rest", emoji: "🫣", outcomes: [{ text: "I kept the cash and dropped the rest in a mailbox. My brain keeps reminding me this is still stealing. My brain is annoying.", effects: [cash([100, 600]), karma(-6), OWNER.echo("echo-wallet-karma", [2, 8])] }] },
      { label: "Keep everything", emoji: "🤑", outcomes: [{ text: "I kept it all. I couldn't look myself in the eye for a week, so I mostly avoided mirrors.", effects: [cash([200, 900]), karma(-10), hap(-2), OWNER.echo("echo-wallet-karma", [2, 8])], tone: "bad" }] },
    ],
  },
  {
    id: "adult-mugged",
    tag: "Danger",
    title: "WALLET, NOW",
    emoji: "🌚",
    minAge: 18,
    maxAge: 64,
    once: true,
    weight: 4,
    text: "A guy in a hoodie stepped out of an alley and said 'wallet, now.' His hand is in his pocket. It might be a knife. It might be a banana.",
    choices: [
      {
        label: "Hand it over",
        emoji: "🫴",
        outcomes: [
          { weight: wCash(300, 3), text: "I handed it over. He took the cash, then gave back my library card and said 'you need this more.' I hate that he's right.", effects: [cash([-300, -60]), hap(-6), stress(6)], tone: "bad" },
          { weight: wBroke(300, 3), text: "My wallet held three dollars and a coupon. He gave me the three dollars back. Out of pity.", effects: [hap(-4), stress(4)], tone: "bad" },
        ],
      },
      {
        label: "Fight back",
        emoji: "🥒",
        outcomes: [
          { weight: (c) => 0.3 + c.p.hidden.athleticism / 25 + (c.p.flags.stoodUpToBully ? 2 : 0), text: "I hit him with my grocery bag. It had a full jar of pickles inside. He ran. I'm a legend now, and one jar of pickles short.", effects: [hap(8), ath(2), will(3)], tone: "good" },
          { weight: 1.5, text: "I swung. He swung better. He left with my wallet and my dignity, and I left in an ambulance.", effects: [hp(-12), hap(-6), stress(8)], tone: "bad" },
        ],
      },
      {
        label: "Run",
        emoji: "🏃",
        outcomes: [
          { weight: wHid("athleticism"), text: "I ran so fast I lost a shoe. He didn't follow. I glanced back: it really was a banana.", effects: [hap(2), ath(2)] },
          { weight: 1, text: "I tripped over a fire hydrant. He took my wallet while I lay on the sidewalk reconsidering my life.", effects: [hp(-4), hap(-5)], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "adult-credit-thief",
    tag: "Work",
    title: "STOLEN SLIDES",
    emoji: "📽️",
    minAge: 22,
    maxAge: 60,
    once: true,
    when: working,
    text: THIEF.t("In the big meeting, {who_full} presented MY project to the boss as {who_his} own. My slides. My jokes. My typo on slide 7."),
    choices: [
      {
        label: "Call it out on the spot",
        emoji: "☝️",
        outcomes: [
          { weight: wHid("charisma"), text: THIEF.t("I said 'Funny, slide 7 has my typo.' Silence. The boss looked at {who}. {who} looked at the floor. Credit restored."), effects: [hap(8), charm(3), THIEF.echo("echo-credit-thief", [4, 12])], tone: "good" },
          { weight: 1, text: "I called it out. The boss said 'let's not make this personal.' It was extremely personal.", effects: [hap(-5), stress(6), THIEF.echo("echo-credit-thief", [4, 12])], tone: "bad" },
        ],
      },
      { label: "Show the boss my drafts", emoji: "🗂️", outcomes: [{ text: "I quietly showed the boss my drafts, with timestamps. Nothing official happened, but the next big project went straight to me.", effects: [smt(2), hap(3), THIEF.echo("echo-credit-thief", [4, 12])] }] },
      { label: "Let it slide", emoji: "🫗", outcomes: [{ text: THIEF.t("I let it slide. {who} got a bonus. I got a lesson and a grudge, which I'm keeping warm."), effects: [hap(-4), will(2), THIEF.echo("echo-credit-thief", [4, 12])] }] },
    ],
  },
  {
    id: "adult-wedding-invite",
    tag: "Social",
    title: "SAVE THE DATE",
    emoji: "💒",
    minAge: 22,
    maxAge: 50,
    cooldown: 5,
    text: "An old friend invited me to their destination wedding on an island. The flights cost a kidney. The RSVP card has a little box marked 'regretfully decline.'",
    choices: [
      { label: "Go", emoji: "🏝️", when: hasCash(1500), outcomes: [{ text: "I cried at the vows, danced barefoot and got a sunburn shaped like the seating chart. Worth every penny.", effects: [cash([-2000, -1000]), hap(10), charm(2), tally("vacations")], tone: "good" }] },
      { label: "Decline, send a gift", emoji: "🎁", when: hasCash(80), outcomes: [{ text: "I sent a toaster and a heartfelt card. They sent back a photo of the toaster at the reception, on its own chair.", effects: [cash(-60), hap(2), karma(1)] }] },
      { label: "Decline, send nothing", emoji: "📭", outcomes: [{ text: "I declined and sent nothing. I'm no longer in the group chat. I've made peace with this.", effects: [hap(-2), karma(-2)] }] },
    ],
  },
  {
    id: "adult-midlife-crisis",
    tag: "Life",
    title: "IS THIS IT?",
    emoji: "🏍️",
    minAge: 40,
    maxAge: 55,
    once: true,
    weight: 12,
    text: "I woke up on my birthday, looked in the mirror and thought: is this it? My heart wants a convertible. My knees want a nap.",
    choices: [
      { label: "Rent a sports car for a week", emoji: "🏎️", when: hasCash(1500), outcomes: [{ text: "I rented a cherry-red sports car and drove it nowhere in particular with the top down. My hair was destroyed. My soul was restored.", effects: [cash([-1500, -800]), hap(10), crazy(3)], tone: "good" }] },
      { label: "Get a tattoo", emoji: "🐺", when: hasCash(300), outcomes: [{ text: "I got a tattoo of a wolf howling at a smaller wolf. When people ask what it means I just say 'freedom.'", effects: [cash([-400, -150]), lks(1), crazy(4), hap(6)] }] },
      {
        label: "Learn electric guitar",
        emoji: "🎸",
        outcomes: [
          { weight: (c) => 0.3 + c.p.hidden.discipline / 25 + (c.p.talent === "Musical" ? 3 : 0), text: "Six months later I can play one song all the way through. Loudly. The neighbors have learned it too.", effects: [hap(8), smt(2), disc(2)], tone: "good" },
          { weight: 1, text: "I bought a guitar. It's a very expensive coat rack now.", effects: [hap(-2)] },
        ],
      },
      {
        label: "Run a half-marathon",
        emoji: "🏃",
        outcomes: [
          { weight: wHid("athleticism"), text: "I trained, I ran, I finished, ahead of a guy dressed as a hot dog. That's all I needed.", effects: [hp(6), hap(8), ath(4)], tone: "good" },
          { weight: 1, text: "I made it to mile four, sat on a curb and ate a stranger's orange slices. Still counts.", effects: [hp(2), hap(2)] },
        ],
      },
    ],
  },
  {
    id: "adult-neighbor-feud",
    tag: "Home",
    title: "THE LEAF BLOWER",
    emoji: "🍂",
    minAge: 25,
    maxAge: 64,
    once: true,
    text: LOUD.t("My neighbor {who_full} starts a leaf blower at 7 a.m. every Saturday. There are no leaves. I've checked. {Who_he} is just moving air around."),
    choices: [
      {
        label: "Complain politely",
        emoji: "🍪",
        outcomes: [
          { weight: wHid("charisma"), text: LOUD.t("{who} apologized, said {who_he} had no idea it was so loud, and brought cookies. The leaf blower has retired."), effects: [hap(6), karma(2)], tone: "good" },
          { weight: 1, text: LOUD.t("{who} said 'it's a free country' and pointed the blower at my car for ten more minutes."), effects: [hap(-5), stress(5)], tone: "bad" },
        ],
      },
      { label: "Retaliate with karaoke", emoji: "🎤", outcomes: [{ text: "I answered at 7:01 a.m. with a power ballad at full volume. We're at war. The whole street has picked sides.", effects: [hap(3), crazy(5), karma(-3)] }] },
      { label: "Borrow it and 'lose' it", emoji: "🫥", outcomes: [{ text: LOUD.t("I asked to borrow the blower. Then I 'lost' it. {who} knows. I know {who_he} knows. Saturdays are peaceful now."), effects: [hap(6), karma(-4), crazy(2)] }] },
    ],
  },
  {
    id: "adult-scratch-ticket",
    tag: "Money",
    title: "SHINY CARDBOARD",
    emoji: "🎟️",
    minAge: 18,
    maxAge: 64,
    cooldown: 4,
    weight: 8,
    text: "The gas station clerk asked if I wanted a scratch-off with my snacks. The ticket is shiny. The ticket is calling to me.",
    choices: [
      {
        label: "Buy one",
        emoji: "🪙",
        when: hasCash(5),
        outcomes: [
          { weight: 8, text: "I scratched it with my house key. Nothing. Five dollars sacrificed to the gods of shiny cardboard.", effects: [cash(-5), hap(-1), tally("gambles")] },
          { weight: 2, text: "I won twenty bucks! I immediately spent it on more tickets and won nothing. Classic.", effects: [cash(-5), hap(2), tally("gambles")] },
          { weight: 0.5, text: "Five hundred dollars! I screamed so loud the clerk dropped a hot dog.", effects: [cash(495), hap(10), tally("gambles")], tone: "good" },
          { weight: 0.03, text: "Fifty thousand dollars. On a gas station scratch-off. While buying beef jerky. My hands are still shaking.", effects: [cash(49995), hap(20), tally("gambles"), tally("lotteryWins")], tone: "major" },
        ],
      },
      {
        label: "Buy ten",
        emoji: "🎰",
        when: hasCash(50),
        outcomes: [
          { weight: 6, text: "Ten tickets, ten losses. I scratched so hard I took the finish off the counter.", effects: [cash(-50), hap(-3), tally("gambles")], tone: "bad" },
          { weight: 2, text: "I won back forty-five dollars. That's just a loss with extra steps.", effects: [cash(-5), hap(1), tally("gambles")] },
          { weight: 0.3, text: "One of the ten hit for a thousand dollars. I'm a genius and will definitely keep doing this. (Somebody stop me.)", effects: [cash(950), hap(10), crazy(2), tally("gambles")], tone: "good" },
        ],
      },
      { label: "Say no", emoji: "🙅", outcomes: [{ text: "I said no. The ticket looked disappointed. My savings account looked proud.", effects: [disc(2), will(1)] }] },
    ],
  },
  {
    id: "adult-viral-rant",
    tag: "Social",
    title: "PARKING LOT PROPHET",
    emoji: "📹",
    minAge: 18,
    maxAge: 64,
    once: true,
    text: "A stranger filmed me losing it at someone who stole my parking spot. The video has two million views. People are calling me 'the Parking Lot Prophet.'",
    choices: [
      {
        label: "Lean into the fame",
        emoji: "🌟",
        outcomes: [
          { weight: wHid("charisma"), text: "I started a channel about parking etiquette. Eighty thousand subscribers. A paint company sponsors me now. I don't understand the world.", effects: [hap(8), { followers: [20000, 80000] }, { fame: [5, 12] }, cash([200, 2000]), tally("posts")], tone: "good" },
          { weight: 1, text: "My second video got three hundred views, and two hundred eighty of them were me.", effects: [hap(-4), { followers: [500, 2000] }] },
        ],
      },
      { label: "Apologize publicly", emoji: "🙏", outcomes: [{ text: "I posted a sincere apology. People called it 'iconic' and remixed it into a dance song. I can't win and I can't lose.", effects: [hap(2), { followers: [2000, 10000] }, { fame: [2, 5] }] }] },
      { label: "Go offline for a month", emoji: "🌲", outcomes: [{ text: "I deleted every app and read a book in a hammock. When I came back, the internet had moved on to a horse that can count.", effects: [hap(4), will(4)], tone: "good" }] },
    ],
  },
  {
    id: "adult-car-breakdown",
    tag: "Driving",
    title: "DEAD ON THE SHOULDER",
    emoji: "🚙",
    minAge: 18,
    maxAge: 64,
    cooldown: 5,
    text: "My car died on the highway with a noise like a walrus giving up. I'm on the shoulder with my hazards on and my dignity off.",
    choices: [
      {
        label: "Fix it myself",
        emoji: "🔧",
        outcomes: [
          { weight: wStat("smarts"), text: "I opened the hood, wiggled something, and it started. I have no idea what I did. I'll never touch it again.", effects: [hap(5), smt(2)], tone: "good" },
          { weight: 1, text: "I opened the hood and grabbed something hot. Now my hand and my car are both broken.", effects: [hp(-2), hap(-4)], tone: "bad" },
        ],
      },
      {
        label: "Call a tow",
        emoji: "🛻",
        outcomes: [
          { weight: wCash(800, 3), text: "Tow plus repair cost about as much as a vacation. I got a vacation in the mechanic's waiting room. Free coffee, at least.", effects: [cash([-800, -250]), hap(-4)], tone: "bad" },
          { weight: wBroke(800, 3), text: "I couldn't afford a tow. A trucker hauled me to a garage with a chain and a lot of confidence. Free of charge. Faith in humanity: restored.", effects: [hap(3), karma(1)], tone: "good" },
        ],
      },
      {
        label: "Kick the tire and yell",
        emoji: "🦶",
        outcomes: [
          { weight: 1, text: "I kicked the tire. My toe broke before the car did.", effects: [hp(-2), hap(-3)], tone: "bad" },
          { weight: 1, text: "I kicked it and it started. That's not how cars work. I'm not asking questions.", effects: [hap(4), crazy(2)] },
        ],
      },
    ],
  },
  {
    id: "adult-fire-alarm",
    tag: "Danger",
    title: "3 A.M. ALARM",
    emoji: "🚨",
    minAge: 18,
    maxAge: 64,
    once: true,
    text: "The fire alarm went off at 3 a.m. There's smoke in the hallway. I have about thirty seconds to grab one thing.",
    choices: [
      { label: "Grab my laptop", emoji: "💻", outcomes: [{ text: "I saved the laptop. It was burnt toast in 4B. Everyone else is outside in pajamas and I'm hugging a laptop like a lunatic.", effects: [hap(-1), smt(1)] }] },
      { label: "Grab the photo albums", emoji: "📷", outcomes: [{ text: "I saved the photos. Just someone's burnt popcorn. But standing in the cold, I flipped through my whole life. Not a bad night.", effects: [hap(4), karma(1)], tone: "good" }] },
      {
        label: "Go back to sleep",
        emoji: "😴",
        outcomes: [
          { weight: 3, text: "I decided it was a false alarm and went back to sleep. It was a false alarm. I'm both right and an idiot.", effects: [hap(1), crazy(3)] },
          { weight: 1, text: "It was not a false alarm. A firefighter carried me out in my pajamas while I complained about the cold.", effects: [hp(-6), hap(-6)], tone: "bad" },
        ],
      },
      { label: "Wake the neighbors", emoji: "🚪", outcomes: [{ text: "I pounded on every door on the floor. The old man in 3C was a heavy sleeper and his kitchen really was on fire. He's alive because of me. He baked me a pie.", effects: [karma(10), hap(8)], tone: "good" }] },
    ],
  },
  {
    id: "adult-online-argument",
    tag: "Social",
    title: "SOMEONE IS WRONG ONLINE",
    emoji: "⌨️",
    minAge: 18,
    maxAge: 64,
    once: true,
    text: TROLL.t("A user named {who} said pineapple belongs on pizza, then said I'm 'built like a confused flamingo.' My thumbs are already moving."),
    choices: [
      {
        label: "Destroy them",
        emoji: "💥",
        outcomes: [
          { weight: wHid("charisma"), text: TROLL.t("My reply got three thousand likes. {who} deleted {who_his} account. I've peaked. It happened at 2 a.m. in a comment section."), effects: [hap(6), crazy(2), TROLL.echo("echo-online-feud", [3, 10])], tone: "good" },
          { weight: 1, text: "We argued for six hours. I lost. I lost so badly my reply became a meme.", effects: [hap(-5), stress(4), TROLL.echo("echo-online-feud", [3, 10])], tone: "bad" },
        ],
      },
      { label: "Log off and touch grass", emoji: "🌳", outcomes: [{ text: "I closed the app, went outside and touched a tree. The tree had no opinions about pizza.", effects: [hap(3), will(3)], tone: "good" }] },
      { label: "Agree with them", emoji: "🦩", outcomes: [{ text: TROLL.t("I replied 'You're right. I am a confused flamingo.' {who} had no idea what to do. Disarmed. We're weirdly friendly now."), effects: [hap(4), karma(2)] }] },
    ],
  },
  {
    id: "adult-celebrity-sighting",
    tag: "Fame",
    title: "STAR SIGHTING",
    emoji: "🕶️",
    minAge: 18,
    maxAge: 64,
    once: true,
    text: "Rex Calloway, star of the 'Steel Comet' action movies, is in line ahead of me at the coffee shop, wearing sunglasses indoors like that hides anything.",
    choices: [
      {
        label: "Ask for a selfie",
        emoji: "🤳",
        outcomes: [
          { weight: wHid("charisma"), text: "He said yes, threw an arm around me and did his famous squint. That photo is the best thing I've ever posted.", effects: [hap(8), { followers: [100, 2000] }], tone: "good" },
          { weight: 1, text: "He said 'no photos' and his bodyguard stood on my foot. On purpose, I think.", effects: [hap(-3), hp(-1)], tone: "bad" },
        ],
      },
      { label: "Play it cool", emoji: "😎", outcomes: [{ text: "I nodded like he was just a guy. He nodded back. Two cool people, nodding. I told everyone I know.", effects: [hap(5), charm(2)] }] },
      { label: "Pay for his coffee", emoji: "☕", when: hasCash(10), outcomes: [{ text: "I paid for his coffee. He said 'right on' and saluted me. I'll think about that salute for the rest of my life.", effects: [cash(-8), hap(7), karma(2)], tone: "good" }] },
    ],
  },
  {
    id: "adult-flat-tire",
    tag: "Kindness",
    title: "RAINY SHOULDER",
    emoji: "🌧️",
    minAge: 18,
    maxAge: 64,
    once: true,
    text: STRANDED.t("A stranger is fighting a flat tire on the side of the road in pouring rain. {Who_he} is holding the jack like it's an alien artifact."),
    choices: [
      { label: "Stop and help", emoji: "🛞", outcomes: [{ text: STRANDED.t("I changed the tire while {who} held an umbrella over me, badly. We were both soaked. {Who_he} insisted on getting my name."), effects: [karma(6), hap(3), hp(-1), STRANDED.echo("echo-stranded-stranger", [2, 8])], tone: "good" }] },
      { label: "Call roadside help for them", emoji: "📞", outcomes: [{ text: STRANDED.t("I called a tow truck for {who} and waited with my hazards on until it came. Less heroic, much drier."), effects: [karma(3), hap(1)] }] },
      { label: "Drive past", emoji: "🚘", outcomes: [{ text: STRANDED.t("I drove past. In the mirror I watched {who} get smaller. I turned the radio up."), effects: [karma(-3), hap(-1)] }] },
    ],
  },
  {
    id: "adult-mlm",
    tag: "Money",
    title: "HEY HUN",
    emoji: "🧴",
    minAge: 20,
    maxAge: 50,
    once: true,
    text: HUN.t("{who_full}, who I haven't spoken to since high school, messaged me: 'Hey hun!! Want to be your own boss??' It's essential oils. It's always essential oils."),
    choices: [
      {
        label: "Join the 'team'",
        emoji: "💐",
        when: hasCash(500),
        outcomes: [
          { weight: 3, text: "I bought the starter kit. My apartment smells like a forest fire in a spa. I've sold one bottle, to myself.", effects: [cash([-600, -300]), hap(-3), crazy(2)], tone: "bad" },
          { weight: 1, text: "Against all odds I sold a pile of oils to my coworkers. I'm a 'Diamond Petal' now. I'm also unbearable.", effects: [cash([200, 800]), charm(2)], tone: "good" },
        ],
      },
      { label: "Decline politely", emoji: "🙂", outcomes: [{ text: HUN.t("I said 'not for me, but good luck!' {who} replied 'no worries hun!!' and then sent four more messages."), effects: [hap(-1)] }] },
      { label: "Pitch my own scheme back", emoji: "🌬️", outcomes: [{ text: HUN.t("I pitched {who} my own business: selling regular air in jars. {Who_he} blocked me. Victory."), effects: [hap(5), crazy(3)], tone: "good" }] },
    ],
  },
  {
    id: "adult-lunch-thief",
    tag: "Work",
    title: "FRIDGE BANDIT",
    emoji: "🥡",
    minAge: 22,
    maxAge: 64,
    cooldown: 4,
    weight: 7,
    when: working,
    text: "Someone at work keeps stealing my lunch from the office fridge. Today they took my leftover lasagna and left the fork.",
    choices: [
      { label: "Spike it with hot sauce", emoji: "🌶️", outcomes: [{ text: "I made a lasagna so spicy it could strip paint. At 12:15 a scream echoed out of accounting. Case closed.", effects: [hap(7), crazy(3), karma(-1)], tone: "good" }] },
      { label: "Leave an ominous note", emoji: "📝", outcomes: [{ text: "I left a note: 'I know what you did. Enjoy it. It's your last.' The thefts stopped. HR would like to 'chat.'", effects: [hap(3), stress(3)] }] },
      { label: "Eat out from now on", emoji: "🍜", when: hasCash(300), outcomes: [{ text: "I eat lunch out every day now. I'm poorer, but my lunches are safe and so is my sanity.", effects: [cash([-300, -100]), hap(2)] }] },
    ],
  },
  {
    id: "adult-blind-date",
    tag: "Love",
    title: "BLIND DATE",
    emoji: "🕯️",
    minAge: 20,
    maxAge: 45,
    cooldown: 4,
    when: single,
    text: "A friend set me up on a blind date. 'You two are perfect for each other,' she said, which is exactly what people say right before a disaster.",
    choices: [
      {
        label: "Go",
        emoji: "🍝",
        outcomes: [
          { weight: (c) => 0.5 + c.p.stats.looks / 40 + c.p.hidden.charisma / 40, text: "We laughed for three hours and split a dessert the size of a hubcap. There's a second date on the calendar. My friend is insufferable about it.", effects: [hap(10), charm(2)], tone: "good" },
          { weight: 1, text: "My date spent ninety minutes explaining cryptocurrency, then asked to split the bill 'by what you ate.' I ate a breadstick.", effects: [hap(-4)], tone: "bad" },
          { weight: 0.5, text: "My date brought their mother. Their mother ordered for both of us. I've never felt so seen.", effects: [hap(-2), crazy(3)] },
        ],
      },
      { label: "Bail with a fake emergency", emoji: "📱", outcomes: [{ text: "I had a friend call with an 'emergency.' She said 'your house is on fire' so loudly the whole restaurant heard. I left without my coat.", effects: [hap(1), karma(-2)] }] },
    ],
  },
  {
    id: "adult-karaoke",
    tag: "Social",
    title: "KARAOKE NIGHT",
    emoji: "🎤",
    minAge: 21,
    maxAge: 60,
    cooldown: 3,
    weight: 8,
    text: "Karaoke night with coworkers. My name just got called. I don't remember signing up. Someone is grinning at me.",
    choices: [
      {
        label: "Power ballad",
        emoji: "🎶",
        outcomes: [
          { weight: (c) => 0.3 + c.p.hidden.charisma / 25 + (c.p.talent === "Musical" ? 3 : 0), text: "I hit the big note. The bartender stopped pouring. A stranger cried. I'm a different person now.", effects: [hap(9), charm(3), tally("nightsOut")], tone: "good" },
          { weight: 1.5, text: "I went for the big note and my voice left my body. It's still out there somewhere, wandering.", effects: [hap(-5), tally("nightsOut")], tone: "bad" },
        ],
      },
      {
        label: "Rap something fast",
        emoji: "🎙️",
        outcomes: [
          { weight: wHid("charisma"), text: "I nailed every word of a song I only half know. The room went feral.", effects: [hap(8), charm(3), tally("nightsOut")], tone: "good" },
          { weight: 1, text: "I lost the lyrics in verse one and finished by saying 'yeah' rhythmically for two minutes.", effects: [hap(-4), tally("nightsOut")], tone: "bad" },
        ],
      },
      { label: "Hide in the bathroom", emoji: "🚻", outcomes: [{ text: "I hid in the bathroom until they called the next name. I'm safe. I'm also in a bathroom.", effects: [hap(-1)] }] },
    ],
  },
  {
    id: "adult-marathon",
    tag: "Health",
    title: "26.2",
    emoji: "🏅",
    minAge: 25,
    maxAge: 55,
    once: true,
    text: "In a moment of weakness I signed up for a marathon. It's in three months. My current record is running for a bus, once.",
    choices: [
      {
        label: "Train properly",
        emoji: "📅",
        outcomes: [
          { weight: wHid("discipline"), text: "Three months of training and I finished. My time was terrible. My medal is gorgeous. I wear it to the grocery store.", effects: [hp(8), hap(10), ath(5), disc(3), flag("marathoner")], tone: "good" },
          { weight: 1, text: "I trained hard, then pulled a hamstring two days before. I watched from the sidelines holding a sign that said 'I SHOULD BE OUT THERE.'", effects: [hp(-3), hap(-4), ath(2)], tone: "bad" },
        ],
      },
      {
        label: "Wing it on race day",
        emoji: "🤞",
        outcomes: [
          { weight: wHid("athleticism", 20), text: "I winged it and somehow finished. I couldn't walk down stairs for a week, but I did it.", effects: [hp(-2), hap(8), ath(3)], tone: "good" },
          { weight: 1.5, text: "At mile nine I got a cramp and a ride from a kind lady in a golf cart. I'm told it doesn't count.", effects: [hp(-4), hap(-3)], tone: "bad" },
        ],
      },
      { label: "Quietly drop out", emoji: "🫥", outcomes: [{ text: "I deleted the confirmation email. The marathon happened without me. The world kept turning.", effects: [hap(-1)] }] },
    ],
  },
  {
    id: "adult-couch-guest",
    tag: "Home",
    title: "JUST A WEEK",
    emoji: "🛋️",
    minAge: 25,
    maxAge: 64,
    once: true,
    text: COUCH.t("My friend {who} asked to crash on my couch 'for a week.' That was three months ago. {Who_he} has a toothbrush here. {Who_he} gets mail here."),
    choices: [
      { label: "Set a move-out date", emoji: "📆", outcomes: [{ text: COUCH.t("I gave {who} a deadline. {Who_he} left a thank-you note and took my good blanket. Fair trade."), effects: [hap(4), will(2)], tone: "good" }] },
      {
        label: "Charge couch rent",
        emoji: "💵",
        outcomes: [
          { weight: wHid("charisma"), text: COUCH.t("I started charging couch rent. {who} actually paid. I'm the landlord of one couch."), effects: [cash([300, 1200]), hap(3)], tone: "good" },
          { weight: 1, text: COUCH.t("{who} paid rent in 'vibes' and one lasagna. To be fair, it was a great lasagna."), effects: [hap(2)] },
        ],
      },
      { label: "Let them stay", emoji: "🤝", outcomes: [{ text: COUCH.t("{who} is basically my roommate now. We have a chore chart. {Who_he}'s better at it than I am."), effects: [hap(3), karma(3)] }] },
    ],
  },
  {
    id: "adult-hoa-letter",
    tag: "Home",
    title: "UNAPPROVED BLUE",
    emoji: "📬",
    minAge: 30,
    maxAge: 64,
    once: true,
    text: "The homeowners' association sent me a formal letter: my mailbox is 'an unapproved shade of blue.' It's navy. It's just navy.",
    choices: [
      { label: "Repaint it", emoji: "🖌️", outcomes: [{ text: "I repainted it in 'Approved Coastal Slate.' It's the same color. I feel controlled.", effects: [hap(-2), disc(2)] }] },
      {
        label: "Fight it",
        emoji: "🗂️",
        outcomes: [
          { weight: wStat("smarts"), text: "I brought paint swatches and a slideshow to the HOA meeting. I won. The board has never recovered.", effects: [hap(7), smt(2), charm(2)], tone: "good" },
          { weight: 1, text: "I fought it. I lost. I got fined. The mailbox stays navy, in protest.", effects: [hap(-4), stress(5)], tone: "bad" },
        ],
      },
      {
        label: "Run for HOA president",
        emoji: "🗳️",
        outcomes: [
          { weight: wHid("charisma", 20), text: "I ran on a platform of 'Let People Live.' Won by eight votes. My first act: approving navy.", effects: [hap(10), charm(4), flag("hoaPresident")], tone: "good" },
          { weight: 1.5, text: "I lost to a woman who promised to ban garden gnomes. The gnomes are in hiding.", effects: [hap(-3)], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "adult-wrong-number",
    tag: "Weird",
    title: "WRONG NUMBER",
    emoji: "💬",
    minAge: 20,
    maxAge: 64,
    once: true,
    text: "A wrong number texted me: 'I've thought about it a lot. I forgive you. Come home for dinner Sunday.' I don't know who this is. I kind of want to go.",
    choices: [
      { label: "Tell them it's the wrong number", emoji: "🙋", outcomes: [{ text: "I told them gently. They wrote back 'oh no, I'm so embarrassed.' I hope the right person got the invite.", effects: [karma(3)] }] },
      {
        label: "Play along",
        emoji: "🍖",
        outcomes: [
          { weight: 1, text: "I played along until Sunday, then confessed. They laughed and invited me anyway. The pot roast was incredible.", effects: [hap(8), crazy(2)], tone: "good" },
          { weight: 1, text: "Their next text was a photo of the actual person with the word 'wait.' I blocked them out of pure shame.", effects: [hap(-3), crazy(2)] },
        ],
      },
      { label: "Ignore it", emoji: "🔕", outcomes: [{ text: "I ignored it. For weeks I wondered who needed forgiving. Probably whoever had my number before me. Probably a jerk.", effects: [hap(-1)] }] },
    ],
  },
  {
    id: "adult-reunion",
    tag: "Social",
    title: "TEN YEARS LATER",
    emoji: "🎓",
    minAge: 27,
    maxAge: 29,
    once: true,
    weight: 12,
    text: "My ten-year high school reunion is this weekend. I could go and lie. I could go and be honest. I could stay home and eat soup.",
    choices: [
      {
        label: "Go and exaggerate",
        emoji: "🛥️",
        outcomes: [
          { weight: wHid("charisma"), text: "I said I'm 'in logistics' and implied a yacht. Nobody checked. I'm a legend in the class group chat.", effects: [hap(7), karma(-2), crazy(2)], tone: "good" },
          { weight: 1, text: "I told everyone I'm a pilot. A classmate is an actual pilot. It was a long night.", effects: [hap(-5)], tone: "bad" },
        ],
      },
      { label: "Go and be honest", emoji: "🤗", outcomes: [{ text: "I told the truth about my life. Turns out everyone's life is weird and a bit hard. We hugged a lot. Great night.", effects: [hap(6), karma(2)], tone: "good" }] },
      { label: "Stay home with soup", emoji: "🍲", outcomes: [{ text: "I stayed home and scrolled through everyone's photos. Same result, better soup.", effects: [hap(1)] }] },
    ],
  },
  {
    id: "adult-tax-audit",
    tag: "Money",
    title: "THE AUDIT",
    emoji: "🧾",
    minAge: 25,
    maxAge: 64,
    once: true,
    weight: 4,
    when: hasCash(10000),
    text: "Official letter: I'm being audited. The envelope is so thick it has its own weight class.",
    choices: [
      {
        label: "Hand over everything",
        emoji: "📦",
        outcomes: [
          { weight: wHid("discipline"), text: "My receipts were in perfect order. The auditor looked almost disappointed. I celebrated with a single, deductible donut.", effects: [hap(5), disc(2)], tone: "good" },
          { weight: 1, text: "My receipts lived in a shoebox, a sock and a cereal box. I owe some money and an apology to the auditor's eyes.", effects: [cash([-2500, -500]), hap(-6), stress(8)], tone: "bad" },
        ],
      },
      { label: "Hire a pro", emoji: "🧙", when: hasCash(1500), outcomes: [{ text: "I hired an accountant who looked like a wizard. He said 'leave it to me.' It's resolved. I don't know how and I don't want to.", effects: [cash(-1500), hap(3), stress(-5)] }] },
    ],
  },
  {
    id: "adult-psychic",
    tag: "Weird",
    title: "TROUBLED AURA",
    emoji: "🔮",
    minAge: 20,
    maxAge: 64,
    once: true,
    text: "A psychic under a neon palm sign waved me in. 'You have a troubled aura,' she said. 'First reading is half price.'",
    choices: [
      {
        label: "Get a reading",
        emoji: "🃏",
        when: hasCash(80),
        outcomes: [
          { weight: 2, text: "She said I'll meet a tall stranger and should avoid soup. I've been avoiding soup. No tall stranger yet. Soup is winning.", effects: [cash(-40), hap(2), crazy(3)] },
          { weight: 1, text: "She told me something about my past so specific I paid double and didn't sleep for a week.", effects: [cash(-80), crazy(5), hap(-3)] },
        ],
      },
      { label: "Read her fortune instead", emoji: "✋", outcomes: [{ text: "I took her hand and said 'I see a woman who charges forty bucks for this.' She laughed and gave me a free reading. My aura is fine, apparently.", effects: [hap(5), charm(2)], tone: "good" }] },
      { label: "Keep walking", emoji: "🚶", outcomes: [{ text: "I kept walking. She called after me: 'You'll be back.' Something about the way she said it.", effects: [crazy(1)] }] },
    ],
  },
  {
    id: "adult-grease-fire",
    tag: "Danger",
    title: "KITCHEN FIRE",
    emoji: "🔥",
    minAge: 20,
    maxAge: 64,
    once: true,
    weight: 6,
    text: "I was making fries and the pan caught fire. Real flames. The smoke detector is screaming. So am I.",
    choices: [
      {
        label: "Throw water on it",
        emoji: "💧",
        outcomes: [
          { weight: 2, text: "Water on a grease fire, it turns out, makes a fireball. My eyebrows are gone. The ceiling is black. I'm alive.", effects: [hp(-8), lks(-4), hap(-6)], tone: "bad" },
          { weight: 0.5, text: "The fireball reached the curtains. The fire department came. My kitchen is a crime scene and my security deposit is a memory.", effects: [hp(-10), hap(-10), stress(10)], tone: "bad" },
        ],
      },
      { label: "Slide a lid over it", emoji: "🍳", outcomes: [{ text: "I slid a lid on like a pro. The fire died. I ate the fries. Slightly smoky. Extremely earned.", effects: [hap(6), smt(2)], tone: "good" }] },
      { label: "Get out and call for help", emoji: "📞", outcomes: [{ text: "The fire department put it out in four seconds. One firefighter looked at the pan and said 'fries?' I said 'fries.' We understood each other.", effects: [hap(-2), karma(1)] }] },
    ],
  },
  {
    id: "adult-blood-drive",
    tag: "Kindness",
    title: "BLOOD DRIVE",
    emoji: "🩸",
    minAge: 18,
    maxAge: 64,
    cooldown: 5,
    weight: 6,
    text: "There's a blood drive downtown. Free cookies. A nurse with very strong arms is waving me over.",
    choices: [
      {
        label: "Donate",
        emoji: "💉",
        outcomes: [
          { weight: 3, text: "I gave a pint and ate four cookies. Somewhere, someone is walking around with my blood. Good luck to them.", effects: [karma(6), hap(4), hp(-1)], tone: "good" },
          { weight: 1, text: "I donated, stood up too fast and fainted into the cookie table. A nurse caught me. The cookies did not survive.", effects: [karma(6), hp(-2), hap(-2)] },
        ],
      },
      { label: "Just take a cookie", emoji: "🍪", outcomes: [{ text: "I took a cookie and walked off like a criminal. The nurse saw. The nurse remembers.", effects: [hap(2), karma(-2)] }] },
    ],
  },
  {
    id: "adult-timeshare",
    tag: "Money",
    title: "FREE VACATION*",
    emoji: "🏨",
    minAge: 30,
    maxAge: 64,
    once: true,
    weight: 5,
    text: "A free three-day resort vacation! All I have to do is sit through a 'short' timeshare presentation. What could go wrong?",
    choices: [
      {
        label: "Go, and resist everything",
        emoji: "🛡️",
        when: hasCash(3000),
        outcomes: [
          { weight: wHid("willpower"), text: "Seven hours. Free coffee. A salesman named Chad cried. I didn't buy anything. I have never felt stronger.", effects: [hap(6), will(4), tally("vacations")], tone: "good" },
          { weight: 1, text: "They wore me down. I'm now a 'proud partial owner' of one week a year in a condo I will never visit.", effects: [cash([-3000, -800]), hap(-6), stress(5)], tone: "bad" },
        ],
      },
      { label: "Skip it", emoji: "🙅", outcomes: [{ text: "I passed on the free vacation. That's how I know I'm a grown-up.", effects: [disc(2)] }] },
    ],
  },
  {
    id: "adult-party-weekend",
    tag: "Social",
    title: "THE BIG WEEKEND",
    emoji: "🛥️",
    minAge: 22,
    maxAge: 45,
    once: true,
    mature: true,
    text: "I'm invited to a friend's pre-wedding party weekend in another city. The itinerary contains the words 'boat,' 'unlimited' and 'no phones.'",
    choices: [
      {
        label: "Go all in",
        emoji: "🍾",
        when: hasCash(900),
        outcomes: [
          { weight: 2, text: "We rented a party boat and sang until sunrise. I came home sunburnt, broke and with a nickname I can't explain.", effects: [cash([-800, -300]), hap(10), hp(-3), tally("nightsOut")], tone: "good" },
          { weight: 1, text: "I woke up in a different city than the one we started in. I don't know how. My bank statement doesn't know either.", effects: [cash([-900, -400]), hap(2), crazy(4), tally("nightsOut")] },
        ],
      },
      { label: "Go as the responsible one", emoji: "🧭", outcomes: [{ text: "I was the designated adult and got everybody home alive. Everyone loves me. Nobody remembers me.", effects: [karma(4), hap(3)] }] },
      { label: "Skip it", emoji: "🏠", outcomes: [{ text: "I skipped it. The group photos look incredible. I'm fine. I'm totally fine.", effects: [hap(-3)] }] },
    ],
  },
  {
    id: "adult-ex-wedding",
    tag: "Love",
    title: "NO HARD FEELINGS!!",
    emoji: "💌",
    minAge: 25,
    maxAge: 45,
    once: true,
    weight: 5,
    text: "My ex just invited me to their wedding. With a plus-one. And a handwritten note: 'No hard feelings!!' Two exclamation points.",
    choices: [
      { label: "Go and be gracious", emoji: "🥂", outcomes: [{ text: "I went, toasted, danced and left early. Classy. Mature. Cried a tiny bit in the car. Healthy.", effects: [hap(3), karma(3), charm(2)] }] },
      {
        label: "Go and object",
        emoji: "✋",
        outcomes: [
          { weight: 1, text: "When the officiant asked for objections, I stood and said 'the chicken was dry.' Half the room laughed. The other half are now my enemies.", effects: [hap(4), crazy(5), karma(-3)] },
          { weight: 1, text: "I objected. Security walked me out. I still had a slice of cake in my hand.", effects: [hap(-6), crazy(5)], tone: "bad" },
        ],
      },
      { label: "Decline", emoji: "✉️", outcomes: [{ text: "I declined and sent a very nice card. Peace is cheaper than a plane ticket.", effects: [will(2), hap(1)] }] },
    ],
  },
  {
    id: "adult-lost-hiking",
    tag: "Danger",
    title: "OFF THE TRAIL",
    emoji: "🥾",
    minAge: 20,
    maxAge: 64,
    once: true,
    weight: 5,
    text: "I got lost on a hiking trail. The sun is going down. My phone has 3% battery and a photo of a trail map I never looked at.",
    choices: [
      {
        label: "Follow the river downhill",
        emoji: "🏞️",
        outcomes: [
          { weight: wStat("smarts"), text: "I followed the river and came out at a campground with a vending machine. Best soda of my life.", effects: [hap(5), smt(2), hp(-2)], tone: "good" },
          { weight: 1, text: "The river went downhill and so did my night. I slept under a log. A ranger named Moose found me at dawn.", effects: [hp(-6), hap(-3)], tone: "bad" },
        ],
      },
      { label: "Call for help with my 3%", emoji: "🔋", outcomes: [{ text: "I called the ranger station. They found me in forty minutes, two hundred yards from the parking lot.", effects: [hap(-2), crazy(1)] }] },
      {
        label: "Shortcut down the ravine",
        emoji: "⛰️",
        outcomes: [
          { weight: wHid("athleticism", 20), text: "I scrambled down the ravine like a mountain goat and landed right on the trail. I'm unstoppable.", effects: [hap(5), ath(3)], tone: "good" },
          { weight: 1, text: "I slid most of the way down on my back. Bruised, scraped, wrist bent wrong, alive.", effects: [hp(-10), hap(-4), { disease: "brokenarm" }], tone: "bad" },
          { weight: (c) => (c.p.hidden.athleticism < 25 ? 0.12 : 0.03), text: "The loose rocks gave way.", effects: [{ die: "a fall into a ravine while hiking" }], tone: "major" },
        ],
      },
    ],
  },
  {
    id: "adult-sports-bet",
    tag: "Money",
    title: "SURE THING",
    emoji: "🏟️",
    minAge: 21,
    maxAge: 64,
    once: true,
    mature: true,
    text: "My friend swears there's a 'sure thing' on tonight's game: the underdog. 'Trust me,' he said, eating a hot dog without using his hands.",
    choices: [
      {
        label: "Bet big",
        emoji: "💰",
        when: hasCash(1000),
        outcomes: [
          { weight: 1, text: "The underdog won. My friend is a prophet. I'm buying him all the hot dogs he wants.", effects: [cash([1000, 3000]), hap(10), tally("gambles")], tone: "good" },
          { weight: 3, text: "The underdog lost by forty. My friend said 'that's sports, baby' and ate another hot dog.", effects: [cash(-1000), hap(-6), tally("gambles")], tone: "bad" },
        ],
      },
      {
        label: "Bet a little",
        emoji: "🪙",
        when: hasCash(50),
        outcomes: [
          { weight: 1, text: "I won a little. I'm unbearable about it.", effects: [cash([50, 150]), hap(4), tally("gambles")] },
          { weight: 3, text: "I lost a little. I'm unbearable about that too.", effects: [cash(-50), hap(-1), tally("gambles")] },
        ],
      },
      { label: "Just watch the game", emoji: "📺", outcomes: [{ text: "I didn't bet and enjoyed the game. Turns out sports are fun when you're not losing money.", effects: [hap(2), disc(1)] }] },
    ],
  },
  {
    id: "adult-elevator",
    tag: "Weird",
    title: "STUCK",
    emoji: "🛗",
    minAge: 20,
    maxAge: 64,
    once: true,
    text: "The elevator stopped between floors. It's me and a stranger in a suit holding a wedding cake. Twenty minutes in. The cake is looking at both of us.",
    choices: [
      { label: "Make small talk", emoji: "💬", outcomes: [{ text: "He's a cake decorator on his way to a wedding. We talked frosting for an hour. When the doors opened, I almost missed him.", effects: [hap(4), charm(2)] }] },
      {
        label: "Suggest we eat the cake",
        emoji: "🎂",
        outcomes: [
          { weight: wHid("charisma"), text: "He said 'You know what? Yes.' We ate the back corner. The wedding never noticed. Best elevator ride of my life.", effects: [hap(8), crazy(3)], tone: "good" },
          { weight: 1, text: "He clutched the cake like a baby and didn't speak to me again. Two more hours of silence.", effects: [hap(-4)] },
        ],
      },
      { label: "Panic quietly", emoji: "😰", outcomes: [{ text: "I panicked very quietly in a corner for an hour. The stranger offered me a fingertip of frosting. It helped.", effects: [hap(-2), stress(4)] }] },
    ],
  },
];

registerEvents(ADULT_EVENTS);
