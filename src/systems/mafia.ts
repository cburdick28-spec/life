// Underworld: six fictional crime families, a rank ladder, missions, rackets,
// the informant path (witness protection), and hitmen. All free, nothing paywalled.
import { addMoney, clamp, count, counter, fmtMoney, hooks, log, makeName } from "@/engine/core";
import { result } from "@/engine/effects";
import { queueEvent } from "@/engine/events";
import { registerActions, registerYearly } from "@/engine/registry";
import { chance, int, pick } from "@/engine/rng";
import type { Ctx, GameState, Person, Player } from "@/engine/types";
import { countryById } from "@/engine/world";
import { addNotoriety, arrest, karmaLuck, notoriety } from "./crime";
import { addStress } from "./prison";

export interface Family {
  id: string;
  name: string;
  emoji: string;
  /** boss title [male, female] */
  boss: [string, string];
  turf: string;
  minNotoriety: number;
  motto: string;
}

export const FAMILIES: Family[] = [
  { id: "velvet", name: "The Velvet Hand", emoji: "🧤", boss: ["The Glove", "The Glove"], turf: "auction houses and art galleries", minNotoriety: 0, motto: "Soft touch, firm grip." },
  { id: "saltmarsh", name: "The Saltmarsh Boys", emoji: "⚓", boss: ["Harbormaster", "Harbormistress"], turf: "the docks and everything that floats", minNotoriety: 5, motto: "Everything washes up eventually." },
  { id: "copperline", name: "The Copperline Outfit", emoji: "🚂", boss: ["Conductor", "Conductor"], turf: "the rail yards", minNotoriety: 15, motto: "Always on schedule." },
  { id: "lantern", name: "The Lantern Society", emoji: "🏮", boss: ["Lamplighter", "Lamplighter"], turf: "the riverside casinos", minNotoriety: 25, motto: "We keep the lights on." },
  { id: "ironwood", name: "The Ironwood Family", emoji: "🌲", boss: ["Patriarch", "Matriarch"], turf: "the old neighborhood", minNotoriety: 40, motto: "Roots run deep." },
  { id: "orchard", name: "The Night Orchard", emoji: "🍎", boss: ["Gardener", "Gardener"], turf: "the whole city, quietly", minNotoriety: 60, motto: "We prune what doesn't grow." },
];

export const RANKS = ["Associate", "Soldier", "Captain", "Underboss", "Boss"];
export const CUTS = [0.1, 0.15, 0.25, 0.5, 0.75];

export const familyById = (id: unknown) => FAMILIES.find((f) => f.id === id);
export const mobFamily = (p: Player) => familyById(p.flags.mob);
export const mobRank = (p: Player) => clamp(Number(p.flags.mobRank) || 0, 0, 4);
export const mobLoyalty = (p: Player) => Number(p.flags.mobLoyalty) || 0;
export const mobEarned = (p: Player) => Number(p.flags.mobEarned) || 0;
export const rankName = (p: Player) => {
  const r = mobRank(p);
  const f = mobFamily(p);
  if (r === 4 && f) return f.boss[p.gender === "male" ? 0 : 1];
  return RANKS[r];
};
export const isInformant = (p: Player) => !!p.flags.informant;

function addLoyalty(p: Player, d: number) {
  p.flags.mobLoyalty = clamp(mobLoyalty(p) + d);
}

/** Why I can't join a family right now (or false). */
export function joinReason(s: GameState, f: Family): string | false {
  const p = s.player;
  if (p.age < 18) return "Age 18+";
  if (p.prison) return "Not from a cell";
  if (p.flags.mob) return "Already in a family";
  if (p.flags.mobBlacklist) return "Every family knows I talked";
  const street = p.criminalRecord.length > 0 || counter(s, "crimeSuccess") > 0 || p.hidden.craziness >= 60;
  if (!street) return "Need a record, some jobs, or a wild streak";
  if (notoriety(p) < f.minNotoriety) return `Need notoriety ${f.minNotoriety}+ (have ${notoriety(p)})`;
  return false;
}

