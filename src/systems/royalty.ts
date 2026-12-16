// Royalty: respect, royal duties, succession (ascend when the reigning parent dies or abdicates),
// decrees, abdication and royal allowance. Royal status lives in p.royalty (set by createLife).
// Owned by the Careers builder (see CLAUDE.md).
import { addMoney, clamp, count, fmtMoney, log } from "@/engine/core";
import { result } from "@/engine/effects";
import { queueEvent } from "@/engine/events";
import { registerActions, registerEvents, registerYearly } from "@/engine/registry";
import { chance, int, pick } from "@/engine/rng";
import type { Effect, GameState, Person, Player } from "@/engine/types";
import { countryById } from "@/engine/world";
import { endCareer, registerSpecialLink } from "./career";
import { addStress, scaled, an } from "./education";

const CROWN_TITLES = ["King", "Queen"];
const RULER_ROLES = ["mother", "father", "grandmother", "grandfather", "brother", "sister", "stepmother", "stepfather"];

export const isRoyal = (p: Player) => !!p.royalty;
export const onThrone = (p: Player) => !!p.royalty?.onThrone;
export const monarchTitle = (p: Player) => (p.gender === "male" ? "King" : "Queen");

/** Living relatives currently wearing a crown (createLife crowns both parents of a royal baby). */
export function reigningMonarchs(s: GameState): Person[] {
  return Object.values(s.people).filter((n) => n.alive && RULER_ROLES.includes(n.role) && (CROWN_TITLES.includes(n.jobTitle ?? "") || !!n.meta.reigning));
}

export function respect(p: Player) {
  return p.royalty?.respect ?? 0;
}
export function addRespect(p: Player, d: number) {
  if (p.royalty) p.royalty.respect = clamp(p.royalty.respect + d);
}

/** Take the throne. */
export function ascend(s: GameState, reason = "") {
  const p = s.player;
  const r = p.royalty;
  if (!r || r.onThrone) return;
  r.onThrone = true;
  r.title = monarchTitle(p);
  r.heirRank = 0;
  r.respect = Math.max(r.respect, 50);
  if (p.career) endCareer(s, "replaced", `I gave up my job as ${an(p.career.title)}. Monarchs don't clock in.`);
  const country = countryById(r.country || p.country).name;
  log(s, `👑 ${reason}I was crowned ${r.title} of ${country}!${p.age < 18 ? " A council of regents will 'help' until I'm 18." : ""}`, "major");
  addStress(s, 10);
}

function crownSibling(s: GameState): Person | undefined {
  const sibs = Object.values(s.people)
    .filter((n) => n.alive && (n.role === "brother" || n.role === "sister") && n.age > s.player.age)
    .sort((a, b) => b.age - a.age);
  const heir = sibs[0];
  if (!heir) return undefined;
  heir.jobTitle = heir.gender === "male" ? "King" : "Queen";
  heir.meta.reigning = true;
  return heir;
}

/** Called yearly and after abdications: fill an empty throne. */
export function checkSuccession(s: GameState) {
  const p = s.player;
  const r = p.royalty;
  if (!r || r.onThrone || p.flags.deposed || p.flags.renounced || p.prison) return;
  if (reigningMonarchs(s).length) return;
  if ((r.heirRank ?? 1) <= 1) {
    ascend(s, "The throne passed to me. ");
    return;
  }
  const sib = crownSibling(s);
  if (sib) {
    r.heirRank = Math.max(1, (r.heirRank ?? 2) - 1);
    log(s, `👑 My ${sib.gender === "male" ? "brother" : "sister"} ${sib.first} was crowned. I moved up to #${r.heirRank} in line.`, "neutral");
    return;
  }
  ascend(s, "With nobody ahead of me in line, ");
}

/** Strip the crown from the reigning relatives (abdication). */
function monarchsAbdicate(s: GameState): Person[] {
  const list = reigningMonarchs(s);
  for (const m of list) {
    m.jobTitle = m.jobTitle === "Queen" ? "Queen Emerita" : m.jobTitle === "King" ? "King Emeritus" : "Retired Monarch";
    delete m.meta.reigning;
  }
  return list;
}

