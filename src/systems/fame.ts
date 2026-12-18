// Fame: social media, lessons, celebrity side income, and the fame-driven special careers
// (actor, musician, model, influencer, pro athlete). Fame yearly runs at order 70.
// Owned by the Careers builder (see CLAUDE.md). Every name here (platforms, leagues, labels) is fictional.
import { addStat, clamp, count, fmtMoney, log, parents } from "@/engine/core";
import { result } from "@/engine/effects";
import { queueEvent } from "@/engine/events";
import { registerActions, registerEvents, registerYearly } from "@/engine/registry";
import { chance, int, pick } from "@/engine/rng";
import type { Ctx, GameState, Player } from "@/engine/types";
import { countryById } from "@/engine/world";
import { endCareer, freeForTrack, payNet, randomCity, registerTrack, starPay, startTrack } from "./career";
import { addStress, an, inK12, isStudent, scaled, sportById } from "./education";
import { DYNASTY_DRAFT_ODDS, DYNASTY_TEAM, draftLeague, leagueById, leagueSportOf, ordinal, pickTeam } from "./leagues";
import { leagueSeason, offseasonOffers } from "./proLeague";
import { clubAftermath, clubInfo, onAthleteRetire } from "./clubLife";
import { clearPendingDerby, rivalInfo } from "./rivalry";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export const skillOf = (p: Player, k: "Acting" | "Music" | "Modeling") => Number(p.flags[`skill${k}`]) || 0;
function addSkill(p: Player, k: "Acting" | "Music" | "Modeling", d: number) {
  p.flags[`skill${k}`] = clamp(skillOf(p, k) + d);
}
export function addFame(s: GameState, d: number) {
  s.player.fame.fame = clamp(s.player.fame.fame + d);
}
export function addFollowers(s: GameState, d: number) {
  s.player.fame.followers = Math.max(0, Math.round(s.player.fame.followers + d));
}
/** Fame level implied by follower count (1k → 0, 100k → 36, 1M → 54, 100M → 90). */
export const fameFromFollowers = (n: number) => clamp(Math.round((Math.log10(Math.max(1, n)) - 3) * 18));
export function fmtCount(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  return String(Math.round(n));
}
/** Mark that a fame career did something this year (prevents decay). */
function touch(p: Player) {
  if (p.career) p.career.meta.active = true;
}
const trackIs = (p: Player, id: string) => p.career?.track === id;
const notTrack = (p: Player, id: string, label: string): string | false => (p.prison ? "Not from a cell" : !trackIs(p, id) ? `${label} only` : false);

// ---------------------------------------------------------------------------
// Social media
// ---------------------------------------------------------------------------

export const PLATFORMS = [
  { id: "yapper", name: "Yapper", emoji: "💬", blurb: "Hot takes in 200 characters", mult: 0.8, drama: 1.8, viral: 1 },
  { id: "glimpse", name: "Glimpse", emoji: "📷", blurb: "Photos, stories, filters", mult: 1.1, drama: 1, viral: 1, looks: true },
  { id: "loopr", name: "Loopr", emoji: "🎞️", blurb: "15-second videos that eat your day", mult: 1.4, drama: 1.2, viral: 1.6 },
  { id: "streamnest", name: "StreamNest", emoji: "📺", blurb: "Long videos and live streams", mult: 1, drama: 0.8, viral: 1.1, money: 1.6 },
] as const;
export type PlatformId = (typeof PLATFORMS)[number]["id"];
export const platformById = (id: unknown) => PLATFORMS.find((x) => x.id === id);
export const hasAccount = (p: Player, id: string) => !!p.flags[`sm_${id}`];
export const accountsOf = (p: Player) => PLATFORMS.filter((x) => hasAccount(p, x.id));

export const POST_KINDS = [
  { id: "selfie", label: "Selfie", emoji: "🤳" },
  { id: "take", label: "Hot take", emoji: "🌶️" },
  { id: "meme", label: "Meme", emoji: "🐸" },
  { id: "update", label: "Life update", emoji: "📝" },
  { id: "dance", label: "Dance trend", emoji: "🕺" },
] as const;

export function viralOdds(p: Player): number {
  return clamp(0.03 + p.hidden.charisma / 1200 + p.stats.looks / 2000 + p.fame.fame / 600 + (p.fame.verified ? 0.02 : 0), 0.02, 0.35);
}

const smBase = (p: Player): string | false => (p.prison ? "No phones in prison" : p.age < 13 ? "Age 13+" : false);

registerActions([
  {
    id: "sm-create",
    label: "Create an account",
    emoji: "➕",
    group: "social",
    minAge: 13,
    disabled: ({ p }) => smBase(p) || (accountsOf(p).length >= PLATFORMS.length ? "You're on everything already" : false),
    run: (ctx) => {
      const { s, p, vars } = ctx;
      const open = PLATFORMS.filter((x) => !hasAccount(p, x.id));
      const pl = open.find((x) => x.id === vars.platform) ?? (open.length ? pick(s, open) : undefined);
      if (!pl) return;
      p.flags[`sm_${pl.id}`] = true;
      const handle = `${p.first.toLowerCase().replace(/[^a-z]/g, "") || "user"}${pick(s, ["_irl", "_official", "xo", "420", "_real", "lol", "2k"])}`;
      p.flags[`smh_${pl.id}`] = handle;
      const start = int(s, 3, 40);
      addFollowers(s, start);
      result(ctx, { title: pl.name, emoji: pl.emoji, tone: "good", text: `I made ${an(pl.name)} account: @${handle}. ${start} people followed me, including my mom and several robots.` });
    },
  },
  {
    id: "sm-post",
    label: "Post something",
    emoji: "📲",
    group: "social",
    minAge: 13,
    perYear: 6,
    disabled: ({ p }) => smBase(p) || (accountsOf(p).length ? false : "Make an account first"),
    run: (ctx) => {
      const { s, p, vars } = ctx;
      const mine = accountsOf(p);
      const pl = mine.find((x) => x.id === vars.platform) ?? (mine.length ? pick(s, mine) : undefined);
      if (!pl) return;
      const kind = POST_KINDS.find((k) => k.id === vars.kind) ?? pick(s, POST_KINDS);
      count(s, "posts");
      p.flags.postsThisYear = (Number(p.flags.postsThisYear) || 0) + 1;
      const appeal = 1 + (("looks" in pl && pl.looks) || kind.id === "selfie" ? p.stats.looks / 80 : 0) + p.hidden.charisma / 120 + p.fame.fame / 20;
      let gain = Math.round(int(s, 2, 40) * appeal * pl.mult + p.fame.followers * (int(s, 0, 4) / 100));
      let viral = false;
      if (chance(s, viralOdds(p) * pl.viral)) {
        viral = true;
        gain += Math.round(Math.max(int(s, 5_000, 150_000), p.fame.followers * (int(s, 50, 250) / 100)));
        addFame(s, int(s, 3, 9));
      }
      addFollowers(s, gain);
      const dramaOdds = 0.06 * pl.drama * (kind.id === "take" ? 2.2 : 1);
      if (chance(s, dramaOdds)) queueEvent(s, "fame-drama", undefined, { platform: pl.name });
      const flavor: Record<string, string[]> = {
        selfie: ["I posted a selfie with lighting I spent 40 minutes on.", "I posted a mirror selfie. The mirror was dirty. Nobody noticed. Probably."],
        take: ["I posted a spicy opinion about breakfast cereal.", "I posted a hot take about which way toilet paper goes. People have feelings."],
        meme: ["I posted a meme so niche only eleven people understood it.", "I posted a meme I definitely made myself and did not find in a group chat."],
        update: ["I posted a long life update nobody asked for.", "I posted 'big news coming soon' with no plan for any news."],
        dance: ["I posted myself doing the dance trend half a beat behind.", "I posted a dance video. My knees posted a complaint."],
      };
      const text = `${pick(s, flavor[kind.id] ?? flavor.update)} ${viral ? `IT WENT VIRAL. +${fmtCount(gain)} followers on ${pl.name}!` : `+${fmtCount(gain)} followers.`}`;
      result(ctx, { title: viral ? "Viral!" : pl.name, emoji: viral ? "🔥" : kind.emoji, tone: viral ? "major" : "good", text, effects: [{ stat: "happiness", d: viral ? [5, 12] : [0, 3] }] });
    },
  },
  {
    id: "sm-live",
    label: "Go live",
    emoji: "🔴",
    group: "social",
    minAge: 13,
    perYear: 1,
    disabled: ({ p }) => smBase(p) || (accountsOf(p).length ? false : "Make an account first"),
    run: (ctx) => {
      const { s, p } = ctx;
      p.flags.postsThisYear = (Number(p.flags.postsThisYear) || 0) + 1;
      const viewers = Math.max(1, Math.round(p.fame.followers * (int(s, 1, 6) / 100) + int(s, 0, 15)));
      const tips = p.flags.smMonetized ? Math.round(viewers * (int(s, 2, 15) / 100) * countryById(p.country).wealth) : 0;
      addFollowers(s, Math.round(viewers * (int(s, 5, 30) / 100)));
      if (chance(s, 0.12)) {
        result(ctx, { title: "Live", emoji: "🔴", tone: "bad", text: `I went live to ${fmtCount(viewers)} viewers and forgot to mute while I yelled at my microwave. It's a clip now. Forever.`, effects: [{ stat: "happiness", d: [-6, -2] }, { fame: [0, 2] }] });
        return;
      }
      result(ctx, { title: "Live", emoji: "🔴", tone: "good", text: `I went live for ${fmtCount(viewers)} ${viewers === 1 ? "viewer" : "viewers"}.${tips ? ` They tipped ${fmtMoney(tips)}.` : " Nobody tipped. Content is free, apparently."}`, effects: tips ? [{ money: tips }, { stat: "happiness", d: [2, 6] }] : [{ stat: "happiness", d: [1, 4] }] });
    },
  },
  {
    id: "sm-monetize",
    label: "Turn on monetization",
    emoji: "💸",
    group: "social",
    minAge: 13,
    disabled: ({ p }) => smBase(p) || (p.flags.smMonetized ? "Already monetized" : p.fame.followers < 10_000 ? `Need 10K followers (${fmtCount(p.fame.followers)})` : false),
    run: (ctx) => {
      ctx.p.flags.smMonetized = true;
      result(ctx, { title: "Monetized", emoji: "💸", tone: "good", text: "I turned on ads and sponsorships. My followers will now see a mattress commercial before every thought I have." });
    },
  },
  {
    id: "sm-verify",
    label: "Apply for verification",
    emoji: "☑️",
    group: "social",
    minAge: 13,
    perYear: 1,
    disabled: ({ p }) => smBase(p) || (p.fame.verified ? "Already verified" : p.fame.followers < 50_000 ? `Need 50K followers (${fmtCount(p.fame.followers)})` : false),
    run: (ctx) => {
      const { s, p } = ctx;
      if (chance(s, verifyOdds(p))) {
        p.fame.verified = true;
        result(ctx, { title: "Verified!", emoji: "☑️", tone: "major", text: "I got the little checkmark! I am now officially a Person Who Matters, according to an algorithm.", effects: [{ stat: "happiness", d: [6, 12] }, { fame: [2, 5] }] });
      } else {
        result(ctx, { title: "Denied", emoji: "☑️", tone: "bad", text: "Verification denied. The automated email called me 'Valued User.' Ouch.", effects: [{ stat: "happiness", d: [-4, -1] }] });
      }
    },
  },
  {
    id: "sm-delete",
    label: "Delete all my accounts",
    emoji: "🗑️",
    group: "social",
    minAge: 13,
    disabled: ({ p }) => (accountsOf(p).length ? false : "No accounts"),
    run: (ctx) => {
      const { p } = ctx;
      for (const pl of PLATFORMS) {
        delete p.flags[`sm_${pl.id}`];
        delete p.flags[`smh_${pl.id}`];
      }
      delete p.flags.smMonetized;
      p.fame.followers = 0;
      p.fame.verified = false;
      addStress(ctx.s, -10);
      result(ctx, { title: "Logged off", emoji: "🗑️", text: "I deleted every account. The silence is deafening. I touched grass. It was fine.", effects: [{ stat: "happiness", d: [2, 8] }, { fame: -5 }] });
    },
  },
]);
export const verifyOdds = (p: Player) => clamp(p.fame.followers / 1_000_000 + p.fame.fame / 120 + 0.05, 0.05, 0.95);

