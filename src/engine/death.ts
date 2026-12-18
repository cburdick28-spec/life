// Death summary, legacy badges (our version of ribbons), and continuing as an heir.
import { counter, fullName, netWorth, peopleByRole } from "./core";
import { emptyState } from "./state";
import { int, nextRaw } from "./rng";
import type { AncestorSummary, DeathSummary, GameState, Person, Player, SchoolStage } from "./types";

/**
 * Yearly chance the player dies of natural causes (design-doc Gompertz curve).
 *   p = 0.0001 * e^(0.085 * effectiveAge)
 *   effectiveAge = age shifted by the country's life expectancy (78 = no shift)
 *   × health modifier: 1 + (50 - health) / 25 when health < 50
 *   × karma modifier:  1.2 - karma / 250   (karma 0 → 1.2, karma 100 → 0.8)
 *   capped at 25% per year while health >= 90; hard ceiling at MAX_AGE.
 */
export function deathChance(age: number, health: number, karma: number, lifeExpectancy = 78): number {
  if (age >= 125) return 1;
  const effectiveAge = Math.max(0, age + (78 - lifeExpectancy));
  let p = 0.0001 * Math.exp(0.085 * effectiveAge);
  if (health < 50) p *= 1 + (50 - health) / 25;
  p *= 1.2 - karma / 250;
  if (health >= 90) p = Math.min(p, 0.25);
  return Math.max(0, Math.min(1, p));
}

export interface Badge {
  id: string;
  name: string;
  emoji: string;
  text: string;
  check: (s: GameState, nw: number) => boolean;
}

const yearsMarriedLongest = (s: GameState) => {
  const sp = peopleByRole(s, "spouse")[0];
  return sp ? Number(sp.meta.yearsMarried ?? 0) : 0;
};
const grandkids = (s: GameState) => peopleByRole(s, ["grandson", "granddaughter"], false).length;
const kids = (s: GameState) => peopleByRole(s, ["son", "daughter"], false).length;

/** First match wins, so order = priority. */
export const BADGES: Badge[] = [
  { id: "sovereign", name: "Sovereign", emoji: "👑", text: "Ruled a nation. Statues will be built. Probably.", check: (s) => !!s.player.royalty?.onThrone || counter(s, "yearsOnThrone") > 0 },
  { id: "icon", name: "Icon", emoji: "🌟", text: "Everyone knew your name.", check: (s) => s.player.fame.fame >= 90 },
  { id: "kingpin", name: "Kingpin", emoji: "🕴️", text: "Ran the underworld from the top.", check: (s) => !!s.player.flags.crimeBoss },
  { id: "mogul", name: "Mogul", emoji: "💎", text: "Obscenely, ridiculously rich.", check: (_s, nw) => nw >= 50_000_000 },
  { id: "jailbird", name: "Jailbird", emoji: "⛓️", text: "Spent a huge chunk of life behind bars.", check: (s) => counter(s, "prisonYears") >= 15 || !!s.player.prison },
  { id: "comfortable", name: "Comfortable", emoji: "💰", text: "Died with serious money in the bank.", check: (_s, nw) => nw >= 2_500_000 },
  { id: "centenarian", name: "Centenarian", emoji: "🎂", text: "Made it to triple digits.", check: (s) => s.player.age >= 100 },
  { id: "scholar", name: "Scholar", emoji: "📚", text: "Collected degrees like trading cards.", check: (s) => s.player.education.degrees.length >= 3 || s.player.education.degrees.some((d) => /PhD|MD|JD/.test(d)) },
  { id: "dynasty", name: "Dynasty Builder", emoji: "🌳", text: "Planted a family tree with a LOT of branches.", check: (s) => kids(s) * 2 + grandkids(s) >= 15 },
  { id: "devoted", name: "Devoted", emoji: "💞", text: "One great love, decades long.", check: (s) => yearsMarriedLongest(s) >= 40 },
  { id: "saint", name: "Saint", emoji: "😇", text: "Genuinely, annoyingly good.", check: (s) => s.player.hidden.karma >= 92 },
  { id: "outlaw", name: "Outlaw", emoji: "🤠", text: "Crime was more of a lifestyle.", check: (s) => counter(s, "crimes") >= 12 },
  { id: "menace", name: "Menace", emoji: "😈", text: "Left the world slightly worse.", check: (s) => s.player.hidden.karma <= 12 },
  { id: "heartbreaker", name: "Heartbreaker", emoji: "💔", text: "Left a trail of exes.", check: (s) => peopleByRole(s, ["ex", "exspouse"], false).length >= 6 },
  { id: "young", name: "Gone Too Soon", emoji: "🥀", text: "The candle burned out early.", check: (s) => s.player.age < 30 },
  { id: "philanthropist", name: "Philanthropist", emoji: "🤝", text: "Gave away a fortune.", check: (s) => counter(s, "donated") >= 1_000_000 },
  { id: "highroller", name: "High Roller", emoji: "🎲", text: "The casino knew you by name.", check: (s) => counter(s, "gambles") >= 30 },
  { id: "globetrotter", name: "Globetrotter", emoji: "✈️", text: "Passport full of stamps.", check: (s) => counter(s, "vacations") >= 10 || counter(s, "emigrations") >= 2 },
  { id: "gymrat", name: "Gym Rat", emoji: "🏋️", text: "Never skipped leg day.", check: (s) => counter(s, "gymVisits") >= 60 },
  { id: "partyanimal", name: "Party Animal", emoji: "🎉", text: "Lived for the weekend.", check: (s) => counter(s, "nightsOut") >= 25 },
  { id: "stunner", name: "Stunner", emoji: "💅", text: "Turned heads until the very end.", check: (s) => s.player.stats.looks >= 95 },
  { id: "workhorse", name: "Workhorse", emoji: "🛠️", text: "Clocked in for decades.", check: (s) => counter(s, "yearsWorked") >= 40 },
  { id: "wreck", name: "Train Wreck", emoji: "🚂", text: "Chaos followed you everywhere.", check: (s) => s.player.stats.happiness < 15 && s.player.stats.health < 25 },
  { id: "loner", name: "Loner", emoji: "🌧️", text: "Mostly kept to yourself.", check: (s) => s.player.age >= 50 && peopleByRole(s, ["friend", "bestfriend", "spouse", "partner"]).length === 0 },
  { id: "couch", name: "Couch Legend", emoji: "🛋️", text: "Work? Never heard of it.", check: (s) => s.player.age >= 40 && counter(s, "yearsWorked") === 0 },
  { id: "broke", name: "Flat Broke", emoji: "🪙", text: "Died owing money.", check: (_s, nw) => nw < 0 },
  { id: "ordinary", name: "Ordinary", emoji: "🙂", text: "A normal life, and that's okay.", check: () => true },
];