export function joinFamily(s: GameState, f: Family) {
  const p = s.player;
  p.flags.mob = f.id;
  p.flags.mobRank = 0;
  p.flags.mobLoyalty = 40;
  p.flags.mobEarned = 0;
  p.flags.mobYears = 0;
  delete p.flags.mobContract;
  addNotoriety(p, 3);
  log(s, `${f.emoji} I joined ${f.name} as an associate. "${f.motto}"`, "major");
}

export function leaveFamilyFlags(p: Player) {
  for (const k of ["mob", "mobRank", "mobLoyalty", "mobEarned", "mobYears", "mobContract", "mobJobsYear", "informant", "mobEvidence"]) delete p.flags[k];
}

// ---------------- missions ----------------

export interface MobJob {
  id: string;
  label: string;
  emoji: string;
  blurb: string;
  minRank: number;
  perYear: number;
  base: number;
  take: [number, number];
  /** arrest chance if it fails */
  arrestIfFail: number;
  charge: string;
  loyalty: number;
  notoriety: number;
  trait: "ath" | "smarts" | "charisma" | "crazy";
}

export const MOB_JOBS: MobJob[] = [
  { id: "collect", label: "Collect Protection Money", emoji: "💰", blurb: "Make the rounds on Main Street", minRank: 0, perYear: 3, base: 0.85, take: [2000, 8000], arrestIfFail: 0.25, charge: "extortion", loyalty: 3, notoriety: 1, trait: "charisma" },
  { id: "shipment", label: "Move a Shipment", emoji: "📦", blurb: "Don't ask what's in the crates", minRank: 0, perYear: 2, base: 0.72, take: [10000, 40000], arrestIfFail: 0.5, charge: "smuggling", loyalty: 5, notoriety: 2, trait: "smarts" },
  { id: "shakedown", label: "Shake Down a Business", emoji: "🏪", blurb: "Remind a holdout who runs this block", minRank: 0, perYear: 2, base: 0.65, take: [5000, 25000], arrestIfFail: 0.4, charge: "extortion", loyalty: 4, notoriety: 3, trait: "crazy" },
  { id: "hijack", label: "Hijack a Truck", emoji: "🚚", blurb: "A whole truck of flat-screens", minRank: 1, perYear: 1, base: 0.55, take: [30000, 150000], arrestIfFail: 0.6, charge: "gta", loyalty: 8, notoriety: 4, trait: "ath" },
  { id: "contract", label: "Take a Contract", emoji: "🎯", blurb: "Settle a problem for the family. Permanently.", minRank: 0, perYear: 1, base: 0.6, take: [10000, 30000], arrestIfFail: 0.5, charge: "attempted", loyalty: 12, notoriety: 8, trait: "ath" },
  { id: "launder", label: "Launder the Family's Cash", emoji: "🧼", blurb: "Run dirty money through a car wash", minRank: 2, perYear: 1, base: 0.7, take: [40000, 200000], arrestIfFail: 0.45, charge: "racketeering", loyalty: 8, notoriety: 3, trait: "smarts" },
];

export function mobJobOdds(p: Player, j: MobJob): { success: number; arrest: number } {
  const t = j.trait === "ath" ? p.hidden.athleticism : j.trait === "smarts" ? p.stats.smarts : j.trait === "charisma" ? p.hidden.charisma : p.hidden.craziness;
  const success = clamp(j.base + ((t - 50) / 50) * 0.12 + mobRank(p) * 0.02 + karmaLuck(p) - (clamp(p.wanted) / 100) * 0.1, 0.05, 0.95);
  return { success, arrest: (1 - success) * j.arrestIfFail };
}

export function mobJobReason(p: Player, j: MobJob): string | false {
  if (p.prison) return "Not from a cell";
  if (!p.flags.mob) return "Join a family first";
  if (mobRank(p) < j.minRank) return `${RANKS[j.minRank]}+ only`;
  return false;
}

