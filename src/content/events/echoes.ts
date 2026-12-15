// Event pack: echoes. Consequence chains, the game's signature feature: old choices come back years later.
// Source events (childhood/teen/adult/elder/family/random) schedule these with `persona(...).echo(...)` or `echoFx(...)`.
// This file also hosts the small shared helpers used by those packs (it imports no other pack, so no cycles).
// All text in this file is original writing for Lifespan.
import { clamp, count, createPerson } from "@/engine/core";
import { registerEvents } from "@/engine/registry";
import { int, roll } from "@/engine/rng";
import type { Ctx, Effect, EventDef, Gender, HiddenKey, Person, Range, Role, StatKey } from "@/engine/types";
import { NAMES, countryById, surnameFor } from "@/engine/world";

// ---------- effect shorthands ----------
export const hap = (d: Range): Effect => ({ stat: "happiness", d });
export const hp = (d: Range): Effect => ({ stat: "health", d });
export const smt = (d: Range): Effect => ({ stat: "smarts", d });
export const lks = (d: Range): Effect => ({ stat: "looks", d });
export const karma = (d: Range): Effect => ({ hidden: "karma", d });
export const crazy = (d: Range): Effect => ({ hidden: "craziness", d });
export const will = (d: Range): Effect => ({ hidden: "willpower", d });
export const disc = (d: Range): Effect => ({ hidden: "discipline", d });
export const ath = (d: Range): Effect => ({ hidden: "athleticism", d });
export const charm = (d: Range): Effect => ({ hidden: "charisma", d });
export const cash = (m: Range): Effect => ({ money: m });
export const rel = (d: Range): Effect => ({ rel: d });
export const flag = (f: string, value: number | string | boolean = true): Effect => ({ flag: f, value });
/** Bump a lifetime counter (see CLAUDE.md standard counters). */
export const tally = (key: string, n = 1): Effect => ({ fn: ({ s }) => void count(s, key, n) });
/** Nudge the stress bar (0-100). Safe if an old save has no stress field. */
export const stress = (d: Range): Effect => ({
  fn: ({ s }) => {
    const cur = Number(s.player.stress);
    s.player.stress = clamp((Number.isFinite(cur) ? cur : 0) + roll(s, d));
  },
});

// ---------- weight helpers (always > 0, so a choice never resolves to nothing) ----------
export const wStat = (k: StatKey, scale = 25) => (c: Ctx) => 0.3 + c.p.stats[k] / scale;
export const wLowStat = (k: StatKey, scale = 25) => (c: Ctx) => 0.3 + (100 - c.p.stats[k]) / scale;
export const wHid = (k: HiddenKey, scale = 25) => (c: Ctx) => 0.3 + c.p.hidden[k] / scale;
export const wLowHid = (k: HiddenKey, scale = 25) => (c: Ctx) => 0.3 + (100 - c.p.hidden[k]) / scale;
export const wFlag = (f: string, yes: number, no: number) => (c: Ctx) => (c.p.flags[f] ? yes : no);
/** weight `yes` when the player can afford `min`, else `no` (pair with a wBroke outcome). */
export const wCash = (min: number, yes: number, no = 0) => (c: Ctx) => (c.p.money >= min ? yes : no);
export const wBroke = (min: number, yes: number) => (c: Ctx) => (c.p.money < min ? yes : 0);
export const hasCash = (n: number) => (c: Ctx) => c.p.money >= n;
export const hasAny = (c: Ctx, roles: Role[]) => Object.values(c.s.people).some((x) => x.alive && roles.includes(x.role));

// ---------- personas: stable made-up people, no RNG consumed ----------
// A persona gives an event a named stranger ("{who}") that stays the same between the popup text,
// the outcome text, an NPC created from it, and any echo scheduled from it.

export const WHO_KEYS = ["who", "who_full", "who_he", "who_him", "who_his", "Who_he", "Who_his"] as const;
export type WhoVars = Record<(typeof WHO_KEYS)[number], string>;
/** Extra template keys the echo pack fills (besides the engine's built-ins). */
export const ECHO_KEYS = [...WHO_KEYS, "ago", "thenAge"] as const;

const PET_NAMES = ["Biscuit", "Noodle", "Pickles", "Waffles", "Meatball", "Captain", "Pretzel", "Tater", "Mango", "Bean", "Sprocket", "Duchess", "Gravy", "Nugget", "Pepper", "Ziggy", "Turnip", "Lasagna"];

