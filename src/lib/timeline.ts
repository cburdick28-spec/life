// Pure helpers behind the Life Timeline (scrapbook) and the birthday "Year in review" recap.
// No React, no randomness, no clock: everything is derived from GameState, so it is safe in render and easy to test.
import { netWorth } from "@/engine/core";
import type { GameState, LogEntry } from "@/engine/types";

// ---------------------------------------------------------------------------
// Timeline
// ---------------------------------------------------------------------------

export type TimelineCat = "love" | "work" | "money" | "drama";
export type TimelineFilter = "all" | TimelineCat;

export const TIMELINE_FILTERS: { id: TimelineFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "love", label: "Love" },
  { id: "work", label: "Work" },
  { id: "money", label: "Money" },
  { id: "drama", label: "Drama" },
];

export interface TimelineItem {
  age: number;
  year: number;
  text: string;
  emoji: string;
  tone: NonNullable<LogEntry["tone"]>;
  cats: TimelineCat[];
  /** big life moment (major journal entry, house, sentence, death) */
  milestone: boolean;
}

export interface TimelineAge {
  age: number;
  year: number;
  items: TimelineItem[];
}

export interface Chapter {
  id: string;
  label: string;
  emoji: string;
  from: number;
  to: number;
  count: number;
  milestones: number;
  /** the chapter's headline moment: a non-routine milestone, else a notable line, else anything */
  highlight?: TimelineItem;
}

const CAT_PATTERNS: Record<TimelineCat, RegExp> = {
  love: /\b(marr|wedding|engag|divorc|bab(y|ies)\b|welcome to the world|dat(e|ed|ing)\b|partner|boyfriend|girlfriend|kiss|crush|in love|fell for|propos|spouse|husband|wife|broke up|breakup|grandparent|hookup|anniversar|(son|daughter|twins)\b|adopted (a |my )?(son|daughter|baby|child|kid))/i,
  work: /\b(hired|job|promot|fired|career|boss|salary|raise|graduat|degree|diploma|universit|college|retire|elect(ed|ion)|drafted|signed|contract|album|hit single|championship|award|crowned|throne|abdicat|agency|actor|band\b|season\b|scholarship|valedictorian|intern\b|internship|business|startup|quit my)/i,
  money: /\b(money|lottery|jackpot|inherit(ed)?|bought|sold|(new|dream|first) (house|home|condo)|mansion|mortgage|debt|loan|bank|invest(ed|ment)?|rich|fortune|broke|bankrupt|cash|payout|taxes|heirloom|reward|millionaire|billionaire)\b/i,
  drama: /\b(prison|arrest|jail|crime|police|cops|court|sentenc|escap|fight|died|death|dead|funeral|sick|diagnosed|hospital|cheat|scandal|lawsuit|sued|robbed|enemy|mafia|gang|stole|steal|accident|surgery|rehab|overdos|betray|feud|witness)/i,
};

/** Categories an entry belongs to (may be several, may be none). */
export function classify(text: string, money?: number): TimelineCat[] {
  const out: TimelineCat[] = [];
  for (const c of Object.keys(CAT_PATTERNS) as TimelineCat[]) if (CAT_PATTERNS[c].test(text)) out.push(c);
  if (money && Math.abs(money) >= 1000 && !out.includes("money")) out.push("money");
  return out;
}

const EMOJI_RE = /^\s*((?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\uFE0F|\u200D|\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator})*)\s*/u;

/** Split a leading emoji off a journal line. */
export function leadEmoji(text: string): { emoji: string; text: string } {
  const m = EMOJI_RE.exec(text);
  if (!m) return { emoji: "", text };
  return { emoji: m[1], text: text.slice(m[0].length) };
}

const CAT_EMOJI: Record<TimelineCat, string> = { love: "💞", work: "💼", money: "💰", drama: "🎭" };

function fallbackEmoji(tone: TimelineItem["tone"], cats: TimelineCat[]): string {
  if (cats.length) return CAT_EMOJI[cats[0]];
  if (tone === "major") return "⭐";
  if (tone === "good") return "🙂";
  if (tone === "bad") return "😬";
  return "•";
}

/** How much an entry mattered (used to pick the best good/bad lines of a busy year). */
function impact(e: LogEntry): number {
  const d = Object.values(e.deltas ?? {}).reduce((a, v) => a + Math.abs(v ?? 0), 0);
  const m = e.money ? Math.min(20, Math.log10(Math.abs(e.money) + 1) * 3) : 0;
  return d + m;
}

/** Background noise that never makes the scrapbook on its own (market news, sniffles, pocket change). */
const NOISE = /stock market (boomed|crashed)|portfolio went|diagnosed with (a |the )?(common cold|flu|food poisoning|seasonal allergies|acne|head lice)|crumpled \$\d+/i;