export function runMobJob(ctx: Ctx, j: MobJob) {
  const { s, p } = ctx;
  const o = mobJobOdds(p, j);
  count(s, "crimes");
  p.flags.mobJobsYear = (Number(p.flags.mobJobsYear) || 0) + 1;
  p.hidden.karma = clamp(p.hidden.karma - (j.id === "contract" ? 12 : 3));
  if (chance(s, o.success)) {
    const total = int(s, j.take[0], j.take[1]);
    const cut = j.id === "contract" ? total : Math.round(total * CUTS[mobRank(p)]);
    p.flags.mobEarned = mobEarned(p) + (total - (j.id === "contract" ? 0 : cut));
    addLoyalty(p, j.loyalty);
    addNotoriety(p, j.notoriety);
    count(s, "crimeSuccess");
    if (j.id === "contract") {
      p.flags.mobContract = true;
      count(s, "murders");
    }
    ctx.vars.total = fmtMoney(total);
    ctx.vars.cut = fmtMoney(cut);
    const flavor: Record<string, string> = {
      collect: "I made the rounds and every shop paid up. Total {total}; my cut: {cut}.",
      shipment: "The crates got where they were going and nobody asked questions. Total {total}; my cut: {cut}.",
      shakedown: "One stern conversation later, the holdout paid {total}. My cut: {cut}.",
      hijack: "The driver handed over the keys and a sandwich. The truck sold for {total}. My cut: {cut}.",
      contract: "The problem has been settled. Quietly. The family paid me {cut} and nobody will ever mention it again.",
      launder: "The car wash had a record year. {total} came out squeaky clean. My cut: {cut}.",
    };
    result(ctx, { title: j.label.toUpperCase(), emoji: j.emoji, text: flavor[j.id] ?? "Job done. My cut: {cut}.", tone: "good", effects: [{ money: cut }, { stat: "happiness", d: [2, 6] }] });
    return;
  }
  addLoyalty(p, -Math.ceil(j.loyalty / 2));
  if (chance(s, j.arrestIfFail)) {
    result(ctx, { title: "BUSTED", emoji: "🚔", text: "The job went sideways and the cops were waiting. The family is watching to see if I keep my mouth shut.", tone: "bad", effects: [{ stat: "happiness", d: [-10, -4] }] });
    arrest(s, j.charge);
    return;
  }
  result(ctx, { title: j.label.toUpperCase(), emoji: "😬", text: "The job fell apart. I got away, but the family isn't thrilled with me.", tone: "bad", effects: [{ stat: "happiness", d: [-5, -2] }] });
}

// ---------------- promotions ----------------

export interface PromoReq {
  ok: boolean;
  next: string;
  needs: string[];
}

export function promotionReq(p: Player): PromoReq {
  const r = mobRank(p);
  const L = mobLoyalty(p);
  const E = mobEarned(p);
  const N = notoriety(p);
  const yrs = Number(p.flags.mobYears) || 0;
  if (r >= 4) return { ok: false, next: "", needs: ["I'm already the boss"] };
  const needs: string[] = [];
  if (r === 0) {
    if (L < 50) needs.push(`Loyalty 50+ (${L})`);
    if (!p.flags.mobContract) needs.push("Complete a contract");
  } else if (r === 1) {
    if (L < 60) needs.push(`Loyalty 60+ (${L})`);
    if (E < 50000) needs.push(`Earn ${fmtMoney(50000)} for the family (${fmtMoney(E)})`);
  } else if (r === 2) {
    if (L < 75) needs.push(`Loyalty 75+ (${L})`);
    if (N < 50) needs.push(`Notoriety 50+ (${N})`);
    if (E < 250000) needs.push(`Earn ${fmtMoney(250000)} for the family (${fmtMoney(E)})`);
  } else {
    if (L < 85) needs.push(`Loyalty 85+ (${L})`);
    if (yrs < 3) needs.push(`3+ years in the family (${yrs})`);
  }
  return { ok: needs.length === 0, next: RANKS[r + 1], needs };
}

