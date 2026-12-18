// STORY ARCS: multi-year storylines. Each chapter is a popup; your choice decides which chapter
// comes next (1–3 years later) and how the story ends. At most 2 arcs run at once.
// Arc progress lives in p.flags["arc:<id>"]. Finished arcs: p.flags["arcDone:<id>"] = ending.
import { count, makeName } from "@/engine/core";
import { registerAchievements, registerEvents } from "@/engine/registry";
import { int, pick } from "@/engine/rng";
import type { Ctx, Effect, EventDef } from "@/engine/types";

const ARC_IDS = ["feud", "startup", "letters", "band", "house", "rival", "heist", "dog"] as const;
type ArcId = (typeof ARC_IDS)[number];

export function activeArcs(p: Ctx["p"]): ArcId[] {
  return ARC_IDS.filter((a) => p.flags[`arc:${a}`] !== undefined);
}

/** Arcs running right now across every arc pack (arcs.ts + arcs2.ts share the max-2 rule). */
export const MAX_ACTIVE_ARCS = 2;
export function arcSlotsUsed(p: Ctx["p"]): number {
  return Object.keys(p.flags).filter((k) => k.startsWith("arc:")).length;
}

const canStart = (arc: ArcId) => (ctx: Ctx) => arcSlotsUsed(ctx.p) < MAX_ACTIVE_ARCS && ctx.p.flags[`arcDone:${arc}`] === undefined && ctx.p.flags[`arc:${arc}`] === undefined;

/** Put a fresh random name into ctx.vars[key] (called from `when`, so it lands in the popup's vars). */
function nameVar(ctx: Ctx, key: string, gender?: "male" | "female") {
  if (typeof ctx.vars[key] === "string") return;
  const g = gender ?? (int(ctx.s, 0, 1) ? "male" : "female");
  const n = makeName(ctx.s, g);
  ctx.vars[key] = n.first;
  ctx.vars[key + "Full"] = `${n.first} ${n.last}`;
  ctx.vars[key + "He"] = g === "male" ? "he" : "she";
  ctx.vars[key + "His"] = g === "male" ? "his" : "her";
  ctx.vars[key + "Him"] = g === "male" ? "him" : "her";
}

/** Schedule the next chapter, carrying the story's vars along. */
const next = (arc: ArcId, chapter: string, years: [number, number] = [1, 2]): Effect => ({
  fn: (ctx) => {
    ctx.p.flags[`arc:${arc}`] = chapter;
    ctx.s.scheduled.push({ eventId: `arc-${arc}-${chapter}`, atAge: ctx.p.age + int(ctx.s, years[0], years[1]), vars: { ...ctx.vars } });
  },
});

/** End the arc with a named ending. */
const end = (arc: ArcId, ending: string): Effect => ({
  fn: (ctx) => {
    delete ctx.p.flags[`arc:${arc}`];
    ctx.p.flags[`arcDone:${arc}`] = ending;
    count(ctx.s, "arcsDone");
  },
});

const ARC: Pick<EventDef, "tag" | "manual"> = { tag: "Storyline", manual: true };