// ---------------------------------------------------------------------------
// Lessons (childhood prerequisites)
// ---------------------------------------------------------------------------

export const LESSONS = [
  { id: "Acting", label: "Acting lessons", emoji: "🎭", minAge: 6 },
  { id: "Music", label: "Music lessons", emoji: "🎹", minAge: 5 },
  { id: "Modeling", label: "Modeling class", emoji: "📸", minAge: 13 },
] as const;
export const lessonCost = (s: GameState) => scaled(s, 600);

registerActions(
  LESSONS.map((L) => ({
    id: `lesson-${L.id.toLowerCase()}`,
    label: L.label,
    emoji: L.emoji,
    group: "lessons",
    minAge: L.minAge,
    perYear: 1,
    description: "Builds the skill this career needs",
    disabled: ({ s, p }: Ctx) => {
      if (p.prison) return "Not from a cell";
      if (p.age >= 18 && p.money < lessonCost(s)) return `Need ${fmtMoney(lessonCost(s))}`;
      if (p.age < 18 && !parents(s).length && p.money < lessonCost(s)) return `Need ${fmtMoney(lessonCost(s))}`;
      return false;
    },
    run: (ctx: Ctx) => {
      const { s, p } = ctx;
      const talentBoost = (L.id === "Acting" && (p.talent === "Comedic" || p.talent === "Charismatic")) || (L.id === "Music" && p.talent === "Musical") || (L.id === "Modeling" && p.talent === "Beautiful") ? 4 : 0;
      const gain = int(s, 5, 11) + talentBoost;
      addSkill(p, L.id, gain);
      const payer = p.age < 18 ? parents(s)[0] : undefined;
      const cost = payer ? 0 : lessonCost(s);
      const lines: Record<string, string> = {
        Acting: "I took acting lessons. Today I cried on command. Tomorrow, the world.",
        Music: "I practiced scales until the neighbors learned them too.",
        Modeling: "I learned to walk in a straight line while looking mysterious. Harder than it sounds.",
      };
      result(ctx, { title: L.label, emoji: L.emoji, tone: "good", text: `${lines[L.id]}${payer ? ` (${payer.first} paid.)` : ""} Skill: ${skillOf(p, L.id)}%.`, effects: cost ? [{ money: -cost }] : [] });
    },
  })),
);

// ---------------------------------------------------------------------------
// Celebrity side income (any famous person)
// ---------------------------------------------------------------------------

registerActions([
  {
    id: "fame-memoir",
    label: "Write a memoir",
    emoji: "📖",
    group: "fame",
    minAge: 16,
    perYear: 1,
    disabled: ({ p }) => (p.prison ? "Not from a cell" : p.fame.fame < 25 ? "Fame 25+" : Number(p.flags.memoirAge) && p.age - Number(p.flags.memoirAge) < 5 ? "One book every 5 years" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      p.flags.memoirAge = p.age;
      const pay = starPay(s, 15_000, 6_000_000);
      payNet(s, pay, (net) => `My memoir advance came through: ${fmtMoney(net)} after taxes.`, "good");
      const title = pick(s, ["Mostly True", "Don't Read This", "Me, Myself & My Publicist", "A Life, Allegedly", "Footnotes", "Unfiltered (Slightly Filtered)"]);
      result(ctx, { title: "Memoir", emoji: "📖", tone: "good", text: `I wrote a memoir called "${title}". My ghostwriter says it's "very me."`, effects: [{ fame: [1, 4] }] });
    },
  },
  {
    id: "fame-commercial",
    label: "Shoot a commercial",
    emoji: "📺",
    group: "fame",
    minAge: 13,
    perYear: 1,
    disabled: ({ p }) => (p.prison ? "Not from a cell" : p.fame.fame < 20 ? "Fame 20+" : false),
    run: (ctx) => {
      const { s } = ctx;
      const product = pick(s, ["a yogurt that 'gets you'", "an energy drink called VOLTAGE", "car insurance for ghosts", "a mattress with opinions", "artisanal ice cubes", "a phone plan nobody understands"]);
      const pay = starPay(s, 20_000, 7_000_000);
      payNet(s, pay, (net) => `The commercial paid ${fmtMoney(net)} after taxes.`, "good");
      result(ctx, { title: "Commercial", emoji: "📺", tone: "good", text: `I starred in a commercial for ${product}. I said the slogan with my whole chest.`, effects: [{ fame: [0, 3] }] });
    },
  },
  {
    id: "fame-talkshow",
    label: "Do a talk show",
    emoji: "🛋️",
    group: "fame",
    minAge: 13,
    perYear: 1,
    disabled: ({ p }) => (p.prison ? "Not from a cell" : p.fame.fame < 35 ? "Fame 35+" : false),
    run: (ctx) => {
      const { s } = ctx;
      if (chance(s, 0.8)) {
        result(ctx, { title: "Talk show", emoji: "🛋️", tone: "good", text: pick(s, ["I told a story about my dentist on late-night TV. The audience roared. My dentist did not.", "I played a game involving whipped cream on live TV. America loved me for about a week."]), effects: [{ fame: [2, 6] }, { followers: [5_000, 80_000] }, { stat: "happiness", d: [3, 8] }] });
      } else {
        result(ctx, { title: "Talk show", emoji: "🛋️", tone: "bad", text: "I froze on a talk show and answered every question with 'totally.' It's a meme now.", effects: [{ fame: [0, 3] }, { stat: "happiness", d: [-8, -3] }] });
      }
    },
  },
  {
    id: "fame-fragrance",
    label: "Launch a signature product",
    emoji: "🧴",
    group: "fame",
    minAge: 18,
    perYear: 1,
    disabled: ({ p }) => (p.prison ? "Not from a cell" : p.fame.fame < 60 ? "Fame 60+" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const product = pick(s, [`a fragrance called "${p.first} After Dark"`, `a hot sauce called "${p.first}'s Revenge"`, "a line of extremely confident sneakers", "a skincare line that's mostly water and vibes", "a tequila with my face on it"]);
      if (chance(s, 0.75)) {
        const pay = starPay(s, 100_000, 12_000_000);
        payNet(s, pay, (net) => `My product line netted ${fmtMoney(net)} this year.`, "good");
        result(ctx, { title: "Product launch", emoji: "🧴", tone: "good", text: `I launched ${product}. It sold out in an hour.`, effects: [{ fame: [1, 4] }] });
      } else {
        result(ctx, { title: "Product flop", emoji: "🧴", tone: "bad", text: `I launched ${product}. Reviews used the word "chemical" a lot.`, effects: [{ fame: [-4, 0] }, { stat: "happiness", d: [-6, -2] }] });
      }
    },
  },
]);

// ---------------------------------------------------------------------------
// Actor track
// ---------------------------------------------------------------------------

const ACTOR_TITLES = ["Background Extra", "Bit Part Actor", "Supporting Actor", "Lead Actor", "Movie Star", "Screen Legend"];
function actorLevel(credits: number, fame: number): number {
  if (credits >= 22 && fame >= 85) return 5;
  if (credits >= 14 && fame >= 65) return 4;
  if (credits >= 9 && fame >= 40) return 3;
  if (credits >= 5 && fame >= 20) return 2;
  if (credits >= 2) return 1;
  return 0;
}
export const ROLE_KINDS = [
  { id: "commercial", label: "Commercial", emoji: "📺", minLevel: 0, diff: 0.15, base: 6_000, top: 2_000_000, fame: [1, 3] as [number, number] },
  { id: "tv", label: "TV series", emoji: "🎞️", minLevel: 1, diff: 0.3, base: 35_000, top: 6_000_000, fame: [3, 7] as [number, number] },
  { id: "indie", label: "Indie film", emoji: "🎬", minLevel: 1, diff: 0.25, base: 25_000, top: 4_000_000, fame: [2, 6] as [number, number] },
  { id: "blockbuster", label: "Blockbuster", emoji: "🍿", minLevel: 3, diff: 0.5, base: 400_000, top: 30_000_000, fame: [8, 15] as [number, number] },
] as const;
export function auditionOdds(p: Player, kind: (typeof ROLE_KINDS)[number]): number {
  return clamp(0.25 + skillOf(p, "Acting") / 180 + p.stats.looks / 350 + p.fame.fame / 250 + ((p.career?.level ?? 0) * 0.04) - kind.diff + (p.talent === "Comedic" || p.talent === "Charismatic" ? 0.08 : 0), 0.03, 0.92);
}
export const actorStartOdds = (s: GameState) => clamp(0.3 + skillOf(s.player, "Acting") / 150 + s.player.stats.looks / 300 + (s.player.talent === "Comedic" || s.player.talent === "Charismatic" ? 0.1 : 0), 0.05, 0.95);