export function pickBadge(s: GameState): Badge {
  const nw = netWorth(s);
  return BADGES.find((b) => {
    try {
      return b.check(s, nw);
    } catch {
      return false;
    }
  })!;
}

const EPITAPHS = [
  "Here lies {name}. They tried.",
  "{name}: no refunds.",
  "Gone, but the group chat remembers.",
  "{name} pressed the button one too many times.",
  "Rest easy, {name}.",
  "{name} lived. Then didn't.",
  "Loved by some, tolerated by most.",
  "Finally, some peace and quiet.",
  "{name} finally beat the traffic.",
  "Didn't read the terms and conditions. Of life.",
  "{name} left the chat.",
  "They came, they saw, they mostly napped.",
  "Out of lives. Out of snacks. Out of here.",
];

export function buildDeathSummary(s: GameState): DeathSummary {
  const p = s.player;
  const badge = pickBadge(s);
  const nw = netWorth(s);
  const heirs = peopleByRole(s, ["son", "daughter"]).map((c) => c.id);
  const highlights: string[] = [];
  if (p.career) highlights.push(`Last job: ${p.career.title}`);
  else if (p.retired) highlights.push("Retired");
  if (p.goals?.done.length) highlights.push(`Life goals achieved: ${p.goals.done.length}`);
  if (p.education.degrees.length) highlights.push(`Degrees: ${p.education.degrees.join(", ")}`);
  const sp = peopleByRole(s, "spouse")[0];
  if (sp) highlights.push(`Married to ${fullName(sp)}`);
  const k = kids(s);
  if (k) highlights.push(`${k} ${k === 1 ? "child" : "children"}`);
  if (p.criminalRecord.length) highlights.push(`${p.criminalRecord.length} criminal convictions`);
  if (p.fame.fame >= 50) highlights.push(`Famous (${p.fame.followers.toLocaleString("en-US")} followers)`);
  const ep = EPITAPHS[Math.floor(nextRaw(s) * EPITAPHS.length)].replace(/\{name\}/g, p.first);
  return {
    age: p.age,
    year: s.year,
    cause: p.causeOfDeath ?? "unknown causes",
    netWorth: nw,
    ribbon: badge.name,
    ribbonEmoji: badge.emoji,
    ribbonText: badge.text,
    epitaph: ep,
    heirs,
    highlights,
  };
}