export function deposeMe(s: GameState, line: string) {
  const p = s.player;
  const r = p.royalty;
  if (!r) return;
  r.onThrone = false;
  r.title = `Former ${monarchTitle(p)}`;
  r.heirRank = 99;
  p.flags.deposed = true;
  log(s, line, "bad");
}

export function abdicate(s: GameState) {
  const p = s.player;
  const r = p.royalty;
  if (!r || !r.onThrone) return;
  r.onThrone = false;
  r.title = `Former ${monarchTitle(p)}`;
  r.heirRank = 99;
  p.flags.abdicated = true;
  const kids = Object.values(s.people)
    .filter((n) => n.alive && (n.role === "son" || n.role === "daughter"))
    .sort((a, b) => b.age - a.age);
  const heir = kids[0];
  if (heir) {
    heir.jobTitle = heir.gender === "male" ? "King" : "Queen";
    heir.meta.reigning = true;
  }
  addStress(s, -25);
  log(s, `🏳️ I abdicated the throne.${heir ? ` My ${heir.gender === "male" ? "son" : "daughter"} ${heir.first} is the new monarch.` : " A distant cousin with a very long name took over."}`, "major");
}

function royaltyYear(s: GameState) {
  const p = s.player;
  const r = p.royalty;
  if (!r) return;
  const duties = Number(p.flags.royalDuties) || 0;
  delete p.flags.royalDuties;
  if (p.prison) {
    addRespect(p, -int(s, 10, 20));
    if (r.onThrone) deposeMe(s, "👑 Parliament dethroned me while I sat in a cell. My crown is in an evidence locker.");
    return;
  }
  // allowance (royals don't pay tax, apparently)
  if (p.age >= 18) {
    const allowance = scaled(s, r.onThrone ? 2_500_000 : p.flags.deposed || p.flags.renounced || p.flags.abdicated ? 0 : 300_000);
    if (allowance > 0) {
      addMoney(s, allowance);
      log(s, `${r.onThrone ? "The royal treasury" : "My royal allowance"} paid me ${fmtMoney(allowance)}.`, "good", { money: allowance });
    }
  }
  // respect drifts down unless I show up
  addRespect(p, int(s, -4, 1) + Math.min(duties, 4));
  if (r.onThrone) {
    count(s, "yearsOnThrone");
    if (r.respect <= 15 && chance(s, 0.25)) {
      deposeMe(s, "👑 The people rose up (politely, with signs) and removed me from the throne. I live in a much smaller castle now.");
      return;
    }
    if (chance(s, 0.25)) queueEvent(s, "royal-petition");
    return;
  }
  // a reigning parent may hand over the crown
  const ms = reigningMonarchs(s);
  const oldest = ms.sort((a, b) => b.age - a.age)[0];
  if (oldest && oldest.age >= 72 && (r.heirRank ?? 1) <= 1 && !p.flags.deposed && !p.flags.renounced && chance(s, 0.1)) {
    const gone = monarchsAbdicate(s);
    log(s, `👑 ${gone.map((m) => m.first).join(" and ")} abdicated the throne after a long reign.`, "major");
  }
  checkSuccession(s);
}

registerYearly({ id: "royalty", order: 35, run: royaltyYear });

registerSpecialLink({
  id: "royalty",
  name: "Royalty",
  emoji: "👑",
  blurb: "Duties, respect, decrees, the throne",
  hint: (s) => {
    const r = s.player.royalty;
    if (!r) return "Royal blood only: start a royal life (free) from New Life";
    if (r.onThrone) return `Reigning ${r.title} · Respect ${r.respect}%`;
    return `${r.title} · #${r.heirRank} in line · Respect ${r.respect}%`;
  },
  active: (s) => !!s.player.royalty,
  reason: (s) => (s.player.royalty ? false : "Royal blood only"),
  order: 9,
});

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