registerTrack({
  id: "actor",
  name: "Actor",
  emoji: "🎬",
  blurb: "Extra → TV → film → blockbuster",
  hint: "16+. Acting lessons and good looks help.",
  startReason: (s) => freeForTrack(s, "actor") || (s.player.age < 16 ? "Age 16+" : false),
  startOdds: actorStartOdds,
  startAction: "fame-actor-start",
  startLabel: "Find an agent",
  group: "track:actor",
  yearly: (s) => fameTrackYear(s, "actor", () => {
    const c = s.player.career!;
    const credits = Number(c.meta.credits) || 0;
    const residuals = credits > 0 ? scaled(s, credits * 1_500) : 0;
    if (residuals) payNet(s, residuals, (net) => `Residual checks from my old roles: ${fmtMoney(net)}.`);
    const lvl = actorLevel(credits, s.player.fame.fame);
    if (lvl > c.level) {
      c.level = lvl;
      c.title = ACTOR_TITLES[lvl];
      count(s, "promotions");
      log(s, `🌟 Hollywood has decided: I'm now ${an(c.title)}.`, "major");
    }
    if (c.level >= 3 && c.meta.active && chance(s, 0.1)) {
      addFame(s, int(s, 6, 12));
      log(s, "🏆 I won a Silver Reel Award! I thanked my mom, my agent and, for some reason, a pigeon.", "major");
    }
  }),
  bars: (s) => [{ label: "Acting", value: skillOf(s.player, "Acting"), emoji: "🎭" }, { label: "Fame", value: s.player.fame.fame, emoji: "🌟" }],
  info: (s) => [`Credits: ${Number(s.player.career?.meta.credits) || 0} roles`],
  order: 1,
});

registerActions([
  {
    id: "fame-actor-start",
    label: "Find an acting agent",
    emoji: "🎬",
    group: "special",
    minAge: 16,
    disabled: ({ s, p }) => freeForTrack(s, "actor") || (p.age < 16 ? "Age 16+" : false),
    run: (ctx) => {
      const { s } = ctx;
      if (chance(s, actorStartOdds(s))) {
        const agent = pick(s, ["Bev from Starline Talent", "a man named Rocco who only texts in caps", "Marisol of the Ninefold Agency", "an agent who calls everyone 'baby'"]);
        startTrack(s, "actor", { title: ACTOR_TITLES[0], company: "Starline Talent", meta: { credits: 0 }, performance: 50 });
        result(ctx, { title: "Signed!", emoji: "🎬", tone: "major", text: `I signed with ${agent}. I'm officially an actor. Well, a Background Extra. Same thing, spiritually.`, effects: [{ stat: "happiness", d: [6, 12] }] });
      } else {
        result(ctx, { title: "No agent", emoji: "🎬", tone: "bad", text: "Every agent passed on me. One said I have 'a face for radio.' Rude, but noted.", effects: [{ stat: "happiness", d: [-8, -3] }] });
      }
    },
  },
  {
    id: "actor-audition",
    label: "Audition",
    emoji: "🎭",
    group: "track:actor",
    perYear: 3,
    when: ({ p }) => trackIs(p, "actor"),
    disabled: ({ p }) => notTrack(p, "actor", "Actors"),
    run: (ctx) => {
      const { s, p, vars } = ctx;
      const c = p.career!;
      const open = ROLE_KINDS.filter((k) => c.level >= k.minLevel || (k.id === "blockbuster" && p.fame.fame >= 50));
      const kind = open.find((k) => k.id === vars.kind) ?? pick(s, open);
      touch(p);
      if (!chance(s, auditionOdds(p, kind))) {
        result(ctx, { title: "Audition", emoji: kind.emoji, tone: "bad", text: pick(s, [`I auditioned for ${an(kind.label.toLowerCase())}. They said "thank you" before I finished my first line.`, `The ${kind.label.toLowerCase()} role went to someone "with more of a vibe."`, "I tripped walking into the audition room. I did not recover."]), effects: [{ stat: "happiness", d: [-6, -2] }] });
        addSkill(p, "Acting", 1);
        return;
      }
      c.meta.credits = (Number(c.meta.credits) || 0) + 1;
      addSkill(p, "Acting", int(s, 1, 4));
      const pay = starPay(s, kind.base, kind.top);
      const role = pick(s, ["a detective with a secret", "Corpse #3", "a sassy barista", "the villain's accountant", "a time-traveling dentist", "a lighthouse keeper with regrets", "a mysterious stranger", "the hero's annoying brother"]);
      payNet(s, pay, (net) => `My ${kind.label.toLowerCase()} paycheck: ${fmtMoney(net)} after taxes.`, "good");
      result(ctx, { title: "Got the part!", emoji: kind.emoji, tone: "major", text: `I landed a role in ${an(kind.label.toLowerCase())} as ${role}!`, effects: [{ fame: kind.fame }, { followers: [500, 20_000] }, { stat: "happiness", d: [6, 12] }] });
    },
  },
  {
    id: "actor-class",
    label: "Acting workshop",
    emoji: "🎓",
    group: "track:actor",
    perYear: 1,
    when: ({ p }) => trackIs(p, "actor"),
    disabled: ({ s, p }) => notTrack(p, "actor", "Actors") || (p.money < lessonCost(s) ? `Need ${fmtMoney(lessonCost(s))}` : false),
    run: (ctx) => {
      const { s, p } = ctx;
      addSkill(p, "Acting", int(s, 5, 10));
      result(ctx, { title: "Workshop", emoji: "🎓", tone: "good", text: "I spent a weekend pretending to be a tree in a black box theater. Somehow my acting improved.", effects: [{ money: -lessonCost(s) }] });
    },
  },
  {
    id: "actor-premiere",
    label: "Network at a premiere",
    emoji: "🍸",
    group: "track:actor",
    perYear: 1,
    when: ({ p }) => trackIs(p, "actor"),
    disabled: ({ p }) => notTrack(p, "actor", "Actors"),
    run: (ctx) => {
      const { s, p } = ctx;
      touch(p);
      if (chance(s, 0.7)) {
        result(ctx, { title: "Premiere", emoji: "🍸", tone: "good", text: "I schmoozed at a premiere and got a director's number. It might be the coat check's number. Hard to say.", effects: [{ fame: [1, 4] }, { stat: "happiness", d: [2, 6] }] });
      } else {
        result(ctx, { title: "Premiere", emoji: "🍸", tone: "bad", text: "I spilled a drink on a famous producer. They will remember me. Not fondly.", effects: [{ fame: [-2, 1] }, { stat: "happiness", d: [-5, -1] }] });
      }
    },
  },
]);

// ---------------------------------------------------------------------------
// Musician track
// ---------------------------------------------------------------------------

const MUSIC_TITLES = ["Garage Hopeful", "Indie Act", "Signed Artist", "Chart Climber", "Headliner", "Living Legend"];
const LABELS = ["Velvet Static Records", "Gravel & Honey Music", "Neon Orchard", "Hollow Pine Records", "Quiet Thunder Label", "Paper Moon Sound"];
const GENRES = ["indie pop", "synthwave", "country", "hip-hop", "punk", "jazz", "R&B", "folk", "metal", "lo-fi"];
function musicLevel(p: Player): number {
  const m = p.career?.meta ?? {};
  const albums = Number(m.albums) || 0;
  const hits = Number(m.hits) || 0;
  const f = p.fame.fame;
  if (f >= 85 && albums >= 4) return 5;
  if (f >= 60 && albums >= 2) return 4;
  if (hits >= 2 && f >= 35) return 3;
  if (m.label) return 2;
  if ((Number(m.released) || 0) >= 1 || f >= 10) return 1;
  return 0;
}
export const recordDealOdds = (p: Player) =>
  clamp(0.04 + skillOf(p, "Music") / 250 + p.fame.fame / 150 + (Number(p.career?.meta.hits) || 0) * 0.05 + (p.talent === "Musical" ? 0.08 : 0), 0.03, 0.85);
function bandName(s: GameState): string {
  const a = ["The Velvet", "Electric", "Midnight", "Paper", "Cosmic", "The Rusty", "Neon", "Sad", "Wild", "Feral"];
  const b = ["Raccoons", "Static", "Lighthouse", "Teeth", "Dentists", "Moths", "Parade", "Tide", "Vending Machines", "Ghosts"];
  return `${pick(s, a)} ${pick(s, b)}`;
}
const musicReason = (s: GameState) => freeForTrack(s, "musician") || (s.player.age < 14 ? "Age 14+" : skillOf(s.player, "Music") < 15 && s.player.talent !== "Musical" ? "Music skill 15+ (take music lessons)" : false);

registerTrack({
  id: "musician",
  name: "Musician",
  emoji: "🎸",
  blurb: "Solo or band. Record deals, albums, world tours.",
  hint: "14+. Music lessons (skill 15+) or a musical gift.",
  startReason: musicReason,
  startAction: "fame-music-start",
  startLabel: "Start making music",
  group: "track:musician",
  yearly: (s) => fameTrackYear(s, "musician", () => {
    const p = s.player;
    const c = p.career!;
    const lvl = musicLevel(p);
    if (lvl > c.level) {
      c.level = lvl;
      c.title = MUSIC_TITLES[lvl];
      count(s, "promotions");
      log(s, `🎶 The music world has spoken: I'm now ${an(c.title)}.`, "major");
    }
    c.level = Math.max(c.level, lvl);
    c.title = MUSIC_TITLES[c.level];
    const streams = (Number(c.meta.hits) || 0) * scaled(s, 4_000) + (Number(c.meta.albums) || 0) * scaled(s, 2_500);
    if (streams > 0) payNet(s, streams, (net) => `Streaming royalties from my catalog: ${fmtMoney(net)}.`);
    if (c.meta.band && chance(s, 0.12)) queueEvent(s, "fame-band-drama", undefined, { band: String(c.meta.band) });
  }),
  bars: (s) => [{ label: "Music", value: skillOf(s.player, "Music"), emoji: "🎼" }, { label: "Fame", value: s.player.fame.fame, emoji: "🌟" }],
  info: (s) => {
    const m = s.player.career?.meta ?? {};
    return [
      `${m.band ? `Band: ${m.band}` : "Solo artist"} · ${m.genre ?? "music"}`,
      `Songs in the vault: ${Number(m.songs) || 0} · Albums: ${Number(m.albums) || 0} · Hits: ${Number(m.hits) || 0}`,
      m.label ? `Label: ${m.label}` : "Unsigned",
    ];
  },
  order: 2,
});

