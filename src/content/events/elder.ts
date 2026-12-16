// Event pack: elder (ages 65+). Grandkids, scams aimed at seniors, hobbies, reunions, rivalries.
// All text is original writing for Lifespan.
import { registerEvents } from "@/engine/registry";
import type { Ctx, EventDef } from "@/engine/types";
import {
  ath, cash, charm, crazy, disc, echoFx, flag, hap, hasAny, hasCash, hp, karma, lks, persona, rel, smt, tally, wBroke, wCash, wHid, wStat, will,
} from "./echoes";

const single = (c: Ctx) => !hasAny(c, ["partner", "fiance", "spouse"]);
const hasKids = (c: Ctx) => hasAny(c, ["son", "daughter"]);

const BINGO = persona("elder-bingo-rivalry", { ageOffset: [-3, 3] });
const FLAME = persona("elder-old-flame", { ageOffset: [-2, 2] });

export const ELDER_EVENTS: EventDef[] = [
  // ---------------- passive ----------------
  { id: "elder-senior-discount", tag: "Milestone", minAge: 65, maxAge: 67, once: true, weight: 20, text: "I got my first senior discount. I've never felt so old and so financially savvy at the same time.", effects: [hap(3), cash([5, 20])] },
  { id: "elder-hip-forecast", tag: "Health", minAge: 70, once: true, weight: 7, text: "My hip now predicts the weather better than the TV forecast. Rain tomorrow. Source: hip.", effects: [hp(-1), crazy(1)] },
  { id: "elder-tech-help", tag: "Tech", minAge: 65, cooldown: 5, weight: 6, text: "I spent forty minutes on the phone learning to send a photo. I sent a picture of my own ear. Twice.", effects: [hap(-1), smt(1)] },
  { id: "elder-forgot-name", tag: "Life", minAge: 70, once: true, weight: 6, text: "I forgot the name of a friend I've known for fifty years and called them 'buddy' through an entire lunch. They did the exact same thing to me.", effects: [hap(2), smt(-1)] },
  { id: "elder-early-dinner", tag: "Life", minAge: 65, once: true, weight: 7, text: "I eat dinner at 4:30 now and I've never been happier. The restaurant is empty. The soup is hot. Life is good.", effects: [hap(4)], tone: "good" },
  { id: "elder-hearing-going", tag: "Health", minAge: 70, once: true, weight: 6, text: "My hearing is going. I've been smiling and saying 'how wonderful' to things that were absolutely not wonderful.", effects: [hap(-1), crazy(1)] },
  { id: "elder-weather-fan", tag: "Life", minAge: 65, once: true, weight: 5, text: "I watch the weather channel for fun now. I have a favorite meteorologist. I've written him a letter. Two, actually.", effects: [hap(3), crazy(2)] },
  { id: "elder-pickleball", tag: "Sports", minAge: 65, maxAge: 85, once: true, weight: 6, text: "I joined a pickleball league. I'm the most aggressive player in the over-seventy division. I've been warned twice.", effects: [hp(3), hap(5), ath(2)], tone: "good" },
  { id: "elder-walking-gossip", tag: "Social", minAge: 65, cooldown: 4, weight: 6, text: "My morning walking group is ten percent walking and ninety percent gossip. I know everything that happens in {city}. Everything.", effects: [hap(3), hp(1), charm(1)] },
  { id: "elder-shrinking", tag: "Health", minAge: 70, once: true, weight: 5, text: "I shrank an inch. The doctor says it's normal. I say someone is stealing my height.", effects: [lks(-1)] },
  { id: "elder-obituaries", tag: "Life", minAge: 70, cooldown: 5, weight: 5, text: "I read the obituaries over breakfast, as is now my custom. I've outlived three rivals this year. I'm winning.", effects: [hap(2), crazy(1)] },
  { id: "elder-epic-nap", tag: "Life", minAge: 65, once: true, weight: 6, text: "I took a nap so good I woke up unsure what decade it was. Highly recommended.", effects: [hap(3), hp(1)] },
  { id: "elder-candy-dish", tag: "Home", minAge: 65, once: true, weight: 5, text: "I keep a dish of hard candies by the front door now. Nobody has ever eaten one. They've fused into a single, eternal candy.", effects: [hap(2)] },
  { id: "elder-knees", tag: "Health", minAge: 75, once: true, weight: 6, text: "My knees pop like bubble wrap when I stand up. Children giggle. I let them. It's my gift to the youth.", effects: [hp(-1), hap(1)] },
  { id: "elder-water-aerobics", tag: "Health", minAge: 65, cooldown: 3, weight: 8, text: "I joined a water aerobics class. Twelve retirees, one instructor and a boom box from another era. My joints have never felt better.", effects: [hp([2, 4]), hap(3), ath(1)], tone: "good" },
  { id: "elder-cruise", tag: "Travel", minAge: 65, maxAge: 90, once: true, weight: 5, when: hasCash(3000), text: "I went on a seniors' cruise. Bingo every night, buffet every hour. I came back eight pounds heavier with a pen pal named Gloria.", effects: [cash([-3000, -1500]), hap(9), tally("vacations")], tone: "good" },

  // ---------------- choices ----------------
  {
    id: "elder-grandson-weekend",
    tag: "Family",
    title: "GRANDKID WEEKEND",
    emoji: "👦",
    minAge: 55,
    cooldown: 3,
    npc: "grandson",
    when: ({ npc }) => !!npc && npc.age >= 4 && npc.age <= 14,
    text: "My grandson {npc} is staying the weekend. He brought a tablet, a bag of chips and the expectation that I will be fun.",
    choices: [
      { label: "Teach him an old card game", emoji: "🃏", outcomes: [{ text: "I taught {npc} a card game from my childhood. He beat me in twenty minutes and started charging me interest. That's my boy.", effects: [hap(8), rel(10), smt(1)], tone: "good" }] },
      {
        label: "Let him teach me his game",
        emoji: "🎮",
        outcomes: [
          { weight: wStat("smarts"), text: "I got surprisingly good. {npc} told his friends his grandparent is 'cracked.' I'm told that's a compliment.", effects: [hap(8), rel(12), smt(2)], tone: "good" },
          { weight: 1, text: "I fell off the same cliff in the game forty-one times. {npc} laughed until he got hiccups. Worth it.", effects: [hap(6), rel(8)] },
        ],
      },
      { label: "Spoil him rotten", emoji: "🍦", when: hasCash(50), outcomes: [{ text: "Ice cream for breakfast, a new toy and a bedtime of 'whenever.' His parents will be furious. I'm untouchable.", effects: [cash(-50), hap(6), rel(15)], tone: "good" }] },
    ],
  },
  {
    id: "elder-granddaughter-advice",
    tag: "Family",
    title: "THE BIG DECISION",
    emoji: "🥐",
    minAge: 60,
    cooldown: 4,
    npc: "granddaughter",
    when: ({ npc }) => !!npc && npc.age >= 16 && npc.age <= 40,
    text: "My granddaughter {npc} came over with a big question: should she quit her steady job to open a bakery? She brought pastries. As a bribe.",
    choices: [
      { label: "Tell her to go for it", emoji: "🚀", outcomes: [{ text: "I told her life's too short for jobs that make you sad. She cried, hugged me and left the pastries. Two wins.", effects: [hap(6), rel(12), karma(2)], tone: "good" }] },
      { label: "Tell her to be careful", emoji: "🧮", outcomes: [{ text: "I gave the sensible speech. She nodded politely and quit anyway. She gets that from me.", effects: [rel(3), smt(1)] }] },
      {
        label: "Offer to invest",
        emoji: "💵",
        when: hasCash(5000),
        outcomes: [
          { weight: 2, text: "I wrote her a check. Her bakery is now the busiest in {city} and I get free croissants for life. Best investment I ever made.", effects: [cash(-5000), hap(12), rel(20)], tone: "good" },
          { weight: 1, text: "I wrote her a check. The bakery closed within a year, but she learned a lot. So did I: never trust a croissant.", effects: [cash(-5000), hap(-2), rel(15)] },
        ],
      },
    ],
  },
  {
    id: "elder-grandkid-scam",
    tag: "Money",
    title: "BAIL MONEY",
    emoji: "📞",
    minAge: 65,
    once: true,
    when: hasCash(500),
    text: "The phone rang. A panicked voice: 'It's me, your favorite grandkid! I'm in jail overseas and I need bail money! Don't tell my parents!'",
    choices: [
      {
        label: "Wire the money",
        emoji: "💸",
        outcomes: [
          { weight: wCash(2000, 2), text: "I wired the money. Then I called my actual grandkid, who was at home eating cereal. I've never felt so foolish or so relieved.", effects: [cash([-2000, -800]), hap(-8), flag("scammed"), echoFx("echo-scammer-caught", [2, 6])], tone: "bad" },
          { weight: wBroke(2000, 2), text: "I wired what I had. Then I called my real grandkid, who was safe at home and very confused. I sat down for a long time.", effects: [cash([-400, -150]), hap(-8), flag("scammed"), echoFx("echo-scammer-caught", [2, 6])], tone: "bad" },
        ],
      },
      { label: "Ask a question only they'd know", emoji: "🐕", outcomes: [{ text: "I asked for the name of my first dog. They said 'Rover.' It was Admiral Fluffington. I hung up and called the police, cackling.", effects: [hap(6), smt(2)], tone: "good" }] },
      { label: "Hang up and call the real one", emoji: "☎️", outcomes: [{ text: "My real grandkid was at home, eating cereal over the sink. I said I loved them. They asked if I was dying. Rude, but fair.", effects: [hap(4), karma(1)] }] },
    ],
  },
  {
    id: "elder-new-hobby",
    tag: "Hobby",
    title: "RETIREMENT PROJECT",
    emoji: "🏺",
    minAge: 65,
    maxAge: 90,
    once: true,
    weight: 12,
    text: "Retirement is long and daytime TV is short on plot. Time for a hobby. The community center flyer is extremely enthusiastic.",
    choices: [
      { label: "Pottery", emoji: "🏺", outcomes: [{ text: "My first bowl looked like a sad hat. My tenth looked like a bowl. I've given away eleven bowls. Nobody can stop me.", effects: [hap(8), smt(1), disc(2)], tone: "good" }] },
      { label: "Birdwatching", emoji: "🐦", outcomes: [{ text: "Binoculars, a field guide and sixty-three species later, I'm hooked. I only report the birds. I've seen other things.", effects: [hap(6), smt(2)], tone: "good" }] },
      {
        label: "Ukulele",
        emoji: "🪕",
        outcomes: [
          { weight: (c) => 0.3 + c.p.hidden.discipline / 25 + (c.p.talent === "Musical" ? 3 : 0), text: "I can play four songs on the ukulele, and I play them at every family gathering. Attendance has dropped.", effects: [hap(7), charm(1)], tone: "good" },
          { weight: 1, text: "My fingers said no. The ukulele is a wall decoration with a story now.", effects: [hap(-1)] },
        ],
      },
      {
        label: "Competitive ballroom",
        emoji: "💃",
        outcomes: [
          { weight: wHid("athleticism", 30), text: "My partner and I took bronze at the regional seniors' ballroom championship. The sequins alone were worth it.", effects: [hap(10), hp(3), ath(2)], tone: "good" },
          { weight: 1, text: "I dipped my partner and we both heard something pop. Two months of physical therapy, together. Romantic, sort of.", effects: [hp(-5), hap(-2)], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "elder-reunion",
    tag: "Social",
    title: "FIFTY YEARS LATER",
    emoji: "🎞️",
    minAge: 66,
    maxAge: 70,
    once: true,
    weight: 10,
    text: "The invite for my fiftieth class reunion came with a list of classmates who've passed. It's longer than the list of ones who are coming.",
    choices: [
      {
        label: "Go",
        emoji: "🕺",
        outcomes: [
          { weight: 3, text: "We danced to the same songs as prom. Slower, but with more feeling. My old lab partner still owes me a pencil.", effects: [hap(9), charm(2)], tone: "good" },
          { weight: 1, text: "Half the room didn't recognize me and I didn't recognize the other half. We all wore name tags and squinted. Lovely evening.", effects: [hap(4)] },
        ],
      },
      { label: "Organize the next one", emoji: "📋", outcomes: [{ text: "I volunteered to organize. Now I have a clipboard and power. The punch will be exceptional.", effects: [hap(5), charm(2), disc(2)], tone: "good" }] },
      { label: "Skip it", emoji: "🛋️", outcomes: [{ text: "I skipped it and looked at the photos online. Everyone looks like their own grandparents. Including me.", effects: [hap(-1)] }] },
    ],
  },
  {
    id: "elder-hearing-aid",
    tag: "Health",
    title: "SAY AGAIN?",
    emoji: "🦻",
    minAge: 70,
    once: true,
    weight: 8,
    text: "My doctor says I need a hearing aid. My family agrees. Loudly. Repeatedly.",
    choices: [
      { label: "Get one", emoji: "👂", when: hasCash(1500), outcomes: [{ text: "I can hear birds again! Also every single thing my family says about me from the next room. Mixed blessing.", effects: [cash([-1500, -500]), hp(2), hap(3), smt(1)], tone: "good" }] },
      { label: "Get one, use it selectively", emoji: "🔇", when: hasCash(1500), outcomes: [{ text: "I got one. I switch it off whenever my in-law starts talking about his boat. Technology is a gift.", effects: [cash([-1500, -500]), hap(6), crazy(1)], tone: "good" }] },
      { label: "Refuse", emoji: "🙉", outcomes: [{ text: "I refused. Everyone else just needs to speak up. The world will adjust to me.", effects: [hap(-1), crazy(2)] }] },
    ],
  },
  {
    id: "elder-memoir",
    tag: "Hobby",
    title: "THE MEMOIR",
    emoji: "✒️",
    minAge: 65,
    maxAge: 95,
    once: true,
    text: "I've decided to write my memoir. I've lived a long life and I have opinions about all of it. Especially that one holiday dinner.",
    choices: [
      { label: "Write a tell-all", emoji: "🔥", outcomes: [{ text: "I wrote everything. Names, dates, the casserole incident. My publisher said 'wow.' My family has said nothing. Yet.", effects: [hap(6), crazy(3), echoFx("echo-memoir-fallout", [1, 3])], tone: "good" }] },
      { label: "Write the sweet version", emoji: "🌸", outcomes: [{ text: "I wrote a gentle, loving book. It's beautiful. It's also mostly fiction. That's what memoirs are.", effects: [hap(5), karma(2), smt(1)], tone: "good" }] },
      { label: "Quit after chapter one", emoji: "🗄️", outcomes: [{ text: "Chapter one covered my birth and ran two hundred pages. It's in a drawer for my descendants to find and be baffled by.", effects: [hap(1), smt(1)] }] },
    ],
  },
  {
    id: "elder-fall",
    tag: "Health",
    title: "DOWN",
    emoji: "🛁",
    minAge: 75,
    once: true,
    weight: 6,
    text: "I slipped in the bathroom and now I'm on the floor, looking at the ceiling. The ceiling needs painting. I've got time to notice.",
    choices: [
      { label: "Call for help", emoji: "📢", outcomes: [{ text: "A neighbor came running, helped me up and stayed for tea. I've decided falling is a social activity now.", effects: [hp(-4), hap(2)] }] },
      {
        label: "Get up myself",
        emoji: "💪",
        outcomes: [
          { weight: (c) => 0.3 + c.p.stats.health / 30, text: "I rolled, crawled and hauled myself up by the towel rack. I'm fine. The towel rack is not.", effects: [hp(-3), will(3)] },
          { weight: 1, text: "I broke my wrist trying to get up. The paramedics were very gentle. I was not.", effects: [hp(-10), hap(-4), { disease: "brokenarm" }], tone: "bad" },
        ],
      },
      { label: "Lie there and think", emoji: "💭", outcomes: [{ text: "I lay there for an hour and reviewed my entire life. Overall verdict: pretty good. Then I got up, slowly.", effects: [hp(-2), hap(1), smt(1)] }] },
    ],
  },
  {
    id: "elder-bucket-list",
    tag: "Adventure",
    title: "THE BUCKET LIST",
    emoji: "🪣",
    minAge: 65,
    maxAge: 90,
    once: true,
    weight: 12,
    text: "I made a bucket list. It's long. The bucket is getting shorter. Time to pick something and actually do it.",
    choices: [
      {
        label: "Tandem skydive",
        emoji: "🪂",
        outcomes: [
          { weight: (c) => 0.3 + c.p.stats.health / 30, text: "I jumped out of a plane strapped to an instructor named Blaze. I screamed the entire way down. Happiest I've ever been.", effects: [hap(15), crazy(3), flag("skydived")], tone: "major" },
          { weight: 1, text: "I reached the plane door, looked down and said 'nope.' Blaze respected it. We landed with the plane, like normal people.", effects: [hap(-2)] },
        ],
      },
      { label: "See the northern lights", emoji: "🌌", when: hasCash(3000), outcomes: [{ text: "I stood in the snow at 2 a.m. while the sky turned green and purple. I cried. My eyelashes froze. Perfect.", effects: [cash([-3000, -1500]), hap(14), tally("vacations")], tone: "major" }] },
      {
        label: "Cliff-dive into the sea",
        emoji: "🌊",
        outcomes: [
          { weight: wHid("athleticism", 30), text: "I jumped off a sea cliff at my age. The locals cheered. A tourist fainted. I'm a myth now.", effects: [hap(14), crazy(5), ath(2)], tone: "good" },
          { weight: 1, text: "I belly-flopped from forty feet. I've never been so red. The pain was spiritual.", effects: [hp(-12), hap(2)], tone: "bad" },
          { weight: (c) => (c.p.stats.health < 40 ? 0.15 : 0.04), text: "The water hit harder than I did.", effects: [{ die: "an ill-advised cliff dive at a ripe old age" }], tone: "major" },
        ],
      },
      { label: "Learn to surf", emoji: "🏄", outcomes: [{ text: "I stood up on a surfboard for exactly two seconds. Two glorious seconds. I'm calling that mastery.", effects: [hap(9), hp(2)], tone: "good" }] },
    ],
  },
  {
    id: "elder-bingo-rivalry",
    tag: "Social",
    title: "BINGO WARS",
    emoji: "🎱",
    minAge: 70,
    once: true,
    text: BINGO.t("At the retirement community, {who_full} has won bingo eleven weeks in a row. Eleven. I've seen {who_him} wink at the caller."),
    choices: [
      {
        label: "Investigate the caller",
        emoji: "🕵️",
        outcomes: [
          { weight: wStat("smarts"), text: BINGO.t("I cracked it: {who} and the caller are secretly dating. I announced it at brunch. Bingo has been reformed."), effects: [hap(8), smt(2)], tone: "good" },
          { weight: 1, text: BINGO.t("Weeks of surveillance, zero evidence. {who} just has a gift. I've never hated a gift more."), effects: [hap(-3)] },
        ],
      },
      {
        label: "Play twelve cards at once",
        emoji: "🃏",
        outcomes: [
          { weight: 1, text: BINGO.t("I won on card nine. {who} gave me a slow clap. Respect between warriors."), effects: [hap(10)], tone: "good" },
          { weight: 2, text: "I lost track of all twelve and yelled 'BINGO!' on a card that had nothing. Banned for a week.", effects: [hap(-5), crazy(2)], tone: "bad" },
        ],
      },
      { label: "Befriend my rival", emoji: "🥧", outcomes: [{ text: BINGO.t("I brought {who} a slice of pie. Turns out {who_he}'s hilarious. We run the bingo hall together now. Nobody else wins anymore."), effects: [hap(8), karma(3), BINGO.meet("friend", { relationship: 75 })], tone: "good" }] },
    ],
  },
  {
    id: "elder-senior-dating",
    tag: "Love",
    title: "GOLDEN SINGLES",
    emoji: "💘",
    minAge: 65,
    maxAge: 90,
    once: true,
    when: single,
    text: "My grandkid signed me up for a dating app for seniors. My profile says I enjoy 'long walks, short naps and a good soup.' I have three messages.",
    choices: [
      {
        label: "Go on a date",
        emoji: "🍮",
        outcomes: [
          { weight: (c) => 0.5 + c.p.hidden.charisma / 30, text: "We had dinner at 4:30, split a crème brûlée and argued about old movies. Second date is set. For 4:15.", effects: [hap(10), charm(2)], tone: "good" },
          { weight: 1, text: "My date spent two hours talking about their late cat. I've never been so jealous of a cat.", effects: [hap(-2)] },
        ],
      },
      { label: "Delete the app", emoji: "🧩", outcomes: [{ text: "I deleted it. Romance is for people who don't have a crossword to finish.", effects: [hap(1)] }] },
    ],
  },
  {
    id: "elder-car-keys",
    tag: "Family",
    title: "THE FAMILY MEETING",
    emoji: "🔑",
    minAge: 75,
    maxAge: 95,
    once: true,
    when: hasKids,
    text: "My kids held a 'family meeting' about whether I should still be driving. There was a slideshow. One slide was titled 'The Mailbox Incident.'",
    choices: [
      { label: "Hand over the keys", emoji: "🚌", outcomes: [{ text: "I take the bus now. I've made three friends on the bus and one enemy. Life is richer.", effects: [hap(2), karma(2), hp(1)] }] },
      { label: "Refuse", emoji: "🙅", outcomes: [{ text: "I refused, then backed out of the driveway over a garden gnome. Nobody said a word. Everybody saw.", effects: [hap(-1), crazy(3)] }] },
      {
        label: "Demand a road test",
        emoji: "📝",
        outcomes: [
          { weight: (c) => 0.3 + c.p.stats.smarts / 30 + c.p.stats.health / 60, text: "I passed. The examiner said I drive 'like a nervous swan.' I'm keeping the keys and the compliment.", effects: [hap(8), will(2)], tone: "good" },
          { weight: 1, text: "I failed by driving through a car wash with my window down. The examiner is still damp.", effects: [hap(-6)], tone: "bad" },
        ],
      },
    ],
  },
  {
    id: "elder-will-talk",
    tag: "Family",
    title: "SUNDAY CALLS",
    emoji: "📜",
    minAge: 70,
    once: true,
    when: hasKids,
    text: "Everyone keeps asking about my will. Suddenly my kids call every Sunday. Funny how that works.",
    choices: [
      { label: "Say it's split evenly", emoji: "⚖️", outcomes: [{ text: "I told them it's split evenly. The calls dropped to every other Sunday. Love is a business.", effects: [karma(2), hap(1)] }] },
      { label: "Say it all goes to a cat shelter", emoji: "🐈", outcomes: [{ text: "I said everything goes to a cat shelter. The calls tripled. I've never been so popular. I might actually do it.", effects: [hap(6), crazy(3)], tone: "good" }] },
      { label: "Just wink", emoji: "😉", outcomes: [{ text: "I just winked. Everyone is on their best behavior now. Someone brought me a pie.", effects: [hap(5), charm(1)], tone: "good" }] },
    ],
  },
  {
    id: "elder-snow-kid",
    tag: "Home",
    title: "TWENTY BUCKS",
    emoji: "❄️",
    minAge: 65,
    cooldown: 4,
    weight: 7,
    text: "A neighbor kid offered to shovel my driveway for twenty bucks. My back says yes. My pride says I've been shoveling since before this kid's parents were born.",
    choices: [
      { label: "Hire the kid", emoji: "💵", when: hasCash(20), outcomes: [{ text: "The kid shoveled, I made cocoa, and I told them about the blizzard of my youth. They pretended to be interested. Good kid.", effects: [cash(-20), hap(4), karma(2)] }] },
      {
        label: "Do it myself",
        emoji: "🪏",
        outcomes: [
          { weight: (c) => 0.3 + c.p.stats.health / 25, text: "I shoveled the whole thing. I'm sore, I'm proud, and I'm lying on the couch until spring.", effects: [hp(1), hap(4), will(2)], tone: "good" },
          { weight: 1, text: "My back gave out halfway. The kid finished it for free and saluted me. I've never felt so old or so respected.", effects: [hp(-6), hap(1)], tone: "bad" },
        ],
      },
      { label: "Shovel together", emoji: "🤝", outcomes: [{ text: "We shoveled side by side. I paid in cash and life advice. The kid says I'm 'goated.' I've decided that's good.", effects: [hap(6), hp(1), karma(2)], tone: "good" }] },
    ],
  },
  {
    id: "elder-bench",
    tag: "Civic",
    title: "MY BENCH",
    emoji: "🪑",
    minAge: 70,
    once: true,
    weight: 6,
    text: "The city is removing the park bench I've sat on every morning for thirty years. Thirty years! That bench knows my secrets.",
    choices: [
      {
        label: "Fight city hall",
        emoji: "📣",
        outcomes: [
          { weight: wHid("charisma"), text: "I organized a petition, a sit-in and a strongly worded casserole. The bench stays. It has a plaque now. With my name on it.", effects: [hap(10), charm(3), karma(2)], tone: "good" },
          { weight: 1, text: "I lost. They took the bench. I bring a folding chair to the exact same spot every morning, out of spite.", effects: [hap(-3), will(3)] },
        ],
      },
      { label: "Buy the bench", emoji: "🛒", when: hasCash(500), outcomes: [{ text: "I bought the bench and had it installed in my yard. Every morning I sit on it and glare at the new one across the street.", effects: [cash(-500), hap(6)], tone: "good" }] },
      { label: "Let it go", emoji: "🍃", outcomes: [{ text: "I found a new bench. It's not the same. It's fine. It's not the same.", effects: [hap(-2)] }] },
    ],
  },
  {
    id: "elder-vow-renewal",
    tag: "Love",
    title: "ONE MORE TIME",
    emoji: "💍",
    minAge: 65,
    once: true,
    npc: "spouse",
    text: "My spouse {npc} and I have been married a long time. {He} wants to renew our vows. With a party. With a DJ.",
    choices: [
      { label: "Big party", emoji: "🪩", when: hasCash(2000), outcomes: [{ text: "We danced to our first-dance song, then to a lot of songs we didn't recognize. The DJ kept calling us 'the legends.' We are.", effects: [cash([-3000, -1500]), hap(12), rel(15)], tone: "good" }] },
      { label: "Something small", emoji: "🌿", outcomes: [{ text: "Just us, the backyard and the same promises, slightly more realistic this time. 'In sickness, and in naps.'", effects: [hap(8), rel(12)], tone: "good" }] },
      { label: "Matching tattoos instead", emoji: "🖋️", outcomes: [{ text: "We got each other's initials tattooed on our wrists. The artist cried. {npc}'s is a little crooked. Like {his} smile.", effects: [hap(10), rel(15), crazy(3)], tone: "good" }] },
    ],
  },
  {
    id: "elder-telemarketer",
    tag: "Social",
    title: "A CALL ABOUT VACUUMS",
    emoji: "🧹",
    minAge: 65,
    once: true,
    weight: 6,
    text: "A telemarketer called to sell me a vacuum. It's been a quiet week. I have nowhere to be.",
    choices: [
      { label: "Talk for an hour", emoji: "☕", outcomes: [{ text: "We talked for seventy minutes about his divorce, my garden and vacuums. I didn't buy one. He thanked me anyway. Lovely young man.", effects: [hap(5), karma(2)], tone: "good" }] },
      { label: "Buy the vacuum", emoji: "🛒", when: hasCash(300), outcomes: [{ text: "I bought the vacuum. It's very loud. I named it after my old boss.", effects: [cash(-300), hap(2)] }] },
      { label: "Hang up", emoji: "📵", outcomes: [{ text: "I hung up, felt bad and called the number back. Disconnected. The vacuum is a ghost now.", effects: [hap(-1)] }] },
    ],
  },
  {
    id: "elder-tomato-contest",
    tag: "Hobby",
    title: "THE COUNTY FAIR",
    emoji: "🍅",
    minAge: 65,
    once: true,
    text: "The county fair tomato contest is next week. My tomato is huge. My neighbor's tomato is, unfortunately, also huge.",
    choices: [
      {
        label: "Win it honestly",
        emoji: "🏅",
        outcomes: [
          { weight: wHid("discipline"), text: "First place! My tomato weighed as much as a small cat. The ribbon hangs next to my wedding photos.", effects: [hap(10), disc(2)], tone: "good" },
          { weight: 1, text: "Second place, beaten by a tomato I am certain was on steroids.", effects: [hap(-3)] },
        ],
      },
      {
        label: "Sabotage the neighbor",
        emoji: "☕",
        outcomes: [
          { weight: 1, text: "I 'accidentally' watered their tomato with coffee. It got bigger. I created a monster.", effects: [hap(-4), karma(-3), crazy(3)], tone: "bad" },
          { weight: 1, text: "Their tomato wilted. I won. I feel terrible. I also have a blue ribbon.", effects: [hap(5), karma(-6)] },
        ],
      },
      { label: "Make salsa instead", emoji: "🌶️", outcomes: [{ text: "I made the best salsa of my life. Who needs ribbons? (Me. I need ribbons. But the salsa was great.)", effects: [hap(4)] }] },
    ],
  },
  {
    id: "elder-old-flame",
    tag: "Love",
    title: "NINETEEN AGAIN",
    emoji: "🌹",
    minAge: 65,
    maxAge: 90,
    once: true,
    weight: 5,
    when: single,
    text: FLAME.t("{who_full}, my sweetheart from when I was nineteen, found me online. {Who_he}'s single now, lives two towns over and wants to get coffee."),
    choices: [
      {
        label: "Go to coffee",
        emoji: "☕",
        outcomes: [
          { weight: 2, text: FLAME.t("We talked for five hours. Same laugh. Same terrible jokes. We're getting coffee again next week, and the week after that."), effects: [hap(12), FLAME.meet("friend", { relationship: 80 })], tone: "good" },
          { weight: 1, text: FLAME.t("{who} has gotten extremely into conspiracy theories about birds. I finished my coffee and wished {who_him} well."), effects: [hap(-2), crazy(1)] },
        ],
      },
      { label: "Leave the past alone", emoji: "📷", outcomes: [{ text: "I wrote back something kind and didn't go. Some memories are better kept exactly as they were.", effects: [hap(1), will(2)] }] },
    ],
  },
];

registerEvents(ELDER_EVENTS);
