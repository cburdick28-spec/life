// Event pack: teen (ages 13-17). Wholesome crushes, peer pressure, hustles, drama.
// All text is original writing for Lifespan.
import { registerEvents } from "@/engine/registry";
import type { EventDef } from "@/engine/types";
import {
  ath, cash, charm, crazy, disc, echoFx, flag, hap, hasCash, hp, karma, lks, persona, rel, smt, tally, vary, wHid, wLowHid, wStat, will,
} from "./echoes";

const SEATMATE = persona("teen-cheat-test");
const EX = persona("teen-first-heartbreak", { ageOffset: [0, 1] });
const CRUSH = persona("teen-crush-ask", { ageOffset: [0, 1] });
const RIVAL = persona("teen-hallway-fight", { ageOffset: [0, 1] });
const OLDPAL = persona("teen-ditch-friend");
const TUTEE = persona("teen-tutor-classmate");
const SWIMMER = persona("teen-lifeguard", { ageOffset: [-11, -9] });

export const TEEN_EVENTS: EventDef[] = [
  // ---------------- passive ----------------
  { id: "teen-acne", tag: "Looks", minAge: 13, maxAge: 16, once: true, weight: 14, text: "A pimple the size of a second head showed up on my chin the morning of picture day. It has its own weather system.", effects: [lks(-3), hap(-3)], tone: "bad" },
  { id: "teen-growth-spurt", tag: "Health", minAge: 13, maxAge: 16, once: true, weight: 12, text: "I grew four inches over the summer. I'm all elbows now and keep hitting my head on things I used to walk under.", effects: [lks(2), ath(2), hp(1)] },
  { id: "teen-voice-crack", tag: "School", minAge: 13, maxAge: 15, once: true, text: "My voice cracked mid-word answering roll call. The word was 'here.' It sounded like a goose being stepped on.", effects: [hap(-3)] },
  { id: "teen-braces", tag: "Looks", minAge: 12, maxAge: 15, once: true, weight: 7, text: "I got braces. I look like I'm smuggling a tiny train set in my mouth. Corn on the cob is dead to me.", effects: [lks(-2), hap(-2)] },
  { id: "teen-first-phone", tag: "Tech", minAge: 13, maxAge: 14, once: true, weight: 12, text: "I got my first real phone. Within an hour I'd downloaded nine apps and lost the ability to make eye contact.", effects: [hap(6), smt(-1)], tone: "good" },
  { id: "teen-hair-dye", tag: "Looks", minAge: 14, maxAge: 17, once: true, weight: 6, text: "I dyed my hair blue in the bathroom sink. The sink is blue now too. So are my hands, a towel and, somehow, the ceiling.", effects: [lks(1), crazy(2), hap(2)] },
  { id: "teen-all-nighter", tag: "School", minAge: 14, maxAge: 17, cooldown: 2, weight: 7, text: "I pulled my first all-nighter studying. I learned nothing, but I did see the sunrise, which looked disappointed in me.", effects: [hp(-1), smt(1)] },
  { id: "teen-cringe-diary", tag: "Teen", minAge: 13, maxAge: 16, once: true, weight: 6, text: "I found my diary from when I was ten. Page one: 'Today I decided I will be a dolphin trainer AND a ninja.' I'm burning it tonight.", effects: [hap(-1), smt(1)] },
  { id: "teen-phase", tag: "Teen", minAge: 13, maxAge: 17, once: true, weight: 7, text: "I'm in a phase. Black nail polish, sad music, heavy sighs at dinner. My parents call it 'the fog.'", effects: [crazy(2), charm(1), hap(-1)] },
  {
    id: "teen-nickname",
    tag: "School",
    minAge: 13,
    maxAge: 17,
    once: true,
    weight: 7,
    text: (c) =>
      vary(c, "nickname", [
        "After the incident in home ec, the whole school started calling me 'Toaster.' I will never escape it.",
        "Someone saw me trip up the bleachers and now everyone calls me 'Gravity.' I've decided it sounds cool.",
        "I sneezed during a moment of silence and now my nickname is 'Bless You.' Teachers use it too.",
        "A substitute mispronounced my name so badly that the new version stuck. I answer to it now. It's over.",
      ]),
    effects: [hap(-2), charm(1)],
  },
  { id: "teen-sunburn", tag: "Health", minAge: 13, maxAge: 17, cooldown: 3, weight: 6, text: "I fell asleep at the beach and woke up the color of a stop sign, with a perfect handprint on my back. Nobody will tell me whose.", effects: [hp(-1), lks(-2)] },
  { id: "teen-nocturnal", tag: "Health", minAge: 14, maxAge: 17, once: true, weight: 6, text: "My sleep schedule is officially nocturnal. I'm basically a raccoon with homework.", effects: [hp(-1), smt(-1)] },
  { id: "teen-lost-phone", tag: "Tech", minAge: 13, maxAge: 17, once: true, weight: 6, text: "I dropped my phone in the toilet. The bag-of-rice trick did not work. I mourned for three days like a widow.", effects: [hap(-4)], tone: "bad" },
  { id: "teen-summer-camp", tag: "Teen", minAge: 13, maxAge: 15, once: true, weight: 7, text: "Summer camp sent me home with a tan, poison ivy and eleven best friends I will never speak to again.", effects: [hap(5), hp(-1), charm(2)], tone: "good" },
  { id: "teen-gym-mile", tag: "School", minAge: 13, maxAge: 16, cooldown: 3, weight: 6, text: "Gym class made us run the mile. I walked most of it while having a deep emotional conversation about a TV show.", effects: [ath(1), hap(1)] },
  { id: "teen-silent-crush", tag: "Love", minAge: 13, maxAge: 16, once: true, text: "I have a crush on someone in chemistry. I've said zero words to them. I've rehearsed four hundred.", effects: [hap(2), crazy(1)] },
  { id: "teen-glasses", tag: "Health", minAge: 13, maxAge: 17, once: true, weight: 5, text: "I got glasses. I can see individual leaves on trees now. Individual leaves! Why did nobody tell me?", effects: [smt(2), hap(3), lks(-1)] },
  { id: "teen-parent-embarrass", tag: "Family", minAge: 13, maxAge: 17, cooldown: 3, weight: 7, text: "My parent dropped me off at school and yelled 'Love you, snuggle bug!' out the car window. I'm changing schools. Or my name.", effects: [hap(-2)] },
  { id: "teen-bike-everywhere", tag: "Health", minAge: 13, maxAge: 17, cooldown: 3, weight: 7, text: "No car, no problem. I biked everywhere this year, including up the hill everyone calls 'The Widowmaker.' My legs are now load-bearing.", effects: [hp([2, 4]), ath(2), hap(1)], tone: "good" },
  { id: "teen-body-spray", tag: "Teen", minAge: 13, maxAge: 15, once: true, weight: 6, text: "I discovered body spray and used most of the can in one morning. A teacher opened every window in the building.", effects: [lks(-1), hap(1), crazy(1)] },
  {
    id: "teen-yearbook",
    tag: "School",
    minAge: 17,
    maxAge: 17,
    once: true,
    weight: 12,
    text: (c) =>
      `My class voted me ${vary(c, "yearbook", [
        "'Most Likely to Get Lost in Their Own Neighborhood.' Accurate, sadly.",
        "'Most Likely to Become Famous for the Wrong Reason.' I'm choosing to read that as a compliment.",
        "'Most Likely to Adopt Eleven Cats.' I'm aiming for twelve.",
        "'Most Likely to Run for Mayor and Lose Gracefully.' The 'gracefully' part stings.",
        "'Best Laugh.' Apparently it sounds like a car alarm. In a good way.",
      ])}`,
    effects: [hap(3)],
  },

  // ---------------- choices ----------------
  {
    id: "teen-vaping",
    tag: "Peer Pressure",
    title: "BLUE RAZZ",
    emoji: "💨",
    minAge: 14,
    maxAge: 17,
    cooldown: 3,
    mature: true,
    text: "Behind the gym, a kid from my grade held out a glowing vape that smelled like 'blue razz explosion.' Three people are watching to see what I do.",
    choices: [
      {
        label: "Take a hit",
        emoji: "😮‍💨",
        outcomes: [
          { weight: 2, text: "I coughed so hard I saw my ancestors. They looked disappointed.", effects: [hp(-3), hap(-1), crazy(2)] },
          { weight: wLowHid("willpower", 50), text: "I took a hit. Then another. By spring I owned three of them and a cough that wouldn't quit.", effects: [hp(-6), hap(2), will(-5), flag("vaper")], tone: "bad" },
        ],
      },
      { label: "Say no", emoji: "🙅", outcomes: [{ text: "I said no. Someone called me 'mom.' I said 'thank you.' I walked away with my lungs and my dignity.", effects: [will(4), hp(1), hap(1)], tone: "good" }] },
      { label: "Fake an allergy", emoji: "🤧", outcomes: [{ text: "I said I'm allergic to blue razz. They nodded very seriously. Peer pressure, defeated by a made-up allergy.", effects: [smt(2), hap(2)] }] },
    ],
  },
  {
    id: "teen-house-party",
    tag: "Social",
    title: "HOUSE PARTY",
    emoji: "🎉",
    minAge: 15,
    maxAge: 17,
    cooldown: 2,
    mature: true,
    text: "A senior is throwing a party while their parents are out of town. Everyone's going. The address was whispered to me like a state secret.",
    choices: [
      {
        label: "Go",
        emoji: "🥳",
        outcomes: [
          { weight: 3, text: "Best night of high school. I danced on furniture, learned three secrets, and someone snapped a photo of me holding a garden gnome over my head like a trophy.", effects: [hap(10), charm(3), tally("nightsOut"), echoFx("echo-party-photo", [8, 20])], tone: "good" },
          { weight: 1, text: "The police showed up at 11. I hid in a closet with a stranger and a mop for two hours. We're bonded for life.", effects: [hap(-3), crazy(3)] },
          { weight: wLowHid("discipline", 50), text: "Someone handed me a red cup. Then another. I woke up on a trampoline with no shoes and a headache with its own heartbeat.", effects: [hp(-5), hap(2), crazy(3), tally("nightsOut")], tone: "bad" },
        ],
      },
      { label: "Go, but leave by ten", emoji: "⏰", outcomes: [{ text: "I showed my face, ate four slices of pizza and left right before things got stupid. Perfect attendance at chaos.", effects: [hap(5), disc(2)], tone: "good" }] },
      { label: "Stay home", emoji: "🏠", outcomes: [{ text: "I stayed in and watched a documentary about octopuses. On Monday everyone was miserable and I knew fun facts about cephalopods.", effects: [smt(2), hap(-1)] }] },
    ],
  },
  {
    id: "teen-cheat-test",
    tag: "School",
    title: "WANDERING EYES",
    emoji: "📝",
    minAge: 14,
    maxAge: 17,
    once: true,
    text: SEATMATE.t("Chemistry final. I studied for maybe four minutes. {who_full}, the smartest kid in class, is sitting right next to me with {who_his} test wide open."),
    choices: [
      {
        label: "Copy their answers",
        emoji: "👀",
        outcomes: [
          { weight: 3, text: SEATMATE.t("I copied everything, down to the doodles. A-minus. I felt like a criminal mastermind and also a little bit sick."), effects: [hap(4), karma(-4), flag("cheater"), SEATMATE.echo("echo-cheat-resurfaces", [10, 25])] },
          { weight: 1, text: SEATMATE.t("The teacher saw me. A zero, a parent conference and a reputation. {who} glared at me for the rest of the year."), effects: [hap(-8), smt(-1), karma(-3), flag("cheater"), SEATMATE.echo("echo-cheat-resurfaces", [10, 25])], tone: "bad" },
        ],
      },
      {
        label: "Wing it honestly",
        emoji: "🎲",
        outcomes: [
          { weight: wStat("smarts"), text: "I guessed with confidence and somehow scraped a B. Integrity intact, grades mostly intact.", effects: [smt(3), hap(3), karma(2)], tone: "good" },
          { weight: 1, text: "I failed honestly. It's a weird kind of proud.", effects: [smt(1), hap(-4), karma(2)] },
        ],
      },
      {
        label: "Formulas on my arm",
        emoji: "✍️",
        outcomes: [
          { weight: 1, text: "I wrote the formulas on my forearm, then sweated them off. My arm just says 'H2-blur' now.", effects: [hap(-3), crazy(2)] },
          { weight: 1, text: "It worked. I'm not proud. I'm a little proud.", effects: [hap(2), karma(-3), flag("cheater")] },
        ],
      },
    ],
  },
  {
    id: "teen-summer-hustle",
    tag: "Money",
    title: "SUMMER HUSTLE",
    emoji: "💼",
    minAge: 15,
    maxAge: 17,
    once: true,
    weight: 12,
    text: "I need money for... everything. Summer's here, and I have three options and zero experience.",
    choices: [
      { label: "Walk dogs", emoji: "🐕", outcomes: [{ text: "I walked six dogs at once. Technically, they walked me. Decent money, permanent leash burns.", effects: [cash([300, 900]), hp(2), ath(2)], tone: "good" }] },
      {
        label: "Babysit",
        emoji: "🍼",
        outcomes: [
          { weight: 2, text: "I babysat twin toddlers all summer. I've aged ten years, but I've also never been richer.", effects: [cash([400, 1200]), disc(3), hap(-1)] },
          { weight: 1, text: "The kids locked me out of the house and ate an entire cake. I still got paid. Their parents never found out.", effects: [cash([300, 800]), crazy(2)] },
        ],
      },
      {
        label: "Flip sneakers online",
        emoji: "👟",
        outcomes: [
          { weight: wStat("smarts"), text: "I bought low, sold high and wrote 'MINT' in every listing. Teenage capitalism is beautiful.", effects: [cash([500, 2000]), smt(2), hap(4)], tone: "good" },
          { weight: 1, text: "I traded my old bike for a 'rare' pair of sneakers. They were two left shoes. Business is hard.", effects: [hap(-4), smt(1)], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "teen-social-drama",
    tag: "Social",
    title: "CAUGHT MID-SNEEZE",
    emoji: "📱",
    minAge: 13,
    maxAge: 17,
    cooldown: 3,
    text: "Someone posted a photo of me mid-sneeze with the caption 'when the wifi drops.' It has 600 likes. I've never been so famous or so humiliated.",
    choices: [
      {
        label: "Clap back",
        emoji: "🔥",
        outcomes: [
          { weight: wHid("charisma"), text: "I posted an even worse photo of myself captioned 'you missed this one.' The internet loved it. I won.", effects: [hap(6), charm(3), { followers: [50, 500] }], tone: "good" },
          { weight: 1, text: "My clapback had a typo. Now there are two memes about me.", effects: [hap(-6)], tone: "bad" },
        ],
      },
      { label: "Ignore it", emoji: "🧘", outcomes: [{ text: "I ignored it. Three days later a kid fell into the school fountain on camera and everyone forgot about me. Thank you, fountain kid.", effects: [hap(1), will(3)] }] },
      { label: "Report it", emoji: "🚩", outcomes: [{ text: "The post came down. The screenshots will outlive the sun, but at least the caption's gone.", effects: [hap(-1)] }] },
    ],
  },
  {
    id: "teen-sneak-out",
    tag: "Social",
    title: "THE WINDOW",
    emoji: "🌠",
    minAge: 14,
    maxAge: 17,
    cooldown: 3,
    text: "My friends are watching a meteor shower from the roof of a parking garage at 2 a.m. My parents said no. My bedroom window says yes.",
    choices: [
      {
        label: "Climb out",
        emoji: "🪟",
        outcomes: [
          { weight: 2, text: "We counted forty shooting stars and wished for the same dumb thing. I was back in bed by four. Best night ever.", effects: [hap(9), crazy(2)], tone: "good" },
          { weight: wLowHid("athleticism", 50), text: "I fell out of the window into the hydrangeas. The thud woke the whole house. Grounded for a month, and I owe the hydrangeas an apology.", effects: [hp(-3), hap(-6)], tone: "bad" },
          { weight: 1, text: "I crept back in at 4 a.m. and found my parent sitting on my bed in the dark, like a movie villain.", effects: [hap(-7)], tone: "bad" },
        ],
      },
      { label: "Stay in", emoji: "🛏️", outcomes: [{ text: "I watched a livestream of the meteor shower from bed. Same sky. Somehow less.", effects: [hap(-2), disc(2)] }] },
    ],
  },
  {
    id: "teen-first-heartbreak",
    tag: "Love",
    title: "THE WAVING HAND",
    emoji: "💔",
    minAge: 14,
    maxAge: 17,
    once: true,
    text: EX.t("{who}, who I've been dating for three whole months, broke up with me. By text. With a single emoji. The waving hand."),
    choices: [
      { label: "Cry to sad music", emoji: "🎧", outcomes: [{ text: "I lay on my bedroom floor and played the same sad song 47 times. Somebody slid a sandwich under the door. I'm healing.", effects: [hap(-8), will(2), EX.echo("echo-first-love", [12, 25])], tone: "bad" }] },
      {
        label: "Post a glow-up photo",
        emoji: "✨",
        outcomes: [
          { weight: wStat("looks"), text: EX.t("I posted a photo so good it should be illegal. {who} liked it within four minutes. Revenge tastes like lip balm."), effects: [hap(4), lks(2), EX.echo("echo-first-love", [12, 25])], tone: "good" },
          { weight: 1, text: EX.t("I posted a 'glow-up.' The lighting was bad. {who} commented 'cute.' I want to dissolve."), effects: [hap(-8), EX.echo("echo-first-love", [12, 25])], tone: "bad" },
        ],
      },
      { label: "Wave back", emoji: "👋", outcomes: [{ text: "I sent the waving hand back. Then unsent it. Then sent it again. It's over. It's so over.", effects: [hap(-4), crazy(2), EX.echo("echo-first-love", [12, 25])] }] },
    ],
  },
  {
    id: "teen-crush-ask",
    tag: "Love",
    title: "THE DANCE",
    emoji: "💃",
    minAge: 13,
    maxAge: 17,
    once: true,
    text: CRUSH.t("The school dance is in two weeks and I have a massive crush on {who_full}. My friends say I should ask. My stomach says I should move to another country."),
    choices: [
      {
        label: "Just ask",
        emoji: "🙋",
        outcomes: [
          { weight: (c) => 0.5 + (c.p.stats.looks + c.p.hidden.charisma) / 50, text: CRUSH.t("{who} said yes! We danced badly, laughed a lot and split a bag of chips by the bleachers. Perfect night."), effects: [hap(12), charm(3), flag("firstDance")], tone: "good" },
          { weight: 1.5, text: CRUSH.t("{who} said 'aw, that's so sweet,' which is apparently a no. I'm going to go live in the woods now."), effects: [hap(-8), will(2)], tone: "bad" },
        ],
      },
      {
        label: "Giant glitter poster",
        emoji: "🪧",
        outcomes: [
          { weight: wHid("charisma", 20), text: CRUSH.t("I made a glitter poster with a pun on {who_his} name. {Who_he} said yes in front of the whole cafeteria. People clapped."), effects: [hap(14), charm(4), flag("firstDance"), { followers: [20, 200] }], tone: "good" },
          { weight: 1.5, text: CRUSH.t("I unrolled the poster in the cafeteria. {who} panicked and fled. The poster is in the lost-and-found now. So is my dignity."), effects: [hap(-10), crazy(3)], tone: "bad" },
        ],
      },
      { label: "Go with friends", emoji: "👯", outcomes: [{ text: "I went with my friends and danced like nobody was watching. Everybody was watching. I didn't care.", effects: [hap(6)], tone: "good" }] },
    ],
  },
  {
    id: "teen-hallway-fight",
    tag: "School",
    title: "HALLWAY BEEF",
    emoji: "🥊",
    minAge: 13,
    maxAge: 17,
    cooldown: 3,
    text: RIVAL.t("{who_full} shoulder-checked me in the hallway and said something about my mom. A circle of phones is already forming."),
    choices: [
      {
        label: "Fight back",
        emoji: "👊",
        outcomes: [
          { weight: wHid("athleticism"), text: "I won. I'm not proud of it. I'm a little proud of it. Two days' suspension, a lifetime of hallway respect.", effects: [hap(4), ath(2), hp(-2), karma(-2)] },
          { weight: 1.2, text: "I swung, missed and punched a locker. The locker won. The video has two thousand views.", effects: [hp(-4), hap(-6), lks(-1)], tone: "bad" },
        ],
      },
      { label: "Walk away", emoji: "🚶", outcomes: [{ text: "I walked away. Someone yelled 'coward.' A teacher yelled 'thank you.' I'll take the teacher.", effects: [will(4), karma(2), hap(-1)] }] },
      {
        label: "Roast them",
        emoji: "🎤",
        outcomes: [
          { weight: wHid("charisma"), text: RIVAL.t("I roasted {who} so hard the phones turned on {who_him}. {Who_he} changed lockers. Then hallways. Then, I think, personalities."), effects: [hap(7), charm(4), karma(-1)], tone: "good" },
          { weight: 1, text: RIVAL.t("My roast was weak. {who}'s comeback was not. I need new material."), effects: [hap(-5)], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "teen-ditch-friend",
    tag: "Friends",
    title: "THE COOL TABLE",
    emoji: "🪑",
    minAge: 13,
    maxAge: 16,
    once: true,
    text: OLDPAL.t("The popular crowd invited me to sit with them at lunch. One condition: no more hanging out with {who}, my best friend since second grade. Apparently {who_he} 'brings the vibe down.'"),
    choices: [
      { label: "Switch tables", emoji: "😎", outcomes: [{ text: OLDPAL.t("I switched tables. {who} ate alone and pretended to read. The popular kids talked about shoes for forty minutes. I won and lost at the same time."), effects: [charm(3), hap(1), karma(-6), OLDPAL.echo("echo-ditched-friend", [10, 22])], tone: "bad" }] },
      { label: "Stay loyal", emoji: "🤝", outcomes: [{ text: OLDPAL.t("I told the popular crowd 'pass.' {who} and I ate soggy fries and roasted everyone. Undefeated."), effects: [hap(6), karma(4), OLDPAL.meet("bestfriend", { relationship: 85 })], tone: "good" }] },
      {
        label: "Bring my friend along",
        emoji: "➕",
        outcomes: [
          { weight: wHid("charisma"), text: OLDPAL.t("I brought {who} along. Within a week {who_he} was more popular than me. Typical."), effects: [hap(5), karma(3), charm(2), OLDPAL.meet("bestfriend", { relationship: 80 })], tone: "good" },
          { weight: 1, text: "The popular crowd rolled their eyes so hard I heard it. We left together. Their table smells like body spray anyway.", effects: [hap(2), karma(3)] },
        ],
      },
    ],
  },
  {
    id: "teen-tutor-classmate",
    tag: "School",
    title: "THE MUFFIN DEPOSIT",
    emoji: "🧁",
    minAge: 14,
    maxAge: 17,
    once: true,
    when: (c) => c.p.stats.smarts >= 35,
    text: TUTEE.t("{who_full} is failing algebra and asked if I could help. {Who_he} can't pay. {Who_he} brought me a slightly squished muffin as a 'deposit.'"),
    choices: [
      { label: "Tutor them for free", emoji: "📐", outcomes: [{ text: TUTEE.t("Every Tuesday for a semester. {who} passed with a B and cried. I cried. The muffin was stale but symbolic."), effects: [smt(3), karma(6), hap(5), TUTEE.echo("echo-tutee-thanks", [12, 25])], tone: "good" }] },
      { label: "Charge a fair rate", emoji: "💵", outcomes: [{ text: TUTEE.t("I charged a fair rate. {who} paid in installments and resentment. {Who_he} passed. We are not friends."), effects: [cash([50, 200]), smt(2), karma(-1)] }] },
      { label: "Say I'm too busy", emoji: "🙅", outcomes: [{ text: "I said I was too busy, then spent the evening watching videos of strangers cooking pasta.", effects: [hap(-1), karma(-2)] }] },
    ],
  },
  {
    id: "teen-lifeguard",
    tag: "Work",
    title: "DEEP END",
    emoji: "🛟",
    minAge: 15,
    maxAge: 17,
    once: true,
    weight: 6,
    when: (c) => c.p.hidden.athleticism >= 35,
    text: "My summer job as a lifeguard is mostly yelling 'WALK!' But right now a little kid is flailing in the deep end and nobody else has noticed.",
    choices: [
      {
        label: "Dive in",
        emoji: "🏊",
        outcomes: [
          { weight: wHid("athleticism", 15), text: SWIMMER.t("I had the kid out in about four seconds. {Who_he} coughed, cried, then asked if I was a superhero. I said yes."), effects: [hap(12), karma(8), ath(2), flag("lifesaver"), SWIMMER.echo("echo-lifeguard-save", [15, 25])], tone: "good" },
          { weight: 0.5, text: SWIMMER.t("I got the kid out, but swallowed half the pool doing it and threw up on the deck in front of everyone. {Who_he}'s fine. I'm a hero with chlorine breath."), effects: [hap(6), karma(8), hp(-2), flag("lifesaver"), SWIMMER.echo("echo-lifeguard-save", [15, 25])], tone: "good" },
        ],
      },
      { label: "Blow the whistle for help", emoji: "📯", outcomes: [{ text: "I blew the whistle so hard I nearly fainted. The senior lifeguard got the kid. I got a long talk about 'diving in.'", effects: [karma(1), hap(-3)] }] },
    ],
  },
  {
    id: "teen-water-tower",
    tag: "Dare",
    title: "THE WATER TOWER",
    emoji: "🗼",
    minAge: 15,
    maxAge: 17,
    once: true,
    weight: 4,
    text: "My friends dared me to climb the town water tower at night and paint our class year on it. It's very tall. The ladder is very rusty.",
    choices: [
      {
        label: "Climb it",
        emoji: "🧗",
        outcomes: [
          { weight: wHid("athleticism", 20), text: "I made it to the top and painted our year in letters you can see from the highway. I'm a local myth now.", effects: [hap(10), crazy(4), ath(2), flag("towerLegend")], tone: "good" },
          { weight: 1, text: "Halfway up, a sheriff's spotlight found me. I climbed down to a fine and a very long ride home.", effects: [hap(-6), { record: "Trespassing" }], tone: "bad" },
          { weight: 1, text: "A rung snapped. I slid twenty feet and landed in the bushes. Broken wrist, no paint on the tower.", effects: [hp(-10), hap(-5), { disease: "brokenarm" }], tone: "bad" },
          { weight: (c) => (c.p.hidden.athleticism < 25 ? 0.15 : 0.02), text: "The rust gave way near the top.", effects: [{ die: "a fall from the town water tower" }], tone: "major" },
        ],
      },
      { label: "Hold the flashlight", emoji: "🔦", outcomes: [{ text: "I stayed on lookout. When the cops came, I was the only one fast enough to get away.", effects: [hap(3), ath(1)] }] },
      { label: "Go home", emoji: "🏠", outcomes: [{ text: "I went home. Everyone called me lame. Everyone also got arrested. 'Lame' is a compliment when it's coming from a squad car.", effects: [will(3), smt(1)] }] },
    ],
  },
  {
    id: "teen-parking-lot",
    tag: "Family",
    title: "FIRST TIME BEHIND THE WHEEL",
    emoji: "🚗",
    minAge: 15,
    maxAge: 17,
    once: true,
    npc: "parent",
    text: "{npc} took me to an empty parking lot for my first driving lesson. {He} is gripping the 'oh no' handle and hasn't blinked in a while.",
    choices: [
      {
        label: "Floor it",
        emoji: "🏎️",
        outcomes: [
          { weight: 1, text: "I hit the gas instead of the brake. We missed a light pole by the width of a sandwich. {npc} said a word I've never heard {him} say.", effects: [hap(-2), rel(-3), crazy(2)], tone: "bad" },
          { weight: 1, text: "Zero to thirty in a parking lot. {npc} screamed like a teakettle. Most fun I've ever had.", effects: [hap(6), crazy(3)], tone: "good" },
        ],
      },
      { label: "Drive like a grandparent", emoji: "🐢", outcomes: [{ text: "I drove five miles an hour for forty minutes. {npc} fell asleep. I'm counting that as a pass.", effects: [disc(3), rel(4)] }] },
      {
        label: "Try parallel parking",
        emoji: "🅿️",
        outcomes: [
          { weight: wStat("smarts"), text: "Perfect parallel park, first try. {npc} cheered so loudly a pigeon flew into a wall.", effects: [hap(6), smt(1), rel(5)], tone: "good" },
          { weight: 1, text: "I parallel parked on top of the curb. Then sort of off it. Then on it again.", effects: [hap(-3)] },
        ],
      },
    ],
  },
  {
    id: "teen-group-project",
    tag: "School",
    title: "GROUP PROJECT",
    emoji: "📊",
    minAge: 13,
    maxAge: 17,
    cooldown: 3,
    weight: 8,
    text: "Group project. Four people. One of them is me. The other three have stopped answering texts.",
    choices: [
      { label: "Do it all myself", emoji: "😤", outcomes: [{ text: "I did the whole thing at 3 a.m. We got an A. The other three got an A. Life is a scam.", effects: [smt(4), hap(-3), disc(3)] }] },
      {
        label: "Call them out",
        emoji: "📢",
        outcomes: [
          { weight: wHid("charisma"), text: "I listed who did what, with receipts. The teacher graded us separately. Justice smells like highlighter.", effects: [smt(2), hap(5), charm(2)], tone: "good" },
          { weight: 1, text: "I called them out. Now I'm 'dramatic,' and I still did all the work.", effects: [hap(-4)], tone: "bad" },
        ],
      },
      { label: "Also do nothing", emoji: "🫠", outcomes: [{ text: "We all did nothing. We presented a blank slide and called it 'minimalism.' D-minus. Solidarity.", effects: [smt(-2), hap(2), crazy(3)] }] },
    ],
  },
  {
    id: "teen-garage-band",
    tag: "Music",
    title: "MIDNIGHT LASAGNA",
    emoji: "🎸",
    minAge: 14,
    maxAge: 17,
    once: true,
    text: "Two friends and I started a band in a garage. We know three chords between us. We're called Midnight Lasagna and we're not taking questions.",
    choices: [
      {
        label: "Practice every day",
        emoji: "🥁",
        outcomes: [
          { weight: (c) => 0.3 + c.p.hidden.discipline / 30 + (c.p.talent === "Musical" ? 3 : 0), text: "Months of practice later we played the spring fair. A real crowd. A real encore. Midnight Lasagna lives.", effects: [hap(10), charm(3), disc(3), { fame: [0, 2] }, flag("teenBand")], tone: "good" },
          { weight: 1.5, text: "We practiced every day and got exactly two percent better. The neighbors left a noise complaint and a review.", effects: [hap(-2), disc(2)] },
        ],
      },
      { label: "Focus on merch", emoji: "👕", outcomes: [{ text: "We never wrote a song, but our T-shirts sold out at school. We're a fashion brand now. Wear the band you'll never hear.", effects: [cash([50, 300]), smt(1), hap(4)], tone: "good" }] },
      { label: "Quit after one practice", emoji: "🚪", outcomes: [{ text: "I quit after one practice to 'pursue solo projects.' I have no solo projects.", effects: [hap(-1)] }] },
    ],
  },
  {
    id: "teen-viral-video",
    tag: "Social",
    title: "THE GRAPE",
    emoji: "🍇",
    minAge: 13,
    maxAge: 17,
    once: true,
    text: "A video of me failing to catch a grape in my mouth for thirty straight seconds went semi-viral. Ninety thousand views. Strangers are commenting 'legend' and 'why.'",
    choices: [
      {
        label: "Post more",
        emoji: "📹",
        outcomes: [
          { weight: wHid("charisma"), text: "I posted daily. Grapes, cereal, a whole melon. Twenty thousand followers and a manager who is also fifteen.", effects: [hap(8), { followers: [5000, 20000] }, { fame: [2, 6] }, tally("posts")], tone: "good" },
          { weight: 1, text: "My follow-up flopped. Turns out people only wanted the one grape.", effects: [hap(-3), { followers: [200, 1000] }] },
        ],
      },
      { label: "Delete everything", emoji: "🗑️", outcomes: [{ text: "I deleted it. It had already been reposted four thousand times. You can't delete a grape from history.", effects: [hap(-3)] }] },
      { label: "Chase a brand deal", emoji: "🤑", outcomes: [{ text: "A fruit company sent me a free box of grapes. That was the deal. That was the whole deal.", effects: [hap(3), { followers: [1000, 5000] }] }] },
    ],
  },
  {
    id: "teen-skip-school",
    tag: "School",
    title: "BEACH DAY",
    emoji: "🏖️",
    minAge: 14,
    maxAge: 17,
    cooldown: 3,
    text: "My friends are skipping school for the beach. It's sunny. I have a history test. History will still be there tomorrow, technically.",
    choices: [
      {
        label: "Skip",
        emoji: "🩴",
        outcomes: [
          { weight: 2, text: "Sand, sun and a seagull stole my sandwich. Best day ever. The test got moved anyway.", effects: [hap(8), smt(-1)], tone: "good" },
          { weight: 1, text: "The vice principal was at the same beach. On a towel. In a swimsuit. We made eye contact. Detention for everyone.", effects: [hap(-5), smt(-1)], tone: "bad" },
        ],
      },
      { label: "Go to school", emoji: "🏫", outcomes: [{ text: "I took the test in a nearly empty classroom and aced it. The teacher looked at me like I'd come back from a war.", effects: [smt(3), disc(3)], tone: "good" }] },
    ],
  },
  {
    id: "teen-shoplift-dare",
    tag: "Peer Pressure",
    title: "FIVE-FINGER DARE",
    emoji: "🍫",
    minAge: 14,
    maxAge: 17,
    once: true,
    text: "My friends dared me to swipe a candy bar from the gas station. The clerk is watching a soap opera on a tiny TV.",
    choices: [
      {
        label: "Do it",
        emoji: "🫣",
        outcomes: [
          { weight: 2, text: "I walked out with a candy bar and a racing heart. Worst candy bar of my life. Guilt has a flavor.", effects: [hap(1), karma(-5), crazy(3)] },
          { weight: 1, text: "Without looking away from the TV, the clerk said 'Put it back, kid.' I put it back. My friends will never let me forget it.", effects: [hap(-5)], tone: "bad" },
          { weight: 0.5, text: "Security stopped me at the door. My parents had to come get me. A cop gave me a long speech about my 'potential.'", effects: [hap(-8), karma(-3), { record: "Shoplifting" }], tone: "bad" },
        ],
      },
      { label: "Refuse", emoji: "🛑", outcomes: [{ text: "I said no. They called me boring. I'm boring and not in the back of a police car.", effects: [will(3), karma(2)] }] },
      { label: "Secretly pay, then 'steal' it", emoji: "🎭", when: hasCash(2), outcomes: [{ text: "I paid when they weren't looking, then strutted out like a criminal. My friends were in awe. I'm a fraud of a fraud.", effects: [cash(-2), hap(4), smt(2), charm(2)], tone: "good" }] },
    ],
  },
  {
    id: "teen-prom",
    tag: "School",
    title: "PROM",
    emoji: "🪩",
    minAge: 16,
    maxAge: 17,
    once: true,
    weight: 14,
    text: "Prom is coming. The theme is 'Under the Sea,' the tickets cost a fortune, and the gym will smell like a fog machine.",
    choices: [
      {
        label: "Go with a date",
        emoji: "💐",
        outcomes: [
          { weight: (c) => 0.5 + (c.p.stats.looks + c.p.hidden.charisma) / 60, text: "My date and I danced to every song and only stepped on each other three times. Perfect.", effects: [hap(12), charm(2)], tone: "good" },
          { weight: 1, text: "My date spent the night talking to someone else. I bonded with the DJ, who gave me a free keychain.", effects: [hap(-4)], tone: "bad" },
        ],
      },
      { label: "Go with friends", emoji: "🚐", outcomes: [{ text: "Six of us in a rented minivan, dancing in a circle like a strange ancient ritual. Zero romance. Ten out of ten.", effects: [hap(10)], tone: "good" }] },
      {
        label: "Run for prom royalty",
        emoji: "👑",
        outcomes: [
          { weight: wHid("charisma", 20), text: "I won prom royalty. The crown is plastic. The power is real.", effects: [hap(14), charm(5), flag("promRoyalty")], tone: "good" },
          { weight: 2, text: "I lost to a kid who handed out free cookies all week. Bribery wins elections.", effects: [hap(-5), smt(1)], tone: "bad" },
        ],
      },
      { label: "Skip it", emoji: "🍕", outcomes: [{ text: "I skipped prom and ate a whole pizza on the roof. The pizza didn't ditch me for anyone.", effects: [hap(3), will(1)] }] },
    ],
  },
  {
    id: "teen-curfew",
    tag: "Family",
    title: "PAST CURFEW",
    emoji: "🕑",
    minAge: 14,
    maxAge: 17,
    cooldown: 3,
    text: "It's two hours past curfew and I'm on my own porch rehearsing excuses. The porch light is on. That's bad.",
    choices: [
      { label: "Tell the truth", emoji: "😇", outcomes: [{ text: "I told the truth. I lost my phone for a week but gained a strange amount of respect.", effects: [hap(-3), karma(3)] }] },
      {
        label: "Invent a wild excuse",
        emoji: "🦮",
        outcomes: [
          { weight: wHid("charisma"), text: "I said I helped an old man find his lost dog. It was so detailed nobody questioned it. Now I have to maintain a fictional dog.", effects: [hap(3), crazy(2), karma(-2)] },
          { weight: 1.2, text: "I said I got a flat tire. On my bike. Which had been in the garage all night. Grounded.", effects: [hap(-6)], tone: "bad" },
        ],
      },
      {
        label: "Sneak in the window",
        emoji: "🐈‍⬛",
        outcomes: [
          { weight: wHid("athleticism"), text: "In the window and under the covers in thirty seconds flat. Smooth as a cat burglar.", effects: [hap(4), ath(1)] },
          { weight: 1, text: "I knocked over a lamp, a trophy and my own dignity. The light flicked on. Parent, arms crossed.", effects: [hap(-6)], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "teen-gaming-tournament",
    tag: "Gaming",
    title: "THE BRACKET",
    emoji: "🎮",
    minAge: 13,
    maxAge: 17,
    once: true,
    text: "An online gaming tournament has a cash prize. I'm good. I think I'm good. My family says I'm 'good at sitting.'",
    choices: [
      {
        label: "Enter and grind",
        emoji: "⌨️",
        outcomes: [
          { weight: (c) => 0.3 + (c.p.stats.smarts + c.p.hidden.discipline) / 60, text: "I won the whole bracket. My final opponent rage-quit and sent me a crying emoji. The prize money is real.", effects: [cash([200, 1000]), hap(10), { followers: [100, 1000] }], tone: "good" },
          { weight: 1.5, text: "I got knocked out in round one by an eleven-year-old who called me 'grandpa' in the chat.", effects: [hap(-5)], tone: "bad" },
        ],
      },
      { label: "Just watch", emoji: "🍿", outcomes: [{ text: "I watched the finals and said 'I could've done that' forty times. Nobody asked.", effects: [hap(-1)] }] },
    ],
  },
  {
    id: "teen-college-essay",
    tag: "School",
    title: "THE ESSAY",
    emoji: "📄",
    minAge: 17,
    maxAge: 17,
    once: true,
    weight: 12,
    text: "My college essay prompt: 'Describe a challenge you overcame.' My biggest challenge so far was a vending machine that ate my dollar.",
    choices: [
      {
        label: "The vending machine saga",
        emoji: "🥤",
        outcomes: [
          { weight: wStat("smarts"), text: "Six hundred fifty words on resilience and a vending machine. An admissions officer wrote back 'memorable.' I'll take it.", effects: [smt(3), hap(5), flag("strongEssay")], tone: "good" },
          { weight: 1, text: "It was a little too memorable. My counselor read it and stared out the window for a full minute.", effects: [hap(-2)] },
        ],
      },
      { label: "Exaggerate a little", emoji: "🛶", outcomes: [{ text: "I wrote that I survived a shipwreck. It was a pedal boat in a pond. The essay is technically true.", effects: [crazy(3), karma(-2), smt(1)] }] },
      { label: "Write about family", emoji: "🏡", outcomes: [{ text: "I wrote about my family and cried halfway through. It's the best thing I've ever written.", effects: [smt(2), hap(4), karma(2), flag("strongEssay")], tone: "good" }] },
    ],
  },
  {
    id: "teen-mean-teacher",
    tag: "School",
    title: "MARKED",
    emoji: "🍎",
    minAge: 13,
    maxAge: 17,
    cooldown: 4,
    weight: 7,
    text: "My history teacher has decided I'm the class troublemaker. I sneezed during a moment of silence once. Once.",
    choices: [
      {
        label: "Become teacher's pet",
        emoji: "🍏",
        outcomes: [
          { weight: wHid("charisma"), text: "I brought an apple. An actual apple. It worked. We're cool now. I hate myself a little.", effects: [smt(2), hap(2), charm(1)] },
          { weight: 1, text: "I brought an apple. The teacher said 'nice try' and ate it in front of me.", effects: [hap(-3)] },
        ],
      },
      { label: "Rebel", emoji: "🕶️", outcomes: [{ text: "I wore sunglasses in class for a week as a statement. The statement was 'detention.'", effects: [hap(-2), crazy(3)] }] },
      {
        label: "Win them over with work",
        emoji: "📚",
        outcomes: [
          { weight: wStat("smarts"), text: "I wrote an essay so good the teacher read it aloud to the class, then quietly apologized to me. History, rewritten.", effects: [smt(4), hap(5)], tone: "good" },
          { weight: 1, text: "I worked hard. The teacher still doesn't like me. Some people just need a villain.", effects: [smt(2), hap(-2)] },
        ],
      },
    ],
  },
  {
    id: "teen-viral-diet",
    tag: "Health",
    title: "THE SOUP WEEK",
    emoji: "🥬",
    minAge: 14,
    maxAge: 17,
    once: true,
    weight: 6,
    text: "Everyone online is eating nothing but cabbage soup for a week. Apparently my skin is going to 'glow.'",
    choices: [
      { label: "Try it", emoji: "🥣", outcomes: [{ text: "Day three: I glow, but only because I'm sweating. Day four: I'd fight someone for a bread roll. I quit.", effects: [hp(-3), hap(-3), lks(1)], tone: "bad" }] },
      { label: "Eat a sandwich instead", emoji: "🥪", outcomes: [{ text: "I ate a sandwich. I was the only one at school not weepy and slightly green. The sandwich was excellent.", effects: [hp(1), hap(2), will(2)], tone: "good" }] },
    ],
  },
  {
    id: "teen-stick-and-poke",
    tag: "Looks",
    title: "BASEMENT INK",
    emoji: "🖋️",
    minAge: 16,
    maxAge: 17,
    once: true,
    mature: true,
    weight: 5,
    text: "A friend has a sewing needle, some ink and a dream. They're offering me a free homemade tattoo in their basement.",
    choices: [
      {
        label: "A tiny star",
        emoji: "⭐",
        outcomes: [
          { weight: 2, text: "It's a tiny star on my ankle. Slightly lopsided. My parents will never see it, unless I ever wear sandals again.", effects: [lks(1), crazy(3), hap(3)] },
          { weight: 1, text: "It got infected. The star is now a small, angry nebula.", effects: [hp(-5), lks(-2), hap(-3)], tone: "bad" },
        ],
      },
      { label: "My friend's initials", emoji: "🔠", outcomes: [{ text: "I got my friend's initials on my wrist. We stopped being friends four months later. Now I tell people it's a brand.", effects: [crazy(4), hap(-2)] }] },
      { label: "Pass", emoji: "✋", outcomes: [{ text: "I passed. My friend tattooed a smiley face on their own knee. It looks like it's screaming.", effects: [will(2), hp(1)] }] },
    ],
  },
  {
    id: "teen-protest",
    tag: "Social",
    title: "WALKOUT",
    emoji: "🪧",
    minAge: 15,
    maxAge: 17,
    once: true,
    text: "Students are walking out of class to march for the climate. The teachers are pretending not to see. One teacher is marching.",
    choices: [
      { label: "March", emoji: "✊", outcomes: [{ text: "I marched, chanted and made a sign with a pun on it. A local news camera caught me for two seconds. Basically a senator now.", effects: [hap(6), karma(4), charm(2)], tone: "good" }] },
      { label: "Stay in class", emoji: "📖", outcomes: [{ text: "It was me and two other kids learning about ancient trade routes. Also important. Less fun.", effects: [smt(2), hap(-1)] }] },
    ],
  },
  {
    id: "teen-sibling-cover",
    tag: "Family",
    title: "THE ALIBI",
    emoji: "🤫",
    minAge: 13,
    maxAge: 17,
    cooldown: 4,
    npc: "sibling",
    when: ({ npc }) => !!npc && npc.age >= 12 && npc.age <= 25,
    text: "My {role} {npc} snuck out last night, and our parents are asking me if I know anything. {npc} is standing behind them making desperate eyebrow signals.",
    choices: [
      {
        label: "Cover for them",
        emoji: "🛡️",
        outcomes: [
          { weight: wHid("charisma"), text: "I lied so smoothly I nearly believed myself. {npc} owes me forever. I'm keeping receipts.", effects: [rel(15), karma(-1), charm(2)], tone: "good" },
          { weight: 1, text: "My lie fell apart in eleven seconds. Now we're both grounded and {npc} won't speak to me.", effects: [hap(-4), rel(-5)], tone: "bad" },
        ],
      },
      { label: "Tell the truth", emoji: "🗣️", outcomes: [{ text: "I told them everything. {npc} got grounded for a month. Our relationship is now strictly formal.", effects: [karma(2), rel(-15)] }] },
      { label: "Blackmail them", emoji: "🍰", outcomes: [{ text: "I kept quiet in exchange for {npc}'s dessert for a month. Business is business.", effects: [hap(4), rel(-4), crazy(2)] }] },
    ],
  },
  {
    id: "teen-gossip",
    tag: "Friends",
    title: "THE SECRET",
    emoji: "🤐",
    minAge: 13,
    maxAge: 17,
    cooldown: 3,
    weight: 8,
    text: "I overheard a huge secret about a friend in the bathroom. The kind of secret that could end a whole friend group.",
    choices: [
      { label: "Keep it", emoji: "🔐", outcomes: [{ text: "I took it to the grave. Well, to the cafeteria, where I didn't say a word. I'm a vault.", effects: [karma(4), will(2)], tone: "good" }] },
      { label: "Tell one person", emoji: "👂", outcomes: [{ text: "I told one person. By sixth period the whole school knew. 'Just one person' is a lie we all tell ourselves.", effects: [hap(-3), karma(-5), charm(1)], tone: "bad" }] },
      { label: "Warn my friend", emoji: "🫂", outcomes: [{ text: "I quietly told my friend the secret was out there. They hugged me in the stairwell. True friendship smells like floor cleaner.", effects: [karma(5), hap(4)], tone: "good" }] },
    ],
  },
  {
    id: "teen-music-festival",
    tag: "Social",
    title: "FESTIVAL WEEKEND",
    emoji: "🎪",
    minAge: 16,
    maxAge: 17,
    once: true,
    mature: true,
    text: "My friends got tickets to a three-day music festival in a field. My parents think I'm at a 'robotics retreat.'",
    choices: [
      {
        label: "Go",
        emoji: "🎶",
        outcomes: [
          { weight: 2, text: "Three days of music, mud and overpriced corn dogs. I lost my voice, one shoe and all sense of time. Eleven out of ten.", effects: [hap(12), hp(-3), crazy(3), tally("nightsOut")], tone: "good" },
          { weight: 1, text: "It rained for three days. My tent became a pond. I came home pruney and regret-free. Mostly regret-free.", effects: [hp(-6), hap(2)] },
          { weight: 0.5, text: "My parents spotted me on the festival livestream, crowd-surfing. 'Robotics retreat' was not a strong cover story.", effects: [hap(-7)], tone: "bad" },
        ],
      },
      { label: "Actually do robotics", emoji: "🤖", outcomes: [{ text: "I went to an actual robotics retreat. Our robot fell over immediately. I made three nerd friends for life.", effects: [smt(4), hap(3)], tone: "good" }] },
    ],
  },
];

registerEvents(TEEN_EVENTS);