function hash(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Pick a stable line for this player + year (pure, no RNG): gives passive events some variety. */
export function vary<T>(c: Ctx, salt: string, arr: readonly T[]): T {
  return arr[hash(`${c.s.seed}|${c.p.birthYear}|${c.p.age}|${salt}`) % arr.length];
}

export function whoFrom(first: string, last: string, gender: Gender): WhoVars {
  const m = gender === "male";
  return {
    who: first,
    who_full: last ? `${first} ${last}` : first,
    who_he: m ? "he" : "she",
    who_him: m ? "him" : "her",
    who_his: m ? "his" : "her",
    Who_he: m ? "He" : "She",
    Who_his: m ? "His" : "Her",
  };
}

export interface PersonaOpts {
  gender?: Gender;
  /** age relative to the player, inclusive range */
  ageOffset?: [number, number];
  /** an animal (uses pet names, no surname) */
  pet?: boolean;
}

export interface Ghost {
  first: string;
  last: string;
  gender: Gender;
  age: number;
}

/** Deterministic stranger for this player + year + salt. Pure: safe to call from text functions. */
export function ghost(c: Ctx, salt: string, o: PersonaOpts = {}): Ghost {
  const p = c.p;
  const h = hash(`${c.s.seed}|${p.birthYear}|${p.first}|${p.age}|${salt}`);
  const gender: Gender = o.gender ?? (h & 1 ? "female" : "male");
  const [lo, hi] = o.ageOffset ?? [0, 0];
  const age = Math.max(0, p.age + lo + ((h >>> 22) % (hi - lo + 1)));
  if (o.pet) return { first: PET_NAMES[(h >>> 5) % PET_NAMES.length], last: "", gender, age: 1 + ((h >>> 9) % 3) };
  const c2 = countryById(p.country);
  const pool = NAMES[c2.names];
  const firsts = gender === "male" ? pool.male : pool.female;
  let idx = (h >>> 5) % firsts.length;
  if (firsts[idx] === p.first) idx = (idx + 1) % firsts.length;
  const last = surnameFor(c2.names, pool.last[(h >>> 13) % pool.last.length], gender);
  return { first: firsts[idx], last, gender, age };
}

const WHO_RE = /\{(who|who_full|who_he|who_him|who_his|Who_he|Who_his)\}/g;
function fillWho(str: string, v: WhoVars): string {
  return str.replace(WHO_RE, (_m, k: keyof WhoVars) => v[k]);
}

/** Schedule targets created via helpers (tests check that each one exists). */
export const ECHO_TARGETS = new Set<string>();

export interface Persona {
  salt: string;
  vars: (c: Ctx) => WhoVars;
  /** text function that fills {who}, {who_he}, ... (engine templates still work after) */
  t: (str: string) => (c: Ctx) => string;
  /** Effect: turn the persona into a real NPC (remembered by a later echo in the same outcome). */
  meet: (role: Role, init?: Partial<Person>) => Effect;
  /** Effect: schedule an echo that remembers this persona (and their NPC, if `meet` ran first). */
  echo: (eventId: string, inYears: Range, extra?: Record<string, string | number>) => Effect;
}

export function persona(salt: string, o: PersonaOpts = {}): Persona {
  const vars = (c: Ctx): WhoVars => {
    const g = ghost(c, salt, o);
    return whoFrom(g.first, g.last, g.gender);
  };
  const self: Persona = {
    salt,
    vars,
    t: (str) => (c) => fillWho(str, vars(c)),
    meet: (role, init = {}) => ({
      fn: (c) => {
        const g = ghost(c, salt, o);
        const person = createPerson(c.s, {
          first: g.first,
          last: g.last,
          gender: g.gender,
          age: g.age,
          relationship: 50,
          ...(o.pet ? { species: "dog", meta: { breed: "mutt" } } : {}),
          ...init,
          role,
        });
        c.vars.__id = person.id;
        if (role === "pet") count(c.s, "petsOwned");
      },
    }),
    echo: (eventId, inYears, extra) => echoFx(eventId, inYears, self, extra),
  };
  return self;
}

/**
 * Effect: schedule a consequence echo. `from` = a persona (name + any NPC it created) or "npc" (the bound NPC).
 * Stores the person's name/pronouns, the age it happened (`at`) and a stable dice roll `r` (0-99) in the echo's vars.
 * Never schedules the same echo twice at once.
 */
export function echoFx(eventId: string, inYears: Range, from?: Persona | "npc", extra: Record<string, string | number> = {}): Effect {
  ECHO_TARGETS.add(eventId);
  return {
    fn: (c) => {
      const s = c.s;
      if (s.scheduled.some((x) => x.eventId === eventId)) return;
      const vars: Record<string, string | number> = { ...extra, at: c.p.age, r: int(s, 0, 99) };
      let npcId: string | undefined;
      if (from === "npc") {
        if (c.npc) {
          Object.assign(vars, whoFrom(c.npc.first, c.npc.last, c.npc.gender));
          npcId = c.npc.id;
          vars.hadNpc = 1;
        }
      } else if (from) {
        Object.assign(vars, from.vars(c));
        const id = c.vars.__id;
        if (typeof id === "string" && s.people[id]) {
          npcId = id;
          vars.hadNpc = 1;
        }
      }
      s.scheduled.push({ eventId, atAge: c.p.age + Math.max(1, roll(s, inYears)), npcId, vars });
    },
  };
}

// ---------- echo text helpers ----------
const GENERIC: WhoVars = { who: "someone from my past", who_full: "someone from my past", who_he: "they", who_him: "them", who_his: "their", Who_he: "They", Who_his: "Their" };

export function echoVars(c: Ctx): Record<(typeof ECHO_KEYS)[number], string> {
  const v = c.vars;
  let base: WhoVars = GENERIC;
  if (typeof v.who === "string" && v.who) {
    base = { ...GENERIC };
    for (const k of WHO_KEYS) if (typeof v[k] === "string") base[k] = String(v[k]);
  } else if (c.npc) base = whoFrom(c.npc.first, c.npc.last, c.npc.gender);
  const at = Number(v.at);
  const ok = Number.isFinite(at) && at >= 0 && at < c.p.age;
  return { ...base, ago: ok ? String(c.p.age - at) : "so many", thenAge: ok ? String(at) : "younger" };
}

const ECHO_RE = /\{(who|who_full|who_he|who_him|who_his|Who_he|Who_his|ago|thenAge)\}/g;
export function fillEcho(str: string, c: Ctx): string {
  const v = echoVars(c);
  return str.replace(ECHO_RE, (_m, k: keyof typeof v) => v[k]);
}
/** Echo text function. */
export const E = (str: string) => (c: Ctx) => fillEcho(str, c);

const alive = (c: Ctx) => !!c.npc && c.npc.alive;
const gone = (c: Ctx) => !!c.vars.hadNpc && !alive(c);
/** the stable 0-99 roll stored when the echo was scheduled */
const rr = (c: Ctx) => {
  const n = Number(c.vars.r);
  return Number.isFinite(n) ? n : 50;
};
const famous = (c: Ctx) => c.p.fame.fame >= 25;
const working = (c: Ctx) => !!c.p.career && !c.p.retired;
const befriend: Effect = {
  fn: ({ npc }) => {
    if (npc && npc.alive && (npc.role === "enemy" || npc.role === "classmate")) npc.role = "friend";
  },
};
const partnerHit = (d: number): Effect => ({
  fn: (c) => {
    for (const x of Object.values(c.s.people)) if (x.alive && ["spouse", "partner", "fiance"].includes(x.role)) x.relationship = clamp(x.relationship + d);
  },
});

// ---------- variant pickers (pure functions of state + stored vars, so text and choices agree) ----------
const bullyV = (c: Ctx) => (gone(c) ? "gone" : working(c) && rr(c) < 45 ? "boss" : c.p.age >= 24 && rr(c) < 75 ? "doctor" : "sorry");
const cheatV = (c: Ctx) => (famous(c) ? "famous" : "dinner");
const rageV = (c: Ctx) => (working(c) && rr(c) < 60 ? "boss" : "neighbor");
const feudV = (c: Ctx) => (hasAny(c, ["brother", "sister"]) && rr(c) < 60 ? "inlaw" : "coworker");
const loanV = (c: Ctx) => (!alive(c) ? "gone" : c.npc && c.npc.generosity >= 45 ? "paid" : "stiffed");

export const ECHO_EVENTS: EventDef[] = [
  // 1. The bully you stood up to (childhood: kid-bully)
  {
    id: "echo-bully-returns",
    manual: true,
    tag: "Echo",
    title: "OLD NEMESIS",
    emoji: "🪃",
    text: (c) => {
      const v = bullyV(c);
      if (v === "boss") return fillEcho("My department got a new boss today: {who_full}. The same {who} who dangled my backpack over a storm drain {ago} years ago. {Who_he} shook my hand like we'd never met.", c);
      if (v === "doctor") return fillEcho("My new doctor walked in and snapped on a glove. Dr. {who_full}. The kid who gave me noogies until I cried {ago} years ago is now in charge of my blood pressure. Which is rising.", c);
      if (v === "gone") return fillEcho("I heard {who}, my old playground nemesis, died. At the service {who_his} sister told me {who_he} used to talk about 'the one kid who wouldn't fold.' That was me.", c);
      return fillEcho("I got a 900-word message from {who}, the playground menace who made my life miserable {ago} years ago. It's an apology. It has a table of contents.", c);
    },
    choices: [
      {
        label: "Remind them who I am, sweetly",
        emoji: "😇",
        when: (c) => bullyV(c) === "boss",
        outcomes: [
          { weight: wHid("charisma"), text: E("{who} went pale, then bought me lunch every Friday for a month. Guilt is a renewable resource."), effects: [hap(6), rel(15)], tone: "good" },
          { weight: 1.5, text: E("{Who_he} laughed, said 'kids are dumb,' and handed me the worst account in the building."), effects: [hap(-6), rel(-10), stress(8)], tone: "bad" },
        ],
      },
      {
        label: "Out-work the old bully",
        emoji: "📈",
        when: (c) => bullyV(c) === "boss",
        outcomes: [
          { weight: wHid("discipline"), text: E("I made {who} look so good in the quarterly review that {who_he} owes me forever. Revenge, but with spreadsheets."), effects: [hap(4), disc(4), rel(10)], tone: "good" },
          { weight: 1, text: E("I worked twelve-hour days. {who} took credit for all of it. Some kids never stop taking lunch money."), effects: [hap(-5), hp(-3), stress(10)], tone: "bad" },
        ],
      },
      { label: "Act like strangers", emoji: "🤐", when: (c) => bullyV(c) === "boss", outcomes: [{ text: E("We kept up a professional silence so thick you could spread it on toast."), effects: [hap(-1), will(3)] }] },
      { label: "Ask for a different doctor", emoji: "🚪", when: (c) => bullyV(c) === "doctor", outcomes: [{ text: E("I asked for someone else. The nurse asked why. I said 'personal reasons, also wedgies.'"), effects: [hap(3)] }] },
      {
        label: "Let bygones be bygones",
        emoji: "🕊️",
        when: (c) => bullyV(c) === "doctor",
        outcomes: [
          { weight: wHid("karma"), text: E("Dr. {who} was gentle, thorough, and quietly apologized while checking my reflexes. Healing, on several levels."), effects: [hp(5), hap(5), karma(3), rel(15)], tone: "good" },
          { weight: 1, text: E("{Who_he} was fine. The stethoscope was ice cold, though, and I choose to believe that was personal."), effects: [hp(3)] },
        ],
      },
      { label: "Bring up the noogies", emoji: "🫵", when: (c) => bullyV(c) === "doctor", outcomes: [{ text: E("{Who_he} turned red and waived my bill. Decades late, but the playground finally paid out."), effects: [cash([50, 300]), hap(6), hp(2)], tone: "good" }] },
      { label: "Forgive", emoji: "🤝", when: (c) => bullyV(c) === "sorry", outcomes: [{ text: E("We met for coffee. {who} cried a little into a scone. I walked out ten pounds lighter, emotionally."), effects: [hap(8), karma(5), rel(30), befriend], tone: "good" }] },
      { label: "Leave it on read", emoji: "👀", when: (c) => bullyV(c) === "sorry", outcomes: [{ text: E("I read every word, then left it on read. Some messages belong in a museum, not a reply thread."), effects: [hap(3), will(2)] }] },
      { label: "Reply: 'Noted.'", emoji: "📝", when: (c) => bullyV(c) === "sorry", outcomes: [{ text: E("I replied 'Noted.' {who} sent back eleven question marks. Delicious."), effects: [hap(5), crazy(2)] }] },
      { label: "Pay my respects", emoji: "🕯️", when: (c) => bullyV(c) === "gone", outcomes: [{ text: E("I signed the guestbook: 'You were terrible at recess. I hope you got better at everything else.' Then I cried in the parking lot, which surprised me."), effects: [hap(-3), karma(3)] }] },
      { label: "Skip it", emoji: "🥪", when: (c) => bullyV(c) === "gone", outcomes: [{ text: E("I skipped the service and ate a sandwich on the old playground bench. My sandwich. Nobody took it."), effects: [hap(1)] }] },
    ],
  },
  // 2. The bully you made peace with (childhood: kid-bully, share lunch)
  {
    id: "echo-bully-redeemed",
    manual: true,
    tag: "Echo",
    title: "SECOND HELPING",
    emoji: "🚒",
    text: (c) =>
      gone(c)
        ? fillEcho("A plaque went up at the {city} fire station for {who}, the kid I started sharing my lunch with {ago} years ago instead of fighting. Under {who_his} name: 'Always fed the crew first.'", c)
        : fillEcho("My car slid into a ditch on an icy road. The firefighter who pried my door open was {who}, the lunch thief I started sharing with {ago} years ago. 'You still owe me half a sandwich,' {who_he} said.", c),
    choices: [
      { label: "Buy a whole sandwich, finally", emoji: "🥪", when: (c) => !gone(c), outcomes: [{ text: E("I bought {who} the biggest sandwich in {city}. We ate it on the bumper of the fire truck. Best meal of my adult life."), effects: [hap(8), hp(2), rel(20), karma(3), befriend], tone: "good" }] },
      { label: "Hug it out", emoji: "🫂", when: (c) => !gone(c), outcomes: [{ text: E("I hugged {who} in front of the whole crew. {Who_he} pretended to hate it. {Who_he} did not hate it."), effects: [hap(6), rel(15), befriend], tone: "good" }] },
      { label: "Visit the plaque", emoji: "🪧", when: gone, outcomes: [{ text: E("I left half a sandwich under the plaque. A crow took it within a minute. {who} would have respected the hustle."), effects: [hap(2), karma(2)] }] },
    ],
  },
  // 3. The lonely new kid you sat with (childhood: kid-new-kid)
  {
    id: "echo-lonely-kid",
    manual: true,
    tag: "Echo",
    title: "THE PUDDING CUP DEBT",
    emoji: "💌",
    text: E("A letter with an actual wax seal arrived from {who_full}, the new kid I sat with at lunch {ago} years ago when nobody else would. {Who_he} runs a company now and writes that {who_he} 'never forgot the kid with the extra pudding cup.'"),
    choices: [
      {
        label: "Accept the thank-you gift",
        emoji: "🎁",
        outcomes: [
          { weight: 3, text: E("Inside the next envelope: a check and a drawing of us at lunch, done by a professional artist. I'm framing both. Mostly the check."), effects: [cash([3000, 15000]), hap(8)], tone: "good" },
          { weight: 1, text: E("{who} paid off a chunk of my debts and sent a pudding cup. Gold-plated. I can't eat it. I'll never sell it."), effects: [cash([15000, 40000]), hap(10)], tone: "major" },
        ],
      },
      { label: "Just get coffee", emoji: "☕", outcomes: [{ text: E("We talked for four hours. {Who_he} still eats the pudding first. Some people don't change, and that's the good news."), effects: [hap(10), karma(3), { addPerson: { role: "friend", relationship: 80 } }], tone: "good" }] },
      { label: "Decline politely", emoji: "🙏", outcomes: [{ text: E("I told {who} that sitting next to someone isn't a loan. {Who_he} donated the money to the school lunch program in my name anyway."), effects: [karma(8), hap(5)], tone: "good" }] },
    ],
  },
  // 4. The wallet you returned (adult: adult-found-wallet)
  {
    id: "echo-wallet-reward",
    manual: true,
    tag: "Echo",
    title: "RETURN TO SENDER",
    emoji: "👛",
    text: E("A lawyer in a very shiny suit tracked me down. The client: {who_full}, owner of the wallet I returned {ago} years ago. {who} has since become extremely rich and has a long memory."),
    choices: [
      {
        label: "Accept the reward",
        emoji: "💰",
        outcomes: [
          { weight: 4, text: E("{who} sent a reward and a note: 'Nobody returns wallets. You're a myth.' I'm a well-funded myth now."), effects: [cash([2000, 12000]), hap(8)], tone: "good" },
          { weight: 1, text: E("The reward had so many zeros I counted them twice, then a third time out loud. Honesty: the best-paying job I ever had."), effects: [cash([25000, 50000]), hap(14)], tone: "major" },
        ],
      },
      { label: "Ask them to donate it", emoji: "🏥", outcomes: [{ text: E("I asked {who} to give it to the children's hospital instead. There's a reading nook there now with my name on a little brass plate."), effects: [karma(10), hap(9)], tone: "good" }] },
      {
        label: "Ask for a job instead",
        emoji: "💼",
        when: (c) => c.p.age < 62,
        outcomes: [
          { weight: wHid("charisma"), text: E("{who} laughed, then made one phone call. I got a consulting gig with free snacks and a terrifying espresso machine."), effects: [hap(8), cash([1000, 4000]), smt(2)], tone: "good" },
          { weight: 1, text: E("{who} sent a signed book about 'manifesting abundance.' It's 400 pages. The reward was the book. I hate it here."), effects: [hap(-2), smt(1)] },
        ],
      },
    ],
  },
  // 5. The wallet you kept (adult: adult-found-wallet)
  {
    id: "echo-wallet-karma",
    manual: true,
    tag: "Echo",
    title: "THE UNIVERSE KEEPS RECEIPTS",
    emoji: "🧾",
    text: E("Someone lifted my wallet on the bus, two blocks from where I pocketed a stranger's {ago} years ago. I can hear the universe doing a slow clap."),
    choices: [
      {
        label: "Report it",
        emoji: "👮",
        outcomes: [
          { weight: wCash(400, 3), text: E("The officer took my report, looked at me for a long beat, and said 'happens to the best of us.' He did not seem to mean me."), effects: [cash([-400, -100]), hap(-5)], tone: "bad" },
          { weight: wBroke(400, 3), text: E("The thief got my library card, a bus pass and a coupon for free coffee. Joke's on them. The coupon was expired."), effects: [hap(-3)], tone: "bad" },
          { weight: 1, text: E("It turned up in a mailbox with everything inside and a sticky note: 'Do better.' Fair."), effects: [hap(2), karma(3)] },
        ],
      },
      { label: "Accept the karma", emoji: "🧘", outcomes: [{ text: E("I let it go, then finally mailed an anonymous apology to the address I'd memorized all those years ago. My chest unclenched for the first time in a decade."), effects: [karma(10), hap(3)], tone: "good" }] },
    ],
  },
  // 6. The test you cheated on (teen: teen-cheat-test)
  {
    id: "echo-cheat-resurfaces",
    manual: true,
    tag: "Echo",
    title: "PERMANENT RECORD",
    emoji: "📰",
    text: (c) =>
      cheatV(c) === "famous"
        ? fillEcho("A gossip site dug up my high school chemistry final. Every answer copied, spelling mistakes included, from {who}, who sat next to me {ago} years ago. The headline is brutal and has a pun in it.", c)
        : fillEcho("At a dinner party, {who}, who sat next to me in that exam room {ago} years ago, tapped a glass and told the whole table I copied {who_his} chemistry final. Word for word. Including the doodles.", c),
    choices: [
      {
        label: "Own it",
        emoji: "🙋",
        outcomes: [
          {
            weight: wHid("charisma"),
            text: (c) =>
              famous(c)
                ? fillEcho("I posted a video: 'I cheated at 16. Kids, don't. Also, {who}, sorry.' The comments called it refreshing. My numbers went up. Honesty is a weird business model.", c)
                : fillEcho("I raised my glass and said 'Guilty, and {who} misspelled molecule.' The table howled. {who} bought the next round.", c),
            effects: [hap(5), { fame: [0, 3] }, { followers: [0, 2000] }, karma(3)],
            tone: "good",
          },
          { weight: 1, text: E("I came clean. People nodded politely, the way you nod at a dog that just knocked over a lamp. It'll pass. Probably."), effects: [hap(-4), { fame: [-3, 0] }], tone: "bad" },
        ],
      },
      {
        label: "Deny everything",
        emoji: "🙅",
        outcomes: [
          { weight: wHid("charisma", 40), text: E("I denied it with such calm confidence that people started apologizing to me. I may be a little bit of a monster. Noted."), effects: [hap(3), karma(-4), crazy(3)] },
          { weight: 2, text: E("{who} produced a photo of both tests side by side. Kept on {who_his} phone for {ago} years. That's not a grudge, that's an archive."), effects: [hap(-8), { fame: [-6, 0] }, karma(-3)], tone: "bad" },
        ],
      },
      { label: "Blame the kid I copied from", emoji: "👉", outcomes: [{ text: E("I claimed {who} copied ME. Nobody believed it, including me. I spent the rest of the night eating bread rolls in silence."), effects: [hap(-6), karma(-5), { fame: [-4, 0] }], tone: "bad" }] },
    ],
  },
  // 7. The stray you rescued (childhood: kid-stray-dog, random: random-stray-animal)
  {
    id: "echo-pet-hero",
    manual: true,
    tag: "Echo",
    title: "GOOD DOG",
    emoji: "🐕",
    text: (c) =>
      alive(c)
        ? fillEcho("At 3 a.m. {who} would not stop barking. I got up to yell and smelled smoke: the toaster had decided to become a flamethrower. The mutt I pulled out of a ditch {ago} years ago just paid me back with interest.", c)
        : fillEcho("My smoke alarm had a dead battery. What woke me tonight was a stray barking at my window, a scruffy mutt that looked exactly like {who}, the dog I rescued {ago} years ago. By the time I'd put the fire out, it was gone.", c),
    choices: [
      { label: "Buy the hero a steak", emoji: "🥩", when: alive, outcomes: [{ text: E("{who} got the most expensive steak in {city}, cut into hero-sized pieces. {Who_he} inhaled it in nine seconds and threw up on my shoe. Worth it."), effects: [hap(12), rel(20), karma(2)], tone: "good" }] },
      { label: "Call the local news", emoji: "📺", when: alive, outcomes: [{ text: E("{who} made the evening news: 'Local Mutt Outsmarts Toaster.' {Who_he} gets recognized at the park now and is insufferable about it."), effects: [hap(10), { followers: [50, 800] }, rel(10)], tone: "good" }] },
      { label: "Leave food out for the stray", emoji: "🥣", when: (c) => !alive(c), outcomes: [{ text: E("I left a bowl out every night for a month. It was always empty by morning. I have decided not to investigate."), effects: [hap(6), karma(4)] }] },
      {
        label: "Adopt another rescue",
        emoji: "🏠",
        when: (c) => !alive(c),
        outcomes: [{ text: E("I went to the shelter and walked out with the scruffiest dog there. It reminded me of {who}. It also ate a sock on the drive home."), effects: [hap(10), karma(3), { addPerson: { role: "pet", species: "dog", relationship: 70, age: 2 } }, tally("petsOwned")], tone: "good" }],
      },
    ],
  },
  // 8. The friend you ditched (teen: teen-ditch-friend)
  {
    id: "echo-ditched-friend",
    manual: true,
    tag: "Echo",
    title: "PLUS ONE",
    emoji: "🎂",
    text: (c) =>
      hasAny(c, ["spouse"])
        ? fillEcho("At my anniversary party, a familiar face walked in holding a gift bag: {who}, the friend I dumped for the cool kids {ago} years ago. Nobody invited {who_him}. Everybody noticed.", c)
        : fillEcho("At my birthday dinner, a familiar face walked in with a cake: {who}, the friend I dumped for the cool kids {ago} years ago. The icing said 'REMEMBER ME?' in blue.", c),
    choices: [
      {
        label: "Finally apologize",
        emoji: "🫶",
        outcomes: [
          { weight: wHid("karma"), text: E("I apologized for being a tiny social climber at 15. {who} said {who_he}'d waited {ago} years to hear it, then cut me the biggest slice."), effects: [hap(10), karma(5), { addPerson: { role: "friend", relationship: 70 } }], tone: "good" },
          { weight: 1, text: E("I apologized. {who} said 'I know,' set the gift on the table and left. It was a framed photo of me standing alone at prom. Art."), effects: [hap(-4), karma(3)], tone: "bad" },
        ],
      },
      { label: "Pretend not to remember", emoji: "🤷", outcomes: [{ text: E("I said 'Sorry, have we met?' {who} recited my childhood phone number and my locker combination, then left. I changed every password I own that night."), effects: [hap(-5), karma(-3), crazy(2)], tone: "bad" }] },
      { label: "Ask them to leave", emoji: "🚪", outcomes: [{ text: E("I had {who} shown out. The room went silent. My aunt whispered 'well, that was dark' into her wine glass. She wasn't wrong."), effects: [hap(-3), karma(-5)], tone: "bad" }] },
    ],
  },
  // 9. The scam you fell for (adult: adult-phone-scam)
  {
    id: "echo-scammer-caught",
    manual: true,
    tag: "Echo",
    title: "JUSTICE, EVENTUALLY",
    emoji: "🚔",
    text: E("Police busted the call center behind the scam that got me {ago} years ago. They found a whiteboard with every victim's name on it. Mine had a smiley face next to it."),
    choices: [
      { label: "Take the refund", emoji: "💵", outcomes: [{ text: E("I got some of my money back, plus a pamphlet titled 'So You Got Scammed.' I read it cover to cover, out of spite."), effects: [cash([300, 2500]), hap(6), smt(1)], tone: "good" }] },
      {
        label: "Testify at the trial",
        emoji: "⚖️",
        outcomes: [
          { weight: wHid("willpower"), text: E("On the stand, I pointed at the ringleader and said 'You called me sweetheart.' The gallery gasped. I got restitution and a round of applause from the bailiff."), effects: [cash([1000, 4000]), hap(10), karma(4)], tone: "good" },
          { weight: 1, text: E("The defense asked why I paid a 'tax agency' in gift cards. I had no good answer. I still got a refund. I also got a nickname at the courthouse."), effects: [cash([200, 1200]), hap(-2)] },
        ],
      },
    ],
  },
  // 10. The sketchy investment (adult: adult-sketchy-investment)
  {
    id: "echo-pyramid-fallout",
    manual: true,
    tag: "Echo",
    title: "THE OPPORTUNITY",
    emoji: "📉",
    text: (c) =>
      rr(c) < 72
        ? fillEcho("The 'opportunity' {who} sold me {ago} years ago officially collapsed. {who} fled to a country with no extradition treaty and an excellent beach. I'm on the official list of victims, alphabetized.", c)
        : fillEcho("The ridiculous scheme {who} talked me into {ago} years ago did something nobody predicted, including {who}: it went up. A lot. My phone keeps making a cash register sound.", c),
    choices: [
      {
        label: "Join the lawsuit",
        emoji: "⚖️",
        when: (c) => rr(c) < 72,
        outcomes: [
          { weight: 2, text: E("After three years of paperwork, the settlement check arrived. It covered about a third of the loss and none of my faith in humanity."), effects: [cash([500, 3000]), hap(2)] },
          { weight: 1, text: E("The lawyers took 90 percent. My check was for an amount that would embarrass a vending machine."), effects: [cash([5, 60]), hap(-4)], tone: "bad" },
        ],
      },
      { label: "Write it off as tuition", emoji: "🎓", when: (c) => rr(c) < 72, outcomes: [{ text: E("I called it an expensive lesson. The lesson: if a man says 'passive income' at a barbecue, leave the barbecue."), effects: [smt(4), will(4), hap(-1)] }] },
      { label: "Cash out now", emoji: "💸", when: (c) => rr(c) >= 72, outcomes: [{ text: E("I sold everything and didn't look back. Twelve days later it crashed to zero. I have never felt so smug."), effects: [cash([8000, 30000]), hap(12)], tone: "major" }] },
      {
        label: "Hold for the moon",
        emoji: "🚀",
        when: (c) => rr(c) >= 72,
        outcomes: [
          { weight: 1, text: E("It doubled again. Then I sold. People call this 'skill.' It was not skill."), effects: [cash([25000, 50000]), hap(14)], tone: "major" },
          { weight: 3, text: E("It went to zero overnight. I watched a small fortune evaporate while brushing my teeth. Very clean mouth, though."), effects: [hap(-10), will(3)], tone: "bad" },
        ],
      },
    ],
  },
  // 11. The classmate you tutored (teen: teen-tutor-classmate)
  {
    id: "echo-tutee-thanks",
    manual: true,
    tag: "Echo",
    title: "TEACHER'S PAYBACK",
    emoji: "🎓",
    text: E("{who}, the classmate I tutored for free in algebra {ago} years ago, is a surgeon now. {Who_he} sent me a fancy card and a coupon: 'One (1) free medical favor. No questions asked.'"),
    choices: [
      { label: "Cash in the favor", emoji: "🩺", outcomes: [{ text: E("Dr. {who} fixed my bad knee, my posture and my outlook on life. {Who_he} still counts on {who_his} fingers when nobody is looking."), effects: [hp([8, 15]), hap(6)], tone: "good" }] },
      { label: "Frame the card", emoji: "🖼️", outcomes: [{ text: E("The card hangs over my desk. When I doubt myself, I look at it. Then I remember {who} once wrote that x equals 'banana.'"), effects: [hap(6), smt(2), karma(2)], tone: "good" }] },
    ],
  },
  // 12. Road rage (adult: adult-road-rage)
  {
    id: "echo-road-rage",
    manual: true,
    tag: "Echo",
    title: "SMALL WORLD",
    emoji: "🚗",
    text: (c) =>
      rageV(c) === "boss"
        ? fillEcho("My new boss walked in for introductions. I knew that face. It's the driver I screamed at on the highway {ago} years ago, using words I can't repeat at work. {Who_he} stared at me for one very long second.", c)
        : fillEcho("New neighbors moved in next door. I went over with cookies and froze: it's the driver I screamed at on the highway {ago} years ago. {Who_he} recognized me too. The cookies suddenly felt like evidence.", c),
    choices: [
      {
        label: "Apologize immediately",
        emoji: "🙇",
        outcomes: [
          { weight: wHid("charisma"), text: E("I apologized before {who} could say a word. {Who_he} laughed and admitted {who_he} cut me off that day. Now we carpool, which is either growth or a hostage situation."), effects: [hap(6), karma(4)], tone: "good" },
          { weight: 1, text: E("I apologized. {who} said 'I know,' in a tone that will haunt every interaction we ever have."), effects: [hap(-4), karma(2), stress(5)], tone: "bad" },
        ],
      },
      { label: "Pretend it wasn't me", emoji: "🥸", outcomes: [{ text: E("I said I have a twin. I do not have a twin. I now have to maintain a twin."), effects: [hap(-2), crazy(4), karma(-2)] }] },
      { label: "Bring it up first, loudly", emoji: "📢", outcomes: [{ text: E("I said 'Hey, you're the one who can't merge!' {who} did not find this charming. Nobody within earshot found it charming."), effects: [hap(-6), karma(-3), crazy(3)], tone: "bad" }] },
    ],
  },
  // 13. Jury duty (adult: adult-jury-duty)
  {
    id: "echo-jury-letter",
    manual: true,
    tag: "Echo",
    title: "A LETTER FROM THE CASE",
    emoji: "✉️",
    text: (c) => {
      if (c.vars.vote === "innocent")
        return rr(c) < 65
          ? fillEcho("A letter came from {who_full}, the defendant my jury acquitted {ago} years ago. {Who_he} runs a youth boxing gym now and wanted me to know my 'not guilty' gave {who_him} a second life.", c)
          : fillEcho("I saw {who_full} on the news, arrested for the exact thing my jury let {who_him} walk on {ago} years ago. The anchor said 'again.' I felt that word in my teeth.", c);
      return rr(c) < 50
        ? fillEcho("New evidence came out in the case I sat on {ago} years ago. {who_full}, who I voted to convict, was innocent. {Who_he} walked out of prison today. I watched it on TV with the sound off.", c)
        : fillEcho("{who_full}, the defendant I voted to convict {ago} years ago, wrote me from prison. Neat handwriting. {Who_he} said we made the right call and that {who_he} teaches a reading class inside now.", c);
    },
    choices: [
      { label: "Write back", emoji: "🖊️", outcomes: [{ text: E("I wrote back three pages. I don't know if I got it right back then. I know this part is right."), effects: [hap(4), karma(5), smt(1)], tone: "good" }] },
      { label: "Try to forget it", emoji: "🫥", outcomes: [{ text: E("I put the whole thing in a mental drawer and leaned on it. The drawer rattles sometimes, usually around 2 a.m."), effects: [hap(-3), will(2), stress(4)] }] },
    ],
  },
  // 14. Online fight (adult: adult-online-argument)
  {
    id: "echo-online-feud",
    manual: true,
    tag: "Echo",
    title: "LOGGED IN, LOGGED OFF",
    emoji: "💻",
    text: (c) =>
      feudV(c) === "inlaw"
        ? fillEcho("My sibling brought a new partner to dinner: {who}. Last time we spoke was {ago} years ago in a comment section, where I called {who_him} 'a participation trophy that learned to type.' {Who_he} remembers. {Who_he} has screenshots.", c)
        : fillEcho("The new hire at work introduced {who_him}self with {who_his} old username. My stomach dropped. {ago} years ago I called that exact username 'a participation trophy that learned to type' in a 400-comment thread.", c),
    choices: [
      {
        label: "Confess and apologize",
        emoji: "🏳️",
        outcomes: [
          { weight: wHid("charisma"), text: E("I confessed. {who} laughed so hard {who_he} snorted, admitted {who_he} called me 'a damp sock' that same night, and we became actual friends."), effects: [hap(8), karma(4), { addPerson: { role: "friend", relationship: 65 } }], tone: "good" },
          { weight: 1, text: E("I confessed. {who} nodded slowly and said 'I know. I've always known.' Then {who_he} smiled. I haven't slept right since."), effects: [hap(-4), karma(2), stress(5)], tone: "bad" },
        ],
      },
      { label: "Say nothing, ever", emoji: "🤫", outcomes: [{ text: E("I deleted my old account under the table. My heart rate hit numbers usually reserved for marathons."), effects: [hap(-2), hp(-1), will(2)] }] },
      { label: "Resume the argument", emoji: "⌨️", outcomes: [{ text: E("I said 'For the record, I was right about the pineapple thing.' We argued for three hours. Everyone else went home."), effects: [hap(3), crazy(4)] }] },
    ],
  },
  // 15. Time capsule (childhood: kid-time-capsule)
  {
    id: "echo-time-capsule",
    manual: true,
    tag: "Echo",
    title: "DEAR FUTURE ME",
    emoji: "📦",
    text: E("I dug up the time capsule I buried when I was {thenAge}. Inside: a rock I was sure was a dinosaur egg, a drawing of me as an astronaut-ninja, and a note: 'Dear future me, are you rich yet?'"),
    choices: [
      {
        label: "Answer the note honestly",
        emoji: "✍️",
        outcomes: [
          { weight: (c) => (c.p.money >= 50000 ? 5 : 0), text: E("I wrote back: 'Yes, kid. We did okay.' I tucked a crisp bill in the box for the next dig. Little me would lose it."), effects: [hap(10)], tone: "good" },
          { weight: (c) => (c.p.money < 50000 ? 5 : 0), text: E("I wrote back: 'Not yet, but I have a really nice chair.' Then I sat in the dirt for a while. The dinosaur egg is still a rock."), effects: [hap(-2), will(3)] },
        ],
      },
      { label: "Add something and rebury it", emoji: "🪏", outcomes: [{ text: E("I added a newspaper, a photo of today and a note: 'Dear even-older me, please moisturize.' Back in the ground it went."), effects: [hap(6), karma(1)], tone: "good" }] },
    ],
  },
  // 16. The window you confessed to breaking (childhood: kid-broken-window)
  {
    id: "echo-window-honest",
    manual: true,
    tag: "Echo",
    title: "THE NEIGHBOR'S WILL",
    emoji: "🪟",
    text: E("A lawyer called. {who_full}, my old next-door neighbor, passed away and left me something in {who_his} will, 'for the honest kid who knocked on my door with a baseball and a confession {ago} years ago.'"),
    effects: [cash([1000, 8000]), hap(6), karma(3)],
    tone: "good",
  },
  // 17. The window you lied about (childhood: kid-broken-window)
  {
    id: "echo-window-liar",
    manual: true,
    tag: "Echo",
    title: "THE NEIGHBOR'S WILL",
    emoji: "⚾",
    text: E("A lawyer mailed me a small box from the estate of {who_full}, my old next-door neighbor. Inside was the baseball that went through {who_his} window {ago} years ago, and a note: 'I always knew. Love, the window.'"),
    effects: [hap(-3), karma(2), smt(1)],
  },
  // 18. The photo from that party (teen: teen-house-party)
  {
    id: "echo-party-photo",
    manual: true,
    mature: true,
    tag: "Echo",
    title: "THROWBACK",
    emoji: "📸",
    text: (c) =>
      famous(c)
        ? fillEcho("A tabloid ran a photo from a house party {ago} years ago: teenage me on a kitchen counter, wearing a lampshade, holding a garden gnome over my head like a trophy. Front page.", c)
        : fillEcho("Someone posted a throwback from a house party {ago} years ago: teenage me on a kitchen counter, wearing a lampshade, holding a garden gnome over my head like a trophy. My coworkers found it in under an hour.", c),
    choices: [
      {
        label: "Lean into it",
        emoji: "🗿",
        outcomes: [
          { weight: wHid("charisma"), text: E("I bought a gnome and put it on my desk. The photo became a beloved meme. People call me the Gnome Lord now, respectfully."), effects: [hap(8), { followers: [200, 5000] }, { fame: [0, 3] }], tone: "good" },
          { weight: 1, text: E("I leaned in. People leaned out. The gnome bit died on arrival, and my dignity attended the funeral."), effects: [hap(-5)], tone: "bad" },
        ],
      },
      { label: "Get it taken down", emoji: "🧹", outcomes: [{ text: E("I filed six takedown requests. It came down. It also got reposted 300 times by people asking why it came down."), effects: [hap(-6), { followers: [0, 500] }], tone: "bad" }] },
    ],
  },
  // 19. The stranded stranger (adult: adult-flat-tire)
  {
    id: "echo-stranded-stranger",
    manual: true,
    tag: "Echo",
    title: "ROADSIDE KARMA",
    emoji: "🛞",
    text: E("A courier handed me an envelope from {who_full}, the stranger whose flat tire I changed in the rain {ago} years ago. I never even asked {who_his} name. {Who_he} clearly asked around for mine."),
    choices: [
      {
        label: "Open it",
        emoji: "✉️",
        outcomes: [
          { weight: 3, text: E("A check and a card: 'You got me to the most important meeting of my life. Thank you.' I don't fully understand, but I'll take it."), effects: [cash([1500, 9000]), hap(8)], tone: "good" },
          { weight: 1, text: E("Inside was a key to a lake cabin: 'Yours one week every summer, forever.' I've never cried over a key before."), effects: [hap(15), karma(3)], tone: "major" },
        ],
      },
      { label: "Return it unopened", emoji: "↩️", outcomes: [{ text: E("I sent it back with a note: 'It was a tire. Pass it on.' Somewhere out there, I like to think, a lot of tires are getting changed."), effects: [karma(10), hap(5)], tone: "good" }] },
    ],
  },
  // 20. The pinky promise (childhood: kid-pinky-promise)
  {
    id: "echo-pinky-promise",
    manual: true,
    tag: "Echo",
    title: "THE OLD OAK TREE",
    emoji: "🌳",
    text: E("Today's the day. {ago} years ago, {who} and I pinky-swore to meet under the old oak by the {city} playground, no matter what. I haven't seen {who_him} in decades."),
    choices: [
      {
        label: "Go to the tree",
        emoji: "🚶",
        outcomes: [
          { weight: 2, text: E("{who} was already there, sitting on the same root, holding two juice boxes. We drank them in silence, then talked until the streetlights came on."), effects: [hap(15), karma(3), { addPerson: { role: "bestfriend", relationship: 85 } }], tone: "major" },
          { weight: 1, text: E("Nobody came. But freshly carved into the bark were our initials and the words 'sorry, can't, love you.' I stood there for a long time."), effects: [hap(4), will(2)] },
          { weight: 1, text: E("The tree had been cut down for a parking lot. {who} was standing in space 14, also looking betrayed. We laughed until we wheezed."), effects: [hap(12), { addPerson: { role: "friend", relationship: 75 } }], tone: "good" },
        ],
      },
      { label: "Stay home", emoji: "🛋️", outcomes: [{ text: E("I stayed home. Around sunset I felt a weird tug on my pinky. I ignored it. I'll be thinking about this one for a while."), effects: [hap(-6), karma(-2)], tone: "bad" }] },
    ],
  },
  // 21. First love (teen: teen-first-heartbreak)
  {
    id: "echo-first-love",
    manual: true,
    tag: "Echo",
    title: "WHAT IF",
    emoji: "💭",
    text: E("{who}, who broke my heart when I was {thenAge}, messaged me out of nowhere. Four paragraphs about 'what could have been' and a photo of the bench where it ended."),
    choices: [
      {
        label: "Reply warmly",
        emoji: "☀️",
        outcomes: [
          { weight: (c) => (hasAny(c, ["spouse", "partner", "fiance"]) ? 1 : 3), text: E("We laughed about our teenage selves and agreed we were both terrible at {thenAge}. Closure, at last, with emojis."), effects: [hap(8), karma(2)], tone: "good" },
          { weight: (c) => (hasAny(c, ["spouse", "partner", "fiance"]) ? 3 : 0), text: E("My partner read over my shoulder and asked who {who} was. I said 'a ghost.' That answer did not land."), effects: [hap(-6), partnerHit(-10)], tone: "bad" },
        ],
      },
      { label: "Ignore it", emoji: "🧊", outcomes: [{ text: E("I left it on read. Teenage me screamed from somewhere deep inside. Grown me ate a sandwich."), effects: [hap(3), will(3)] }] },
      { label: "Send one thumbs-up", emoji: "👍", outcomes: [{ text: E("One thumbs-up emoji in reply to four paragraphs. The most powerful move I have ever made."), effects: [hap(6), crazy(2)], tone: "good" }] },
    ],
  },
  // 22. The coworker who stole credit (adult: adult-credit-thief)
  {
    id: "echo-credit-thief",
    manual: true,
    tag: "Echo",
    title: "CREDIT REPORT",
    emoji: "🏢",
    text: (c) =>
      rr(c) < 55
        ? fillEcho("{who_full}, the coworker who stole credit for my project {ago} years ago, got arrested for embezzlement. The news showed {who_him} leaving court with a coat over {who_his} head. I'm pretty sure it was my coat.", c)
        : fillEcho("{who_full}, the coworker who stole credit for my project {ago} years ago, is a CEO now. {Who_he} just gave a big keynote called 'The Power of Ideas.' Several of the ideas were mine.", c),
    choices: [
      { label: "Send a gracious message", emoji: "💐", outcomes: [{ text: E("I sent: 'Thinking of you.' Three words. Weaponized politeness. I slept like a baby."), effects: [hap(6), karma(1)], tone: "good" }] },
      {
        label: "Tell everyone what happened",
        emoji: "🗣️",
        outcomes: [
          { weight: wHid("charisma"), text: E("I told the story at a conference. Turns out I'm not the only one {who} borrowed from. We formed a support group. We have mugs."), effects: [hap(8), { followers: [100, 2000] }], tone: "good" },
          { weight: 1, text: E("Nobody believed me. One person said 'sounds like jealousy' and walked off. It is jealousy. It's also true."), effects: [hap(-5), stress(5)], tone: "bad" },
        ],
      },
      { label: "Let it go", emoji: "🍃", outcomes: [{ text: E("I let it go. I really did. I only think about it on weekdays."), effects: [hap(2), will(3)] }] },
    ],
  },
  // 23. The cursed object (random: random-cursed-object)
  {
    id: "echo-cursed-object",
    manual: true,
    tag: "Echo",
    title: "IT CAME BACK",
    emoji: "🎶",
    text: E("The cursed music box I got rid of {ago} years ago was sitting on my doorstep this morning. Damp. Slightly scorched. Playing its little song."),
    choices: [
      {
        label: "Bury it in concrete",
        emoji: "🧱",
        outcomes: [
          { weight: 2, text: E("I poured a whole bag of concrete over it in the yard. The patio looks lovely. Some nights the patio hums."), effects: [hap(-2), crazy(4)] },
          { weight: wCash(500, 1, 0), text: E("Overnight the concrete cracked in the exact shape of a treble clef. I paid a contractor to remove the whole slab. He wouldn't say why he left so fast."), effects: [hap(-6), crazy(6), cash([-500, -100])], tone: "bad" },
        ],
      },
      { label: "Sell it online", emoji: "🛒", outcomes: [{ text: E("A collector paid good money and thanked me 'for finally letting it go.' The listing vanished. So did the collector's profile."), effects: [cash([300, 2500]), hap(4), crazy(3)], tone: "good" }] },
      { label: "Keep it, respectfully", emoji: "🙇", outcomes: [{ text: E("I gave it a shelf, dust it weekly and say good morning to it. My luck has been suspiciously great. I don't want to talk about it."), effects: [hap(5), karma(2), crazy(5)], tone: "good" }] },
    ],
  },
  // 24. The time traveler's warning (random: random-time-traveler)
  {
    id: "echo-time-traveler",
    manual: true,
    tag: "Echo",
    title: "THE PIGEONS",
    emoji: "🐦",
    text: E("{ago} years ago a stranger in a foil-lined coat told me: 'When eleven pigeons sit on one wire, skip the bus.' This morning I counted. Eleven."),
    choices: [
      {
        label: "Skip the bus",
        emoji: "🚶",
        outcomes: [
          { weight: 2, text: E("I walked. The bus got wedged in a sinkhole that opened right at my stop. Nobody was hurt, but I would've been on it, holding a coffee, looking stupid."), effects: [hap(6), hp(2), crazy(3)], tone: "good" },
          { weight: 1, text: E("I walked. Nothing happened to the bus. I got rained on, stepped in gum and showed up late. The pigeons looked smug."), effects: [hap(-3), hp(1)] },
        ],
      },
      {
        label: "Take the bus anyway",
        emoji: "🚌",
        outcomes: [
          { weight: 1, text: E("The bus hit a pothole the size of a hot tub. I chipped a tooth on my travel mug. The stranger was right, in the dumbest way possible."), effects: [hp(-6), lks(-2)], tone: "bad" },
          { weight: 1, text: E("Totally normal ride. Then I glanced at the back row: a figure in a foil coat, shaking their head slowly. When I looked again, the seat was empty."), effects: [hap(-1), crazy(6)] },
        ],
      },
    ],
  },
  // 25. The sibling loan (family: family-sibling-loan)
  {
    id: "echo-sibling-loan",
    manual: true,
    tag: "Echo",
    title: "THE LOAN",
    emoji: "🧮",
    text: (c) => {
      const v = loanV(c);
      if (v === "gone") return fillEcho("Sorting through {who}'s things after the funeral, I found an envelope with my name on it, the amount {who_he} borrowed {ago} years ago written on the front, and a sticky note: 'Told you I'd pay it back.'", c);
      if (v === "paid") return fillEcho("{who} showed up with an envelope and a smug grin: the loan from {ago} years ago, plus interest, plus a mug that says 'You were right to trust me.'", c);
      return fillEcho("{who} posted vacation photos from a resort. Infinity pool. Drinks with tiny umbrellas. I am, to this day, owed money from {ago} years ago.", c);
    },
    choices: [
      { label: "Take the envelope", emoji: "✉️", when: (c) => loanV(c) !== "stiffed", outcomes: [{ text: E("I counted it twice. It was all there. Family is a long-term investment with occasionally great returns."), effects: [cash([500, 5000]), hap(8), rel(10)], tone: "good" }] },
      {
        label: "Comment on the photos",
        emoji: "💬",
        when: (c) => loanV(c) === "stiffed",
        outcomes: [
          { weight: 1, text: E("I commented 'Nice pool! Is it the one I paid for?' {who} paid me back within the hour, with a photo of the pool as a 'receipt.'"), effects: [cash([300, 3000]), hap(5), rel(-5)], tone: "good" },
          { weight: 2, text: E("I commented 'Nice pool! Is it the one I paid for?' Within minutes the family group chat was calling me the problem. I did not start this."), effects: [hap(-5), rel(-10)], tone: "bad" },
        ],
      },
      { label: "Let it go forever", emoji: "🕊️", when: (c) => loanV(c) === "stiffed", outcomes: [{ text: E("I wrote the loan off in my head and felt richer for it, in a way my bank refuses to recognize."), effects: [karma(5), hap(2), will(3)] }] },
    ],
  },
  // 26. The memoir (elder: elder-memoir)
  {
    id: "echo-memoir-fallout",
    manual: true,
    tag: "Echo",
    title: "REVIEWS ARE IN",
    emoji: "📚",
    text: (c) =>
      rr(c) < 50
        ? fillEcho("My memoir, published {ago} years ago, became a cult hit around {city}. Book clubs fight about chapter 9. I get invited to things now. I wear a scarf indoors.", c)
        : fillEcho("My family finally read my memoir. All of it. Especially chapter 7, the one about the 'incident' at that holiday dinner. The family group chat has gone very, very quiet.", c),
    choices: [
      { label: "Do a book tour", emoji: "🎤", when: (c) => rr(c) < 50, outcomes: [{ text: E("I read chapter 9 to packed rooms of retirees and one confused teenager. Royalties: modest. Ego: astronomical."), effects: [cash([2000, 12000]), hap(10), { fame: [2, 6] }], tone: "good" }] },
      { label: "Stay humble", emoji: "🧣", when: (c) => rr(c) < 50, outcomes: [{ text: E("I turned down interviews and signed exactly one copy, for my mail carrier. She cried. I pretended not to."), effects: [hap(6), karma(3)] }] },
      { label: "Apologize to the family", emoji: "🍰", when: (c) => rr(c) >= 50, outcomes: [{ text: E("I baked a cake shaped like an open book, with 'sorry' piped on page 7. Forgiveness achieved, via sugar."), effects: [hap(5), karma(3)], tone: "good" }] },
      { label: "Stand by every word", emoji: "🗿", when: (c) => rr(c) >= 50, outcomes: [{ text: E("I said every word was true. Several relatives disagreed loudly. My publisher is now discussing a second edition."), effects: [hap(-3), crazy(3), will(3)] }] },
    ],
  },
  // 27. The kid you pulled out of the pool (teen: teen-lifeguard)
  {
    id: "echo-lifeguard-save",
    manual: true,
    tag: "Echo",
    title: "DEEP END",
    emoji: "🛟",
    text: E("A grown adult stopped me in the grocery store. 'You don't remember me,' {who_he} said. 'You pulled me out of the deep end {ago} years ago. I'm {who}. I became a swim coach because of you.'"),
    choices: [
      { label: "Hug them", emoji: "🫂", outcomes: [{ text: E("We hugged in the cereal aisle. A stranger clapped. I bought {who} the expensive granola. Life is so strange."), effects: [hap(12), karma(4)], tone: "good" }] },
      { label: "Play it cool", emoji: "😎", outcomes: [{ text: E("I said 'Just doing my job.' Then I sat in my car for twenty minutes, absolutely wrecked."), effects: [hap(8), will(2)], tone: "good" }] },
    ],
  },
  // 28. The rusty key (random: random-treasure-dig)
  {
    id: "echo-treasure-key",
    manual: true,
    tag: "Echo",
    title: "THE RUSTY KEY",
    emoji: "🗝️",
    text: E("After {ago} years of letters, a bank in {city} finally answered about the rusty key I dug up. It opens safe-deposit box 1312. Nobody has touched it in decades."),
    choices: [
      {
        label: "Open the box",
        emoji: "🔓",
        outcomes: [
          { weight: 3, text: E("Inside: a stack of old bonds, a love letter and a single false tooth. The bonds were worth something. The tooth, emotionally, was worth more."), effects: [cash([2000, 15000]), hap(8)], tone: "good" },
          { weight: 1, text: E("Inside: gold coins. Real ones. The banker went quiet, then whispered 'congratulations' like it was a secret."), effects: [cash([20000, 50000]), hap(14)], tone: "major" },
          { weight: 2, text: E("Inside: a note that said 'HA.' Somebody decades ago really committed to this bit."), effects: [hap(-2), crazy(3)] },
        ],
      },
      { label: "Leave the mystery alone", emoji: "🔒", outcomes: [{ text: E("I handed the key to the bank and walked away. Some mysteries are better left closed. That's what I tell myself at 3 a.m."), effects: [will(4), hap(-1)] }] },
    ],
  },
];

registerEvents(ECHO_EVENTS);