/** Max good/bad (non-major) lines kept per year so the scrapbook stays a highlight reel. */
export const MINOR_PER_YEAR = 3;

function makeItem(age: number, year: number, e: LogEntry, milestone: boolean): TimelineItem {
  const { emoji, text } = leadEmoji(e.text);
  const tone = e.tone ?? "neutral";
  const cats = classify(e.text, e.money);
  const special = /^I died\b/.test(text) ? "🪦" : /^I was born\b/.test(text) ? "👶" : "";
  return { age, year, text, emoji: emoji || special || fallbackEmoji(tone, cats), tone, cats: special ? [] : cats, milestone };
}

/**
 * Build the life timeline from the journal plus a few facts the journal may not spell out
 * (houses bought, prison sentences, death). Ages ascend; items keep journal order within an age.
 */
export function buildTimeline(s: GameState): TimelineAge[] {
  const byAge = new Map<number, TimelineAge>();
  const bucket = (age: number, year: number) => {
    let b = byAge.get(age);
    if (!b) {
      b = { age, year, items: [] };
      byAge.set(age, b);
    }
    return b;
  };

  for (const y of s.log) {
    const majors: TimelineItem[] = [];
    const minors: { item: TimelineItem; score: number; idx: number }[] = [];
    y.entries.forEach((e, idx) => {
      if (e.tone === "major") majors.push(makeItem(y.age, y.year, e, true));
      else if ((e.tone === "good" || e.tone === "bad") && !NOISE.test(e.text)) {
        const item = makeItem(y.age, y.year, e, false);
        const score = impact(e) + (item.cats.length ? 5 : 0);
        if (item.cats.length || score >= 8) minors.push({ item, score, idx });
      }
    });
    const keep = new Set(
      [...minors]
        .sort((a, b) => b.score - a.score || a.idx - b.idx)
        .slice(0, MINOR_PER_YEAR)
        .map((m) => m.idx),
    );
    const items: TimelineItem[] = [];
    // preserve journal order: walk entries again, emitting majors and kept minors
    let mi = 0;
    y.entries.forEach((e, idx) => {
      if (e.tone === "major") items.push(majors[mi++]);
      else if (keep.has(idx)) items.push(minors.find((m) => m.idx === idx)!.item);
    });
    if (items.length) bucket(y.age, y.year).items.push(...items);
  }

  const birthYear = s.player.birthYear;
  const mentions = (age: number, re: RegExp) => byAge.get(age)?.items.some((i) => re.test(i.text)) ?? false;

  for (const a of s.assets) {
    if (a.kind !== "house") continue;
    const age = a.yearBought - birthYear;
    if (age < 0 || age > s.player.age) continue;
    const name = a.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (mentions(age, new RegExp(`${name}|bought|house|home`, "i"))) continue;
    bucket(age, a.yearBought).items.push({ age, year: a.yearBought, text: `Got the keys to my ${a.name}.`, emoji: a.emoji || "🏠", tone: "good", cats: ["money"], milestone: true });
  }

  for (const r of s.player.criminalRecord) {
    if (!r.sentence || r.age < 0) continue;
    if (mentions(r.age, /sentenc|prison|jail|behind bars/i)) continue;
    const yrs = r.sentence >= 99 ? "life" : `${r.sentence} ${r.sentence === 1 ? "year" : "years"}`;
    bucket(r.age, birthYear + r.age).items.push({ age: r.age, year: birthYear + r.age, text: `Sentenced to ${yrs} for ${r.crime}.`, emoji: "⛓️", tone: "bad", cats: ["drama"], milestone: true });
  }

  if (s.dead && !mentions(s.dead.age, /^I died\b/)) {
    const d = s.dead;
    bucket(d.age, d.year).items.push({ age: d.age, year: d.year, text: `Died at ${d.age} from ${d.cause}.`, emoji: "🪦", tone: "major", cats: ["drama"], milestone: true });
  }

  // the death line always closes the book, even if an achievement was logged after it
  if (s.dead) {
    const last = byAge.get(s.dead.age);
    if (last) last.items = [...last.items.filter((i) => !/^(I died\b|Died at)/.test(i.text)), ...last.items.filter((i) => /^(I died\b|Died at)/.test(i.text))];
  }

  return [...byAge.values()].sort((a, b) => a.age - b.age);
}

/** Keep only the items in one category; ages left empty are dropped. */
export function filterTimeline(ages: TimelineAge[], f: TimelineFilter): TimelineAge[] {
  if (f === "all") return ages;
  return ages.map((a) => ({ ...a, items: a.items.filter((i) => i.cats.includes(f)) })).filter((a) => a.items.length > 0);
}