export function promote(s: GameState) {
  const p = s.player;
  const r = mobRank(p) + 1;
  p.flags.mobRank = r;
  const f = mobFamily(p);
  if (r >= 4) {
    p.flags.crimeBoss = true;
    log(s, `👑 I'm the ${rankName(p)} of ${f?.name ?? "the family"}. Rings get kissed now.`, "major");
  } else {
    log(s, `${f?.emoji ?? "🕴️"} I was promoted to ${RANKS[r]} in ${f?.name ?? "the family"}. My cut is now ${Math.round(CUTS[r] * 100)}%.`, "major");
  }
}

/** Odds for a coup against the boss (0..100). Pure. */
export function coupOdds(p: Player): number {
  return Math.round(clamp(30 + (mobLoyalty(p) - 50) * 0.5 + (notoriety(p) - 50) * 0.3 + karmaLuck(p) * 100, 10, 80));
}

// ---------------- informant & witness protection ----------------

export function informantRisk(p: Player): number {
  const ev = Number(p.flags.mobEvidence) || 0;
  return clamp(0.07 + ev / 1000 - (p.stats.smarts - 50) / 1000 - karmaLuck(p) / 2, 0.03, 0.3);
}

/** Witness protection: new name, new city, the family is behind me. */
export function enterWitsec(s: GameState) {
  const p = s.player;
  const c = countryById(p.country);
  const oldName = `${p.first} ${p.last}`;
  const nm = makeName(s, p.gender);
  const cities = c.cities.filter((x) => x !== p.city);
  p.first = nm.first;
  p.last = nm.last;
  if (cities.length) p.city = pick(s, cities);
  leaveFamilyFlags(p);
  p.flags.witsec = true;
  p.flags.mobBlacklist = true;
  p.wanted = 0;
  delete p.flags.unsolved;
  delete p.flags.fugitive;
  delete p.flags.fugitiveYears;
  delete p.flags.fugitiveYearsLeft;
  addNotoriety(p, -100);
  addStress(p, 10);
  for (const npc of Object.values(s.people)) {
    if (!npc.alive || npc.role === "pet") continue;
    if (["friend", "bestfriend", "coworker", "boss", "enemy", "classmate"].includes(npc.role)) npc.relationship = clamp(npc.relationship - 30);
  }
  log(s, `🕶️ Witness protection. ${oldName} is gone. I'm ${p.first} ${p.last} now, living in ${p.city}. I can't tell my old friends anything.`, "major");
}

// ---------------- hitmen ----------------

export const HITMAN_COST = { street: 40000, family: 15000 };

export function hitmanCost(p: Player): number {
  return p.flags.mob ? HITMAN_COST.family : HITMAN_COST.street;
}

export function hitmanOdds(p: Player): { success: number; scam: number; investigate: number } {
  const fam = !!p.flags.mob;
  return {
    success: clamp((fam ? 0.85 : 0.72) + karmaLuck(p), 0.3, 0.95),
    scam: fam ? 0.03 : 0.1,
    investigate: clamp((fam ? 0.2 : 0.35) + clamp(p.wanted) / 400, 0.05, 0.8),
  };
}

export function hitmanReason(p: Player, npc: Person | undefined): string | false {
  if (p.prison) return "Not from a cell";
  if (!npc) return "Pick a target";
  if (!npc.alive) return "Already gone";
  if (npc.role === "pet") return "Absolutely not";
  if (npc.age < 16) return "Not a kid. Never.";
  if (p.money < hitmanCost(p)) return `Need ${fmtMoney(hitmanCost(p))}`;
  return false;
}

// ---------------- yearly ----------------

