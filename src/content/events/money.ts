// Event pack: money. Windfalls, scams, audits, bad investments, landlord drama.
// Amounts that scale with the player are computed in `when` and stored in ctx.vars, so the text
// and the effect always agree. Every money helper here guards against NaN.
import { addStat, clamp, count, fmtMoney } from "@/engine/core";
import { registerEvents } from "@/engine/registry";
import { int, nextRaw } from "@/engine/rng";
import type { Ctx, EventDef } from "@/engine/types";
import { addStress, fin, gain, incomeOf, karmaLuck, pay, roundNice, wealthOf } from "@/engine/systems/money";
import { ensureMarket, portfolioValue, sellStock } from "@/engine/systems/market";

/** Store a money amount in vars (number + formatted text). */
function setAmt(ctx: Ctx, key: string, n: number) {
  const v = Math.max(1, roundNice(fin(n, 1)));
  ctx.vars[key] = v;
  ctx.vars[`${key}Text`] = fmtMoney(v);
  return v;
}
const amt = (ctx: Ctx, key: string) => Math.max(0, Math.round(fin(ctx.vars[key])));
const earn = (key: string) => (ctx: Ctx) => {
  gain(ctx.s, amt(ctx, key));
};
const spend = (key: string) => (ctx: Ctx) => {
  pay(ctx.s, Math.min(amt(ctx, key), Math.max(0, Math.floor(fin(ctx.s.player.money)))));
};
const luck = (ctx: Ctx) => karmaLuck(ctx.s);
const hasKind = (ctx: Ctx, kind: string) => ctx.s.assets.some((a) => a.kind === kind);
const w = (ctx: Ctx) => wealthOf(ctx.s);