const CHAPTERS: { id: string; label: string; emoji: string; from: number; to: number }[] = [
  { id: "childhood", label: "Childhood", emoji: "🧸", from: 0, to: 12 },
  { id: "teens", label: "Teens", emoji: "🎒", from: 13, to: 19 },
  ...[20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120].map((d) => ({
    id: `${d}s`,
    label: `${d}s`,
    emoji: d < 30 ? "🚀" : d < 50 ? "🏡" : d < 70 ? "🧭" : d < 90 ? "🌅" : "🕯️",
    from: d,
    to: d + 9,
  })),
];

/** Milestones that are real but routine; a chapter's highlight prefers anything else. */
const ROUTINE = /^(Achievement unlocked|New life goal|I was born)/i;

/** Compact "chapters" summary of the life so far (only chapters the player has reached). */
export function lifeChapters(ages: TimelineAge[], currentAge: number): Chapter[] {
  return CHAPTERS.filter((c) => c.from <= currentAge).map((c) => {
    const inside = ages.filter((a) => a.age >= c.from && a.age <= c.to).flatMap((a) => a.items);
    return {
      ...c,
      to: Math.min(c.to, currentAge),
      count: inside.length,
      milestones: inside.filter((i) => i.milestone).length,
      highlight:
        inside.find((i) => i.milestone && !ROUTINE.test(i.text)) ??
        inside.find((i) => i.cats.length > 0 && !ROUTINE.test(i.text)) ??
        inside.find((i) => i.milestone) ??
        inside[0],
    };
  });
}

// ---------------------------------------------------------------------------
// Year in review
// ---------------------------------------------------------------------------

export interface StatSnap {
  age: number;
  happiness: number;
  health: number;
  smarts: number;
  looks: number;
  stress: number;
  money: number;
  netWorth: number;
}

export function statSnap(s: GameState): StatSnap {
  const p = s.player;
  return {
    age: p.age,
    happiness: p.stats.happiness,
    health: p.stats.health,
    smarts: p.stats.smarts,
    looks: p.stats.looks,
    stress: p.stress ?? 0,
    money: p.money,
    netWorth: netWorth(s),
  };
}

export type RecapKey = Exclude<keyof StatSnap, "age">;

export interface RecapDelta {
  key: RecapKey;
  label: string;
  emoji: string;
  d: number;
  /** true when this change is good for the player (stress going down is good) */
  good: boolean;
  money: boolean;
}

export interface YearRecap {
  /** the age just reached */
  age: number;
  deltas: RecapDelta[];
  headline: string;
  emoji: string;
}

const RECAP_KEYS: { key: RecapKey; label: string; emoji: string; money?: boolean; inverse?: boolean }[] = [
  { key: "happiness", label: "Happiness", emoji: "😊" },
  { key: "health", label: "Health", emoji: "❤️" },
  { key: "smarts", label: "Smarts", emoji: "🧠" },
  { key: "looks", label: "Looks", emoji: "✨" },
  { key: "stress", label: "Stress", emoji: "😵‍💫", inverse: true },
  { key: "money", label: "Bank", emoji: "🏦", money: true },
  { key: "netWorth", label: "Net worth", emoji: "📈", money: true },
];

/** Non-zero changes between two snapshots, in a fixed display order. */
export function yearDeltas(prev: StatSnap, cur: StatSnap): RecapDelta[] {
  const out: RecapDelta[] = [];
  for (const k of RECAP_KEYS) {
    const d = Math.round(cur[k.key] - prev[k.key]);
    if (!d || !Number.isFinite(d)) continue;
    // net worth that moved exactly with the bank is noise
    if (k.key === "netWorth" && d === Math.round(cur.money - prev.money)) continue;
    out.push({ key: k.key, label: k.label, emoji: k.emoji, d, good: k.inverse ? d < 0 : d > 0, money: !!k.money });
  }
  return out;
}

/** Score a year from its stat deltas: positive = good year. Money counts a little, on a log scale. */
export function yearScore(deltas: RecapDelta[]): number {
  return deltas.reduce((a, x) => {
    if (x.money) {
      if (x.key === "netWorth" && deltas.some((y) => y.key === "money")) return a;
      return a + Math.sign(x.d) * Math.min(8, Math.log10(Math.abs(x.d) + 1) * 1.5);
    }
    return a + (x.good ? 1 : -1) * Math.abs(x.d);
  }, 0);
}

export function makeRecap(prev: StatSnap, cur: StatSnap): YearRecap {
  const deltas = yearDeltas(prev, cur);
  const sc = yearScore(deltas);
  const [headline, emoji] =
    !deltas.length ? ["A quiet year", "😶"] : sc >= 15 ? ["Banner year", "🎉"] : sc >= 4 ? ["Good year", "🙂"] : sc > -4 ? ["Mixed bag", "🤷"] : sc > -15 ? ["Rough year", "😬"] : ["Brutal year", "💀"];
  return { age: cur.age, deltas, headline, emoji };
}