export function ancestorFrom(s: GameState): AncestorSummary {
  const p = s.player;
  return {
    name: fullName(p),
    gender: p.gender,
    born: p.birthYear,
    died: s.year,
    age: p.age,
    cause: p.causeOfDeath ?? "unknown",
    netWorth: s.dead?.netWorth ?? netWorth(s),
    ribbon: s.dead ? `${s.dead.ribbonEmoji} ${s.dead.ribbon}` : "",
    jobTitle: p.career?.title,
    generation: s.legacy.generation,
  };
}

function stageForAge(age: number): SchoolStage {
  if (age < 3) return "none";
  if (age < 5) return "preschool";
  if (age < 11) return "elementary";
  if (age < 14) return "middle";
  if (age < 18) return "high";
  return "done";
}

/**
 * Start a new state playing as one of the dead player's children.
 * The heir gets every asset (houses, cars, heirlooms...) plus a share of the cash.
 */
export function continueAsHeir(old: GameState, heirId: string): GameState {
  const heir = old.people[heirId];
  if (!heir || !heir.alive) throw new Error("Heir not available");
  // derive the new seed without touching the old state (it may be the live, immutable store state)
  const s = emptyState(((old.seed ^ Math.imul(old.legacy.generation + 1, 2654435761)) + old.idCounter) >>> 0 || 1);
  s.settings = { ...old.settings };
  s.year = old.year;
  s.idCounter = old.idCounter;
  s.achievements = [...old.achievements];
  s.market = old.market.map((m) => ({ ...m, history: [...m.history] }));
  s.godMode = old.godMode;
  if (old.challenge) s.challenge = { ...old.challenge, done: [...old.challenge.done] };
  s.legacy = {
    familyName: old.legacy.familyName,
    generation: old.legacy.generation + 1,
    ancestors: [...old.legacy.ancestors, ancestorFrom(old)],
    familyFortune: old.legacy.familyFortune,
  };

  const oldP = old.player;
  const siblingsAlive = peopleByRole(old, ["son", "daughter"]).filter((c) => c.id !== heirId);
  const estate = Math.max(0, oldP.money);
  // a will naming a child who has since died (or vanished) is void → split evenly
  const named = oldP.flags.willHeir as string | undefined;
  const willHeir = named && old.people[named]?.alive ? named : undefined;
  const tax = 0.1;
  const heirShare =
    willHeir === heirId ? estate * (1 - tax) : willHeir && willHeir !== heirId ? 0 : (estate * (1 - tax)) / (siblingsAlive.length + 1);

  const player: Player = {
    id: "player",
    first: heir.first,
    last: heir.last,
    gender: heir.gender,
    sexuality: heir.meta.sexuality === "gay" || heir.meta.sexuality === "bi" ? (heir.meta.sexuality as Player["sexuality"]) : "straight",
    age: heir.age,
    birthYear: old.year - heir.age,
    alive: true,
    country: oldP.country,
    city: oldP.city,
    avatar: { skin: oldP.avatar.skin, hair: int(s, 0, 5) },
    stats: { ...heir.stats },
    hidden: {
      karma: int(s, 35, 80),
      athleticism: int(s, 0, 100),
      discipline: Math.round((oldP.hidden.discipline + int(s, 0, 100)) / 2),
      fertility: int(s, 20, 100),
      willpower: int(s, 10, 90),
      craziness: Math.round((heir.craziness + int(s, 0, 60)) / 2),
      charisma: int(s, 5, 95),
    },
    stress: 0,
    money: Math.round(heirShare + heir.money),
    education: {
      stage: stageForAge(heir.age),
      grades: int(s, 30, 90),
      popularity: int(s, 30, 80),
      yearsInStage: 0,
      stageLength: 0,
      highSchoolGrad: heir.age >= 18,
      dropout: false,
      degrees: typeof heir.meta.degree === "string" ? [heir.meta.degree] : [],
      studentLoans: 0,
      clubs: [],
    },
    // The heir's NPC job title has no real career ladder behind it, so carrying it over made an
    // unpromotable placeholder job. The heir starts between jobs and can apply for a real one.
    career: null,
    retired: false,
    pension: 0,
    prison: null,
    criminalRecord: [],
    wanted: 0,
    fame: { fame: Math.round(oldP.fame.fame / 4), followers: Math.round(oldP.fame.followers / 10), verified: false },
    diseases: [],
    royalty: oldP.royalty
      ? { ...oldP.royalty, title: heir.gender === "male" ? (oldP.royalty.onThrone ? "King" : "Prince") : oldP.royalty.onThrone ? "Queen" : "Princess", onThrone: oldP.royalty.onThrone, heirRank: 1 }
      : null,
    driversLicense: heir.age >= 18,
    flags: {},
  };
  s.player = player;

  // Rebuild the family from the heir's point of view.
  const add = (p: Person, role: Person["role"]) => {
    s.people[p.id] = { ...p, role, meta: { ...p.meta }, stats: { ...p.stats } };
  };
  const otherParentId = typeof heir.meta.otherParentId === "string" ? heir.meta.otherParentId : undefined;
  for (const p of Object.values(old.people)) {
    if (p.id === heirId) continue;
    // the heir's actual other parent, whatever they are to the old player now (spouse, ex, partner...)
    if (otherParentId && p.id === otherParentId) {
      add(p, p.gender === "male" ? "father" : "mother");
      continue;
    }
    switch (p.role) {
      case "spouse":
      case "exspouse":
        if (otherParentId) {
          // someone the old player married who isn't the heir's parent
          if (p.role === "spouse" && p.alive) add(p, p.gender === "male" ? "stepfather" : "stepmother");
        } else if (!p.meta.notParent) add(p, p.gender === "male" ? "father" : "mother");
        break;
      case "son":
      case "daughter":
        add(p, p.gender === "male" ? "brother" : "sister");
        break;
      case "mother":
      case "father":
        if (p.alive) add(p, p.gender === "male" ? "grandfather" : "grandmother");
        break;
      case "grandson":
      case "granddaughter":
        if (p.meta.parentId === heirId) add(p, p.gender === "male" ? "son" : "daughter");
        break;
      case "pet":
        if (p.alive) add(p, "pet");
        break;
      case "tenant":
        // tenants come with the houses they rent
        if (p.alive && (!willHeir || willHeir === heirId)) add(p, "tenant");
        break;
      default:
        // heir keeps their own spouse if the old game tracked one
        if (p.meta.spouseOf === heirId) add(p, "spouse");
    }
  }
  // The previous player becomes a late parent.
  const late: Person = {
    id: `anc${s.legacy.generation}`,
    first: oldP.first,
    last: oldP.last,
    gender: oldP.gender,
    age: oldP.age,
    alive: false,
    role: oldP.gender === "male" ? "father" : "mother",
    relationship: heir.relationship,
    stats: { ...oldP.stats },
    craziness: oldP.hidden.craziness,
    generosity: 50,
    money: 0,
    deathAge: oldP.age,
    deathCause: oldP.causeOfDeath,
    meta: { ancestor: true },
  };
  s.people[late.id] = late;

  // Assets pass to the heir (mortgages too).
  if (!willHeir || willHeir === heirId) {
    s.assets = old.assets.map((a) => ({ ...a, meta: { ...a.meta }, rental: a.rental ? { ...a.rental } : undefined, mortgage: a.mortgage ? { ...a.mortgage } : undefined }));
    s.holdings = old.holdings.map((h) => ({ ...h }));
    // a minor can't carry a mortgage: the estate pays it off, or the house is sold to cover it
    if (heir.age < 18) {
      for (const a of [...s.assets]) {
        if (!a.mortgage || a.mortgage.balance <= 0) continue;
        const bal = a.mortgage.balance;
        if (s.player.money >= bal) {
          s.player.money -= bal;
          a.mortgage = undefined;
        } else {
          s.player.money += Math.max(0, a.value - bal);
          s.assets = s.assets.filter((x) => x.id !== a.id);
        }
      }
    }
    // the private museum & its collection pass down too
    for (const [k, v] of Object.entries(oldP.flags)) if (k.startsWith("museum")) s.player.flags[k] = v;
  }

  s.log = [{ age: player.age, year: s.year, entries: [] }];
  s.log[0].entries.push({
    text: `I'm ${fullName(player)}, generation ${s.legacy.generation} of the ${s.legacy.familyName} family. My ${oldP.gender === "male" ? "father" : "mother"} ${oldP.first} just died.`,
    tone: "major",
  });
  if (heirShare > 0) s.log[0].entries.push({ text: `I inherited $${Math.round(heirShare).toLocaleString("en-US")}.`, tone: "good", money: Math.round(heirShare) });
  if (s.assets.length) s.log[0].entries.push({ text: `I also inherited ${s.assets.length} ${s.assets.length === 1 ? "asset" : "assets"}.`, tone: "good" });
  if (heir.jobTitle && heir.age >= 18 && heir.salary)
    s.log[0].entries.push({ text: `I left my job as ${/^[aeiou]/i.test(heir.jobTitle) ? "an" : "a"} ${heir.jobTitle.toLowerCase()} to sort out the estate. Time to find something new.`, tone: "neutral" });
  return s;
}