registerEvents([
  // ─────────────────────────── 1. THE NEIGHBOR FEUD ───────────────────────────
  {
    id: "arc-feud-start",
    tag: "Storyline",
    title: "THE HEDGE",
    emoji: "🌳",
    minAge: 25,
    maxAge: 80,
    weight: 5,
    when: (ctx) => canStart("feud")(ctx) && !ctx.p.prison && (nameVar(ctx, "nb"), true),
    text: "My new neighbor {nb} planted a hedge exactly one inch onto my side of the property line. {nbHe} measured. {nbHe} KNOWS.",
    choices: [
      { label: "Politely mention it", emoji: "🙂", outcomes: [{ text: "{nb} smiled and said 'Is it, though?' This is war, but quiet.", effects: [next("feud", "2")] }] },
      { label: "Trim the hedge myself at night", emoji: "✂️", outcomes: [{ text: "I trimmed it with surgical precision at 2 a.m. In the morning {nb} stared at it for a full minute.", effects: [{ hidden: "karma", d: -2 }, { flag: "feudAggro" }, next("feud", "2")] }] },
      { label: "Let it go", emoji: "🕊️", outcomes: [{ text: "It's one inch. I'm bigger than this. (I am not bigger than this, but I'm trying.)", tone: "good", effects: [{ hidden: "karma", d: 3 }, end("feud", "peace")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-feud-2",
    title: "ESCALATION",
    emoji: "📯",
    text: "The feud with {nb} has evolved. {nbHe} now mows {nbHis} lawn at 7 a.m. every Sunday, aimed directly at my bedroom window.",
    choices: [
      { label: "Get a leaf blower. A big one.", emoji: "🌪️", outcomes: [{ text: "I bought the loudest leaf blower legally available. Saturday mornings are mine now.", effects: [{ money: -400 }, { stat: "happiness", d: [2, 5] }, { stress: 5 }, next("feud", "3")] }] },
      { label: "Bake {nbHim} cookies", emoji: "🍪", outcomes: [
        { weight: 2, text: "{nb} accepted the cookies suspiciously. Then {nbHe} returned the plate with brownies. A truce?", tone: "good", effects: [{ hidden: "karma", d: 4 }, next("feud", "peace")] },
        { weight: 1, text: "{nb} threw the cookies to {nbHis} dog. The dog loved them. Small victory.", effects: [next("feud", "3")] },
      ]},
      { label: "Report {nbHim} to the neighborhood association", emoji: "📋", outcomes: [{ text: "I filed a 14-page complaint. With diagrams.", effects: [{ stat: "smarts", d: 1 }, next("feud", "3")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-feud-3",
    title: "SMALL CLAIMS",
    emoji: "⚖️",
    text: "{nb} is suing me in small claims court over 'emotional damage caused by excessive leaf noise and hedge-related trauma.'",
    choices: [
      { label: "Fight it in court", emoji: "🧑‍⚖️", outcomes: [
        { weight: ({ p }) => 1 + p.stats.smarts / 40, text: "I represented myself and WON. The judge called {nb}'s case 'deeply unhinged.' I've never been happier.", tone: "good", effects: [{ money: 2500 }, { stat: "happiness", d: [8, 14] }, end("feud", "won")] },
        { weight: 1, text: "I lost. I owe {nb} $3,000 and a written apology. {nbHe} framed it.", tone: "bad", effects: [{ money: -3000 }, { stat: "happiness", d: [-10, -5] }, end("feud", "lost")] },
      ]},
      { label: "Settle and build a fence", emoji: "🧱", outcomes: [{ text: "We settled. I built a 7-foot fence. Good fences make tolerable neighbors.", effects: [{ money: -1800 }, { stress: -6 }, end("feud", "fence")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-feud-peace",
    title: "UNLIKELY FRIENDS",
    emoji: "🤝",
    text: "{nb} knocked on my door with a bottle of something fancy. 'I'll move the hedge,' {nbHe} said. 'You were right. It was two inches.'",
    choices: [
      { label: "Invite {nbHim} in", emoji: "🍷", outcomes: [{ text: "We talked until midnight. Turns out we both hate the guy across the street. Best friends now.", tone: "good", effects: [{ addPerson: { role: "friend", relationship: 85 } }, { stat: "happiness", d: [8, 14] }, { hidden: "karma", d: 4 }, end("feud", "friends")] }] },
    ],
  },

  // ─────────────────────────── 2. THE GARAGE STARTUP ───────────────────────────
  {
    id: "arc-startup-start",
    tag: "Storyline",
    title: "THE PITCH",
    emoji: "💡",
    minAge: 19,
    maxAge: 45,
    weight: 5,
    when: (ctx) => canStart("startup")(ctx) && !ctx.p.prison && ctx.p.money >= 2000 && (nameVar(ctx, "co"), (ctx.vars.app = pick(ctx.s, ["an app that rates your houseplants' moods", "smart socks that tell you when they're lost", "an AI that writes apology texts for you", "a subscription service for artisanal ice cubes", "a social network for people who hate social networks"])), true),
    text: "My old friend {co} cornered me with an idea: {app}. '{co}, that's insane.' '{name}, that's a BILLION dollars.' {coHe} wants me in.",
    choices: [
      { label: "Invest $2,000 and help build it", emoji: "🚀", outcomes: [{ text: "I'm officially a co-founder. Our office is {co}'s garage. It smells like ambition and motor oil.", effects: [{ money: -2000 }, { stress: 8 }, { flag: "startupIn" }, next("startup", "2", [1, 1])] }] },
      { label: "Pass", emoji: "🙅", outcomes: [{ text: "I passed. {co} said I'd regret it. I'll find out, I guess.", effects: [next("startup", "regret", [3, 5])] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-startup-2",
    title: "DEMO DAY",
    emoji: "🎤",
    text: "Our startup ({app}) gets five minutes in front of investors. {co} wants to pitch. {coHe} also hasn't slept in three days.",
    choices: [
      { label: "I'll pitch it myself", emoji: "🗣️", outcomes: [
        { weight: ({ p }) => 0.5 + p.hidden.charisma / 40, text: "I nailed it. An investor said 'I don't understand it, but I want in.' We raised $500,000!", tone: "good", effects: [{ stat: "happiness", d: [8, 14] }, next("startup", "3")] },
        { weight: 1, text: "My slides froze on a photo of {co} asleep at a desk. Investors laughed. Not with us.", tone: "bad", effects: [{ stat: "happiness", d: -6 }, next("startup", "crash")] },
      ]},
      { label: "Let {co} pitch", emoji: "🤞", outcomes: [
        { weight: 1, text: "{co} pitched in a hoodie and somehow it worked. We raised money!", tone: "good", effects: [next("startup", "3")] },
        { weight: 1, text: "{co} cried during the pitch. Some investors found it moving. Most did not.", tone: "bad", effects: [next("startup", "crash")] },
      ]},
    ],
  },
  {
    ...ARC,
    id: "arc-startup-3",
    title: "THE OFFER",
    emoji: "📈",
    text: "A tech giant wants to buy our company for $4 million. My share would be $1.2 million. {co} thinks we can be worth 100x more if we wait.",
    choices: [
      { label: "SELL. Take the money.", emoji: "💰", outcomes: [{ text: "I signed the papers and bought myself a very nice chair. Then a very nice house. Co-founder life.", tone: "good", effects: [{ money: 1_200_000 }, { stat: "happiness", d: [12, 20] }, { stress: -10 }, end("startup", "sold")] }] },
      { label: "Hold. Go big.", emoji: "🎲", outcomes: [
        { weight: 1, text: "We held. Two years later we went public. My shares are worth $9 MILLION. {co} hasn't stopped screaming.", tone: "good", effects: [{ money: 9_000_000 }, { fame: [5, 12] }, { stat: "happiness", d: [15, 25] }, end("startup", "unicorn")] },
        { weight: 2, text: "We held. Then a competitor launched the same thing, but good. The company folded. I kept a mug.", tone: "bad", effects: [{ stat: "happiness", d: [-14, -8] }, end("startup", "folded")] },
      ]},
    ],
  },
  {
    ...ARC,
    id: "arc-startup-crash",
    title: "BURN RATE",
    emoji: "🔥",
    text: "We're out of money. {co} wants to max out credit cards to keep going. 'One more month,' {coHe} says, for the ninth month.",
    choices: [
      { label: "Pull the plug", emoji: "🔌", outcomes: [{ text: "We shut it down. {co} and I got drinks and toasted 'the dream.' Expensive lesson, great friend.", effects: [{ stat: "happiness", d: -4 }, end("startup", "shutdown")] }] },
      { label: "Put in $5,000 more", emoji: "💸", outcomes: [
        { weight: 1, text: "The last-ditch pivot WORKED. A smaller company bought us out. I made $250,000!", tone: "good", effects: [{ money: 245_000 }, { stat: "happiness", d: [10, 16] }, end("startup", "pivot")] },
        { weight: 2, text: "The money's gone. The startup's gone. {co} moved to a commune.", tone: "bad", effects: [{ money: -5000 }, { stat: "happiness", d: -8 }, end("startup", "broke")] },
      ]},
    ],
  },
  {
    ...ARC,
    id: "arc-startup-regret",
    title: "THE ONE THAT GOT AWAY",
    emoji: "📰",
    text: "I saw {co} on the cover of a business magazine. Headline: 'THE {app} BILLIONAIRE.' I'm staring at it in a grocery store.",
    choices: [
      { label: "Text {coHim} congratulations", emoji: "📱", outcomes: [{ text: "{co} replied: 'Told you.' Then sent me a free lifetime subscription. Generous. Infuriating.", tone: "good", effects: [{ hidden: "karma", d: 3 }, { stat: "happiness", d: -3 }, end("startup", "regret")] }] },
      { label: "Buy every copy and throw them away", emoji: "🗑️", outcomes: [{ text: "I bought 40 magazines. It didn't help. The magazine had a second print run.", effects: [{ money: -200 }, { stat: "happiness", d: -6 }, end("startup", "regret")] }] },
    ],
  },

  // ─────────────────────────── 3. THE MYSTERIOUS LETTERS ───────────────────────────
  {
    id: "arc-letters-start",
    tag: "Storyline",
    title: "NO RETURN ADDRESS",
    emoji: "✉️",
    minAge: 14,
    maxAge: 75,
    weight: 5,
    when: (ctx) => canStart("letters")(ctx) && !ctx.p.prison,
    text: "A handwritten letter arrived for me. No return address. Just one line: 'You don't know me, but I know about your family.'",
    choices: [
      { label: "Investigate", emoji: "🔍", outcomes: [{ text: "I compared the handwriting to every birthday card in the house. No match. The plot thickens.", effects: [{ stat: "smarts", d: 1 }, next("letters", "2")] }] },
      { label: "Throw it away", emoji: "🗑️", outcomes: [{ text: "I threw it away. Three weeks later, another letter arrived: 'Please don't throw this one away.'", effects: [{ stress: 5 }, next("letters", "2")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-letters-2",
    title: "THE SECOND LETTER",
    emoji: "📮",
    text: "Another letter. This one has an old photograph: a person who looks exactly like me, standing outside a house in {city}, dated 40 years ago.",
    choices: [
      { label: "Track down the house", emoji: "🏚️", outcomes: [{ text: "I found the house. An old neighbor squinted at me and whispered, 'You have her eyes.'", effects: [next("letters", "3")] }] },
      { label: "Ask my family about it", emoji: "👪", outcomes: [{ text: "Everyone at dinner went very quiet. Someone changed the subject to the weather. Suspicious weather talk.", effects: [{ stress: 6 }, next("letters", "3")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-letters-3",
    title: "THE TRUTH",
    emoji: "🗝️",
    text: "The last letter came with a key and an address. Inside a dusty office, a lawyer was waiting. 'Your great-aunt Ottilie. She watched over you for years. She left you something.'",
    choices: [
      { label: "Open the box", emoji: "📦", outcomes: [
        { weight: 2, text: "Inside: her diaries, a stack of letters she never sent, and a check for $85,000. I cried for an hour.", tone: "good", effects: [{ money: 85_000 }, { stat: "happiness", d: [8, 14] }, end("letters", "inheritance")] },
        { weight: 1, text: "Inside: a deed to a small vineyard. Apparently I own grapes now. Lots of grapes.", tone: "good", effects: [{ money: 220_000 }, { stat: "happiness", d: [10, 16] }, end("letters", "vineyard")] },
        { weight: 1, text: "Inside: a single sock and a note: 'Sorry, I spent it all on cruises. Love, Ottilie.' Legend.", effects: [{ stat: "happiness", d: [3, 8] }, end("letters", "sock")] },
      ]},
    ],
  },

  // ─────────────────────────── 4. THE BAND ───────────────────────────
  {
    id: "arc-band-start",
    tag: "Storyline",
    title: "GARAGE BAND",
    emoji: "🥁",
    minAge: 15,
    maxAge: 35,
    weight: 5,
    when: (ctx) => canStart("band")(ctx) && !ctx.p.prison && (nameVar(ctx, "bm"), (ctx.vars.bandName = pick(ctx.s, ["The Expired Coupons", "Dial Tone Funeral", "Velvet Raccoon", "Static Saints", "Lukewarm Riot", "The Unpaid Interns"])), true),
    text: "{bm} needs one more member for a band called {bandName}. Talent is 'optional but encouraged.'",
    choices: [
      { label: "Join the band", emoji: "🎸", outcomes: [{ text: "I'm in {bandName}! Our first rehearsal was 90% arguing about the name. We kept it.", tone: "good", effects: [{ stat: "happiness", d: [4, 8] }, next("band", "2")] }] },
      { label: "No thanks", emoji: "🙅", outcomes: [{ text: "I declined. I'll never know if {bandName} would've made it. (They would not have.)", effects: [end("band", "declined")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-band-2",
    title: "FIRST GIG",
    emoji: "🎤",
    text: "{bandName} landed a gig at a bowling alley. There are eleven people. Four are our parents.",
    choices: [
      { label: "Play like it's a stadium", emoji: "🔥", outcomes: [
        { weight: ({ p }) => 1 + p.hidden.charisma / 50, text: "We KILLED it. Someone filmed it. It got 400k views. A small label wants to meet!", tone: "good", effects: [{ followers: [5000, 40000] }, { fame: [2, 5] }, next("band", "3")] },
        { weight: 1, text: "I jumped off the stage. The stage was 6 inches tall. I sprained my ankle. Rock and roll.", tone: "bad", effects: [{ stat: "health", d: -4 }, next("band", "split")] },
      ]},
      { label: "Play it safe", emoji: "🎶", outcomes: [{ text: "Solid set. The bowling alley invited us back. Indefinitely. We're the house band now.", effects: [{ money: 600 }, next("band", "split", [2, 3])] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-band-3",
    title: "THE CONTRACT",
    emoji: "📝",
    text: "The label offers {bandName} a record deal, but only if we fire {bm}, who 'doesn't fit the brand.' {bm} doesn't know yet.",
    choices: [
      { label: "Sign without {bm}", emoji: "✍️", outcomes: [
        { weight: 1, text: "Our album went gold. I'm a rock star. {bm} wrote a song about me called 'Traitor.' It's honestly better than ours.", tone: "good", effects: [{ money: 180_000 }, { fame: [10, 20] }, { followers: [100_000, 400_000] }, { hidden: "karma", d: -6 }, end("band", "famous")] },
        { weight: 1, text: "The album flopped. Without {bm} we had no songs. Turns out {bm} wrote all of them.", tone: "bad", effects: [{ hidden: "karma", d: -6 }, { stat: "happiness", d: -8 }, end("band", "flop")] },
      ]},
      { label: "Refuse. We're a family.", emoji: "🤘", outcomes: [{ text: "We walked out. Two years later we self-released an album that became a cult classic. Integrity: priceless. Also $40k.", tone: "good", effects: [{ money: 40_000 }, { fame: [4, 9] }, { hidden: "karma", d: 5 }, { stat: "happiness", d: [8, 14] }, end("band", "cult")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-band-split",
    title: "CREATIVE DIFFERENCES",
    emoji: "💔",
    text: "{bandName} is breaking up. {bm} wants to go 'experimental jazz.' I want to keep playing songs with choruses.",
    choices: [
      { label: "One last show", emoji: "🎆", outcomes: [{ text: "We played a farewell show. Everyone cried, including the bowling alley manager. Perfect ending.", tone: "good", effects: [{ stat: "happiness", d: [6, 10] }, end("band", "farewell")] }] },
      { label: "Fight about it publicly", emoji: "📱", outcomes: [{ text: "We broke up via a 47-part social media thread. It's now studied in communication classes.", effects: [{ followers: [1000, 9000] }, { stat: "happiness", d: -5 }, end("band", "drama")] }] },
    ],
  },

  // ─────────────────────────── 5. THE CREEPY HOUSE ───────────────────────────
  {
    id: "arc-house-start",
    tag: "Storyline",
    title: "THE OLD PLACE",
    emoji: "🏚️",
    minAge: 22,
    maxAge: 70,
    weight: 5,
    when: (ctx) => canStart("house")(ctx) && !ctx.p.prison,
    text: "A distant relative I've never met left me an old house on the edge of town. The lawyer said it with a weird pause. 'Congratulations… I suppose.'",
    choices: [
      { label: "Move in for a while", emoji: "🔑", outcomes: [{ text: "The floorboards creak in a way that sounds like whispering. Probably the wind. Probably.", effects: [{ stress: 6 }, next("house", "2", [1, 1])] }] },
      { label: "Sell it immediately", emoji: "🪧", outcomes: [{ text: "I sold it to a guy who 'collects haunted real estate.' He paid $60,000 cash and winked.", tone: "good", effects: [{ money: 60_000 }, end("house", "sold")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-house-2",
    title: "SOMETHING IN THE WALLS",
    emoji: "👻",
    text: "Every night at 3:33 a.m. something knocks inside the walls of the old house. Three knocks. Always three.",
    choices: [
      { label: "Knock back", emoji: "✊", outcomes: [{ text: "I knocked back three times. The knocking stopped. Then a picture frame fell. I'm fine. Totally fine.", effects: [{ stress: 8 }, next("house", "3")] }] },
      { label: "Rip open the wall", emoji: "🔨", outcomes: [{ text: "I tore open the plaster and found a hidden room. Dusty. Old trunk. And a family of extremely unbothered raccoons.", effects: [next("house", "3")] }] },
      { label: "Call a 'paranormal expert'", emoji: "🔮", outcomes: [{ text: "The expert charged $500, burned some sage, and declared the house 'emotionally complicated.'", effects: [{ money: -500 }, next("house", "3")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-house-3",
    title: "THE TRUNK",
    emoji: "🧳",
    text: "I finally opened the old trunk from the hidden room. It's heavy. Something inside rattles.",
    choices: [
      { label: "Open it", emoji: "🗝️", outcomes: [
        { weight: 2, text: "Gold coins. Old ones. An appraiser nearly fainted. They're worth $340,000. The knocking was the coins settling? I choose to believe that.", tone: "good", effects: [{ money: 340_000 }, { stat: "happiness", d: [10, 18] }, end("house", "treasure")] },
        { weight: 1, text: "Love letters from 1952 between two people whose families forbade them. I published them. The book is a bestseller.", tone: "good", effects: [{ money: 75_000 }, { fame: [3, 8] }, { stat: "happiness", d: [8, 12] }, end("house", "letters")] },
        { weight: 1, text: "It was empty. The knocking continues. I've named it Gerald. Gerald and I have an understanding now.", effects: [{ stat: "happiness", d: 2 }, { flag: "livesWithGerald" }, end("house", "gerald")] },
      ]},
    ],
  },

  // ─────────────────────────── 6. THE RIVAL ───────────────────────────
  {
    id: "arc-rival-start",
    tag: "Storyline",
    title: "NEMESIS",
    emoji: "😤",
    minAge: 12,
    maxAge: 17,
    weight: 5,
    when: (ctx) => canStart("rival")(ctx) && !ctx.p.prison && (nameVar(ctx, "rv"), true),
    text: "{rvFull} beat me at the science fair, the spelling bee AND the class election. {rvHe} gave me a little wave every time. This is personal.",
    choices: [
      { label: "Swear eternal rivalry", emoji: "🔥", outcomes: [{ text: "I wrote '{rv}' on a piece of paper and taped it to my mirror. Motivation.", effects: [{ hidden: "discipline", d: [2, 5] }, { stat: "smarts", d: [1, 3] }, next("rival", "2", [6, 10])] }] },
      { label: "Congratulate {rvHim}", emoji: "🤝", outcomes: [{ text: "I congratulated {rv}. {rvHe} looked confused, then genuinely touched.", tone: "good", effects: [{ hidden: "karma", d: 4 }, next("rival", "2", [6, 10])] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-rival-2",
    title: "WE MEET AGAIN",
    emoji: "👀",
    text: "Years later, I walked into a job interview and there was {rvFull}, interviewing for the same position. {rvHe} gave me the little wave.",
    choices: [
      { label: "Crush this interview", emoji: "💼", outcomes: [
        { weight: ({ p }) => 0.6 + p.stats.smarts / 50, text: "I got the job. {rv} didn't. I waved at {rvHim} on the way out. It felt AMAZING.", tone: "good", effects: [{ money: 5000 }, { stat: "happiness", d: [8, 14] }, next("rival", "3", [8, 14])] },
        { weight: 1, text: "{rv} got the job. Again. I'm starting to think {rvHe} is a government experiment.", tone: "bad", effects: [{ stat: "happiness", d: [-8, -4] }, next("rival", "3", [8, 14])] },
      ]},
      { label: "Grab coffee after", emoji: "☕", outcomes: [{ text: "Over coffee we realized we've both been obsessed with each other for a decade. Weirdly healing.", tone: "good", effects: [{ hidden: "karma", d: 4 }, next("rival", "3", [8, 14])] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-rival-3",
    title: "THE LAST ROUND",
    emoji: "🏁",
    minAge: 30,
    text: "{rvFull} called me. '{name}. One last competition. Charity marathon. Loser donates $10,000.' I could hear the little wave over the phone.",
    choices: [
      { label: "Accept the challenge", emoji: "🏃", outcomes: [
        { weight: ({ p }) => 0.5 + (p.stats.health + p.hidden.athleticism) / 120, text: "I crossed the finish line first. {rv} hugged me, sobbing. 'Finally,' {rvHe} said. 'It's over.' We're best friends now.", tone: "good", effects: [{ stat: "happiness", d: [12, 18] }, { stat: "health", d: [2, 5] }, { addPerson: { role: "bestfriend", relationship: 90 } }, end("rival", "won")] },
        { weight: 1, text: "{rv} won by 4 seconds. I donated the $10,000. It went to a children's hospital, so honestly we both won. (I lost.)", effects: [{ money: -10_000 }, { hidden: "karma", d: 8 }, { fn: ({ s }) => void count(s, "donated", 10_000) }, end("rival", "lost")] },
      ]},
      { label: "Retire from the rivalry", emoji: "🏳️", outcomes: [{ text: "'You win, {rv}. You always did.' Silence. Then: 'That's the nicest thing anyone's said to me.' We cried. Over the phone. Like adults.", tone: "good", effects: [{ hidden: "karma", d: 5 }, { stress: -10 }, end("rival", "peace")] }] },
    ],
  },

  // ─────────────────────────── 7. THE HEIST CREW ───────────────────────────
  {
    id: "arc-heist-start",
    tag: "Storyline",
    title: "ONE LAST JOB",
    emoji: "🕶️",
    minAge: 21,
    maxAge: 60,
    weight: ({ p }) => (p.hidden.karma < 40 || Number(p.flags.crimes) > 0 ? 3 : 0.6),
    mature: true,
    when: (ctx) => canStart("heist")(ctx) && !ctx.p.prison && (nameVar(ctx, "hx"), true),
    text: "An old acquaintance, {hxFull}, slid into the booth across from me. 'There's a private art auction next year. Security has a gap. I need someone with clean hands. Interested?'",
    choices: [
      { label: "I'm listening", emoji: "👂", outcomes: [{ text: "{hx} unrolled blueprints on the diner table. The waitress refilled our coffee without comment.", effects: [{ stress: 8 }, next("heist", "2", [1, 1])] }] },
      { label: "Walk away", emoji: "🚶", outcomes: [{ text: "I left a tip and walked out. Six months later I saw {hx} on the news. Arrested. I made the right call.", tone: "good", effects: [{ hidden: "karma", d: 5 }, end("heist", "walked")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-heist-2",
    title: "THE PLAN",
    emoji: "🗺️",
    text: "{hx} needs one thing from me: get a job at the auction house as a waiter for one night. 'You'll just open a door. That's it. One door.'",
    choices: [
      { label: "Do it", emoji: "🚪", outcomes: [{ text: "I'm on the catering staff. I've practiced carrying a tray very innocently.", effects: [{ stress: 10 }, next("heist", "3", [1, 1])] }] },
      { label: "Tip off the police anonymously", emoji: "📞", outcomes: [{ text: "I made the call from a payphone. The police thanked 'Mr. Waffles.' {hx} never found out. I think.", tone: "good", effects: [{ hidden: "karma", d: 6 }, { money: 5000 }, end("heist", "snitched")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-heist-3",
    title: "THE NIGHT OF",
    emoji: "🎭",
    text: "It's the night of the auction. I'm holding a tray of tiny salmon toasts. The door is ten feet away. {hx} is in position. My heart sounds like a drum solo.",
    choices: [
      { label: "Open the door", emoji: "🔓", outcomes: [
        { weight: ({ p }) => 1 + p.stats.smarts / 60, text: "It worked. A painting vanished, nobody suspected the guy with the salmon toasts. My cut: $400,000.", tone: "good", effects: [{ money: 400_000 }, { hidden: "karma", d: -12 }, { fn: ({ s }) => { count(s, "crimes"); count(s, "heists"); } }, end("heist", "success")] },
        { weight: 1, text: "Alarms. Lights. I dropped the salmon toasts. Busted.", tone: "bad", effects: [{ hidden: "karma", d: -8 }, { prison: [2, 5], crime: "art theft conspiracy" }, end("heist", "caught")] },
      ]},
      { label: "Freeze and keep serving", emoji: "🍣", outcomes: [{ text: "I froze. I kept serving salmon toasts. The heist failed without me. {hx} has never spoken to me again. Best toasts of my life, though.", effects: [{ stress: -5 }, end("heist", "froze")] }] },
    ],
  },

  // ─────────────────────────── 8. THE RESCUE DOG ───────────────────────────
  {
    id: "arc-dog-start",
    tag: "Storyline",
    title: "A SCRUFFY VISITOR",
    emoji: "🐕",
    minAge: 8,
    maxAge: 80,
    weight: 5,
    when: (ctx) => canStart("dog")(ctx) && !ctx.p.prison && ((ctx.vars.dog = pick(ctx.s, ["Biscuit", "Captain Noodle", "Pickles", "Waffles", "Sergeant Fluff", "Mango"])), true),
    text: "A scruffy, skinny dog has been sitting outside my door for three days. It wags at me every time I look out the window.",
    choices: [
      { label: "Take it in", emoji: "🏠", outcomes: [{ text: "I named him {dog}. He ate an entire couch cushion on day one. I love him.", tone: "good", effects: [{ addPerson: { role: "pet", species: "dog", relationship: 90, age: 2 } }, { stat: "happiness", d: [6, 10] }, { hidden: "karma", d: 4 }, next("dog", "2")] }] },
      { label: "Call the shelter", emoji: "📞", outcomes: [{ text: "The shelter picked him up. I check their website every day. I'm not okay.", effects: [{ stat: "happiness", d: -3 }, end("dog", "shelter")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-dog-2",
    title: "GOOD BOY SCHOOL",
    emoji: "🎓",
    text: "{dog} is smart. Like, unsettlingly smart. He opened the fridge yesterday. A trainer says he has 'real potential.'",
    choices: [
      { label: "Train him for dog shows", emoji: "🏅", outcomes: [{ text: "We trained every morning. {dog} can now jump through hoops, literally.", effects: [{ money: -600 }, { flag: "dogShow" }, next("dog", "3")] }] },
      { label: "Train him as a therapy dog", emoji: "💛", outcomes: [{ text: "{dog} passed therapy-dog certification. He visits hospitals now. Everyone loves him more than me.", tone: "good", effects: [{ hidden: "karma", d: 5 }, next("dog", "3")] }] },
    ],
  },
  {
    ...ARC,
    id: "arc-dog-3",
    title: "{dog}'S BIG MOMENT",
    emoji: "🌟",
    text: "Something incredible happened with {dog} this year.",
    choices: [
      { label: "Tell me", emoji: "🐾", outcomes: [
        { weight: ({ p }) => (p.flags.dogShow ? 2 : 0.5), text: "{dog} won Best in Show at the national championship! He's famous. I'm 'the person holding the leash.'", tone: "good", effects: [{ money: 15_000 }, { followers: [20_000, 120_000] }, { fame: [2, 6] }, { stat: "happiness", d: [10, 16] }, end("dog", "champion")] },
        { weight: 1, text: "{dog} woke me up barking at 3 a.m. The kitchen was on fire. He saved my life. Local news called him a hero. He got a medal. He ate the medal.", tone: "good", effects: [{ stat: "happiness", d: [10, 16] }, { hidden: "karma", d: 4 }, end("dog", "hero")] },
      ]},
    ],
  },
]);

registerAchievements([
  { id: "arc-1", name: "Plot Twist", emoji: "📖", description: "Finish a storyline.", check: (s) => Number(s.player.flags.arcsDone) >= 1 },
  { id: "arc-4", name: "Main Character", emoji: "🎬", description: "Finish 4 storylines in one life.", check: (s) => Number(s.player.flags.arcsDone) >= 4 },
  { id: "arc-startup-unicorn", name: "Unicorn", emoji: "🦄", description: "Hold your startup all the way to an IPO.", check: (s) => s.player.flags["arcDone:startup"] === "unicorn" },
  { id: "arc-gerald", name: "Roommates", emoji: "👻", description: "Learn to live with Gerald.", check: (s) => !!s.player.flags.livesWithGerald },
]);