registerActions([
  {
    id: "fame-music-start",
    label: "Start a music career",
    emoji: "🎸",
    group: "special",
    minAge: 14,
    disabled: ({ s }) => musicReason(s),
    run: (ctx) => {
      const { s, vars } = ctx;
      const band = vars.mode === "band" || (vars.mode === undefined && chance(s, 0.4)) ? bandName(s) : "";
      const genre = pick(s, GENRES);
      startTrack(s, "musician", { title: MUSIC_TITLES[0], company: band || "Solo", meta: { band, genre, songs: 0, albums: 0, hits: 0, released: 0, label: "" }, performance: 50 });
      result(ctx, { title: band || "Solo career", emoji: "🎸", tone: "major", text: band ? `I started ${an(genre)} band called ${band}. We practice in a garage that smells like gasoline and dreams.` : `I'm going solo as ${an(genre)} artist. My bedroom is now a studio. My bed is now a desk.`, effects: [{ stat: "happiness", d: [5, 10] }] });
    },
  },
  {
    id: "music-write",
    label: "Write songs",
    emoji: "✍️",
    group: "track:musician",
    perYear: 3,
    when: ({ p }) => trackIs(p, "musician"),
    disabled: ({ p }) => notTrack(p, "musician", "Musicians"),
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      const n = int(s, 2, 4) + Math.round(skillOf(p, "Music") / 30);
      c.meta.songs = (Number(c.meta.songs) || 0) + n;
      addSkill(p, "Music", int(s, 1, 4));
      touch(p);
      result(ctx, { title: "Songwriting", emoji: "✍️", tone: "good", text: `I wrote ${n} new songs. ${pick(s, ["One is about my ex. One is about a sandwich. Both slap.", "One of them made me cry. In a good way, I think.", "My cat sat on the keyboard for one of them. It's the best one."])}` });
    },
  },
  {
    id: "music-single",
    label: "Release a single",
    emoji: "🎧",
    group: "track:musician",
    perYear: 2,
    when: ({ p }) => trackIs(p, "musician"),
    disabled: ({ p }) => notTrack(p, "musician", "Musicians") || ((Number(p.career?.meta.songs) || 0) < 1 ? "Write songs first" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      c.meta.songs = Math.max(0, (Number(c.meta.songs) || 0) - 1);
      c.meta.released = (Number(c.meta.released) || 0) + 1;
      touch(p);
      const q = skillOf(p, "Music") / 100 + p.fame.fame / 150 + (c.meta.label ? 0.15 : 0);
      const roll = int(s, 0, 100) / 100;
      const track = pick(s, ["Basement Heart", "Text Me Back (Or Don't)", "Neon Ghosts", "Parking Lot Prayer", "Static Love", "Sunburn", "Tuesday Again", "Low Battery"]);
      if (roll < q * 0.55) {
        c.meta.hits = (Number(c.meta.hits) || 0) + 1;
        const pay = starPay(s, 8_000, 3_000_000);
        payNet(s, pay, (net) => `"${track}" earned ${fmtMoney(net)} after taxes.`, "good");
        result(ctx, { title: "Hit single!", emoji: "🔥", tone: "major", text: `My single "${track}" blew up! It's playing in every grocery store in the country.`, effects: [{ fame: [5, 10] }, { followers: [10_000, 200_000] }, { stat: "happiness", d: [8, 14] }] });
      } else if (roll < q) {
        const pay = starPay(s, 1_500, 400_000);
        payNet(s, pay, (net) => `"${track}" made ${fmtMoney(net)}.`);
        result(ctx, { title: "Single out", emoji: "🎧", tone: "good", text: `I released "${track}." It did respectably. My aunt added it to three playlists.`, effects: [{ fame: [1, 3] }, { followers: [200, 5_000] }] });
      } else {
        result(ctx, { title: "Flop", emoji: "🎧", tone: "bad", text: `I released "${track}." It got 41 streams, and 38 of them were me.`, effects: [{ stat: "happiness", d: [-6, -2] }] });
      }
    },
  },
  {
    id: "music-album",
    label: "Record an album",
    emoji: "💿",
    group: "track:musician",
    perYear: 1,
    when: ({ p }) => trackIs(p, "musician"),
    disabled: ({ p }) => notTrack(p, "musician", "Musicians") || ((Number(p.career?.meta.songs) || 0) < 10 ? `Need 10 songs (${Number(p.career?.meta.songs) || 0})` : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      c.meta.songs = (Number(c.meta.songs) || 0) - 10;
      c.meta.albums = (Number(c.meta.albums) || 0) + 1;
      touch(p);
      const title = pick(s, ["Bad Weather", "Everything Is Fine", "Small Hours", "Velvet Panic", "Late Bloomer", "Gas Station Romance", "Cheap Fireworks", "Ghost Town Radio"]);
      const signed = !!c.meta.label;
      const good = chance(s, clamp(0.35 + skillOf(p, "Music") / 200 + (signed ? 0.15 : 0), 0.1, 0.9));
      const pay = Math.round(starPay(s, 12_000, 15_000_000) * (signed ? 1 : 0.4) * (good ? 1 : 0.3));
      payNet(s, pay, (net) => `Album sales for "${title}": ${fmtMoney(net)} after taxes.`, good ? "good" : "neutral");
      result(ctx, good ? { title: "Album drop", emoji: "💿", tone: "major", text: `My album "${title}" dropped and critics called it "unexpectedly devastating." I'll take it.`, effects: [{ fame: [4, 10] }, { followers: [5_000, 150_000] }, { stat: "happiness", d: [8, 14] }] } : { title: "Album drop", emoji: "💿", tone: "bad", text: `My album "${title}" came out. A critic described it as "an album." That's it. That was the review.`, effects: [{ fame: [0, 2] }, { stat: "happiness", d: [-6, -2] }] });
    },
  },
  {
    id: "music-deal",
    label: "Shop for a record deal",
    emoji: "🤝",
    group: "track:musician",
    perYear: 1,
    when: ({ p }) => trackIs(p, "musician") && !p.career?.meta.label,
    disabled: ({ p }) => notTrack(p, "musician", "Musicians") || (p.career?.meta.label ? "Already signed" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      touch(p);
      if (chance(s, recordDealOdds(p))) {
        const label = pick(s, LABELS);
        c.meta.label = label;
        c.company = label;
        result(ctx, { title: "Record deal!", emoji: "🤝", tone: "major", text: `I signed with ${label}! The contract was 80 pages. I read the first one.`, effects: [{ fame: [3, 6] }, { stat: "happiness", d: [10, 16] }] });
      } else {
        result(ctx, { title: "No deal", emoji: "🤝", tone: "bad", text: "I sent demos to every label in town. One replied: 'Who gave you this email?'", effects: [{ stat: "happiness", d: [-6, -2] }] });
      }
    },
  },
  {
    id: "music-tour",
    label: "Go on tour",
    emoji: "🚐",
    group: "track:musician",
    perYear: 1,
    when: ({ p }) => trackIs(p, "musician"),
    disabled: ({ p }) => notTrack(p, "musician", "Musicians") || (p.fame.fame < 15 && (Number(p.career?.meta.albums) || 0) < 1 ? "Fame 15+ or one album" : p.stats.health < 25 ? "Health 25+" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      touch(p);
      const world = p.fame.fame >= 60;
      const pay = starPay(s, 25_000, 20_000_000);
      payNet(s, pay, (net) => `${world ? "My world tour" : "The tour"} grossed me ${fmtMoney(net)} after taxes.`, "good");
      const mishap = chance(s, 0.2);
      result(ctx, { title: world ? "World tour" : "On tour", emoji: "🚐", tone: "good", text: world ? `I sold out stadiums on ${int(s, 4, 6)} continents. My voice is gone. My bank account is not.` : `I toured ${int(s, 8, 30)} cities in a van with no AC. ${mishap ? "We broke down in a town with one gas station and zero mechanics." : "Every night felt like a movie."}`, effects: [{ fame: world ? [3, 7] : [2, 5] }, { followers: [2_000, world ? 400_000 : 40_000] }, { stat: "health", d: [-6, -1] }, { stat: "happiness", d: mishap ? [-3, 4] : [4, 10] }] });
      addStress(s, int(s, 4, 10));
    },
  },
  {
    id: "music-band-toggle",
    label: "Form a band / go solo",
    emoji: "🔀",
    group: "track:musician",
    perYear: 1,
    when: ({ p }) => trackIs(p, "musician"),
    disabled: ({ p }) => notTrack(p, "musician", "Musicians"),
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      if (c.meta.band) {
        const old = String(c.meta.band);
        c.meta.band = "";
        if (!c.meta.label) c.company = "Solo";
        result(ctx, { title: "Solo", emoji: "🎤", text: `I left ${old} to go solo. The group chat has been eerily quiet.`, effects: [{ fame: [-2, 3] }] });
      } else {
        const name = bandName(s);
        c.meta.band = name;
        if (!c.meta.label) c.company = name;
        result(ctx, { title: name, emoji: "🥁", tone: "good", text: `I formed a band called ${name}. Our drummer's name is "Spoons." Nobody knows why.`, effects: [{ stat: "happiness", d: [3, 8] }] });
      }
    },
  },
]);

// ---------------------------------------------------------------------------
// Model track
// ---------------------------------------------------------------------------

const MODEL_TITLES = ["Hopeful Model", "Catalog Model", "Runway Model", "Campaign Face", "Supermodel"];
const modelReason = (s: GameState) => {
  const p = s.player;
  return freeForTrack(s, "model") || (p.age < 16 ? "Age 16+" : p.stats.looks < 60 && !(p.stats.looks >= 50 && skillOf(p, "Modeling") >= 40) ? "Looks 60+ (or 50+ with modeling skill 40+)" : false);
};
export const modelStartOdds = (s: GameState) => clamp(0.2 + s.player.stats.looks / 200 + skillOf(s.player, "Modeling") / 300 + (s.player.talent === "Beautiful" ? 0.15 : 0), 0.05, 0.95);
export const castingOdds = (p: Player) => clamp(0.15 + p.stats.looks / 180 + skillOf(p, "Modeling") / 250 + p.fame.fame / 250, 0.05, 0.92);