const royalReason = (p: Player): string | false => (p.prison ? "Not from a cell" : !p.royalty ? "Royals only" : false);
const throneReason = (p: Player): string | false => royalReason(p) || (!p.royalty?.onThrone ? "Only the reigning monarch" : false);
const duty = (p: Player) => void (p.flags.royalDuties = (Number(p.flags.royalDuties) || 0) + 1);

export const DECREES = [
  { id: "birthday", text: "declare my birthday a national holiday", d: [-3, 8] as [number, number], money: 0 },
  { id: "raccoon", text: "make the raccoon our official national animal", d: [-4, 7] as [number, number], money: 0 },
  { id: "sandals", text: "ban socks with sandals", d: [-2, 9] as [number, number], money: 0 },
  { id: "taxcut", text: "cut taxes for every citizen", d: [4, 12] as [number, number], money: -1_000_000 },
  { id: "snacks", text: "triple the palace snack budget", d: [-10, -2] as [number, number], money: -150_000 },
  { id: "icecream", text: "fund free ice cream on Fridays", d: [3, 10] as [number, number], money: -500_000 },
  { id: "hats", text: "order every statue to wear a tiny hat", d: [-3, 6] as [number, number], money: -50_000 },
  { id: "parking", text: "pardon every parking ticket in the land", d: [5, 12] as [number, number], money: -300_000 },
  { id: "portrait", text: "commission a 40-foot portrait of myself", d: [-8, 0] as [number, number], money: -400_000 },
  { id: "mountain", text: "rename a mountain after my cat", d: [-5, 5] as [number, number], money: 0 },
  { id: "tea", text: "levy a small tax on terrible tea", d: [-6, 4] as [number, number], money: 600_000 },
];