registerYearly({
  id: "mafia",
  order: 62,
  run: (s) => {
    const p = s.player;
    const f = mobFamily(p);
    if (!f) {
      // deterministic recruitment: enough successful jobs + a reputation = a knock at the door
      if (
        p.age >= 18 &&
        !p.prison &&
        !p.flags.mobBlacklist &&
        counter(s, "crimeSuccess") >= 4 &&
        notoriety(p) >= 10 &&
        (p.flags.mobInviteAge === undefined || p.age - (Number(p.flags.mobInviteAge) || 0) >= 5)
      ) {
        const open = FAMILIES.filter((x) => notoriety(p) >= x.minNotoriety);
        const fam = open[open.length - 1] ?? FAMILIES[0];
        if (queueEvent(s, "mob-recruit", undefined, { family: fam.id, fam: fam.name, femoji: fam.emoji, turf: fam.turf })) p.flags.mobInviteAge = p.age;
      }
      return;
    }
    p.flags.mobYears = (Number(p.flags.mobYears) || 0) + 1;
    const r = mobRank(p);
    if (p.prison) {
      // silence in prison is noticed
      addLoyalty(p, 2);
      p.flags.mobJobsYear = 0;
      return;
    }
    // rackets for captains and up
    if (r >= 2) {
      const range: [number, number] = r === 2 ? [20000, 60000] : r === 3 ? [60000, 200000] : [250000, 900000];
      const inc = int(s, range[0], range[1]);
      addMoney(s, inc);
      p.flags.mobEarned = mobEarned(p) + inc;
      log(s, `${f.emoji} My rackets kicked up ${fmtMoney(inc)} this year.`, "good", { money: inc });
    }
    // idle hands
    const jobs = Number(p.flags.mobJobsYear) || 0;
    if (jobs === 0 && r < 4) {
      addLoyalty(p, -8);
      log(s, `${f.emoji} The family noticed I didn't earn this year.`, "bad");
    }
    p.flags.mobJobsYear = 0;
    // informant path
    if (p.flags.informant) {
      p.flags.informant = (Number(p.flags.informant) || 0) + 1;
      if ((Number(p.flags.mobEvidence) || 0) >= 100) {
        queueEvent(s, "mob-case-ready");
      } else if (chance(s, informantRisk(p))) {
        queueEvent(s, "mob-rat-found");
        return;
      }
    }
    if (mobLoyalty(p) <= 10) queueEvent(s, "mob-warning");
    else if (r === 4 && chance(s, 0.05)) queueEvent(s, "mob-coup-against-me");
  },
});

// ---------------- actions ----------------