registerTrack({
  id: "model",
  name: "Model",
  emoji: "📸",
  blurb: "Castings → runway → campaigns → supermodel",
  hint: "16+. Looks 60+. Modeling classes help.",
  startReason: modelReason,
  startOdds: modelStartOdds,
  startAction: "fame-model-start",
  startLabel: "Sign with an agency",
  group: "track:model",
  yearly: (s) => fameTrackYear(s, "model", () => {
    const p = s.player;
    const c = p.career!;
    const gigs = Number(c.meta.gigs) || 0;
    const f = p.fame.fame;
    const lvl = f >= 75 && gigs >= 10 ? 4 : f >= 45 && gigs >= 7 ? 3 : f >= 20 && gigs >= 4 ? 2 : gigs >= 2 ? 1 : 0;
    if (lvl > c.level) {
      c.level = lvl;
      c.title = MODEL_TITLES[lvl];
      count(s, "promotions");
      log(s, `📸 My agency upgraded me to ${c.title}.`, "major");
    }
    if (p.stats.looks < 45 && chance(s, 0.35)) endCareer(s, "fired", "My modeling agency dropped me. They said my look is 'no longer the look.'");
  }),
  bars: (s) => [{ label: "Modeling", value: skillOf(s.player, "Modeling"), emoji: "💃" }, { label: "Looks", value: s.player.stats.looks, emoji: "✨" }, { label: "Fame", value: s.player.fame.fame, emoji: "🌟" }],
  info: (s) => [`Bookings: ${Number(s.player.career?.meta.gigs) || 0}`],
  order: 3,
});

registerActions([
  {
    id: "fame-model-start",
    label: "Sign with a modeling agency",
    emoji: "📸",
    group: "special",
    minAge: 16,
    disabled: ({ s }) => modelReason(s),
    run: (ctx) => {
      const { s } = ctx;
      if (chance(s, modelStartOdds(s))) {
        startTrack(s, "model", { title: MODEL_TITLES[0], company: pick(s, ["Silhouette Models", "Glass Cheekbone Agency", "Northlight Faces"]), meta: { gigs: 0 }, performance: 50 });
        result(ctx, { title: "Signed!", emoji: "📸", tone: "major", text: "A modeling agency signed me! They told me to 'stop smiling so much.' Got it. Dead inside. Very chic.", effects: [{ stat: "happiness", d: [6, 12] }] });
      } else {
        result(ctx, { title: "Not this time", emoji: "📸", tone: "bad", text: "The agency said I'm 'not quite what they're looking for.' They were looking at their phone the whole time.", effects: [{ stat: "happiness", d: [-8, -3] }] });
      }
    },
  },
  {
    id: "model-casting",
    label: "Go to a casting",
    emoji: "👠",
    group: "track:model",
    perYear: 3,
    when: ({ p }) => trackIs(p, "model"),
    disabled: ({ p }) => notTrack(p, "model", "Models"),
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      touch(p);
      if (!chance(s, castingOdds(p))) {
        result(ctx, { title: "Casting", emoji: "👠", tone: "bad", text: pick(s, ["The casting director looked at me for half a second and said 'next.'", "I waited six hours for a casting and they ran out of time. And snacks."]), effects: [{ stat: "happiness", d: [-5, -1] }] });
        return;
      }
      c.meta.gigs = (Number(c.meta.gigs) || 0) + 1;
      const kind = c.level >= 3 ? "a luxury campaign" : c.level >= 2 ? "a runway show" : pick(s, ["a catalog shoot for cardigans", "a billboard for gum", "a cereal box", "a cologne ad (back of head only)"]);
      const pay = starPay(s, c.level >= 3 ? 50_000 : c.level >= 2 ? 12_000 : 2_500, c.level >= 3 ? 10_000_000 : 4_000_000);
      payNet(s, pay, (net) => `The booking paid ${fmtMoney(net)} after taxes.`, "good");
      addSkill(p, "Modeling", int(s, 1, 4));
      result(ctx, { title: "Booked!", emoji: "📸", tone: "good", text: `I booked ${kind}! I stood very still in a very cold room. Art.`, effects: [{ fame: c.level >= 2 ? [2, 6] : [1, 3] }, { followers: [500, 25_000] }] });
    },
  },
  {
    id: "model-class",
    label: "Runway coaching",
    emoji: "🚶",
    group: "track:model",
    perYear: 1,
    when: ({ p }) => trackIs(p, "model"),
    disabled: ({ s, p }) => notTrack(p, "model", "Models") || (p.money < lessonCost(s) ? `Need ${fmtMoney(lessonCost(s))}` : false),
    run: (ctx) => {
      const { s, p } = ctx;
      addSkill(p, "Modeling", int(s, 5, 10));
      result(ctx, { title: "Coaching", emoji: "🚶", tone: "good", text: "A runway coach made me walk the same ten feet for four hours. I can now turn around like a lighthouse.", effects: [{ money: -lessonCost(s) }] });
    },
  },
]);

// ---------------------------------------------------------------------------
// Influencer track
// ---------------------------------------------------------------------------

const INF_TITLES = ["Micro-Influencer", "Creator", "Influencer", "Mega-Influencer", "Internet Royalty"];
const infLevel = (f: number) => (f >= 50_000_000 ? 4 : f >= 10_000_000 ? 3 : f >= 1_000_000 ? 2 : f >= 100_000 ? 1 : 0);
const infReason = (s: GameState) => freeForTrack(s, "influencer") || (s.player.age < 16 ? "Age 16+" : s.player.fame.followers < 10_000 ? `Need 10K followers (${fmtCount(s.player.fame.followers)})` : false);

registerTrack({
  id: "influencer",
  name: "Influencer",
  emoji: "🤳",
  blurb: "Turn followers into brand deals and merch",
  hint: "16+. 10K followers (post on social media).",
  startReason: infReason,
  startAction: "fame-influencer-start",
  startLabel: "Go full-time",
  group: "track:influencer",
  yearly: (s) => fameTrackYear(s, "influencer", () => {
    const p = s.player;
    const c = p.career!;
    const lvl = infLevel(p.fame.followers);
    if (lvl > c.level) {
      count(s, "promotions");
      log(s, `📈 With ${fmtCount(p.fame.followers)} followers, I'm officially ${an(INF_TITLES[lvl])}.`, "major");
    }
    c.level = lvl;
    c.title = INF_TITLES[lvl];
    const ads = Math.round(p.fame.followers * 0.015 * countryById(p.country).wealth);
    if (ads > 0) payNet(s, ads, (net) => `Creator-fund and ad money: ${fmtMoney(net)}.`);
    if ((Number(p.flags.postsThisYear) || 0) === 0) c.meta.active = false;
  }),
  bars: (s) => [{ label: "Fame", value: s.player.fame.fame, emoji: "🌟" }],
  info: (s) => [`${fmtCount(s.player.fame.followers)} followers${s.player.fame.verified ? " · ☑️ verified" : ""}`],
  order: 4,
});

registerActions([
  {
    id: "fame-influencer-start",
    label: "Become a full-time influencer",
    emoji: "🤳",
    group: "special",
    minAge: 16,
    disabled: ({ s }) => infReason(s),
    run: (ctx) => {
      const { s, p } = ctx;
      startTrack(s, "influencer", { title: INF_TITLES[infLevel(p.fame.followers)], company: "My Brand™", level: infLevel(p.fame.followers), performance: 50 });
      result(ctx, { title: "Full-time creator", emoji: "🤳", tone: "major", text: "I quit everything to make content full-time. My parents asked what I do. I showed them. They're still processing.", effects: [{ stat: "happiness", d: [4, 10] }] });
    },
  },
  {
    id: "inf-brand-deal",
    label: "Land a brand deal",
    emoji: "🤑",
    group: "track:influencer",
    perYear: 2,
    when: ({ p }) => trackIs(p, "influencer"),
    disabled: ({ p }) => notTrack(p, "influencer", "Influencers"),
    run: (ctx) => {
      const { s, p } = ctx;
      touch(p);
      const brand = pick(s, ["a protein bar that tastes like drywall", "blue-light glasses for your dog", "a meal kit with 47 steps", "a VPN called ShadowTunnel", "an app that rates your posture", "teeth-whitening gummies"]);
      if (!chance(s, clamp(0.4 + fameFromFollowers(p.fame.followers) / 150, 0.2, 0.95))) {
        result(ctx, { title: "No deal", emoji: "🤑", tone: "bad", text: `${brand[0].toUpperCase()}${brand.slice(1)} ghosted me after three calls. Brutal industry.`, effects: [{ stat: "happiness", d: [-4, -1] }] });
        return;
      }
      const pay = Math.round(p.fame.followers * (int(s, 2, 6) / 100) * countryById(p.country).wealth) + starPay(s, 1_000, 8_000_000);
      payNet(s, pay, (net) => `The sponsorship paid ${fmtMoney(net)} after taxes.`, "good");
      const backlash = chance(s, 0.15);
      result(ctx, { title: "Sponsored", emoji: "🤑", tone: backlash ? "bad" : "good", text: backlash ? `I promoted ${brand}. The comments turned on me. "Sellout" is trending under my name.` : `I promoted ${brand}. "Use my code for 10% off!" I said, with dead eyes and full pockets.`, effects: backlash ? [{ fame: [-3, 0] }, { followers: [-20_000, -500] }] : [{ followers: [500, 30_000] }] });
    },
  },
  {
    id: "inf-collab",
    label: "Film a collab",
    emoji: "🤝",
    group: "track:influencer",
    perYear: 1,
    when: ({ p }) => trackIs(p, "influencer"),
    disabled: ({ p }) => notTrack(p, "influencer", "Influencers"),
    run: (ctx) => {
      const { s, p } = ctx;
      touch(p);
      p.flags.postsThisYear = (Number(p.flags.postsThisYear) || 0) + 1;
      const gain = Math.round(p.fame.followers * (int(s, 5, 25) / 100) + int(s, 1_000, 20_000));
      result(ctx, { title: "Collab", emoji: "🤝", tone: "good", text: `I filmed a collab where we ate the world's spiciest noodle. I cried. ${fmtCount(gain)} new followers watched me cry.`, effects: [{ followers: gain }, { fame: [1, 4] }, { stat: "health", d: [-3, 0] }] });
    },
  },
  {
    id: "inf-merch",
    label: "Drop merch",
    emoji: "👕",
    group: "track:influencer",
    perYear: 1,
    when: ({ p }) => trackIs(p, "influencer"),
    disabled: ({ p }) => notTrack(p, "influencer", "Influencers") || (p.fame.followers < 100_000 ? "Need 100K followers" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      touch(p);
      const pay = Math.round(p.fame.followers * (int(s, 1, 5) / 100) * countryById(p.country).wealth) + starPay(s, 5_000, 5_000_000);
      payNet(s, pay, (net) => `Merch profits: ${fmtMoney(net)} after taxes.`, "good");
      result(ctx, { title: "Merch drop", emoji: "👕", tone: "good", text: "I dropped a hoodie with my catchphrase on it. It costs $90 and shrinks in the wash. Sold out.", effects: [{ fame: [0, 3] }] });
    },
  },
]);