registerActions([
  {
    id: "royal-wave",
    label: "Wave at the crowds",
    emoji: "👋",
    group: "royal",
    perYear: 2,
    when: ({ p }) => isRoyal(p),
    disabled: ({ p }) => royalReason(p),
    run: (ctx) => {
      const { s, p } = ctx;
      duty(p);
      addRespect(p, int(s, 2, 5));
      result(ctx, { title: "Royal wave", emoji: "👋", tone: "good", text: pick(s, ["I waved from the balcony for an hour. My wrist has never been more regal.", "I did the royal wave: elbow still, hand rotating like a polite lightbulb. The crowd adored it."]), effects: [{ fame: [0, 2] }] });
    },
  },
  {
    id: "royal-charity",
    label: "Host a charity gala",
    emoji: "🎗️",
    group: "royal",
    perYear: 1,
    when: ({ p }) => isRoyal(p),
    disabled: ({ s, p }) => royalReason(p) || (p.money < scaled(s, 50_000) ? `Need ${fmtMoney(scaled(s, 50_000))}` : false),
    run: (ctx) => {
      const { s, p } = ctx;
      duty(p);
      addRespect(p, int(s, 5, 10));
      result(ctx, { title: "Charity gala", emoji: "🎗️", tone: "good", text: `I hosted a gala for ${pick(s, ["retired guide dogs", "lighthouse preservation", "children's libraries", "orphaned hedgehogs", "rural hospitals"])}. We raised a fortune and I only spilled one drink.`, effects: [{ money: -scaled(s, 50_000) }, { hidden: "karma", d: [2, 5] }, { stat: "happiness", d: [2, 6] }] });
    },
  },
  {
    id: "royal-appearance",
    label: "Make a public appearance",
    emoji: "🎀",
    group: "royal",
    perYear: 2,
    when: ({ p }) => isRoyal(p),
    disabled: ({ p }) => royalReason(p),
    run: (ctx) => {
      const { s, p } = ctx;
      duty(p);
      if (chance(s, 0.75)) {
        addRespect(p, int(s, 3, 7));
        result(ctx, { title: "Public appearance", emoji: "🎀", tone: "good", text: `I ${pick(s, ["opened a bridge with a comically large pair of scissors", "visited a school and lost a spelling bee to a 9-year-old", "planted a ceremonial tree, upside down at first", "tasted the winning entry at a county jam contest"])}. The newspapers were kind.` });
      } else {
        addRespect(p, -int(s, 3, 8));
        result(ctx, { title: "Royal gaffe", emoji: "🎀", tone: "bad", text: "I called the mayor by the wrong name in front of 3,000 people. Then I did it again. The tabloids are thrilled.", effects: [{ fame: [1, 3] }] });
      }
    },
  },
  {
    id: "royal-incognito",
    label: "Sneak out incognito",
    emoji: "🕶️",
    group: "royal",
    perYear: 1,
    minAge: 14,
    when: ({ p }) => isRoyal(p),
    disabled: ({ p }) => royalReason(p),
    run: (ctx) => {
      const { s, p } = ctx;
      if (chance(s, 0.35)) {
        addRespect(p, -int(s, 8, 18));
        result(ctx, { title: "SCANDAL", emoji: "📰", tone: "bad", text: `Photographers caught me ${pick(s, ["doing karaoke at a dive bar in a fake mustache", "losing a hot-dog eating contest", "sneaking out of a palace window with a bedsheet rope", "dancing on a pool table"])}. The front page reads "ROYAL MESS."`, effects: [{ fame: [2, 6] }, { stat: "happiness", d: [-2, 4] }] });
      } else {
        addStress(s, -int(s, 5, 10));
        result(ctx, { title: "Incognito", emoji: "🕶️", tone: "good", text: "I put on a hoodie and spent a whole day as a normal person. I waited in line for coffee. It was thrilling.", effects: [{ stat: "happiness", d: [6, 12] }] });
      }
    },
  },
  {
    id: "royal-interview",
    label: "Give a tell-all interview",
    emoji: "🎙️",
    group: "royal",
    perYear: 1,
    minAge: 18,
    when: ({ p }) => isRoyal(p),
    disabled: ({ p }) => royalReason(p),
    run: (ctx) => {
      const { s, p } = ctx;
      addRespect(p, -int(s, 5, 15));
      result(ctx, { title: "Tell-all", emoji: "🎙️", tone: "bad", text: "I spilled palace secrets on primetime TV. The family group chat has gone silent. The ratings were enormous.", effects: [{ fame: [5, 12] }, { followers: [20_000, 500_000] }, { money: [50_000, 400_000] }] });
    },
  },
  {
    id: "royal-decree",
    label: "Issue a royal decree",
    emoji: "📜",
    group: "royal",
    perYear: 2,
    when: ({ p }) => onThrone(p),
    disabled: ({ p }) => throneReason(p),
    run: (ctx) => {
      const { s, p, vars } = ctx;
      const dc = DECREES.find((d) => d.id === vars.decree) ?? pick(s, DECREES);
      duty(p);
      const d = int(s, dc.d[0], dc.d[1]);
      addRespect(p, d);
      const money = scaled(s, dc.money);
      const fx: Effect[] = money ? [{ money }] : [];
      result(ctx, { title: "Royal decree", emoji: "📜", tone: d >= 0 ? "good" : "bad", text: `By royal decree, I ${dc.text}. ${d >= 5 ? "The people cheered in the streets." : d >= 0 ? "The people mostly shrugged." : "The people grumbled loudly in cafés."} (Respect ${d >= 0 ? "+" : ""}${d})`, effects: fx });
    },
  },
  {
    id: "royal-knight",
    label: "Knight a commoner",
    emoji: "🗡️",
    group: "royal",
    perYear: 1,
    when: ({ p }) => onThrone(p),
    disabled: ({ p }) => throneReason(p),
    run: (ctx) => {
      const { s, p } = ctx;
      duty(p);
      addRespect(p, int(s, 3, 7));
      result(ctx, { title: "Knighthood", emoji: "🗡️", tone: "good", text: `I knighted ${pick(s, ["a lollipop lady who's worked the same crosswalk for 40 years", "a baker who invented a croissant-donut", "a nurse who never misses a shift", "a man who rescued 200 ducklings"])}. Arise, Sir or Dame Delightful.` });
    },
  },
  {
    id: "royal-banquet",
    label: "Host a state banquet",
    emoji: "🍽️",
    group: "royal",
    perYear: 1,
    when: ({ p }) => onThrone(p),
    disabled: ({ s, p }) => throneReason(p) || (p.money < scaled(s, 250_000) ? `Need ${fmtMoney(scaled(s, 250_000))}` : false),
    run: (ctx) => {
      const { s, p } = ctx;
      duty(p);
      addRespect(p, int(s, 4, 9));
      result(ctx, { title: "State banquet", emoji: "🍽️", tone: "good", text: "I hosted a state banquet for visiting dignitaries. There were eleven forks per person. I used the wrong one on purpose to assert dominance.", effects: [{ money: -scaled(s, 250_000) }, { fame: [1, 3] }] });
    },
  },
  {
    id: "royal-abdicate",
    label: "Abdicate the throne",
    emoji: "🏳️",
    group: "royal",
    when: ({ p }) => onThrone(p),
    disabled: ({ p }) => throneReason(p),
    run: (ctx) => {
      abdicate(ctx.s);
      ctx.s.notices.push({ title: "Abdicated", emoji: "🏳️", tone: "major", text: "I took off the crown and set it down. It left a dent in my hair and my soul." });
    },
  },
  {
    id: "royal-renounce",
    label: "Renounce my royal title",
    emoji: "✂️",
    group: "royal",
    minAge: 18,
    when: ({ p }) => isRoyal(p) && !onThrone(p),
    disabled: ({ p }) => royalReason(p) || (onThrone(p) ? "Abdicate first" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      p.flags.renounced = true;
      p.royalty = null;
      addStress(s, -20);
      result(ctx, { title: "Commoner", emoji: "✂️", tone: "major", text: "I renounced my royal title. No allowance, no balcony, no bodyguards. I bought my own groceries for the first time. I cried in the cereal aisle (happy).", effects: [{ stat: "happiness", d: [4, 10] }, { fame: [2, 5] }] });
    },
  },
]);

