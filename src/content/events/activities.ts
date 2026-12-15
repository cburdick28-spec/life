// Event pack: activities. Events tied to gym, travel, lottery, casino, surgery, nightlife, licenses...
// All text is original to Lifespan. See CLAUDE.md for the EventDef format.
import { addMoney, count, counter, fmtMoney } from "@/engine/core";
import { registerEvents } from "@/engine/registry";
import { int } from "@/engine/rng";
import type { Ctx, Effect } from "@/engine/types";

const c = (ctx: Ctx, key: string) => counter(ctx.s, key);
const has = (ctx: Ctx, flag: string) => !!ctx.p.flags[flag];
/** Lose up to `amt`, never pushing me into debt. */
const lose = (lo: number, hi: number): Effect => ({ fn: ({ s }) => addMoney(s, -Math.min(Math.max(0, s.player.money), int(s, lo, hi))) });
const pendingJackpot = (ctx: Ctx) => Math.max(0, Number(ctx.p.flags.pendingJackpot) || 0);

registerEvents([
  // ---------------- lottery ----------------
  {
    id: "act-lottery-jackpot",
    manual: true,
    tag: "Lottery",
    title: "JACKPOT",
    emoji: "🎉",
    text: "My hands are shaking. The weekly draw numbers match my ticket. All of them. The prize is {prize}. How do I want it?",
    choices: [
      {
        label: "Lump sum now (60%)",
        emoji: "💰",
        outcomes: [
          {
            text: "I took the lump sum. {lump} landed in my account and I refreshed the banking app forty times.",
            tone: "major",
            effects: [
              { fn: (ctx) => {
                addMoney(ctx.s, Math.round(pendingJackpot(ctx) * 0.6));
                delete ctx.p.flags.pendingJackpot;
              } },
              { stat: "happiness", d: [20, 35] },
            ],
          },
        ],
      },
      {
        label: "Full prize over 20 years",
        emoji: "📆",
        outcomes: [
          {
            text: "I chose the annual payments: {yearly} a year for twenty years. Future me says thanks.",
            tone: "major",
            effects: [
              { fn: (ctx) => {
                const yearly = Math.round(pendingJackpot(ctx) / 20);
                addMoney(ctx.s, yearly);
                ctx.p.flags.annuityAmount = yearly;
                ctx.p.flags.annuityYears = 19;
                delete ctx.p.flags.pendingJackpot;
              } },
              { stat: "happiness", d: [18, 30] },
            ],
          },
        ],
      },
      {
        label: "Lump sum, and give a quarter to charity",
        emoji: "🤝",
        outcomes: [
          {
            text: "I took the lump sum and gave a big chunk to charity. A children's hospital is putting my name on a playground.",
            tone: "major",
            effects: [
              { fn: (ctx) => {
                const lump = Math.round(pendingJackpot(ctx) * 0.6);
                const gift = Math.round(lump * 0.25);
                addMoney(ctx.s, lump - gift);
                count(ctx.s, "donated", gift);
                delete ctx.p.flags.pendingJackpot;
              } },
              { stat: "happiness", d: [22, 35] },
              { hidden: "karma", d: [10, 20] },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "act-lottery-relatives",
    tag: "Lottery",
    title: "LONG-LOST FAMILY",
    emoji: "👪",
    minAge: 18,
    once: true,
    weight: 40,
    when: (ctx) => has(ctx, "jackpotWon") && ctx.p.money > 50_000,
    text: "Ever since my lottery win, 'cousins' I have never met keep calling. One just showed up with a casserole and a business plan.",
    choices: [
      { label: "Hear the pitch", emoji: "👂", outcomes: [
        { weight: 1, text: "I invested in my 'cousin's' artisanal ice business. It melted. All of it.", tone: "bad", effects: [lose(10_000, 60_000), { stat: "happiness", d: [-6, -2] }] },
        { weight: 1, text: "The pitch was a food truck. It's actually doing great and I get free tacos for life.", tone: "good", effects: [{ money: [2_000, 15_000] }, { stat: "happiness", d: [4, 8] }] },
      ] },
      { label: "Change my number", emoji: "📵", outcomes: [
        { text: "I changed my number and moved my mail to a P.O. box. Peace at last.", tone: "neutral", effects: [{ stat: "happiness", d: [2, 5] }] },
      ] },
    ],
  },
  {
    id: "act-lottery-broke",
    tag: "Lottery",
    title: "WHERE DID IT GO",
    emoji: "💸",
    minAge: 18,
    once: true,
    weight: 60,
    when: (ctx) => has(ctx, "jackpotWon") && ctx.p.money < 20_000 && !ctx.p.flags.pendingJackpot && !ctx.p.flags.annuityYears,
    text: "I won the lottery and somehow I'm nearly broke again. A gold-plated hot tub seemed like a good idea at the time.",
    tone: "bad",
    effects: [{ stat: "happiness", d: [-12, -5] }],
  },
  {
    id: "act-lottery-scam",
    tag: "Lottery",
    title: "YOU'RE A WINNER!",
    emoji: "📧",
    minAge: 18,
    cooldown: 6,
    weight: 12,
    when: (ctx) => c(ctx, "lotteryTickets") >= 1,
    text: "An email says I won an international lottery I never entered. I just need to pay a small 'release fee' of $499.",
    choices: [
      { label: "Pay the fee", emoji: "💳", outcomes: [
        { text: "I paid the fee. The 'lottery office' stopped replying. Lesson learned, expensively.", tone: "bad", effects: [lose(499, 499), { stat: "happiness", d: [-6, -3] }, { stat: "smarts", d: [-1, 0] }] },
      ] },
      { label: "Report it as spam", emoji: "🚫", outcomes: [
        { text: "I reported the scam email and felt like a cybersecurity expert.", tone: "good", effects: [{ stat: "smarts", d: [1, 2] }, { stat: "happiness", d: [1, 3] }] },
      ] },
    ],
  },
  {
    id: "act-lottery-ritual",
    tag: "Lottery",
    title: "LUCKY NUMBERS",
    emoji: "🔢",
    minAge: 18,
    cooldown: 8,
    weight: 8,
    when: (ctx) => c(ctx, "lotteryTickets") >= 20,
    text: "I've played the same lucky numbers for years. I just realized they're my old locker combination.",
    tone: "neutral",
    effects: [{ stat: "happiness", d: [-1, 2] }],
  },

  // ---------------- casino ----------------
  {
    id: "act-casino-comp",
    tag: "Casino",
    title: "VIP TREATMENT",
    emoji: "🎩",
    minAge: 18,
    cooldown: 5,
    weight: 12,
    when: (ctx) => c(ctx, "gambles") >= 20,
    text: "The casino host recognized me and offered a free suite for the weekend. 'For our valued guests.'",
    choices: [
      { label: "Accept the suite", emoji: "🛎️", outcomes: [
        { weight: 1, text: "The suite was incredible. I also lost a bit at the tables, which was obviously the plan.", tone: "neutral", effects: [{ stat: "happiness", d: [5, 10] }, lose(500, 4_000), { fn: ({ s }) => void count(s, "gambles") }] },
        { weight: 1, text: "I enjoyed the suite and didn't gamble a cent. The host looked personally betrayed.", tone: "good", effects: [{ stat: "happiness", d: [6, 12] }, { hidden: "willpower", d: [2, 4] }] },
      ] },
      { label: "Decline", emoji: "🙅", outcomes: [
        { text: "I declined. Nothing in a casino is free, especially the free stuff.", tone: "good", effects: [{ hidden: "willpower", d: [1, 3] }] },
      ] },
    ],
  },
  {
    id: "act-gambling-problem",
    tag: "Casino",
    title: "ONE MORE HAND",
    emoji: "🎲",
    minAge: 18,
    cooldown: 4,
    weight: 30,
    when: (ctx) => has(ctx, "gamblingHabit"),
    text: "I caught myself checking slot machine odds at 3 a.m. again. My bank app has started sending me concerned notifications.",
    choices: [
      { label: "Join a support group", emoji: "🫂", outcomes: [
        { weight: (ctx) => 1 + ctx.p.hidden.willpower / 30, text: "I joined a support group. The coffee is terrible, but I haven't gambled in months.", tone: "good", effects: [{ unflag: "gamblingHabit" }, { hidden: "willpower", d: [5, 10] }, { stat: "happiness", d: [3, 7] }] },
        { weight: 1, text: "I went to one meeting, then 'celebrated' at the casino. Not my finest arc.", tone: "bad", effects: [lose(1_000, 8_000), { stat: "happiness", d: [-6, -2] }] },
      ] },
      { label: "I'm due for a big win", emoji: "🎰", outcomes: [
        { weight: 3, text: "I was not, in fact, due for a big win.", tone: "bad", effects: [lose(2_000, 15_000), { stat: "happiness", d: [-8, -3] }, { stat: "health", d: [-3, -1] }] },
        { weight: 1, text: "I won big. Which, honestly, made everything worse long-term.", tone: "neutral", effects: [{ money: [2_000, 12_000] }, { hidden: "willpower", d: [-4, -2] }] },
      ] },
    ],
  },
  {
    id: "act-blackjack-banned",
    tag: "Casino",
    title: "PIT BOSS",
    emoji: "🕴️",
    minAge: 18,
    once: true,
    weight: 15,
    when: (ctx) => c(ctx, "bjWins") >= 12 && Number(ctx.p.flags.bjNet) > 5_000,
    text: "A pit boss pulled me aside. I've been winning a little too consistently at blackjack and they 'just want to chat.'",
    choices: [
      { label: "Play dumb", emoji: "🤷", outcomes: [
        { text: "I acted confused and asked which one the dealer was. They let me go with a free buffet voucher.", tone: "good", effects: [{ stat: "happiness", d: [3, 6] }] },
      ] },
      { label: "Brag about my system", emoji: "😎", outcomes: [
        { text: "I explained my 'system' in detail. They walked me to the door and politely asked me never to return.", tone: "bad", effects: [{ stat: "happiness", d: [-4, 2] }, { flag: "casinoBanned" }] },
      ] },
    ],
  },

  // ---------------- gym / mind & body ----------------
  {
    id: "act-gym-injury",
    tag: "Fitness",
    title: "GYM INJURY",
    emoji: "🤕",
    minAge: 14,
    cooldown: 6,
    weight: (ctx) => (c(ctx, "gymVisits") >= 8 ? 10 : 0),
    text: "I tried to impress the gym regulars by maxing out on the bench press. My shoulder made a sound like a snapped pretzel.",
    tone: "bad",
    effects: [{ stat: "health", d: [-8, -3] }, { stat: "happiness", d: [-4, -1] }],
  },
  {
    id: "act-gym-buddy",
    tag: "Fitness",
    title: "SPOTTER",
    emoji: "🏋️",
    minAge: 16,
    cooldown: 8,
    weight: 10,
    when: (ctx) => c(ctx, "gymVisits") >= 4,
    text: "A regular at my gym offered to be my workout buddy. They are very intense about protein.",
    choices: [
      { label: "Team up", emoji: "🤝", outcomes: [
        { text: "We started training together. I'm stronger, and I've also learned 40 facts about creatine.", tone: "good", effects: [{ addPerson: { role: "friend" } }, { hidden: "athleticism", d: [2, 4] }, { stat: "health", d: [1, 3] }] },
      ] },
      { label: "I train alone", emoji: "🎧", outcomes: [
        { text: "I put my headphones back in. The lone wolf of the cardio section.", tone: "neutral", effects: [{ hidden: "discipline", d: [1, 2] }] },
      ] },
    ],
  },
  {
    id: "act-supplement-pitch",
    tag: "Fitness",
    title: "MIRACLE POWDER",
    emoji: "🧴",
    minAge: 16,
    cooldown: 10,
    weight: 8,
    when: (ctx) => c(ctx, "gymVisits") >= 6,
    text: "A guy at the gym is selling a 'clinically suggested' muscle powder for $200 a tub. His arms are huge, which feels like evidence.",
    choices: [
      { label: "Buy a tub", emoji: "💪", outcomes: [
        { weight: 2, text: "The powder was flavored chalk. Expensive chalk.", tone: "bad", effects: [lose(200, 200), { stat: "health", d: [-2, 0] }] },
        { weight: 1, text: "It actually tasted great and I did feel stronger. Placebo or not, I'll take it.", tone: "good", effects: [lose(200, 200), { hidden: "athleticism", d: [1, 3] }] },
      ] },
      { label: "Pass", emoji: "🙅", outcomes: [{ text: "I passed. My wallet flexed instead.", tone: "neutral", effects: [{ hidden: "willpower", d: [1, 2] }] }] },
    ],
  },
  {
    id: "act-black-belt-mugger",
    tag: "Martial arts",
    title: "DARK ALLEY",
    emoji: "🥋",
    minAge: 16,
    once: true,
    weight: 12,
    when: (ctx) => Number(ctx.p.flags.belt) >= 4,
    text: "Someone tried to snatch my bag on the way home. My martial arts training is screaming at me.",
    choices: [
      { label: "Use my training", emoji: "🥋", outcomes: [
        { weight: (ctx) => 1 + Number(ctx.p.flags.belt || 0) / 2, text: "I disarmed the thief with a move I've practiced a thousand times. Bystanders applauded. I bowed.", tone: "good", effects: [{ stat: "happiness", d: [6, 12] }, { fame: [0, 2] }] },
        { weight: 1, text: "I struck a dramatic pose. The thief ran off with my bag anyway. My form was great though.", tone: "bad", effects: [lose(50, 300), { stat: "happiness", d: [-4, -1] }] },
      ] },
      { label: "Let it go", emoji: "👜", outcomes: [{ text: "I let the bag go. Real masters know when not to fight. Also there were snacks in it.", tone: "neutral", effects: [lose(50, 200)] }] },
    ],
  },
  {
    id: "act-tournament",
    tag: "Martial arts",
    title: "TOURNAMENT",
    emoji: "🏆",
    minAge: 10,
    cooldown: 4,
    weight: 10,
    when: (ctx) => Number(ctx.p.flags.belt) >= 2,
    text: "My martial arts school entered me in a regional tournament.",
    choices: [
      { label: "Compete", emoji: "🥋", outcomes: [
        { weight: (ctx) => 1 + ctx.p.hidden.athleticism / 40, text: "I won my division! The trophy is taller than my little cousin.", tone: "good", effects: [{ stat: "happiness", d: [8, 14] }, { hidden: "athleticism", d: [1, 3] }, { flag: "tournamentWin" }] },
        { weight: 1, text: "I lost in the first round to a kid half my size. Humbling.", tone: "bad", effects: [{ stat: "happiness", d: [-5, -2] }, { hidden: "discipline", d: [1, 2] }] },
      ] },
      { label: "Sit this one out", emoji: "🪑", outcomes: [{ text: "I cheered from the bleachers with a foam finger.", tone: "neutral", effects: [{ stat: "happiness", d: [1, 3] }] }] },
    ],
  },
  {
    id: "act-retreat",
    tag: "Mind",
    title: "SILENT RETREAT",
    emoji: "🏞️",
    minAge: 18,
    cooldown: 10,
    weight: 10,
    when: (ctx) => c(ctx, "meditations") >= 5,
    text: "My meditation group invited me to a ten-day silent retreat in the mountains. No phones. No talking. No snacks after noon.",
    choices: [
      { label: "Go", emoji: "🧘", outcomes: [
        { weight: 2, text: "Ten days of silence. I came back calmer than a lake at dawn. I also forgot my own email password.", tone: "good", effects: [{ hidden: "karma", d: [4, 8] }, { hidden: "willpower", d: [3, 6] }, { stat: "happiness", d: [6, 12] }, { fn: ({ p }) => { p.stress = Math.max(0, (Number.isFinite(p.stress) ? p.stress : 0) - 25); } }] },
        { weight: 1, text: "I lasted two days before I whispered to a squirrel and got sent home.", tone: "neutral", effects: [{ stat: "happiness", d: [-2, 3] }] },
      ] },
      { label: "Decline", emoji: "📱", outcomes: [{ text: "Ten days without my phone? I'm enlightened enough, thanks.", tone: "neutral", effects: [] }] },
    ],
  },
  {
    id: "act-library-fine",
    tag: "Library",
    title: "OVERDUE",
    emoji: "📕",
    minAge: 8,
    cooldown: 8,
    weight: 8,
    when: (ctx) => c(ctx, "booksRead") >= 4,
    text: "The library sent a stern letter. A book I borrowed years ago is VERY overdue.",
    choices: [
      { label: "Return it and pay", emoji: "📚", outcomes: [{ text: "I paid the fine. The librarian forgave me with her eyes.", tone: "good", effects: [lose(5, 40), { hidden: "karma", d: [1, 3] }] }] },
      { label: "Pretend I moved", emoji: "🕵️", outcomes: [{ text: "I ignored the letter. I now avoid that street entirely.", tone: "bad", effects: [{ hidden: "karma", d: [-3, -1] }] }] },
    ],
  },
  {
    id: "act-diet-relapse",
    tag: "Diet",
    title: "CHEAT DAY",
    emoji: "🍕",
    minAge: 13,
    cooldown: 3,
    weight: 12,
    when: (ctx) => !!ctx.p.flags.diet,
    text: (ctx) => `I've been doing ${String(ctx.p.flags.diet)} for months. A whole pizza is calling my name.`,
    choices: [
      { label: "Stay strong", emoji: "🥦", outcomes: [
        { weight: (ctx) => 1 + ctx.p.hidden.willpower / 40, text: "I resisted. I ate a sad carrot and felt powerful.", tone: "good", effects: [{ stat: "health", d: [1, 3] }, { hidden: "willpower", d: [1, 3] }] },
        { weight: 1, text: "I resisted for eleven minutes. Then the pizza won.", tone: "neutral", effects: [{ stat: "happiness", d: [2, 5] }, { unflag: "diet" }] },
      ] },
      { label: "Cheat day!", emoji: "🍕", outcomes: [{ text: "I ate the entire pizza in one sitting. No regrets. Minor regrets.", tone: "neutral", effects: [{ stat: "happiness", d: [4, 8] }, { stat: "health", d: [-2, 0] }] }] },
    ],
  },

  // ---------------- looks / surgery ----------------
  {
    id: "act-surgery-regret",
    tag: "Looks",
    title: "MIRROR, MIRROR",
    emoji: "🪞",
    minAge: 18,
    cooldown: 6,
    weight: 12,
    when: (ctx) => c(ctx, "surgeries") >= 1 && typeof ctx.p.flags.lastSurgery === "string",
    text: (ctx) => `I keep staring at my ${String(ctx.p.flags.lastSurgery).toLowerCase()} in the mirror. Was it worth it?`,
    choices: [
      { label: "I love it", emoji: "😍", outcomes: [{ text: "I decided I love it. Confidence is the best procedure.", tone: "good", effects: [{ stat: "happiness", d: [3, 7] }] }] },
      { label: "I miss the old me", emoji: "😔", outcomes: [{ text: "I found an old photo and felt a pang for my old face. It was a good face.", tone: "bad", effects: [{ stat: "happiness", d: [-6, -2] }] }] },
    ],
  },
  {
    id: "act-surgery-unrecognized",
    tag: "Looks",
    title: "WHO ARE YOU?",
    emoji: "🫥",
    minAge: 18,
    once: true,
    weight: 15,
    npc: "parent",
    when: (ctx) => c(ctx, "surgeries") >= 3,
    text: "My {role} {npc} walked right past me at the grocery store. After all my procedures, {he} didn't recognize me.",
    choices: [
      { label: "Say hello", emoji: "👋", outcomes: [{ text: "{npc} screamed, then laughed, then cried a little. We got coffee.", tone: "neutral", effects: [{ rel: [2, 6] }, { stat: "happiness", d: [-1, 3] }] }] },
      { label: "Let it go", emoji: "🚶", outcomes: [{ text: "I let {npc} walk past. It felt like a scene from a spy movie, but sadder.", tone: "bad", effects: [{ rel: [-6, -2] }, { stat: "happiness", d: [-5, -2] }] }] },
    ],
  },
  {
    id: "act-surgery-addict",
    tag: "Looks",
    title: "JUST ONE MORE",
    emoji: "💉",
    minAge: 18,
    cooldown: 5,
    weight: 15,
    when: (ctx) => c(ctx, "surgeries") >= 5,
    text: "My surgeon gently suggested that maybe, possibly, I should take a break from procedures.",
    choices: [
      { label: "Take the advice", emoji: "🛑", outcomes: [{ text: "I'm taking a year off from surgery. My face says thank you.", tone: "good", effects: [{ stat: "health", d: [2, 5] }, { hidden: "willpower", d: [2, 4] }] }] },
      { label: "Find a new surgeon", emoji: "🔍", outcomes: [{ text: "I found a surgeon who never says no. That's probably a red flag.", tone: "bad", effects: [{ stat: "happiness", d: [-2, 3] }, { hidden: "willpower", d: [-3, -1] }] }] },
    ],
  },
  {
    id: "act-hair-dye-disaster",
    tag: "Looks",
    title: "HAIR DAY",
    emoji: "🎨",
    minAge: 10,
    cooldown: 8,
    weight: 8,
    when: (ctx) => c(ctx, "hairChanges") >= 2,
    text: "I tried to touch up my hair color at home. The box said 'Sunset Blonde.' My hair says 'traffic cone.'",
    tone: "bad",
    effects: [{ stat: "looks", d: [-3, -1] }, { stat: "happiness", d: [-3, 0] }],
  },
  {
    id: "act-botch-lawsuit",
    tag: "Looks",
    title: "MALPRACTICE?",
    emoji: "⚖️",
    minAge: 18,
    once: true,
    weight: 25,
    when: (ctx) => Number(ctx.p.flags.botchedSurgeries) >= 1,
    text: "A lawyer saw my botched surgery photos and thinks I have a case against the clinic.",
    choices: [
      { label: "Sue the clinic", emoji: "⚖️", outcomes: [
        { weight: 1, text: "We settled out of court. The clinic paid up and I signed a very long document.", tone: "good", effects: [{ money: [15_000, 80_000] }, { stat: "happiness", d: [4, 8] }] },
        { weight: 1, text: "The judge pointed to the waiver I signed. I lost, and I owe the lawyer.", tone: "bad", effects: [lose(2_000, 10_000), { stat: "happiness", d: [-6, -2] }] },
      ] },
      { label: "Move on", emoji: "🌱", outcomes: [{ text: "I let it go. Life is too short to spend it in a courtroom.", tone: "neutral", effects: [{ hidden: "karma", d: [1, 3] }] }] },
    ],
  },

  // ---------------- nightlife ----------------
  {
    id: "act-hangover",
    tag: "Nightlife",
    title: "THE MORNING AFTER",
    emoji: "🥴",
    minAge: 18,
    cooldown: 3,
    mature: true,
    weight: (ctx) => (c(ctx, "nightsOut") >= 3 ? 10 : 0),
    text: "I woke up with a pounding headache, one shoe and a receipt for 14 mozzarella sticks.",
    tone: "bad",
    effects: [{ stat: "health", d: [-4, -1] }, { stat: "happiness", d: [-3, 1] }],
  },
  {
    id: "act-mystery-tattoo",
    tag: "Nightlife",
    title: "INK",
    emoji: "🐬",
    minAge: 18,
    once: true,
    weight: 30,
    when: (ctx) => has(ctx, "mysteryTattoo"),
    text: "The dolphin tattoo from that bar crawl is still on my ankle. It's grown on me. Or it's growing on me. Hard to tell.",
    choices: [
      { label: "Laser it off", emoji: "🔦", outcomes: [{ text: "Tattoo removal hurt more than getting it. Goodbye, dolphin.", tone: "neutral", effects: [lose(400, 1_200), { unflag: "mysteryTattoo" }, { stat: "health", d: [-2, 0] }] }] },
      { label: "Embrace the dolphin", emoji: "🐬", outcomes: [{ text: "I named the dolphin Kevin. Kevin and I are a team now.", tone: "good", effects: [{ stat: "happiness", d: [3, 6] }] }] },
    ],
  },
  {
    id: "act-viral-dance",
    tag: "Nightlife",
    title: "CAUGHT ON CAMERA",
    emoji: "📹",
    minAge: 18,
    cooldown: 8,
    weight: 8,
    when: (ctx) => c(ctx, "nightsOut") >= 5,
    text: "A video of me doing the worm at a club is making the rounds online. My boss has definitely seen it.",
    choices: [
      { label: "Own it", emoji: "🕺", outcomes: [{ text: "I posted a slow-motion remix myself. People love it.", tone: "good", effects: [{ followers: [200, 3_000] }, { fame: [0, 3] }, { stat: "happiness", d: [3, 7] }] }] },
      { label: "Ask for it to come down", emoji: "🙏", outcomes: [{ text: "I asked nicely and it came down. The internet never forgets, but at least it's quieter.", tone: "neutral", effects: [{ stat: "happiness", d: [-2, 2] }] }] },
    ],
  },
  {
    id: "act-karaoke-scout",
    tag: "Nightlife",
    title: "DISCOVERED?",
    emoji: "🎤",
    minAge: 18,
    once: true,
    weight: 25,
    when: (ctx) => has(ctx, "karaokeStar"),
    text: "A woman in sunglasses approached me after karaoke night. She says she runs a talent agency and I have 'the voice.'",
    choices: [
      { label: "Take her card", emoji: "📇", outcomes: [
        { weight: 1, text: "The agency was real! They booked me to sing at a car dealership grand opening. It's a start.", tone: "good", effects: [{ money: [300, 1_500] }, { fame: [1, 4] }, { stat: "happiness", d: [5, 10] }] },
        { weight: 1, text: "The 'agency' wanted $900 for headshots up front. I walked away.", tone: "neutral", effects: [{ stat: "smarts", d: [0, 2] }] },
      ] },
      { label: "I sing for me", emoji: "🎶", outcomes: [{ text: "I told her karaoke is my sacred hobby. She respected that.", tone: "neutral", effects: [{ stat: "happiness", d: [2, 4] }] }] },
    ],
  },

  // ---------------- travel ----------------
  {
    id: "act-souvenir-customs",
    tag: "Travel",
    title: "CUSTOMS",
    emoji: "🛃",
    minAge: 18,
    cooldown: 6,
    weight: 10,
    when: (ctx) => c(ctx, "vacations") >= 1,
    text: (ctx) => `Coming home from ${String(ctx.p.flags.lastVacation ?? "my trip")}, a customs officer pulled a suspiciously large souvenir out of my bag.`,
    choices: [
      { label: "Explain calmly", emoji: "🧘", outcomes: [
        { weight: 3, text: "It was a decorative gourd. The officer let me go after a long, confused look.", tone: "neutral", effects: [{ stat: "happiness", d: [-1, 2] }] },
        { weight: 1, text: "Turns out the souvenir wasn't allowed. They confiscated it and fined me.", tone: "bad", effects: [lose(100, 600)] },
      ] },
      { label: "Panic", emoji: "😰", outcomes: [{ text: "I panicked and got the full search. Three hours. The gourd was fine.", tone: "bad", effects: [{ stat: "happiness", d: [-5, -2] }] }] },
    ],
  },
  {
    id: "act-travel-postcard",
    tag: "Travel",
    title: "POSTCARD",
    emoji: "💌",
    minAge: 19,
    cooldown: 5,
    weight: 8,
    npc: "friend",
    when: (ctx) => c(ctx, "vacations") >= 2,
    text: "I found a postcard I wrote to my friend {npc} during a trip and never mailed.",
    choices: [
      { label: "Mail it now", emoji: "📮", outcomes: [{ text: "I mailed it years late. {npc} called me laughing and we talked for an hour.", tone: "good", effects: [{ rel: [5, 10] }, { stat: "happiness", d: [2, 5] }] }] },
      { label: "Keep it", emoji: "📦", outcomes: [{ text: "I kept the postcard in a drawer of things I mean to do someday.", tone: "neutral", effects: [] }] },
    ],
  },
  {
    id: "act-homesick",
    tag: "Expat",
    title: "HOMESICK",
    emoji: "🏠",
    minAge: 18,
    cooldown: 6,
    weight: 12,
    when: (ctx) => c(ctx, "emigrations") >= 1 && typeof ctx.p.flags.homeCountry === "string" && ctx.p.flags.homeCountry !== ctx.p.country,
    text: "I found a store that sells snacks from back home and nearly cried in the aisle.",
    choices: [
      { label: "Buy the whole shelf", emoji: "🛒", outcomes: [{ text: "I bought everything. I'll ration it like treasure.", tone: "good", effects: [lose(50, 150), { stat: "happiness", d: [4, 8] }] }] },
      { label: "Embrace my new home", emoji: "🌍", outcomes: [{ text: "I tried a local snack instead. It was weird. I loved it. Growth.", tone: "good", effects: [{ stat: "happiness", d: [2, 5] }, { stat: "smarts", d: [0, 1] }] }] },
    ],
  },
  {
    id: "act-language-blunder",
    tag: "Expat",
    title: "LOST IN TRANSLATION",
    emoji: "🗣️",
    minAge: 18,
    cooldown: 8,
    weight: 10,
    when: (ctx) => c(ctx, "emigrations") >= 1,
    text: "I confidently ordered dinner in the local language. The waiter brought me a single raw onion and a candle.",
    tone: "neutral",
    effects: [{ stat: "happiness", d: [-1, 3] }, { stat: "smarts", d: [0, 1] }],
  },

  // ---------------- licenses ----------------
  {
    id: "act-fender-bender",
    tag: "Driving",
    title: "FENDER BENDER",
    emoji: "🚙",
    minAge: 16,
    cooldown: 7,
    weight: 8,
    when: (ctx) => ctx.p.driversLicense,
    text: "I bumped into another car in a parking lot at about two miles an hour. The other driver is getting out.",
    choices: [
      { label: "Apologize and swap info", emoji: "🤝", outcomes: [{ text: "We swapped info. My insurance went up, but my karma is spotless.", tone: "neutral", effects: [lose(200, 900), { hidden: "karma", d: [1, 3] }] }] },
      { label: "Blame the parking lot", emoji: "😤", outcomes: [
        { weight: 1, text: "I gave a passionate speech about bad parking lot design. The other driver just took a photo of my plate.", tone: "bad", effects: [lose(500, 1_500), { hidden: "karma", d: [-3, -1] }] },
        { weight: 1, text: "Somehow my speech worked. They apologized to ME.", tone: "good", effects: [{ stat: "happiness", d: [2, 5] }] },
      ] },
    ],
  },
  {
    id: "act-charter-flight",
    tag: "Aviation",
    title: "SIDE GIG",
    emoji: "🛩️",
    minAge: 18,
    cooldown: 4,
    weight: 10,
    when: (ctx) => has(ctx, "pilotLicense") && !ctx.p.prison,
    text: "A rich family needs a pilot to fly them to their lake house this weekend. They heard I'm licensed.",
    choices: [
      { label: "Fly them", emoji: "✈️", outcomes: [
        { weight: 4, text: "Smooth flight, perfect landing. They tipped me like I was a rock star.", tone: "good", effects: [{ money: [1_500, 6_000] }, { stat: "happiness", d: [3, 7] }] },
        { weight: 1, text: "Turbulence made the family's dog throw up on the father. They paid me, but nobody spoke.", tone: "neutral", effects: [{ money: [500, 1_500] }] },
      ] },
      { label: "Not my thing", emoji: "🙅", outcomes: [{ text: "I passed. I fly for the love of the sky, not for rich people's dogs.", tone: "neutral", effects: [] }] },
    ],
  },
  {
    id: "act-boat-rescue",
    tag: "Boating",
    title: "MAYDAY",
    emoji: "🛟",
    minAge: 16,
    once: true,
    weight: 15,
    when: (ctx) => has(ctx, "boatLicense"),
    text: "While out on the water, I spotted a stranded kayaker waving frantically.",
    choices: [
      { label: "Rescue them", emoji: "🚤", outcomes: [{ text: "I pulled the kayaker aboard and towed their kayak in. The local paper called me a hero.", tone: "good", effects: [{ hidden: "karma", d: [5, 10] }, { fame: [1, 3] }, { stat: "happiness", d: [6, 12] }] }] },
      { label: "Radio the coast guard", emoji: "📻", outcomes: [{ text: "I radioed for help and stayed nearby until the coast guard arrived. Textbook.", tone: "good", effects: [{ hidden: "karma", d: [3, 6] }, { stat: "happiness", d: [3, 6] }] }] },
    ],
  },

  // ---------------- doctor ----------------
  {
    id: "act-medical-bill",
    tag: "Health",
    title: "BILLING ERROR",
    emoji: "🧾",
    minAge: 18,
    cooldown: 6,
    weight: 10,
    when: (ctx) => c(ctx, "doctorVisits") >= 2 && ctx.p.money > 0,
    text: `A medical bill arrived charging me for a procedure called 'Elbow Recalibration.' I have never had my elbow recalibrated. The total is ${fmtMoney(1_800)}.`,
    choices: [
      { label: "Fight it", emoji: "📞", outcomes: [
        { weight: (ctx) => 1 + ctx.p.stats.smarts / 50, text: "I spent four hours on hold and got the charge removed. Victory tastes like elevator music.", tone: "good", effects: [{ stat: "happiness", d: [2, 5] }, { stat: "health", d: [-1, 0] }] },
        { weight: 1, text: "I fought it and lost. Apparently my elbow is now officially recalibrated.", tone: "bad", effects: [lose(1_800, 1_800)] },
      ] },
      { label: "Just pay it", emoji: "💳", outcomes: [{ text: "I paid it. My elbow feels the same.", tone: "bad", effects: [lose(1_800, 1_800)] }] },
    ],
  },
  {
    id: "act-witch-curse",
    tag: "Health",
    title: "THE CURSE",
    emoji: "🦴",
    minAge: 18,
    once: true,
    weight: 20,
    when: (ctx) => c(ctx, "witchVisits") >= 1,
    text: "The witch doctor I visited sent me a strongly worded note: I forgot to pay for 'the extra chant.' Otherwise, the curse stays.",
    choices: [
      { label: "Pay for the chant", emoji: "💵", outcomes: [{ text: "I paid. A pigeon delivered a receipt. I feel lighter, somehow.", tone: "neutral", effects: [lose(50, 150), { hidden: "karma", d: [1, 3] }] }] },
      { label: "Curses aren't real", emoji: "🙄", outcomes: [
        { weight: 2, text: "Nothing happened. Curses aren't real. Probably.", tone: "neutral", effects: [] },
        { weight: 1, text: "The next day I stubbed my toe, lost my keys and got rained on. Coincidence. Totally.", tone: "bad", effects: [{ stat: "happiness", d: [-6, -2] }, { stat: "health", d: [-3, -1] }] },
      ] },
    ],
  },
  {
    id: "act-blood-thanks",
    tag: "Health",
    title: "THANK YOU",
    emoji: "🩸",
    minAge: 18,
    once: true,
    weight: 20,
    when: (ctx) => c(ctx, "bloodDonations") >= 3,
    text: "The blood bank sent me a letter: my donations helped a kid get through surgery. The kid drew me a picture of a vampire giving a thumbs-up.",
    tone: "good",
    effects: [{ stat: "happiness", d: [6, 12] }, { hidden: "karma", d: [3, 6] }],
  },
]);