// ---------------------------------------------------------------------------
// Pro athlete track
// ---------------------------------------------------------------------------

export interface ProSport {
  id: string;
  name: string;
  emoji: string;
  league: string;
  team: boolean;
  factor: number;
  /** season stat line generator: returns [text, statValue] */
  season: (s: GameState, rating: number) => [string, number];
  retireAge: number;
}
const g = (s: GameState, lo: number, hi: number) => Math.max(0, int(s, Math.round(lo), Math.round(hi)));
export const PRO_SPORTS: ProSport[] = [
  { id: "soccer", name: "Soccer", emoji: "⚽", league: "Global Pitch League", team: true, factor: 1.2, retireAge: 38, season: (s, r) => { const n = g(s, r / 10 - 4, r / 4 - 2); return [`${n} goals in ${g(s, 25, 38)} matches`, n]; } },
  { id: "basketball", name: "Basketball", emoji: "🏀", league: "Pro Hoops Federation", team: true, factor: 1.3, retireAge: 39, season: (s, r) => { const n = g(s, r / 6 - 3, r / 3.4); return [`${n} points per game`, n]; } },
  { id: "football", name: "Football", emoji: "🏈", league: "Gridiron Championship League", team: true, factor: 0.9, retireAge: 36, season: (s, r) => { const n = g(s, r / 12 - 3, r / 5 - 3); return [`${n} touchdowns`, n]; } },
  { id: "baseball", name: "Baseball", emoji: "⚾", league: "Diamond Major Circuit", team: true, factor: 1, retireAge: 40, season: (s, r) => { const n = g(s, r / 8 - 4, r / 2.4 - 6); return [`${n} home runs, .${g(s, 200 + r, 240 + r * 1.2)} average`, n]; } },
  { id: "hockey", name: "Hockey", emoji: "🏒", league: "Ice Titans League", team: true, factor: 0.6, retireAge: 38, season: (s, r) => { const n = g(s, r / 8 - 4, r / 2.3 - 5); return [`${n} goals`, n]; } },
  { id: "volleyball", name: "Volleyball", emoji: "🏐", league: "Pro Spike League", team: true, factor: 0.2, retireAge: 37, season: (s, r) => { const n = g(s, r * 2, r * 5); return [`${n} kills`, n]; } },
  { id: "tennis", name: "Tennis", emoji: "🎾", league: "World Racquet Tour", team: false, factor: 0.8, retireAge: 37, season: (s, r) => { const n = g(s, r / 25 - 2, r / 14 - 1); return [`${n} tournament titles`, n]; } },
  { id: "golf", name: "Golf", emoji: "⛳", league: "Fairway Masters Tour", team: false, factor: 0.8, retireAge: 50, season: (s, r) => { const n = g(s, r / 30 - 2, r / 16 - 1); return [`${n} tournament wins`, n]; } },
  { id: "track", name: "Track & Field", emoji: "🏃", league: "Sprint Grand Prix", team: false, factor: 0.3, retireAge: 35, season: (s, r) => { const n = g(s, r / 25 - 2, r / 12 - 1); return [`${n} gold medals`, n]; } },
  { id: "swimming", name: "Swimming", emoji: "🏊", league: "Aqua Championship Series", team: false, factor: 0.25, retireAge: 33, season: (s, r) => { const n = g(s, r / 25 - 2, r / 12 - 1); return [`${n} gold medals`, n]; } },
  { id: "mma", name: "MMA", emoji: "🥊", league: "Steel Cage Federation", team: false, factor: 0.5, retireAge: 40, season: (s, r) => { const w = g(s, r / 30, r / 18 + 1); const l = g(s, 0, Math.max(0, 4 - r / 30)); return [`${w}-${l} record this year`, w]; } },
];
export const proSportById = (id: unknown) => PRO_SPORTS.find((x) => x.id === id);
const MASCOTS = ["Thunderhawks", "Iron Wolves", "Comets", "Mariners", "Badgers", "Night Owls", "Cyclones", "Stallions", "Vipers", "Lumberjacks", "Sea Lions", "Firebirds", "Grizzlies", "Rattlers"];
const ATH_TITLES = ["Rookie", "Starter", "Veteran", "All-Star", "Superstar", "Hall of Famer"];

export function sportYears(p: Player) {
  return Number(p.flags.sportYears) || 0;
}
export function draftOdds(s: GameState, sportId?: string): number {
  const p = s.player;
  const main = String(p.flags.mainSport ?? "");
  const matches = !sportId || sportById(main)?.pro === sportId;
  let c = 0.05 + (p.hidden.athleticism - 60) / 60 + sportYears(p) * 0.04 * (matches ? 1 : 0.5) + (p.talent === "Athletic" ? 0.15 : 0) + (p.flags.teamCaptain ? 0.05 : 0);
  if (p.age > 22) c -= (p.age - 22) * 0.04;
  return clamp(c, 0.02, 0.9);
}
export function athleteReason(s: GameState): string | false {
  const p = s.player;
  const free = freeForTrack(s, "athlete");
  if (free) return free;
  if (p.age < 17) return "Age 17+";
  if (p.age > 30) return "Scouts stopped looking (age 30+)";
  if (p.hidden.athleticism < 60) return "Athleticism 60+ (gym, school sports)";
  if (p.stats.health < 50) return "Health 50+";
  if (sportYears(p) < 2 && p.hidden.athleticism < 85) return "2+ years on a school team (or athleticism 85+)";
  return false;
}
export function contractValue(s: GameState, sport: ProSport, rating: number): number {
  const fame = s.player.fame.fame;
  return Math.round(sport.factor * (450_000 + 30_000_000 * Math.pow(rating / 100, 5) + 10_000_000 * Math.pow(fame / 100, 3.5)) / 1000) * 1000;
}
function teamName(s: GameState) {
  return `${randomCity(s)} ${pick(s, MASCOTS)}`;
}
function athleteTitle(rating: number, seasons: number): number {
  if (rating >= 92 && seasons >= 10) return 5;
  if (rating >= 85) return 4;
  if (rating >= 75) return 3;
  if (seasons >= 5) return 2;
  if (seasons >= 1) return 1;
  return 0;
}

export function retireAthlete(s: GameState, line?: string) {
  const p = s.player;
  const c = p.career;
  if (!c || c.track !== "athlete") return;
  p.flags.retiredAthlete = true;
  s.queue = s.queue.filter((e) => e.eventId !== "clutch-moment");
  clearPendingDerby(s);
  const seasons = Number(c.meta.seasons) || 0;
  const titles = Number(c.meta.titles) || 0;
  onAthleteRetire(s, c);
  endCareer(s, "retired");
  p.retired = true;
  addStress(s, -15);
  log(s, line ?? `🏅 I retired from pro sports after ${seasons} ${seasons === 1 ? "season" : "seasons"}${titles ? ` and ${titles} ${titles === 1 ? "championship" : "championships"}` : ""}.`, "major");
}