registerActions([
  {
    id: "mob-join",
    label: "Join a Crime Family",
    emoji: "🕴️",
    group: "underworld",
    minAge: 18,
    perYear: 1,
    disabled: (ctx) => {
      const want = familyById(ctx.vars.family);
      if (want) return joinReason(ctx.s, want);
      return FAMILIES.some((f) => !joinReason(ctx.s, f)) ? false : joinReason(ctx.s, FAMILIES[0]);
    },
    run: (ctx) => {
      const f = familyById(ctx.vars.family) ?? FAMILIES.find((x) => !joinReason(ctx.s, x));
      if (!f || joinReason(ctx.s, f)) return;
      joinFamily(ctx.s, f);
      ctx.vars.fam = f.name;
      result(ctx, { title: "WELCOME", emoji: f.emoji, text: "{fam} welcomed me with an espresso and a long list of rules. Rule one: we don't talk about the rules.", tone: "good", effects: [{ stat: "happiness", d: [3, 8] }] });
    },
  },
  ...MOB_JOBS.map((j) => ({
    id: `mob-${j.id}`,
    label: j.label,
    emoji: j.emoji,
    group: "underworld",
    description: j.blurb,
    minAge: 18,
    perYear: j.perYear,
    disabled: (ctx: Ctx) => mobJobReason(ctx.p, j),
    run: (ctx: Ctx) => runMobJob(ctx, j),
  })),
  {
    id: "mob-kickup",
    label: "Kick Up Extra Cash",
    emoji: "🎁",
    group: "underworld",
    description: "Pay tribute from my own pocket",
    minAge: 18,
    perYear: 1,
    disabled: (ctx) => {
      if (!ctx.p.flags.mob) return "Join a family first";
      if (ctx.p.prison) return "Not from a cell";
      const cost = 10000 * (mobRank(ctx.p) + 1);
      return ctx.p.money < cost ? `Need ${fmtMoney(cost)}` : false;
    },
    run: (ctx) => {
      const cost = 10000 * (mobRank(ctx.p) + 1);
      addLoyalty(ctx.p, 10);
      ctx.p.flags.mobEarned = mobEarned(ctx.p) + cost;
      ctx.p.flags.mobJobsYear = (Number(ctx.p.flags.mobJobsYear) || 0) + 1;
      ctx.vars.cost = fmtMoney(cost);
      result(ctx, { title: "TRIBUTE", emoji: "🎁", text: "I handed the family an envelope with {cost}. Smiles all around.", tone: "good", effects: [{ money: -cost }] });
    },
  },
  {
    id: "mob-promote",
    label: "Ask for a Promotion",
    emoji: "📈",
    group: "underworld",
    minAge: 18,
    perYear: 1,
    disabled: (ctx) => {
      if (!ctx.p.flags.mob) return "Join a family first";
      if (ctx.p.prison) return "Not from a cell";
      const req = promotionReq(ctx.p);
      return req.ok ? false : req.needs[0];
    },
    run: (ctx) => {
      const { s, p } = ctx;
      if (mobRank(p) === 3) {
        queueEvent(s, "mob-succession");
        return;
      }
      promote(s);
      ctx.vars.rank = RANKS[mobRank(p)];
      result(ctx, { title: "PROMOTED", emoji: "📈", text: "There was a small ceremony and a large dinner. I'm a {rank} now.", tone: "good", effects: [{ stat: "happiness", d: [6, 12] }] });
    },
  },
  {
    id: "mob-informant",
    label: "Flip: Become an Informant",
    emoji: "🕵️",
    group: "underworld",
    description: "Feed the feds evidence. Witness protection if it works.",
    minAge: 18,
    perYear: 1,
    disabled: (ctx) => (!ctx.p.flags.mob ? "Join a family first" : ctx.p.prison ? "Not from a cell" : ctx.p.flags.informant ? "Already talking to the feds" : false),
    run: (ctx) => {
      ctx.p.flags.informant = 1;
      ctx.p.flags.mobEvidence = 10;
      addStress(ctx.p, 12);
      result(ctx, { title: "FLIPPED", emoji: "🕵️", text: "I met two agents in a parking garage and agreed to help build a case. If the family finds out, I'm done.", tone: "neutral", effects: [{ hidden: "karma", d: 5 }] });
    },
  },
  {
    id: "mob-wire",
    label: "Wear a Wire",
    emoji: "🎙️",
    group: "underworld",
    description: "Record the family. Builds the case, raises the risk.",
    minAge: 18,
    perYear: 2,
    disabled: (ctx) => (!ctx.p.flags.informant ? "Only informants" : ctx.p.prison ? "Not from a cell" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const gain = int(s, 15, 30);
      p.flags.mobEvidence = Math.min(100, (Number(p.flags.mobEvidence) || 0) + gain);
      ctx.vars.ev = Number(p.flags.mobEvidence);
      if (chance(s, informantRisk(p) * 0.6)) {
        result(ctx, { title: "WIRE", emoji: "🎙️", text: "The wire started buzzing in the middle of dinner. Everyone went quiet.", tone: "bad" });
        queueEvent(s, "mob-rat-found");
        return;
      }
      if (Number(p.flags.mobEvidence) >= 100) {
        result(ctx, { title: "WIRE", emoji: "🎙️", text: "The feds say they have enough. Case file: {ev}% complete.", tone: "good" });
        queueEvent(s, "mob-case-ready");
        return;
      }
      result(ctx, { title: "WIRE", emoji: "🎙️", text: "I recorded the captains talking business over pasta. Case file: {ev}% complete.", tone: "neutral", effects: [{ stat: "happiness", d: [-4, -1] }] });
    },
  },
  {
    id: "mob-leave",
    label: "Walk Away from the Family",
    emoji: "🚪",
    group: "underworld",
    description: "Associates can leave. After that... good luck.",
    minAge: 18,
    perYear: 1,
    disabled: (ctx) => (!ctx.p.flags.mob ? "Not in a family" : ctx.p.prison ? "Not from a cell" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const r = mobRank(p);
      const f = mobFamily(p);
      ctx.vars.fam = f?.name ?? "the family";
      if (r === 4) {
        leaveFamilyFlags(p);
        result(ctx, { title: "RETIRED", emoji: "🏖️", text: "I handed {fam} to my successor and retired to a quiet garden. Nobody leaves the top... except me.", tone: "good", effects: [{ stat: "happiness", d: [5, 12] }] });
        return;
      }
      const survive = leaveSurvival(p);
      if (chance(s, survive)) {
        leaveFamilyFlags(p);
        p.flags.mobBlacklist = r >= 1;
        result(ctx, { title: "OUT", emoji: "🚪", text: r === 0 ? "I told {fam} I was done. They shrugged. Associates come and go." : "I walked away from {fam}. They let me go... with a long stare I'll see in my dreams.", tone: "neutral" });
        return;
      }
      result(ctx, { title: "NOBODY LEAVES", emoji: "🚗", text: "{fam} offered me a ride home. I never got there.", tone: "bad" });
      hooks.kill(s, "a mob hit");
    },
  },
  {
    id: "mob-hitman",
    label: "Hire a Hitman",
    emoji: "🎯",
    group: "underworld",
    description: "Make a problem disappear. Costly and risky.",
    minAge: 18,
    perYear: 1,
    disabled: (ctx) => hitmanReason(ctx.p, ctx.npc),
    run: (ctx) => {
      const { s, p, npc } = ctx;
      if (!npc || hitmanReason(p, npc)) return;
      const cost = hitmanCost(p);
      const o = hitmanOdds(p);
      ctx.vars.cost = fmtMoney(cost);
      count(s, "crimes");
      p.hidden.karma = clamp(p.hidden.karma - 25);
      addStress(p, 10);
      const roll = int(s, 1, 100) / 100;
      if (roll <= o.scam) {
        result(ctx, { title: "SCAMMED", emoji: "💸", text: "The 'hitman' took my {cost} and vanished. I can't exactly call the cops.", tone: "bad", effects: [{ money: -cost }, { stat: "happiness", d: [-8, -3] }] });
        return;
      }
      if (chance(s, o.success)) {
        count(s, "murders");
        result(ctx, { title: "CONTRACT CLOSED", emoji: "🎯", text: "I paid {cost}. A week later, {npcfull} was gone. The hitman sent a thumbs-up emoji. Chilling.", tone: "bad", effects: [{ money: -cost }, { stat: "happiness", d: [-10, -2] }] });
        hooks.killNpc(s, npc, "a very suspicious accident");
        if (chance(s, o.investigate)) {
          log(s, "🕵️ The police followed the money straight to me.", "bad");
          arrest(s, "hire");
        } else {
          p.wanted = clamp(p.wanted + 20);
          if (typeof p.flags.unsolved !== "string") p.flags.unsolved = "hire";
        }
        return;
      }
      npc.relationship = Math.min(npc.relationship, 10);
      if (chance(s, 0.5)) {
        result(ctx, { title: "BOTCHED", emoji: "🚨", text: "The hitman got caught and gave the cops my name in about four seconds.", tone: "bad", effects: [{ money: -cost }] });
        arrest(s, "conspiracy");
      } else {
        result(ctx, { title: "BOTCHED", emoji: "😬", text: "The hit failed. {npc} is alive, spooked, and suspicious of everyone. Including me.", tone: "bad", effects: [{ money: -cost }, { stat: "happiness", d: [-6, -2] }] });
      }
    },
  },
]);

/** Chance I survive walking away from my family (0..1). Pure. */
export function leaveSurvival(p: Player): number {
  const r = mobRank(p);
  if (r === 0) return 1;
  if (r >= 4) return 1;
  return clamp(0.6 - r * 0.1 + (mobLoyalty(p) - 50) / 250 + karmaLuck(p), 0.15, 0.85);
}