const EVENTS: EventDef[] = [
  // ───────── passive (logged straight to the journal) ─────────
  {
    id: "money-found-twenty",
    tag: "Money",
    emoji: "💵",
    minAge: 6,
    weight: (ctx) => 6 * luck(ctx),
    cooldown: 8,
    text: "I found a crumpled $20 bill in an old jacket. Past me finally did something useful.",
    effects: [{ money: 20 }, { stat: "happiness", d: [1, 3] }],
    tone: "good",
  },
  {
    id: "money-couch-coins",
    tag: "Money",
    emoji: "🛋️",
    minAge: 4,
    maxAge: 14,
    weight: 5,
    once: true,
    text: "I dug through the couch cushions and found $3.75, a single earring, and a fry of unknown age.",
    effects: [{ money: 4 }],
  },
  {
    id: "money-dog-ate-cash",
    tag: "Money",
    emoji: "🐕",
    minAge: 6,
    maxAge: 15,
    weight: 3,
    once: true,
    when: (ctx) => fin(ctx.p.money) >= 15,
    text: "The family dog ate my birthday money. I watched the evidence leave the dog over the next two days.",
    effects: [{ money: -15 }, { stat: "happiness", d: [-3, -1] }],
    tone: "bad",
  },
  {
    id: "money-tax-refund",
    tag: "Money",
    emoji: "🧾",
    minAge: 19,
    weight: (ctx) => (ctx.p.career ? 5 * luck(ctx) : 0),
    cooldown: 4,
    when: (ctx) => {
      setAmt(ctx, "refund", Math.max(150, incomeOf(ctx.p) * (0.01 + nextRaw(ctx.s) * 0.03)));
      return !!ctx.p.career;
    },
    text: "I got a {refundText} tax refund. I'm choosing to believe it's not a clerical error.",
    effects: [{ fn: earn("refund") }, { stat: "happiness", d: [1, 4] }],
    tone: "good",
  },
  {
    id: "money-unclaimed",
    tag: "Money",
    emoji: "🏛️",
    minAge: 20,
    weight: (ctx) => 2 * luck(ctx),
    once: true,
    when: (ctx) => {
      setAmt(ctx, "found", int(ctx.s, 80, 4000) * w(ctx));
      return true;
    },
    text: "A government website said I had unclaimed money. I braced for a scam. It was real: {foundText} from a deposit I forgot about in 2009.",
    effects: [{ fn: earn("found") }],
    tone: "good",
  },
  {
    id: "money-subscriptions",
    tag: "Money",
    emoji: "📺",
    minAge: 20,
    weight: 4,
    cooldown: 10,
    when: (ctx) => fin(ctx.p.money) > 300,
    text: "I audited my subscriptions and found I'd been paying for three streaming services, a meal kit, and a dating app for horses.",
    effects: [{ money: -240 }, { stat: "smarts", d: [0, 2] }],
    tone: "bad",
  },
  {
    id: "money-parking-tickets",
    tag: "Money",
    emoji: "🅿️",
    minAge: 17,
    weight: (ctx) => (hasKind(ctx, "car") ? 5 : 0),
    cooldown: 5,
    when: (ctx) => {
      setAmt(ctx, "fines", int(ctx.s, 120, 900));
      return hasKind(ctx, "car") && fin(ctx.p.money) > 0;
    },
    text: "I discovered a stack of parking tickets I don't remember earning. {finesText}, gone. The city sends its regards.",
    effects: [{ fn: spend("fines") }, { stat: "happiness", d: [-3, -1] }],
    tone: "bad",
  },
  {
    id: "money-extreme-coupons",
    tag: "Money",
    emoji: "✂️",
    minAge: 22,
    weight: 2,
    once: true,
    text: "I got into extreme couponing. I saved about $300 and now own 140 rolls of toilet paper and a sense of purpose.",
    effects: [{ money: 300 }, { stat: "happiness", d: [1, 3] }],
  },
  {
    id: "money-sweepstakes",
    tag: "Money",
    emoji: "📻",
    minAge: 16,
    weight: (ctx) => 2 * luck(ctx),
    cooldown: 15,
    when: (ctx) => {
      setAmt(ctx, "prize", int(ctx.s, 500, 5000));
      return true;
    },
    text: "I was caller number nine on a radio sweepstakes. Prize: {prizeText} and a branded fanny pack I will wear with pride.",
    effects: [{ fn: earn("prize") }, { stat: "happiness", d: [3, 7] }],
    tone: "good",
  },
  {
    id: "money-bank-error",
    tag: "Money",
    emoji: "🏦",
    minAge: 18,
    weight: 3,
    once: true,
    when: (ctx) => fin(ctx.p.money) > 100,
    text: "The bank deposited an extra $5,000 in my account by mistake, noticed two days later, took it back, and charged me a $35 'correction fee'.",
    effects: [{ money: -35 }, { stat: "happiness", d: [-4, -1] }],
    tone: "bad",
  },
  {
    id: "money-car-ding",
    tag: "Money",
    emoji: "🚗",
    minAge: 17,
    weight: (ctx) => (hasKind(ctx, "car") ? 3 : 0),
    cooldown: 6,
    when: (ctx) => hasKind(ctx, "car"),
    text: "Someone dinged my car in a parking lot and left a note that just said 'sorry'. No name. No number. Just vibes.",
    effects: [
      {
        fn: (ctx) => {
          const car = ctx.s.assets.find((a) => a.kind === "car");
          if (car) car.condition = clamp(car.condition - int(ctx.s, 3, 8));
        },
      },
      { stat: "happiness", d: [-2, 0] },
    ],
  },
  {
    id: "money-jewelry-stolen",
    tag: "Money",
    emoji: "🦹",
    minAge: 18,
    weight: (ctx) => (hasKind(ctx, "jewelry") ? 2 / luck(ctx) : 0),
    cooldown: 10,
    when: (ctx) => {
      const j = ctx.s.assets.filter((a) => a.kind === "jewelry" && a.value >= 500);
      if (!j.length) return false;
      const it = j[int(ctx.s, 0, j.length - 1)];
      ctx.vars.assetId = it.id;
      ctx.vars.item = it.name.toLowerCase();
      ctx.vars.payout = it.meta.insured ? Math.round(it.value * 0.9) : 0;
      ctx.vars.tail = it.meta.insured ? ` Insurance paid ${fmtMoney(Math.round(it.value * 0.9))}.` : " It wasn't insured. I'm now an expert in deadbolts.";
      return true;
    },
    text: "Someone broke in while I was out and stole my {item}. They left the TV, which honestly felt personal.{tail}",
    effects: [
      {
        fn: (ctx) => {
          ctx.s.assets = ctx.s.assets.filter((a) => a.id !== String(ctx.vars.assetId));
          gain(ctx.s, amt(ctx, "payout"));
        },
      },
      { stat: "happiness", d: [-8, -3] },
    ],
    tone: "bad",
  },

  // ───────── choices (popups) ─────────
  {
    id: "money-mystery-inheritance",
    tag: "Money",
    title: "THE WILL",
    emoji: "📜",
    minAge: 18,
    weight: (ctx) => 2 * luck(ctx),
    once: true,
    when: (ctx) => {
      setAmt(ctx, "estate", (5000 + nextRaw(ctx.s) * nextRaw(ctx.s) * 400_000) * w(ctx) * luck(ctx));
      setAmt(ctx, "fees", int(ctx.s, 800, 4000));
      return true;
    },
    text: "A lawyer called: a great-aunt I'd never heard of named me in her will. He said the words 'estate' and 'complicated' in the same breath.",
    choices: [
      {
        label: "Claim it",
        emoji: "✍️",
        outcomes: [
          { weight: (ctx) => 3 * luck(ctx), text: "It was real. I inherited {estateText}. I'm wearing black for her, even though I'd never met her.", effects: [{ fn: earn("estate") }, { stat: "happiness", d: [5, 12] }], tone: "good" },
          { weight: 2, text: "I inherited her house plant collection and her parrot, who only knows swear words. And {feesText} in lawyer fees.", effects: [{ fn: spend("fees") }, { stat: "happiness", d: [-2, 4] }] },
          { weight: 1, text: "She left me a timeshare. A timeshare. I paid {feesText} just to give it back.", effects: [{ fn: spend("fees") }, { stat: "happiness", d: [-6, -2] }], tone: "bad" },
        ],
      },
      { label: "Hang up. Sounds like a scam.", emoji: "📵", outcomes: [{ text: "I hung up. I'll never know. That's fine. That's totally fine." }] },
    ],
  },
  {
    id: "money-crypto-bro",
    tag: "Money",
    title: "TO THE MOON",
    emoji: "🚀",
    minAge: 18,
    weight: 5,
    cooldown: 6,
    npc: "anyfriend",
    when: (ctx) => {
      setAmt(ctx, "stake", Math.min(Math.max(100, fin(ctx.p.money) * 0.2), 50_000));
      return fin(ctx.p.money) >= 200;
    },
    text: "{npc} cornered me at a party to pitch a coin called $GRAVY. \"It's basically guaranteed,\" {he} said, which is what people say right before it isn't.",
    choices: [
      {
        label: "Buy in (20% of my cash)",
        emoji: "🪙",
        outcomes: [
          {
            weight: (ctx) => 1 * luck(ctx),
            text: "$GRAVY went up 800%. I cashed out like a genius and now I won't shut up about it.",
            effects: [{ fn: (ctx) => gain(ctx.s, amt(ctx, "stake") * 7) }, { stat: "happiness", d: [6, 12] }, { rel: 8 }],
            tone: "good",
          },
          {
            weight: 3,
            text: "The founders vanished with everyone's money and a yacht. I lost {stakeText}. {npc} says we're 'still early'.",
            effects: [{ fn: spend("stake") }, { stat: "happiness", d: [-8, -3] }, { rel: -10 }, { fn: (ctx) => addStress(ctx.s, 6) }],
            tone: "bad",
          },
          { weight: 1, text: "It went sideways for a year. I sold at break-even and felt nothing.", effects: [] },
        ],
      },
      { label: "Politely decline", emoji: "🙅", outcomes: [{ text: "I said no. {npc} called me a 'paper-hands normie' and unfollowed me.", effects: [{ rel: -4 }] }] },
    ],
  },
  {
    id: "money-royal-email",
    tag: "Money",
    title: "URGENT!!!",
    emoji: "📧",
    minAge: 16,
    weight: 4,
    cooldown: 12,
    when: (ctx) => {
      setAmt(ctx, "fee", 500 * w(ctx));
      return true;
    },
    text: "An email from a 'stranded crown prince of a very real country' promised me $30 million if I wire a small {feeText} processing fee. He signed it 'trust me bro'.",
    choices: [
      {
        label: "Wire the fee",
        emoji: "💸",
        when: (ctx) => fin(ctx.p.money) >= amt(ctx, "fee"),
        outcomes: [
          { text: "I wired {feeText}. The prince needs another fee now. And another. I stopped after the first one, but my pride didn't survive.", effects: [{ fn: spend("fee") }, { stat: "smarts", d: [-3, -1] }, { stat: "happiness", d: [-5, -2] }], tone: "bad" },
        ],
      },
      { label: "Report it", emoji: "🚔", outcomes: [{ text: "I reported it. Somewhere, a cybercrime officer sighed and added it to the pile.", effects: [{ hidden: "karma", d: [1, 3] }] }] },
      {
        label: "Waste their time",
        emoji: "🤡",
        outcomes: [{ text: "I replied asking for a photo of the prince holding today's newspaper. Three weeks of emails later, I'd made a pen pal.", effects: [{ stat: "happiness", d: [3, 7] }] }],
      },
    ],
  },
  {
    id: "money-tax-audit",
    tag: "Money",
    title: "AUDIT",
    emoji: "🧾",
    minAge: 22,
    weight: (ctx) => (incomeOf(ctx.p) > 0 || ctx.s.assets.length > 0 ? 3 / luck(ctx) : 0),
    cooldown: 10,
    when: (ctx) => {
      const base = Math.max(1500, incomeOf(ctx.p) * 0.08);
      setAmt(ctx, "owed", base);
      setAmt(ctx, "accountant", 1200 * w(ctx));
      return incomeOf(ctx.p) > 0 || ctx.s.assets.length > 0;
    },
    text: "The tax office picked me for an audit. My receipts are in a shoebox. Some of them are napkins. One is a drawing of a receipt.",
    choices: [
      {
        label: "Hire an accountant",
        emoji: "🧮",
        when: (ctx) => fin(ctx.p.money) >= amt(ctx, "accountant"),
        outcomes: [
          { weight: 4, text: "My accountant, a terrifying woman named Doris, made the whole thing go away for {accountantText}.", effects: [{ fn: spend("accountant") }], tone: "good" },
          { weight: 1, text: "Even Doris couldn't save me. Accountant {accountantText}, back taxes {owedText}.", effects: [{ fn: spend("accountant") }, { fn: spend("owed") }], tone: "bad" },
        ],
      },
      {
        label: "Wing it",
        emoji: "🎲",
        outcomes: [
          { weight: (ctx) => 2 * luck(ctx), text: "I showed up with my shoebox and a confident smile. The auditor gave up out of sheer exhaustion.", effects: [{ stat: "happiness", d: [2, 5] }], tone: "good" },
          { weight: 3, text: "I owed {owedText} in back taxes, plus a lecture about the difference between 'income' and 'vibes'.", effects: [{ fn: spend("owed") }, { stat: "happiness", d: [-6, -2] }, { fn: (ctx) => addStress(ctx.s, 6) }], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "money-crash-rumor",
    tag: "Money",
    title: "CRASH INCOMING?",
    emoji: "📉",
    minAge: 18,
    weight: (ctx) => (ctx.s.holdings.length ? 4 : 0),
    cooldown: 5,
    npc: "anyone",
    when: (ctx) => ctx.s.holdings.length > 0 && portfolioValue(ctx.s) > 100,
    text: "{npc} grabbed my arm and whispered that a market crash is coming 'any day now'. {He} has said this every year since 2011.",
    choices: [
      {
        label: "Sell everything",
        emoji: "🏃",
        outcomes: [
          {
            text: "I sold everything and now sit on the cash like a dragon, refreshing the news, hoping for a crash so I feel smart.",
            effects: [
              {
                fn: (ctx) => {
                  ensureMarket(ctx.s);
                  for (const h of [...ctx.s.holdings]) sellStock(ctx.s, h.symbol, h.shares);
                  ctx.s.notices = ctx.s.notices.filter((n) => n.title !== "Sold");
                  if (nextRaw(ctx.s) < 0.4) ctx.s.player.flags.marketShock = "crash";
                },
              },
            ],
          },
        ],
      },
      {
        label: "Hold. Diamond hands.",
        emoji: "💎",
        outcomes: [
          {
            text: "I held. My hands are diamonds. My stomach is a washing machine.",
            effects: [
              {
                fn: (ctx) => {
                  if (nextRaw(ctx.s) < 0.3) ctx.s.player.flags.marketShock = "crash";
                },
              },
              { fn: (ctx) => addStress(ctx.s, 3) },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "money-lost-wallet",
    tag: "Money",
    title: "FINDERS KEEPERS?",
    emoji: "👛",
    minAge: 10,
    weight: 5,
    cooldown: 8,
    when: (ctx) => {
      setAmt(ctx, "cash", int(ctx.s, 40, 600) * w(ctx));
      return true;
    },
    text: "I found a wallet on the sidewalk with {cashText} cash inside, an ID, and a photo of a very sad-looking cat.",
    choices: [
      {
        label: "Return it",
        emoji: "😇",
        outcomes: [
          { weight: (ctx) => 2 * luck(ctx), text: "I returned it. The owner cried, hugged me, and gave me a reward. The cat is doing better now.", effects: [{ money: 50 }, { hidden: "karma", d: [3, 6] }, { stat: "happiness", d: [4, 8] }], tone: "good" },
          { weight: 2, text: "I returned it. The owner counted the cash in front of me. Rude, but I'm still a good person.", effects: [{ hidden: "karma", d: [3, 6] }, { stat: "happiness", d: [1, 4] }] },
        ],
      },
      {
        label: "Keep the cash",
        emoji: "😈",
        outcomes: [{ text: "I kept the {cashText} and mailed the wallet back anonymously. Half-villain. Half-hero. Fully paid.", effects: [{ fn: earn("cash") }, { hidden: "karma", d: [-6, -3] }] }],
      },
    ],
  },
  {
    id: "money-mlm",
    tag: "Money",
    title: "AN OPPORTUNITY",
    emoji: "🧴",
    minAge: 19,
    weight: 4,
    cooldown: 15,
    npc: "anyfriend",
    when: (ctx) => {
      setAmt(ctx, "kit", 400 * w(ctx));
      return true;
    },
    text: "{npc} invited me to join 'a family of boss-babe entrepreneurs' selling essential oils. The starter kit is only {kitText}. {He} used the word 'abundance' eleven times.",
    choices: [
      {
        label: "Join the family",
        emoji: "🫶",
        when: (ctx) => fin(ctx.p.money) >= amt(ctx, "kit"),
        outcomes: [
          { weight: 5, text: "I bought the {kitText} kit. I sold one bottle, to my mom, at a loss. My garage smells like eucalyptus forever.", effects: [{ fn: spend("kit") }, { stat: "happiness", d: [-5, -1] }], tone: "bad" },
          { weight: (ctx) => 0.5 * luck(ctx), text: "Against all odds I recruited half my gym and made real money. I am the 'upline' now. I feel weird about it.", effects: [{ fn: (ctx) => gain(ctx.s, amt(ctx, "kit") * 12) }, { hidden: "karma", d: [-4, -1] }], tone: "good" },
        ],
      },
      { label: "No thanks", emoji: "🙅", outcomes: [{ text: "I declined. {npc} sent me a passive-aggressive inspirational quote an hour later.", effects: [{ rel: -6 }] }] },
    ],
  },
  {
    id: "money-friend-loan",
    tag: "Money",
    title: "CAN I BORROW...",
    emoji: "🤲",
    minAge: 16,
    weight: 5,
    cooldown: 6,
    npc: "anyfriend",
    when: (ctx) => {
      setAmt(ctx, "ask", Math.min(Math.max(50, fin(ctx.p.money) * 0.1), 20_000));
      return fin(ctx.p.money) >= 100;
    },
    text: "{npc} asked to borrow {askText} 'until Friday'. {He} didn't specify which Friday.",
    choices: [
      {
        label: "Lend it",
        emoji: "🤝",
        outcomes: [
          {
            text: "I lent {npc} {askText}. I'm choosing to believe in people.",
            effects: [{ fn: spend("ask") }, { rel: 8 }, { schedule: "money-friend-repays", inYears: [1, 4], keepNpc: true }, { fn: (ctx) => {
                ctx.s.player.flags.friendLoan = amt(ctx, "ask");
              } }],
          },
        ],
      },
      { label: "Sorry, I'm broke", emoji: "🫥", outcomes: [{ text: "I said I was broke. {npc} looked at my new shoes for a very long time.", effects: [{ rel: -6 }] }] },
    ],
  },
  {
    id: "money-friend-repays",
    tag: "Money",
    title: "THAT FRIDAY",
    emoji: "📆",
    manual: true,
    npc: "anyfriend",
    text: "{npc} showed up at my door about the money I lent {him}.",
    choices: [
      {
        label: "Hear them out",
        emoji: "👂",
        outcomes: [
          {
            weight: (ctx) => 2 * luck(ctx),
            text: "{npc} paid me back in full, plus a little extra 'for the wait'. Faith in humanity: partially restored.",
            effects: [
              {
                fn: (ctx) => {
                  gain(ctx.s, Math.round(fin(ctx.s.player.flags.friendLoan) * 1.1));
                  delete ctx.s.player.flags.friendLoan;
                },
              },
              { rel: 6 },
            ],
            tone: "good",
          },
          {
            weight: 2,
            text: "{npc} brought a homemade coupon book instead of money. One coupon says 'One (1) hug'. I'm never seeing that cash again.",
            effects: [{ fn: (ctx) => {
                delete ctx.s.player.flags.friendLoan;
              } }, { rel: -4 }],
            tone: "bad",
          },
        ],
      },
    ],
  },
  {
    id: "money-wealth-seminar",
    tag: "Money",
    title: "FREE SEMINAR",
    emoji: "🎤",
    minAge: 20,
    weight: 3,
    cooldown: 12,
    when: (ctx) => {
      setAmt(ctx, "course", 2000 * w(ctx));
      return true;
    },
    text: "A man posing next to a rented supercar invited me to a free 'wealth mindset' seminar in a hotel ballroom. The free part lasted twelve minutes. Then he pitched a {courseText} course.",
    choices: [
      {
        label: "Buy the course",
        emoji: "💳",
        when: (ctx) => fin(ctx.p.money) >= amt(ctx, "course"),
        outcomes: [
          { weight: 4, text: "The {courseText} course was 40 videos of him saying 'just be rich'. I learned nothing except how to say 'mindset' with more confidence.", effects: [{ fn: spend("course") }, { stat: "smarts", d: [0, 1] }], tone: "bad" },
          { weight: (ctx) => 1 * luck(ctx), text: "Weirdly, one tip actually worked. I made back triple the {courseText}. I hate that it worked.", effects: [{ fn: (ctx) => gain(ctx.s, amt(ctx, "course") * 2) }, { stat: "smarts", d: [1, 3] }], tone: "good" },
        ],
      },
      { label: "Leave during the break", emoji: "🚪", outcomes: [{ text: "I grabbed three free muffins and slipped out during the break. Best return on investment of my life.", effects: [{ stat: "happiness", d: [1, 3] }] }] },
    ],
  },
  {
    id: "money-atm-glitch",
    tag: "Money",
    title: "ATM GLITCH",
    emoji: "🏧",
    minAge: 16,
    weight: (ctx) => 3 * luck(ctx),
    once: true,
    text: "The ATM spat out an extra $100. A little camera above the screen stared at me. I stared back.",
    choices: [
      {
        label: "Keep it",
        emoji: "🤑",
        outcomes: [
          { weight: 3, text: "I kept the hundred. Nobody came for it. Yet.", effects: [{ money: 100 }, { hidden: "karma", d: [-3, -1] }] },
          { weight: 1, text: "The bank noticed, took the $100 back, and added a $50 'irregular withdrawal' fee. Crime does not pay. Banks do.", effects: [{ money: -50 }], tone: "bad" },
        ],
      },
      { label: "Hand it in", emoji: "😇", outcomes: [{ text: "I handed it to a teller. She looked at me like I was a unicorn.", effects: [{ hidden: "karma", d: [2, 4] }, { stat: "happiness", d: [1, 3] }] }] },
    ],
  },
  {
    id: "money-pipe-burst",
    tag: "Home",
    title: "PIPE BURST",
    emoji: "🚿",
    minAge: 18,
    weight: (ctx) => (ctx.s.assets.some((a) => a.kind === "house" && !a.rental) ? 4 : 0),
    cooldown: 6,
    when: (ctx) => {
      const h = ctx.s.assets.find((a) => a.kind === "house" && !a.rental);
      if (!h) return false;
      ctx.vars.assetId = h.id;
      setAmt(ctx, "plumber", Math.max(600, h.value * 0.004));
      return true;
    },
    text: "A pipe burst at 3 a.m. and my kitchen became a water park.",
    choices: [
      {
        label: "Call a plumber",
        emoji: "🧰",
        outcomes: [{ text: "The plumber charged {plumberText} and called my pipes 'a choice'.", effects: [{ fn: spend("plumber") }] }],
      },
      {
        label: "Fix it myself",
        emoji: "🔧",
        outcomes: [
          { weight: 2, text: "I watched four videos and fixed it with tape and courage. It's holding. Probably.", effects: [{ stat: "happiness", d: [3, 6] }, { stat: "smarts", d: [1, 2] }], tone: "good" },
          {
            weight: 2,
            text: "I made it significantly worse. Now the ceiling is involved. The plumber charged double: {plumberText} twice.",
            effects: [
              { fn: (ctx) => pay(ctx.s, Math.min(amt(ctx, "plumber") * 2, Math.max(0, Math.floor(fin(ctx.s.player.money))))) },
              {
                fn: (ctx) => {
                  const h = ctx.s.assets.find((a) => a.id === String(ctx.vars.assetId));
                  if (h) h.condition = clamp(h.condition - int(ctx.s, 3, 8));
                },
              },
            ],
            tone: "bad",
          },
        ],
      },
    ],
  },
  {
    id: "money-rent-hike",
    tag: "Money",
    title: "RENT HIKE",
    emoji: "📈",
    minAge: 19,
    weight: (ctx) => (ctx.p.flags.movedOut && !ctx.s.assets.some((a) => a.kind === "house" && !a.rental) ? 4 : 0),
    cooldown: 5,
    when: (ctx) => {
      setAmt(ctx, "hike", 1500 * w(ctx));
      return !!ctx.p.flags.movedOut && !ctx.s.assets.some((a) => a.kind === "house" && !a.rental) && !ctx.p.prison;
    },
    text: "My landlord raised my rent by about {hikeText} a year and called it 'a market alignment'. The faucet still drips.",
    choices: [
      { label: "Pay it", emoji: "😮‍💨", outcomes: [{ text: "I paid. I'm aligned with the market now. The market is a jerk.", effects: [{ fn: spend("hike") }, { fn: (ctx) => addStress(ctx.s, 3) }] }] },
      {
        label: "Negotiate",
        emoji: "🗣️",
        outcomes: [
          { weight: (ctx) => 1 + clamp(fin(ctx.p.hidden.charisma, 50)) / 50, text: "I negotiated like a hostage expert and got the hike cancelled. I'm unstoppable.", effects: [{ stat: "happiness", d: [3, 6] }], tone: "good" },
          { weight: 1, text: "I tried to negotiate. He raised it again 'for the hassle'.", effects: [{ fn: (ctx) => pay(ctx.s, Math.min(Math.round(amt(ctx, "hike") * 1.5), Math.max(0, Math.floor(fin(ctx.s.player.money))))) }], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "money-charity-gala",
    tag: "Money",
    title: "CHARITY GALA",
    emoji: "🥂",
    minAge: 25,
    weight: (ctx) => (fin(ctx.p.money) > 50_000 ? 3 : 0),
    cooldown: 8,
    when: (ctx) => {
      setAmt(ctx, "ticket", Math.min(Math.max(1000, fin(ctx.p.money) * 0.02), 250_000));
      return fin(ctx.p.money) > 50_000;
    },
    text: "I got invited to a black-tie charity gala. Tickets are {ticketText}. The invitation was printed on actual gold leaf.",
    choices: [
      {
        label: "Attend and donate",
        emoji: "🤵",
        outcomes: [
          {
            text: "I went, ate a tiny piece of food on a big spoon, and donated {ticketText}. A senator complimented my posture.",
            effects: [
              {
                fn: (ctx) => {
                  const paid = pay(ctx.s, Math.min(amt(ctx, "ticket"), Math.max(0, Math.floor(fin(ctx.s.player.money)))));
                  if (paid > 0) count(ctx.s, "donated", paid);
                },
              },
              { hidden: "karma", d: [2, 5] },
              { stat: "happiness", d: [3, 7] },
            ],
            tone: "good",
          },
        ],
      },
      { label: "Skip it", emoji: "🛋️", outcomes: [{ text: "I stayed home in sweatpants and watched people at the gala post photos. Peak living." }] },
    ],
  },
  {
    id: "money-stock-certificate",
    tag: "Money",
    emoji: "📃",
    minAge: 18,
    weight: (ctx) => 1.5 * luck(ctx),
    once: true,
    when: (ctx) => {
      ensureMarket(ctx.s);
      const pool = ctx.s.market.filter((m) => !["WOBL", "PBBL", "SNZE"].includes(m.symbol));
      if (!pool.length) return false;
      const st = pool[int(ctx.s, 0, pool.length - 1)];
      ctx.vars.symbol = st.symbol;
      ctx.vars.company = st.name;
      ctx.vars.shares = int(ctx.s, 5, 60);
      return true;
    },
    text: "Cleaning out a drawer, I found an old paper stock certificate: {shares} shares of {company}. My grandparents' generation really did just keep money in drawers.",
    effects: [
      {
        fn: (ctx) => {
          ensureMarket(ctx.s);
          const st = ctx.s.market.find((m) => m.symbol === String(ctx.vars.symbol));
          const n = Math.max(1, Math.round(fin(ctx.vars.shares, 1)));
          if (!st) return;
          const h = ctx.s.holdings.find((x) => x.symbol === st.symbol);
          if (h) {
            const cost = fin(h.avgCost) * fin(h.shares);
            h.shares = fin(h.shares) + n;
            h.avgCost = cost / h.shares;
          } else ctx.s.holdings.push({ symbol: st.symbol, shares: n, avgCost: 0 });
        },
      },
    ],
    tone: "good",
  },
  {
    id: "money-piggy-bank",
    tag: "Money",
    title: "PIGGY BANK",
    emoji: "🐷",
    minAge: 7,
    maxAge: 12,
    weight: 4,
    once: true,
    when: (ctx) => fin(ctx.p.money) >= 0,
    text: "My piggy bank is getting heavy. I could smash it open, or keep saving like a tiny responsible adult.",
    choices: [
      { label: "SMASH IT", emoji: "🔨", outcomes: [{ text: "I smashed the pig. $47 in coins and one button. Spent it all on candy within the hour. No regrets.", effects: [{ stat: "happiness", d: [4, 8] }, { stat: "health", d: [-2, 0] }] }] },
      { label: "Keep saving", emoji: "🪙", outcomes: [{ text: "I kept saving. My grandparents said I'd 'go far'. I went to my room.", effects: [{ money: 40 }, { hidden: "discipline", d: [2, 5] }] }] },
    ],
  },
  {
    id: "money-lemonade",
    tag: "Money",
    title: "LEMONADE STAND",
    emoji: "🍋",
    minAge: 6,
    maxAge: 12,
    weight: 4,
    once: true,
    text: "It's hot out. I could set up a lemonade stand. I have lemons, sugar, and a dream.",
    choices: [
      {
        label: "Open for business",
        emoji: "🧃",
        outcomes: [
          { weight: (ctx) => 2 * luck(ctx), text: "I sold out in an hour. A construction crew bought twelve cups. I'm basically a tycoon.", effects: [{ money: 35 }, { stat: "happiness", d: [4, 8] }], tone: "good" },
          { weight: 1, text: "I forgot the sugar. My only customer was my dad, who paid $1 and said 'it's... interesting'.", effects: [{ money: 1 }, { stat: "happiness", d: [-1, 2] }] },
        ],
      },
      { label: "Nah, too hot", emoji: "🥵", outcomes: [{ text: "I stayed inside and drank the lemonade myself. A business genius in reverse." }] },
    ],
  },
  {
    id: "money-cookie-jar",
    tag: "Money",
    title: "THE COOKIE JAR",
    emoji: "🍪",
    minAge: 14,
    maxAge: 30,
    weight: 3,
    once: true,
    npc: "parent",
    when: (ctx) => {
      setAmt(ctx, "jar", int(ctx.s, 60, 400));
      return true;
    },
    text: "I found {jarText} stuffed in {npc}'s cookie jar, which is labeled 'DEFINITELY NOT MONEY'.",
    choices: [
      { label: "Take some", emoji: "🤫", outcomes: [{ weight: 2, text: "I took it. {npc} hasn't noticed. Or has, and is plotting.", effects: [{ fn: earn("jar") }, { hidden: "karma", d: [-4, -2] }] }, { weight: 1, text: "{npc} caught me with my hand literally in the cookie jar. I will never live this down.", effects: [{ rel: -12 }, { stat: "happiness", d: [-5, -2] }], tone: "bad" }] },
      { label: "Leave it", emoji: "🙏", outcomes: [{ text: "I left it. Then I added a cookie, as a gesture.", effects: [{ hidden: "karma", d: [1, 3] }, { rel: 2 }] }] },
    ],
  },

  // ───────── landlord drama (needs a tenant) ─────────
  {
    id: "money-tenant-pet",
    tag: "Landlord",
    title: "TENANT REQUEST",
    emoji: "🦎",
    minAge: 18,
    weight: 4,
    cooldown: 4,
    npc: "tenant",
    when: (ctx) => !!ctx.npc && ctx.s.assets.some((a) => a.rental?.tenantId === ctx.npc!.id),
    text: "My tenant {npcfull} asked if {he} can keep 'a small pet'. Follow-up questions revealed it is a nine-foot monitor lizard named Gerald.",
    choices: [
      {
        label: "Allow Gerald",
        emoji: "✅",
        outcomes: [
          { weight: 3, text: "Gerald moved in. {npc} is thrilled. Gerald is indifferent. The carpets are concerned.", effects: [{ rel: 10 }, { fn: (ctx) => tenantMeta(ctx, "satisfaction", 12) }] },
          {
            weight: 1,
            text: "Gerald ate a door. A whole door. I didn't know that was possible.",
            effects: [
              {
                fn: (ctx) => {
                  const a = ctx.s.assets.find((x) => x.rental?.tenantId === ctx.npc?.id);
                  if (a) a.condition = clamp(a.condition - int(ctx.s, 5, 12));
                },
              },
            ],
            tone: "bad",
          },
        ],
      },
      { label: "Absolutely not", emoji: "🚫", outcomes: [{ text: "I said no. {npc} said 'fine' in a voice that meant Gerald is already living there.", effects: [{ rel: -8 }, { fn: (ctx) => tenantMeta(ctx, "satisfaction", -8) }] }] },
    ],
  },
  {
    id: "money-tenant-sob-story",
    tag: "Landlord",
    title: "RENT'S LATE",
    emoji: "😢",
    minAge: 18,
    weight: 4,
    cooldown: 4,
    npc: "tenant",
    when: (ctx) => {
      const a = ctx.npc ? ctx.s.assets.find((x) => x.rental?.tenantId === ctx.npc!.id) : undefined;
      if (!a || !a.rental) return false;
      setAmt(ctx, "rent", a.rental.rent);
      return true;
    },
    text: "{npcfull} called to explain why this month's rent ({rentText}) is late. The story involved a wedding, a goat, and 'a misunderstanding at customs'.",
    choices: [
      { label: "Give them a pass", emoji: "🫶", outcomes: [{ text: "I let it slide this month. {npc} called me 'the best landlord in history' and I chose to believe it.", effects: [{ rel: 15 }, { hidden: "karma", d: [1, 3] }, { fn: (ctx) => tenantMeta(ctx, "satisfaction", 10) }] }] },
      {
        label: "Rules are rules",
        emoji: "📋",
        outcomes: [
          { weight: 2, text: "I insisted. {npc} paid, plus the late fee, while maintaining eye contact the entire time.", effects: [{ fn: (ctx) => gain(ctx.s, Math.round(amt(ctx, "rent") * 0.1)) }, { rel: -8 }] },
          { weight: 1, text: "I insisted. {npc} stopped answering my calls. Classic.", effects: [{ rel: -12 }, { fn: (ctx) => tenantMeta(ctx, "satisfaction", -15) }], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "money-tenant-party",
    tag: "Landlord",
    title: "NOISE COMPLAINT",
    emoji: "🎉",
    minAge: 18,
    weight: 3,
    cooldown: 5,
    npc: "tenant",
    when: (ctx) => !!ctx.npc && ctx.s.assets.some((a) => a.rental?.tenantId === ctx.npc!.id),
    text: "The neighbors called me: my tenant {npc} is throwing a party with what sounds like a live marching band.",
    choices: [
      {
        label: "Go shut it down",
        emoji: "🚨",
        outcomes: [
          { weight: 2, text: "I showed up to shut it down. It was {npc}'s birthday. I stayed until 2 a.m. and learned the trombone.", effects: [{ stat: "happiness", d: [3, 8] }, { rel: 8 }] },
          { weight: 1, text: "I shut it down. There was confetti in the walls. Somehow inside the walls.", effects: [{ rel: -6 }, { fn: (ctx) => tenantMeta(ctx, "satisfaction", -6) }], tone: "bad" },
        ],
      },
      { label: "Let them live", emoji: "🎺", outcomes: [{ text: "I let it go. The neighbors now hate me instead of {npc}. That's leadership.", effects: [{ rel: 5 }, { fn: (ctx) => addStat(ctx.s, "happiness", -1) }] }] },
    ],
  },
];

function tenantMeta(ctx: Ctx, key: string, d: number) {
  const t = ctx.npc;
  if (!t || t.role !== "tenant") return;
  t.meta[key] = clamp(fin(t.meta[key], 60) + d);
}

registerEvents(EVENTS);