registerTrack({
  id: "athlete",
  name: "Pro Athlete",
  emoji: "🏆",
  blurb: "Get drafted, sign contracts, chase titles",
  hint: "17-30. Athleticism 60+, 2+ years of school sports.",
  startReason: athleteReason,
  startOdds: (s) => draftOdds(s),
  startAction: "fame-athlete-start",
  startLabel: "Enter the draft",
  group: "track:athlete",
  yearly: (s) => {
    const p = s.player;
    const c = p.career!;
    const sport = proSportById(c.meta.sport) ?? PRO_SPORTS[0];
    c.yearsInRole += 1;
    c.yearsTotal += 1;
    count(s, "yearsWorked");
    let rating = Number(c.meta.rating) || 50;
    const trained = Number(c.meta.trained) || 0;
    c.meta.trained = 0;
    const agePart = p.age < 27 ? int(s, 1, 4) : p.age <= 31 ? int(s, -1, 2) : int(s, -6, -2);
    rating = clamp(rating + agePart + trained * 2 + (p.stats.health < 40 ? -3 : 0));
    const injured = Number(c.meta.injured) || 0;
    const seasons = (Number(c.meta.seasons) || 0) + 1;
    c.meta.seasons = seasons;
    const inLeague = !!leagueById(c.meta.league);
    let won = false;
    if (injured > 0) {
      c.meta.injured = injured - 1;
      rating = clamp(rating - int(s, 2, 6));
      log(s, `I spent the season on the injured list watching ${sport.team ? `the ${c.company}` : "my rivals"} from the sideline.`, "bad");
      if (inLeague) leagueSeason(s, c, rating, true, addFame);
    } else {
      const [line, val] = sport.season(s, rating);
      c.meta.statTotal = (Number(c.meta.statTotal) || 0) + val;
      c.meta.best = Math.max(Number(c.meta.best) || 0, val);
      log(s, `${sport.emoji} Season ${seasons}${sport.team ? ` with the ${c.company}` : ` on the ${sport.league}`}: ${line}.`, rating >= 80 ? "good" : "neutral");
      if (inLeague) {
        if (leagueSeason(s, c, rating, false, addFame)) {
          won = true;
          c.meta.titles = (Number(c.meta.titles) || 0) + 1;
        }
      } else if (rating >= 80 && chance(s, sport.team ? 0.15 : 0.12)) {
        c.meta.titles = (Number(c.meta.titles) || 0) + 1;
        addFame(s, int(s, 5, 10));
        log(s, sport.team ? "🏆 WE WON THE CHAMPIONSHIP! I cried into a trophy in front of 40,000 people." : "🏆 I won the season championship! I bit the trophy. It tasted like victory and metal.", "major");
      }
      if (chance(s, 0.1 + (p.stats.health < 50 ? 0.1 : 0) + (p.age > 30 ? 0.05 : 0))) {
        const severe = chance(s, 0.15);
        c.meta.injured = severe ? 2 : 1;
        addStat(s, "health", -int(s, severe ? 15 : 5, severe ? 30 : 15));
        log(s, severe ? "I suffered a brutal injury. The doctor used the phrase 'we'll see' twice." : "I picked up an injury late in the season.", "bad");
        if (severe && chance(s, 0.15)) {
          c.meta.rating = rating;
          retireAthlete(s, "A career-ending injury forced me to retire from pro sports. I keep the jersey in a frame.");
          return;
        }
      }
    }
    if (inLeague) rating = clubAftermath(s, c, rating, won);
    c.meta.rating = rating;
    c.performance = rating;
    addFame(s, rating >= 85 ? int(s, 3, 7) : rating >= 70 ? int(s, 1, 4) : int(s, -1, 1));
    if (rating >= 70) p.fame.followers += Math.round(rating * int(s, 200, 2_000));
    // pay
    payNet(s, c.salary, (net) => `My ${sport.team ? "contract" : "prize money and appearance fees"} paid ${fmtMoney(net)} after taxes.`, "good");
    if (p.fame.fame >= 40) {
      const endorse = starPay(s, 20_000, 10_000_000);
      payNet(s, endorse, (net) => `Endorsements brought in ${fmtMoney(net)}.`, "good");
    }
    const lvl = athleteTitle(rating, seasons);
    if (lvl > c.level) count(s, "promotions");
    c.level = lvl;
    c.title = `${ATH_TITLES[lvl]} ${sport.name === "MMA" ? "Fighter" : sport.name === "Track & Field" ? "Sprinter" : `${sport.name} Player`}`;
    // contract
    const left = (Number(c.meta.contractYears) || 1) - 1;
    c.meta.contractYears = left;
    if (p.age >= sport.retireAge || (rating < 40 && p.age >= 30)) {
      retireAthlete(s, p.age >= sport.retireAge ? undefined : `No ${sport.team ? "team" : "sponsor"} wanted me anymore. I retired from pro ${sport.name.toLowerCase()} with my dignity mostly intact.`);
      return;
    }
    if (left <= 0) {
      if (rating < 45 && chance(s, 0.5)) {
        retireAthlete(s, `My contract expired and nobody called. I retired from pro ${sport.name.toLowerCase()}.`);
        return;
      }
      const yrs = int(s, 1, 5);
      c.salary = Math.round((contractValue(s, sport, rating) * (leagueById(c.meta.league)?.pay ?? 1)) / 1000) * 1000;
      c.meta.contractYears = yrs;
      log(s, `✍️ I signed a new ${yrs}-year deal worth ${fmtMoney(c.salary)} a year.`, "good");
    }
    if (leagueById(c.meta.league) && !(Number(c.meta.injured) > 0)) offseasonOffers(s, c, rating);
  },
  bars: (s) => [{ label: "Rating", value: Number(s.player.career?.meta.rating) || 0, emoji: "📊" }, { label: "Fame", value: s.player.fame.fame, emoji: "🌟" }],
  info: (s) => {
    const m = s.player.career?.meta ?? {};
    const sp = proSportById(m.sport);
    const lg = leagueById(m.league);
    return [
      lg ? `${lg.flag} ${lg.name} · ${s.player.career?.company}${Number(m.pos) ? ` · last season: ${ordinal(Number(m.pos))}` : ""}` : `${sp?.league ?? "Pro league"}${sp?.team ? ` · ${s.player.career?.company}` : ""}`,
      `Contract: ${Number(m.contractYears) || 0} yr left · Seasons: ${Number(m.seasons) || 0} · Titles: ${Number(m.titles) || 0}`,
      Number(m.injured) > 0 ? "🩹 Injured" : "Healthy",
      ...clubInfo(s),
      ...rivalInfo(s),
    ];
  },
  order: 0,
});

registerActions([
  {
    id: "fame-athlete-start",
    label: "Enter the pro draft",
    emoji: "🏆",
    group: "special",
    minAge: 17,
    perYear: 1,
    disabled: ({ s }) => athleteReason(s),
    run: (ctx) => {
      const { s, p, vars } = ctx;
      const main = sportById(p.flags.mainSport)?.pro;
      const sport = proSportById(vars.sport) ?? proSportById(main) ?? pick(s, PRO_SPORTS);
      if (!chance(s, draftOdds(s, sport.id))) {
        result(ctx, { title: "Undrafted", emoji: sport.emoji, tone: "bad", text: `I went undrafted in the ${sport.league}. I watched the whole thing on my couch eating dry cereal from the box.`, effects: [{ stat: "happiness", d: [-12, -5] }] });
        return;
      }
      const rating = clamp(Math.round(p.hidden.athleticism * 0.65 + int(s, 5, 20)));
      const ls = leagueSportOf(sport.id);
      const lg = ls ? draftLeague(ls, rating, p.country, int(s, 0, 999) / 1000) : undefined;
      const team = lg ? (lg.teams.includes(DYNASTY_TEAM) && chance(s, DYNASTY_DRAFT_ODDS) ? DYNASTY_TEAM : pickTeam(lg, int(s, 0, 999) / 1000)) : sport.team ? teamName(s) : sport.league;
      const leagueName = lg ? lg.name : sport.league;
      const salary = Math.round((contractValue(s, sport, rating) * (lg?.pay ?? 1)) / 1000) * 1000;
      const years = int(s, 2, 4);
      startTrack(s, "athlete", { title: `Rookie ${sport.name === "MMA" ? "Fighter" : `${sport.name} Player`}`, company: team, salary, meta: { sport: sport.id, rating, seasons: 0, contractYears: years, injured: 0, titles: 0, statTotal: 0, best: 0, ...(lg ? { league: lg.id } : {}) }, performance: rating });
      result(ctx, { title: "Drafted!", emoji: sport.emoji, tone: "major", text: sport.team ? `The ${team} signed me into the ${leagueName}! ${years} years, ${fmtMoney(salary)} a year. My mom screamed so loud a neighbor called the police.` : `I turned pro on the ${sport.league}! Projected earnings: ${fmtMoney(salary)} a year if I keep winning.`, effects: [{ fame: [4, 10] }, { followers: [5_000, 80_000] }, { stat: "happiness", d: [12, 20] }] });
    },
  },
  {
    id: "ath-train",
    label: "Train hard",
    emoji: "🏋️",
    group: "track:athlete",
    perYear: 2,
    when: ({ p }) => trackIs(p, "athlete"),
    disabled: ({ p }) => notTrack(p, "athlete", "Athletes") || (Number(p.career?.meta.injured) > 0 ? "Injured: rest instead" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      c.meta.trained = (Number(c.meta.trained) || 0) + 1;
      c.meta.rating = clamp((Number(c.meta.rating) || 50) + int(s, 1, 3));
      if (chance(s, 0.06)) {
        c.meta.injured = 1;
        result(ctx, { title: "Overtrained", emoji: "🩹", tone: "bad", text: "I pushed too hard in training and pulled something with a Latin name.", effects: [{ stat: "health", d: [-10, -4] }] });
        return;
      }
      result(ctx, { title: "Training", emoji: "🏋️", tone: "good", text: pick(s, ["I trained at 5 a.m. every day this month. I am a machine. A tired machine.", "I worked with a coach who only communicates in whistles. I got faster.", "I did sprints up a hill until the hill apologized."]), effects: [{ hidden: "athleticism", d: [1, 3] }, { stat: "health", d: [0, 2] }] });
    },
  },
  {
    id: "ath-rehab",
    label: "Rest & rehab",
    emoji: "🧊",
    group: "track:athlete",
    perYear: 1,
    when: ({ p }) => trackIs(p, "athlete") && Number(p.career?.meta.injured) > 0,
    disabled: ({ p }) => notTrack(p, "athlete", "Athletes") || (Number(p.career?.meta.injured) > 0 ? false : "Not injured"),
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      if (chance(s, 0.6)) {
        c.meta.injured = 0;
        result(ctx, { title: "Healed", emoji: "🧊", tone: "good", text: "I iced, stretched and complained my way back to full health. Cleared to play!", effects: [{ stat: "health", d: [4, 10] }] });
      } else {
        result(ctx, { title: "Still hurt", emoji: "🧊", tone: "bad", text: "Rehab is slow. My physical therapist and I are now on a first-name basis. Her name is Pain.", effects: [{ stat: "health", d: [1, 4] }] });
      }
    },
  },
  {
    id: "ath-negotiate",
    label: "Renegotiate contract",
    emoji: "📝",
    group: "track:athlete",
    perYear: 1,
    when: ({ p }) => trackIs(p, "athlete"),
    disabled: ({ p }) => notTrack(p, "athlete", "Athletes") || ((Number(p.career?.meta.rating) || 0) < 70 ? "Rating 70+ for leverage" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      const sport = proSportById(c.meta.sport) ?? PRO_SPORTS[0];
      const value = contractValue(s, sport, Number(c.meta.rating) || 50);
      if (value > c.salary && chance(s, 0.6)) {
        c.salary = value;
        c.meta.contractYears = int(s, 2, 5);
        result(ctx, { title: "New contract", emoji: "📝", tone: "major", text: `My agent worked magic: a new ${c.meta.contractYears}-year deal worth ${fmtMoney(value)} a year!`, effects: [{ stat: "happiness", d: [6, 12] }] });
      } else {
        result(ctx, { title: "Talks stalled", emoji: "📝", tone: "bad", text: "Contract talks stalled. The front office leaked that I'm 'difficult.' Fans are split.", effects: [{ fame: [-2, 1] }, { stat: "happiness", d: [-5, -1] }] });
      }
    },
  },
  {
    id: "ath-trade",
    label: "Request a trade",
    emoji: "🔁",
    group: "track:athlete",
    perYear: 1,
    when: ({ p }) => trackIs(p, "athlete") && !!proSportById(p.career?.meta.sport)?.team,
    disabled: ({ p }) => notTrack(p, "athlete", "Athletes") || (proSportById(p.career?.meta.sport)?.team ? false : "Team sports only"),
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      const old = c.company;
      c.company = teamName(s);
      result(ctx, { title: "Traded", emoji: "🔁", text: `I was traded from the ${old} to the ${c.company}. I have to learn a new fight song.`, effects: [{ stat: "happiness", d: [-3, 5] }] });
    },
  },
  {
    id: "ath-endorse",
    label: "Sign an endorsement",
    emoji: "👟",
    group: "track:athlete",
    perYear: 1,
    when: ({ p }) => trackIs(p, "athlete"),
    disabled: ({ p }) => notTrack(p, "athlete", "Athletes") || (p.fame.fame < 25 ? "Fame 25+" : false),
    run: (ctx) => {
      const { s } = ctx;
      const pay = starPay(s, 50_000, 8_000_000);
      payNet(s, pay, (net) => `The endorsement paid ${fmtMoney(net)} after taxes.`, "good");
      result(ctx, { title: "Endorsement", emoji: "👟", tone: "good", text: `I signed a deal with ${pick(s, ["Swooshless Athletics", "a sports drink the color of radiator fluid", "a cereal that puts my face on the box", "a sneaker brand named after a bird I've never seen"])}.`, effects: [{ fame: [1, 4] }] });
    },
  },
  {
    id: "ath-retire",
    label: "Retire from sports",
    emoji: "🏅",
    group: "track:athlete",
    when: ({ p }) => trackIs(p, "athlete"),
    disabled: ({ p }) => notTrack(p, "athlete", "Athletes"),
    run: (ctx) => {
      retireAthlete(ctx.s);
      ctx.s.notices.push({ title: "Retired", emoji: "🏅", tone: "major", text: "I hung up my jersey. The crowd gave me a standing ovation. I gave it back." });
    },
  },
]);