// ---------------------------------------------------------------------------
// Popups
// ---------------------------------------------------------------------------

registerEvents([
  {
    id: "royal-petition",
    manual: true,
    tag: "Royalty",
    title: "THE PEOPLE PETITION",
    emoji: "📜",
    when: ({ p }) => onThrone(p),
    text: "A petition with 400,000 signatures landed on my desk. The people want the royal gardens opened to the public on weekends.",
    choices: [
      { label: "Grant it", emoji: "🌷", outcomes: [{ text: "I opened the gardens. Families picnicked everywhere. A toddler hugged my leg. Respect soared.", tone: "good", effects: [{ fn: ({ s, p }) => addRespect(p, int(s, 5, 10)) }] }] },
      { label: "Refuse", emoji: "🚫", outcomes: [{ text: "I refused. The headline called me 'Monarch of the Hedges.' Respect fell.", tone: "bad", effects: [{ fn: ({ s, p }) => addRespect(p, -int(s, 5, 10)) }] }] },
      {
        label: "Compromise: Tuesdays only",
        emoji: "🤝",
        outcomes: [
          { weight: 2, text: "Tuesdays only. Nobody was thrilled, nobody rioted. Peak diplomacy.", effects: [{ fn: ({ s, p }) => addRespect(p, int(s, 0, 3)) }] },
          { weight: 1, text: "Tuesdays only. Someone started a 'Tuesday Revolution' account online. It's mostly memes.", effects: [{ fn: ({ s, p }) => addRespect(p, -int(s, 0, 3)) }] },
        ],
      },
    ],
  },
]);

export const royalDutiesThisYear = (p: Player) => Number(p.flags.royalDuties) || 0;