// ---------------------------------------------------------------------------
// Shared fame-track yearly wrapper + fame yearly (order 70)
// ---------------------------------------------------------------------------

function fameTrackYear(s: GameState, _id: string, extra: () => void) {
  const p = s.player;
  const c = p.career!;
  c.yearsInRole += 1;
  c.yearsTotal += 1;
  count(s, "yearsWorked");
  extra();
  if (!p.career) return;
  p.career.performance = clamp(Math.round(p.fame.fame * 0.6 + (p.career.meta.active ? 30 : 5)));
  p.career.meta.lastActive = p.career.meta.active ? p.age : (p.career.meta.lastActive ?? p.age);
  p.career.meta.active = false;
}

const FAME_TRACKS = ["actor", "musician", "model", "influencer", "athlete"];

function fameYear(s: GameState) {
  const p = s.player;
  const f = p.fame;
  const posts = Number(p.flags.postsThisYear) || 0;
  delete p.flags.postsThisYear;
  if (p.age < 13 && f.followers === 0 && f.fame === 0) return;
  const inFameCareer = !!p.career?.track && FAME_TRACKS.includes(p.career.track);
  // followers
  if (accountsOf(p).length || f.followers > 0) {
    if (posts > 0) {
      const growth = Math.round(f.followers * (int(s, 3, 18) / 100) * Math.min(posts, 6) / 3 + posts * int(s, 10, 150) * (1 + p.stats.looks / 100 + p.hidden.charisma / 100));
      addFollowers(s, growth);
    } else if (!inFameCareer) {
      // inactive accounts bleed followers (stars fade slower)
      addFollowers(s, -Math.round(f.followers * (int(s, f.fame >= 50 ? 1 : 3, f.fame >= 50 ? 6 : 12) / 100)));
    }
    // fame snowballs only while you're actually doing something with it (career or posting)
    if (f.fame >= 20 && (inFameCareer || posts > 0)) addFollowers(s, Math.round(f.fame * f.fame * int(s, 10, 120)));
  }
  // fame drift
  const fromFollowers = fameFromFollowers(f.followers);
  const lastActive = Number(p.career?.meta.lastActive);
  const activeCareer = inFameCareer && Number.isFinite(lastActive) && p.age - lastActive <= 1;
  if (fromFollowers > f.fame) addFame(s, Math.min(fromFollowers - f.fame, int(s, 1, 4)));
  else if (!activeCareer && posts === 0 && f.fame > 0) addFame(s, -int(s, 1, 5));
  // ad revenue
  if (p.flags.smMonetized && f.followers >= 1_000 && !p.prison) {
    const ads = Math.round(f.followers * (int(s, 4, 12) / 1000) * StreamBoost(p) * countryById(p.country).wealth);
    if (ads > 0) payNet(s, ads, (net) => `Social media ad revenue: ${fmtMoney(net)}.`);
  }
  // verification can be lost when you fade
  if (f.verified && f.followers < 5_000 && chance(s, 0.3)) {
    f.verified = false;
    log(s, "I lost my verification checkmark. I am once again a regular, unverified human.", "bad");
  }
  // paparazzi
  if (f.fame >= 45 && !p.prison && chance(s, 0.22)) queueEvent(s, "fame-paparazzi");
  if (f.fame >= 70 && chance(s, 0.08) && !p.prison) queueEvent(s, "fame-stalker-fan");
}
function StreamBoost(p: Player) {
  return hasAccount(p, "streamnest") ? 1.6 : 1;
}

registerYearly({ id: "fame", order: 70, run: fameYear });

// ---------------------------------------------------------------------------
// Fame popups
// ---------------------------------------------------------------------------

registerEvents([
  {
    id: "fame-drama",
    manual: true,
    tag: "Social",
    title: "DRAMA",
    emoji: "🫖",
    text: (ctx) => `My last post on ${ctx.vars.platform ?? "social media"} started a war in the comments. Strangers are writing essays about me. What now?`,
    choices: [
      { label: "Post a notes-app apology", emoji: "📝", outcomes: [{ weight: 2, text: "My apology was accepted by most. A few people analyzed the font choice.", effects: [{ fame: [-1, 2] }] }, { weight: 1, text: "My apology made it worse. People called it 'non-apology energy.'", tone: "bad", effects: [{ followers: [-15_000, -100] }, { stat: "happiness", d: [-8, -3] }] }] },
      { label: "Double down", emoji: "😤", outcomes: [{ weight: 1, text: "I doubled down. Half the internet hates me. The other half made me their hero. Engagement is through the roof.", tone: "good", effects: [{ followers: [1_000, 60_000] }, { fame: [2, 6] }] }, { weight: 1, text: "I doubled down and got ratioed into the sun.", tone: "bad", effects: [{ followers: [-30_000, -200] }, { fame: [-4, 0] }, { stat: "happiness", d: [-10, -4] }] }] },
      { label: "Log off for a week", emoji: "🌲", outcomes: [{ text: "I logged off and went outside. The drama died without me. Grass is underrated.", effects: [{ stat: "happiness", d: [2, 6] }, { fn: ({ s }) => addStress(s, -6) }] }] },
    ],
  },
  {
    id: "fame-paparazzi",
    manual: true,
    tag: "Fame",
    title: "PAPARAZZI",
    emoji: "📸",
    text: "A swarm of photographers ambushed me outside a sandwich shop. My mouth was full. What do I do?",
    choices: [
      { label: "Smile and wave", emoji: "👋", outcomes: [{ text: "I smiled with a mouthful of turkey club. The photo is iconic now.", tone: "good", effects: [{ fame: [1, 3] }] }] },
      { label: "Cover my face and run", emoji: "🏃", outcomes: [{ text: "I sprinted to my car. The headline: 'STAR FLEES SANDWICH.' Fair.", effects: [{ fame: [0, 2] }, { stat: "happiness", d: [-3, 0] }] }] },
      {
        label: "Grab a camera",
        emoji: "😡",
        outcomes: [
          { weight: 2, text: "I snatched a camera and threw it in a fountain. I'm being sued and the internet loves it.", tone: "bad", effects: [{ money: [-25_000, -5_000] }, { fame: [2, 5] }] },
          { weight: 1, text: "I grabbed a camera and got charged with assault. The mugshot is somehow flattering.", tone: "bad", effects: [{ record: "assault on a photographer" }, { fame: [3, 6] }, { stat: "happiness", d: [-8, -3] }] },
        ],
      },
    ],
  },
  {
    id: "fame-stalker-fan",
    manual: true,
    tag: "Fame",
    title: "SUPERFAN",
    emoji: "🫣",
    text: "A fan showed up at my house with a cake shaped like my face. It's honestly impressive. It's also 2 a.m.",
    choices: [
      { label: "Take a selfie, send them home", emoji: "🤳", outcomes: [{ text: "We took a selfie. They left crying happy tears. The cake was lemon. Delicious, unsettling.", tone: "good", effects: [{ followers: [200, 5_000] }] }] },
      { label: "Call security", emoji: "🚨", outcomes: [{ text: "Security escorted them out. I hired a second gate. And a third.", effects: [{ money: [-20_000, -3_000] }, { stat: "happiness", d: [-4, 0] }] }] },
    ],
  },
  {
    id: "fame-band-drama",
    manual: true,
    tag: "Music",
    title: "BAND DRAMA",
    emoji: "🥁",
    when: ({ p }) => p.career?.track === "musician" && !!p.career.meta.band,
    text: (ctx) => `My bandmates in ${ctx.vars.band ?? "the band"} are fighting about creative direction. Our drummer wants to add a kazoo section.`,
    choices: [
      { label: "Side with the drummer", emoji: "🎶", outcomes: [{ weight: 1, text: "The kazoo section went viral. We're a meme band now. A rich meme band.", tone: "good", effects: [{ fame: [2, 6] }, { followers: [5_000, 50_000] }] }, { weight: 1, text: "The kazoo era lasted one show. Our bassist quit mid-song.", tone: "bad", effects: [{ fame: [-3, 0] }] }] },
      { label: "Break up the band", emoji: "💥", outcomes: [{ text: "We broke up dramatically in a parking lot. I'm solo now. The reunion tour will be lucrative.", effects: [{ fn: ({ p }) => void (p.career && (p.career.meta.band = "")) }, { fame: [1, 4] }] }] },
      { label: "Group therapy", emoji: "🛋️", outcomes: [{ text: "We went to band therapy. We cried. We hugged. We wrote our best song yet.", tone: "good", effects: [{ fn: ({ p }) => void (p.career && (p.career.meta.songs = (Number(p.career.meta.songs) || 0) + 3)) }, { stat: "happiness", d: [3, 8] }] }] },
    ],
  },
]);

/** Is the player currently a K-12 or college athlete (for UI hints)? */
export const schoolAthlete = (p: Player) => (inK12(p) && p.education.clubs.some((c) => c.startsWith("sport:"))) || (isStudent(p) && !!p.flags.collegeAthlete);
