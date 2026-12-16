// Crime: the crime menu, odds, heat (wanted), arrests, trials and record expungement.
// Prison itself lives in prison.ts; crime families in mafia.ts.
import { addMoney, addStat, clamp, count, fmtMoney, hooks, log, parents } from "@/engine/core";
import { result } from "@/engine/effects";
import { queueEvent } from "@/engine/events";
import { registerActions, registerYearly } from "@/engine/registry";
import { chance, int, pick } from "@/engine/rng";
import type { ActionDef, Ctx, GameState, Person, Player } from "@/engine/types";
import { LIFE, addStress, sendToPrison } from "./prison";

export type Severity = "petty" | "felony" | "violent";

export interface CrimeDef {
  id: string;
  label: string;
  emoji: string;
  blurb: string;
  minAge: number;
  /** base success chance 0..1 */
  base: number;
  payout: [number, number];
  /** chance of being arrested when it fails */
  arrestOnFail: number;
  /** adult sentence in years */
  sentence: [number, number];
  fine: [number, number];
  karma: number;
  severity: Severity;
  notoriety: number;
  /** strength of the case at trial 0..1 */
  evidence: number;
  /** max swing (+/-) each trait gives to success */
  w: { ath: number; smarts: number; crazy: number };
  mode: "simple" | "minigame" | "event" | "target";
  perYear?: number;
}

export const CRIMES: CrimeDef[] = [
  { id: "pickpocket", label: "Pickpocket", emoji: "👛", blurb: "Lighten a stranger's pockets", minAge: 10, base: 0.7, payout: [5, 800], arrestOnFail: 0.5, sentence: [0, 1], fine: [150, 900], karma: 2, severity: "petty", notoriety: 1, evidence: 0.55, w: { ath: 0.12, smarts: 0.1, crazy: -0.05 }, mode: "simple" },
  { id: "shoplift", label: "Shoplift", emoji: "🛍️", blurb: "Five-finger discount", minAge: 10, base: 0.8, payout: [20, 500], arrestOnFail: 0.5, sentence: [0, 1], fine: [100, 1000], karma: 2, severity: "petty", notoriety: 1, evidence: 0.6, w: { ath: 0.05, smarts: 0.15, crazy: -0.08 }, mode: "simple" },
  { id: "porch", label: "Porch Piracy", emoji: "📦", blurb: "Adopt a stranger's delivery", minAge: 10, base: 0.75, payout: [20, 1500], arrestOnFail: 0.4, sentence: [0, 1], fine: [200, 1500], karma: 3, severity: "petty", notoriety: 1, evidence: 0.5, w: { ath: 0.1, smarts: 0.1, crazy: 0 }, mode: "simple" },
  { id: "vandalism", label: "Vandalism", emoji: "🎨", blurb: "Unauthorized public art", minAge: 10, base: 0.8, payout: [0, 0], arrestOnFail: 0.45, sentence: [0, 1], fine: [300, 2500], karma: 2, severity: "petty", notoriety: 1, evidence: 0.5, w: { ath: 0.1, smarts: 0.05, crazy: 0.1 }, mode: "simple" },
  { id: "burglary", label: "Burglary", emoji: "🏠", blurb: "Pick a house, sneak in, grab loot", minAge: 14, base: 0.6, payout: [300, 20000], arrestOnFail: 0.85, sentence: [1, 6], fine: [1000, 5000], karma: 5, severity: "felony", notoriety: 4, evidence: 0.7, w: { ath: 0.12, smarts: 0.15, crazy: -0.05 }, mode: "minigame", perYear: 3 },
  { id: "cartheft", label: "Steal a Car", emoji: "🚗", blurb: "A beater from a mall parking lot", minAge: 14, base: 0.6, payout: [800, 6000], arrestOnFail: 0.65, sentence: [1, 3], fine: [1000, 6000], karma: 4, severity: "felony", notoriety: 3, evidence: 0.65, w: { ath: 0.1, smarts: 0.15, crazy: 0 }, mode: "simple" },
  { id: "gta", label: "Grand Theft Auto", emoji: "🏎️", blurb: "Something shiny from a dealership", minAge: 16, base: 0.42, payout: [15000, 90000], arrestOnFail: 0.75, sentence: [2, 6], fine: [5000, 20000], karma: 6, severity: "felony", notoriety: 5, evidence: 0.7, w: { ath: 0.1, smarts: 0.2, crazy: 0.05 }, mode: "simple" },
  { id: "arson", label: "Arson for Hire", emoji: "🔥", blurb: "Someone wants an empty warehouse gone", minAge: 14, base: 0.6, payout: [1500, 20000], arrestOnFail: 0.65, sentence: [3, 10], fine: [5000, 25000], karma: 8, severity: "felony", notoriety: 5, evidence: 0.6, w: { ath: 0.08, smarts: 0.12, crazy: 0.1 }, mode: "simple" },
  { id: "extortion", label: "Extortion", emoji: "💼", blurb: "Lean on a shop owner", minAge: 16, base: 0.55, payout: [2000, 30000], arrestOnFail: 0.6, sentence: [2, 7], fine: [5000, 20000], karma: 6, severity: "felony", notoriety: 5, evidence: 0.65, w: { ath: 0.05, smarts: 0.1, crazy: 0.15 }, mode: "simple" },
  { id: "train", label: "Train Robbery", emoji: "🚂", blurb: "Old-school. Very old-school.", minAge: 18, base: 0.25, payout: [10000, 500000], arrestOnFail: 0.8, sentence: [5, 15], fine: [20000, 80000], karma: 10, severity: "felony", notoriety: 10, evidence: 0.75, w: { ath: 0.2, smarts: 0.1, crazy: 0.1 }, mode: "simple", perYear: 1 },
  { id: "heist", label: "Bank Heist", emoji: "🏦", blurb: "Plan it, crack it, outrun it", minAge: 18, base: 0.3, payout: [80000, 600000], arrestOnFail: 0.9, sentence: [8, 20], fine: [50000, 150000], karma: 10, severity: "felony", notoriety: 15, evidence: 0.8, w: { ath: 0.1, smarts: 0.15, crazy: 0.05 }, mode: "event", perYear: 1 },
  { id: "murder", label: "Murder", emoji: "☠️", blurb: "Remove someone from my life. Permanently.", minAge: 16, base: 0.5, payout: [0, 0], arrestOnFail: 0.7, sentence: [20, 50], fine: [0, 0], karma: 30, severity: "violent", notoriety: 12, evidence: 0.75, w: { ath: 0.1, smarts: 0.15, crazy: 0 }, mode: "target" },
];

export const crimeDef = (id: string) => CRIMES.find((c) => c.id === id);

/** Extra charges used by other systems (mob jobs, escapes, hitmen) that aren't menu crimes. */
const EXTRA_CHARGES: Record<string, { label: string; sentence: [number, number]; severity: Severity; evidence: number; fine: [number, number] }> = {
  smuggling: { label: "smuggling", sentence: [3, 8], severity: "felony", evidence: 0.65, fine: [10000, 40000] },
  racketeering: { label: "racketeering", sentence: [8, 20], severity: "felony", evidence: 0.75, fine: [50000, 200000] },
  attempted: { label: "attempted murder", sentence: [5, 15], severity: "violent", evidence: 0.65, fine: [0, 0] },
  conspiracy: { label: "conspiracy to commit murder", sentence: [10, 25], severity: "violent", evidence: 0.7, fine: [0, 0] },
  hire: { label: "murder for hire", sentence: [20, 45], severity: "violent", evidence: 0.75, fine: [0, 0] },
  resisting: { label: "resisting arrest", sentence: [0, 2], severity: "petty", evidence: 0.8, fine: [500, 3000] },
  assault: { label: "assault", sentence: [1, 4], severity: "violent", evidence: 0.65, fine: [1000, 8000] },
};

export const SEVERITY_RANK: Record<Severity, number> = { petty: 1, felony: 2, violent: 3 };

const VIOLENT_RE = /murder|homicide|manslaughter|assault|kidnap|attack|battery|riot|hit\b/i;
const FELONY_RE = /theft|robbery|heist|fraud|burglary|drug|traffick|dui|smuggl|bribe|embezzl|racketeer|escap|arson|extortion|forgery|tax|laundering|grand|car/i;

/** Severity of any crime label (works for crimes logged by other packs, too). */
export function crimeSeverity(label: string): Severity {
  const l = String(label ?? "").toLowerCase();
  const own = CRIMES.find((c) => c.label.toLowerCase() === l || c.id === l);
  if (own) return own.severity;
  const extra = Object.values(EXTRA_CHARGES).find((x) => x.label === l);
  if (extra) return extra.severity;
  if (VIOLENT_RE.test(l)) return "violent";
  if (FELONY_RE.test(l)) return "felony";
  return "petty";
}

/** For careers/other builders: any felony or violent conviction on record? */
export function hasFelony(p: Player): boolean {
  return p.criminalRecord.some((r) => crimeSeverity(r.crime) !== "petty");
}
export const hasRecord = (p: Player) => p.criminalRecord.length > 0;
export const isFugitive = (p: Player) => !!p.flags.fugitive;
export const notoriety = (p: Player) => Number(p.flags.notoriety) || 0;
export function addNotoriety(p: Player, d: number) {
  p.flags.notoriety = clamp(notoriety(p) + d);
}

const pct = (x: number) => Math.round(x * 100);
const heatKey = (id: string) => `crimeHeat:${id}`;
export const crimeHeat = (p: Player, id: string) => Number(p.flags[heatKey(id)]) || 0;

/** Karma nudges luck by at most +/-8% (subtle on purpose). */
export function karmaLuck(p: Player): number {
  return ((clamp(p.hidden.karma) - 50) / 50) * 0.08;
}

export interface Odds {
  /** 0..1 */
  success: number;
  /** chance of arrest if it fails, 0..1 */
  arrestIfFail: number;
  /** overall arrest risk for the attempt, 0..1 */
  arrest: number;
}

/** Transparent odds for a crime attempt. Pure (reads state only). */
export function crimeOdds(s: GameState, id: string, bonus = 0): Odds {
  const p = s.player;
  const c = crimeDef(id);
  if (!c) return { success: 0, arrestIfFail: 1, arrest: 1 };
  const ath = (p.hidden.athleticism - 50) / 50;
  const sm = (p.stats.smarts - 50) / 50;
  const cz = (p.hidden.craziness - 50) / 50;
  let sc = c.base + ath * c.w.ath + sm * c.w.smarts + cz * c.w.crazy + karmaLuck(p) + bonus;
  if (p.talent && /crim/i.test(p.talent)) sc += 0.1;
  sc -= Math.min(0.4, crimeHeat(p, id) * 0.08);
  sc -= (clamp(p.wanted) / 100) * 0.15;
  if (p.flags.fugitive) sc -= 0.05;
  if (p.flags.mob && ["gta", "train", "heist", "extortion", "arson"].includes(id)) sc += 0.05 + (Number(p.flags.mobRank) || 0) * 0.02;
  const success = clamp(sc, 0.03, 0.95);
  let af = c.arrestOnFail + (clamp(p.wanted) / 100) * 0.15 - ath * 0.1 - karmaLuck(p) / 2;
  if (p.flags.fugitive) af += 0.1;
  const arrestIfFail = clamp(af, 0.05, 0.98);
  return { success, arrestIfFail, arrest: (1 - success) * arrestIfFail };
}

export function oddsPct(o: Odds) {
  return { success: pct(o.success), arrest: pct(o.arrest), arrestIfFail: pct(o.arrestIfFail) };
}

/** Mark an unsolved crime: heat goes up, the worst open case is remembered. */
export function markUnsolved(p: Player, crimeId: string, sev: Severity) {
  const gain = sev === "violent" ? 25 : sev === "felony" ? 10 : 4;
  p.wanted = clamp(p.wanted + gain);
  const cur = typeof p.flags.unsolved === "string" ? p.flags.unsolved : "";
  const curSev = cur ? chargeInfo(cur).severity : "petty";
  if (!cur || SEVERITY_RANK[sev] >= SEVERITY_RANK[curSev]) p.flags.unsolved = crimeId;
}

/** Bookkeeping every crime attempt shares. */
export function recordAttempt(s: GameState, id: string) {
  const p = s.player;
  const c = crimeDef(id);
  count(s, "crimes");
  p.flags[heatKey(id)] = crimeHeat(p, id) + 1;
  if (c) p.hidden.karma = clamp(p.hidden.karma - c.karma);
}

export function recordSuccess(s: GameState, id: string, sev: Severity, notor: number) {
  count(s, "crimeSuccess");
  addNotoriety(s.player, notor);
  markUnsolved(s.player, id, sev);
}

// ---------------- arrests & trials ----------------

export interface ChargeInfo {
  label: string;
  sentence: [number, number];
  severity: Severity;
  evidence: number;
  fine: [number, number];
}

export function chargeInfo(id: string): ChargeInfo {
  const c = crimeDef(id);
  if (c) return { label: c.label.toLowerCase(), sentence: c.sentence, severity: c.severity, evidence: c.evidence, fine: c.fine };
  const x = EXTRA_CHARGES[id];
  if (x) return { ...x };
  const sev = crimeSeverity(id);
  return {
    label: String(id || "a crime").toLowerCase(),
    sentence: sev === "violent" ? [5, 15] : sev === "felony" ? [1, 5] : [0, 1],
    severity: sev,
    evidence: 0.6,
    fine: sev === "petty" ? [200, 2000] : [2000, 10000],
  };
}

export const LAWYER_COST: Record<Severity, [number, number]> = {
  petty: [1500, 8000],
  felony: [10000, 60000],
  violent: [25000, 150000],
};

export type Defense = "pd" | "budget" | "top" | "self" | "plea" | "family" | "parents";

/** Sentence after the defense choice. Pure. LIFE stays LIFE unless a top lawyer or a plea knocks it down. */
export function adjustSentence(base: number, d: Defense): number {
  if (base >= LIFE) {
    if (d === "plea") return 25;
    if (d === "top" || d === "family") return 40;
    return LIFE;
  }
  if (base <= 0) return 0;
  const mult: Record<Defense, number> = { pd: 1, budget: 0.85, parents: 0.85, top: 0.7, family: 0.7, self: 1.15, plea: 0.5 };
  return Math.max(d === "plea" ? 0 : 1, Math.round(base * mult[d]));
}

/** Odds of walking free (0..100) for each defense. Pure. */
export function trialOdds(evidence: number, smarts: number, karma: number): Record<Defense, number> {
  const weak = 1 - evidence;
  const k = ((karma - 50) / 50) * 5;
  const c = (x: number) => Math.round(clamp(x * 100 + k, 2, 90));
  return {
    pd: c(weak * 0.8 + 0.05),
    budget: c(weak * 1.0 + 0.12),
    parents: c(weak * 1.0 + 0.12),
    top: c(weak * 1.2 + 0.25),
    family: c(weak * 1.2 + 0.22),
    self: c(weak * 0.5 + (smarts - 50) / 250),
    plea: 0,
  };
}

/** Build the trial vars for an arrest (rolls the sentence). */
export function buildCase(s: GameState, chargeId: string, opts: { extraYears?: number } = {}): Record<string, string | number> {
  const p = s.player;
  const info = chargeInfo(chargeId);
  const priors = p.criminalRecord.length;
  const juv = p.age < 18;
  let years = int(s, info.sentence[0], info.sentence[1]);
  years = Math.round(years * (1 + 0.2 * Math.min(priors, 5)));
  const fullMurder = /murder/.test(info.label) && !/attempted|conspiracy/.test(info.label);
  if (fullMurder && !juv && years >= 45) years = LIFE;
  if (juv) years = years >= LIFE ? 10 : Math.min(Math.ceil(years * 0.5), info.severity === "violent" ? 10 : 4);
  if (years < LIFE) years += Math.max(0, Math.round(opts.extraYears ?? 0));
  const fine = Math.round(int(s, info.fine[0], info.fine[1]) * (juv ? 0.4 : 1));
  const evidence = clamp(info.evidence + clamp(p.wanted) / 400 + Math.min(priors, 5) * 0.03, 0.2, 0.95);
  const odds = trialOdds(evidence, p.stats.smarts, p.hidden.karma);
  const [cb, ct] = LAWYER_COST[info.severity];
  return {
    charge: chargeId,
    crime: info.label,
    sent: years,
    fine,
    juv: juv ? 1 : 0,
    cB: cb,
    cT: ct,
    oPD: odds.pd,
    oB: odds.budget,
    oT: odds.top,
    oS: odds.self,
    oF: odds.family,
  };
}

/**
 * Arrest the player for a crime (menu crime id, extra charge id, or any label).
 * Kids under 13 caught for petty stuff get driven home; everyone else gets a trial popup.
 */
export function arrest(s: GameState, chargeId: string, opts: { extraYears?: number } = {}) {
  const p = s.player;
  if (!p.alive) return;
  const info = chargeInfo(chargeId);
  // being caught closes the matching cold case and cools things down
  if (p.flags.unsolved === chargeId) delete p.flags.unsolved;
  if (chargeId === "murder") delete p.flags.coldMurder;
  p.wanted = Math.max(0, p.wanted - 30);
  addStress(p, 10);
  if (p.age < 13 && info.severity === "petty") {
    const ps = parents(s);
    for (const par of ps) par.relationship = clamp(par.relationship - 10);
    log(s, `👮 A cop caught me (${info.label}) and drove me home. ${ps.length ? "My parents grounded me until roughly the heat death of the universe." : "The officer gave me a very long lecture."}`, "bad");
    return;
  }
  const vars = buildCase(s, chargeId, opts);
  if (!queueEvent(s, "crime-trial", undefined, vars)) convict(s, vars, "pd");
}

/** Sentence text used by the trial popup. Pure. */
export function verdictText(vars: Record<string, string | number>, d: Defense): string {
  const years = adjustSentence(Number(vars.sent) || 0, d);
  const juv = Number(vars.juv) === 1;
  const crime = String(vars.crime ?? "my crime");
  const fine = Number(vars.fine) || 0;
  if (years >= LIFE) return `GUILTY of ${crime}. Life in prison. I'll be doing my taxes from a cell forever.`;
  if (years <= 0) {
    const f = Math.round(fine * (d === "plea" ? 0.75 : 1));
    return `GUILTY of ${crime}. ${f > 0 ? `The judge fined me ${fmtMoney(f)} and gave me` : "The judge gave me"} probation${juv ? " and a long, disappointed stare" : ""}.`;
  }
  const where = juv ? "juvenile detention" : "prison";
  return `GUILTY of ${crime}. The judge gave me ${years} year${years === 1 ? "" : "s"} in ${where}.`;
}

/** Pay a court fine. Adults can go into debt; kids get bailed out by a parent or have it waived. */
export function payFine(s: GameState, amount: number) {
  const p = s.player;
  const amt = Math.max(0, Math.round(Number(amount) || 0));
  if (amt <= 0) return;
  if (p.age < 18) {
    const payer = parents(s)
      .filter((x) => x.money >= amt)
      .sort((a, b) => b.money - a.money)[0];
    if (payer) {
      payer.money -= amt;
      payer.relationship = clamp(payer.relationship - 8);
      const who = payer.role === "mother" || payer.role === "stepmother" ? "mom" : "dad";
      log(s, `My ${who} paid my ${fmtMoney(amt)} fine. The silence on the drive home was deafening.`, "bad");
      return;
    }
    const can = Math.max(0, Math.min(p.money, amt));
    if (can > 0) addMoney(s, -can);
    log(s, can > 0 ? `I paid ${fmtMoney(can)} of my fine. The judge waived the rest because I'm a broke kid.` : "The judge waived my fine because I'm a broke kid.", "neutral", can ? { money: -can } : undefined);
    return;
  }
  addMoney(s, -amt);
  if (p.money < 0) {
    log(s, `I paid a ${fmtMoney(amt)} fine I couldn't afford. I'm now ${fmtMoney(-p.money)} in the hole.`, "bad", { money: -amt });
    addStress(p, 8);
  } else {
    log(s, `I paid a ${fmtMoney(amt)} court fine.`, "bad", { money: -amt });
  }
}

/** Apply a conviction from trial vars. */
export function convict(s: GameState, vars: Record<string, string | number>, d: Defense) {
  const p = s.player;
  const years = adjustSentence(Number(vars.sent) || 0, d);
  const crime = String(vars.crime ?? "a crime");
  if (years > 0) {
    sendToPrison(s, years, crime);
  } else {
    p.criminalRecord.push({ crime, age: p.age, sentence: 0 });
    payFine(s, (Number(vars.fine) || 0) * (d === "plea" ? 0.75 : 1));
  }
  // the family appreciates silence
  if (p.flags.mob && years > 0) p.flags.mobLoyalty = clamp((Number(p.flags.mobLoyalty) || 0) + 5);
}

export function acquit(s: GameState) {
  const p = s.player;
  p.wanted = Math.max(0, p.wanted - 20);
  addStat(s, "happiness", int(s, 5, 12));
  addStress(p, -10);
}

// ---------------- expungement (record recovery) ----------------

export const EXPUNGE = { pettyYears: 5, felonyYears: 10, pettyCost: 2500, felonyCost: 12000, odds: 0.85 };

export function lastConvictionAge(p: Player): number {
  let a = Number(p.flags.lastReleaseAge) || 0;
  for (const r of p.criminalRecord) a = Math.max(a, r.age + (r.sentence >= LIFE ? 0 : r.sentence));
  return a;
}

export function expungeInfo(s: GameState): { eligible: number[]; cost: number; cleanYears: number; reason: string | false } {
  const p = s.player;
  const clean = p.criminalRecord.length ? Math.max(0, p.age - lastConvictionAge(p)) : 0;
  const eligible: number[] = [];
  let cost = 0;
  p.criminalRecord.forEach((r, i) => {
    const sev = crimeSeverity(r.crime);
    if (sev === "petty" && clean >= EXPUNGE.pettyYears) {
      eligible.push(i);
      cost += EXPUNGE.pettyCost;
    } else if (sev === "felony" && clean >= EXPUNGE.felonyYears) {
      eligible.push(i);
      cost += EXPUNGE.felonyCost;
    }
  });
  let reason: string | false = false;
  if (p.age < 18) reason = "Age 18+";
  else if (p.prison) reason = "Not from a cell";
  else if (p.flags.fugitive) reason = "I'm a fugitive";
  else if (!p.criminalRecord.length) reason = "My record is clean";
  else if (!eligible.length) {
    const hasMinor = p.criminalRecord.some((r) => crimeSeverity(r.crime) !== "violent");
    reason = hasMinor ? `Need ${EXPUNGE.pettyYears} clean yrs (petty) or ${EXPUNGE.felonyYears} (felony). I have ${clean}.` : "Violent crimes can't be expunged";
  } else if (p.money < cost) reason = `Need ${fmtMoney(cost)}`;
  return { eligible, cost, cleanYears: clean, reason };
}

// ---------------- crime flavor text ----------------

const LINES: Record<string, { win: string[]; slip: string[]; bust: string[] }> = {
  pickpocket: {
    win: ["I bumped into a guy at the bus stop and walked away {loot} richer.", "A tourist was busy taking a selfie. Their wallet was busy leaving with me. {loot}."],
    slip: ["My target felt my hand and yelled. I sprinted three blocks and hid in a laundromat.", "I lifted a wallet. It held nothing but a coupon for soup. I ditched it."],
    bust: ["I reached into a pocket that belonged to an off-duty cop. Of all the pockets.", "A mall security guard tackled me. He'd clearly been waiting his whole life for this."],
  },
  shoplift: {
    win: ["I strolled out of a store with {loot} worth of stuff stuffed in my jacket.", "Nobody noticed me leave with {loot} of merch. The self-checkout never stood a chance."],
    slip: ["The alarm went off at the door. I dropped everything and ran.", "A clerk gave me a long look. I put it all back and bought a gumball out of guilt."],
    bust: ["The security tag beeped. The guard was already standing there, arms crossed.", "I got stopped at the door with a frozen turkey under my shirt. Hard to explain."],
  },
  porch: {
    win: ["I swiped a few packages off porches. Haul: {loot}.", "One box was a fancy blender. I pawned it as part of my {loot} haul."],
    slip: ["A doorbell camera started talking to me. I ran.", "The only package I got was cat litter. I left it on a different porch."],
    bust: ["A neighbor filmed the whole thing and the cops were waiting at the corner.", "The house belonged to a retired detective. He was delighted."],
  },
  vandalism: {
    win: ["I spray-painted a giant raccoon on an overpass. Honestly? Art.", "I rearranged the letters on a store sign into something rude. Nobody saw me."],
    slip: ["A patrol car rolled by mid-masterpiece. I left my art unsigned and ran.", "My spray can ran dry. I abandoned the project and the evidence."],
    bust: ["I got caught red-handed. Literally. The paint was red.", "A cop watched me finish the whole mural before arresting me. Professional courtesy."],
  },
  cartheft: {
    win: ["I hot-wired a dented sedan and sold it to a chop shop for {loot}.", "Someone left their keys in the ignition. The chop shop paid {loot}. Thanks, stranger."],
    slip: ["The car alarm screamed and I bolted.", "I couldn't get it started. I just sat in a stranger's car for a while and left."],
    bust: ["I stole a car with a GPS tracker. The cops beat me to the chop shop.", "The owner came back from the store while I was still fiddling with the wires."],
  },
  gta: {
    win: ["I took a sports car on a test drive and simply never came back. Sold it for {loot}.", "A valet handed me the keys to a luxury coupe. My buyer paid {loot}."],
    slip: ["The salesman insisted on riding along for the test drive. I returned the car.", "The car had a kill switch. I walked away very casually."],
    bust: ["Six squad cars and a helicopter. It was a very short car chase.", "I stopped for gas in a stolen sports car. The attendant had seen the news."],
  },
  arson: {
    win: ["A shady client paid me {loot} to make an empty warehouse disappear. Nobody was hurt.", "The insurance-fraud crowd paid {loot} for my 'services'. I need a new hobby."],
    slip: ["My lighter didn't work. My client was not impressed.", "The sprinklers kicked in. The job fizzled and I slipped out a side door."],
    bust: ["A fire inspector recognized me from the gas station footage.", "I left my gas can behind. It had my name on it. Why did it have my name on it?"],
  },
  extortion: {
    win: ["I explained to a shop owner how 'unsafe' the neighborhood was. They paid {loot} for my 'protection'.", "A local business agreed to pay {loot} so that nothing 'unfortunate' happens."],
    slip: ["The shop owner laughed at me. Then her very large son walked in. I left.", "They didn't pay. I said 'you'll regret this' and then nothing happened."],
    bust: ["The shop owner recorded everything and handed it to the cops.", "My 'customer' was an undercover officer. The whole shop was a sting."],
  },
  train: {
    win: ["I jumped a freight train, uncoupled the cash car and rode off with {loot}. Yeehaw.", "I robbed a train like it was 1885. Take: {loot}."],
    slip: ["The train was going way too fast. I waved at it as it passed.", "I robbed the wrong car. It was full of gravel. I ran."],
    bust: ["Railroad police were waiting at the next station.", "I got stuck between two cars until the conductor called the cops."],
  },
};

function crimeLine(s: GameState, id: string, kind: "win" | "slip" | "bust"): string {
  const l = LINES[id]?.[kind];
  if (l && l.length) return pick(s, l);
  return kind === "win" ? "It worked." : kind === "slip" ? "It didn't work, but I got away." : "I got caught.";
}

/** Resolve a simple (non-minigame) crime. Mutates s. */
export function commitCrime(ctx: Ctx, id: string, opts: { forceSuccess?: boolean } = {}) {
  const { s, p } = ctx;
  const c = crimeDef(id);
  if (!c) return;
  const o = crimeOdds(s, id);
  recordAttempt(s, id);
  const ok = opts.forceSuccess ?? chance(s, o.success);
  if (ok) {
    let loot = c.payout[1] > 0 ? int(s, c.payout[0], c.payout[1]) : 0;
    if (p.age < 14) loot = Math.round(loot * 0.5);
    recordSuccess(s, id, c.severity, c.notoriety);
    ctx.vars.loot = fmtMoney(loot);
    result(ctx, {
      title: c.label.toUpperCase(),
      emoji: c.emoji,
      text: crimeLine(s, id, "win"),
      tone: "good",
      effects: [...(loot > 0 ? [{ money: loot }] : []), { stat: "happiness", d: [2, 6] }],
    });
    return;
  }
  if (chance(s, o.arrestIfFail)) {
    result(ctx, { title: "BUSTED", emoji: "🚔", text: crimeLine(s, id, "bust"), tone: "bad", effects: [{ stat: "happiness", d: [-10, -4] }] });
    arrest(s, id);
    return;
  }
  p.wanted = clamp(p.wanted + 3);
  result(ctx, { title: c.label.toUpperCase(), emoji: c.emoji, text: crimeLine(s, id, "slip"), tone: "neutral", effects: [{ stat: "happiness", d: [-3, 0] }] });
}

// ---------------- burglary ----------------

export interface BurglaryTarget {
  tier: 1 | 2 | 3;
  address: string;
  dog: boolean;
  ownerHome: boolean;
  seed: number;
}

const STREETS = ["Maple Ct", "Juniper Ln", "Old Mill Rd", "Bellweather Ave", "Sparrow Way", "Crescent Hill Dr", "Pumpkin Row", "Lark St", "Fennel Pl", "Granite Blvd"];

/** This year's burglary targets: deterministic per birthday, refreshed every year. Pure. */
export function burglaryTargets(s: GameState): BurglaryTarget[] {
  const rs = { rng: (s.seed * 31 + s.player.age * 7919 + s.year) | 0 };
  const tiers: (1 | 2 | 3)[] = [1, 2, 3];
  return tiers.map((tier) => ({
    tier,
    address: `${int(rs, 10, 9899)} ${pick(rs, STREETS)}`,
    dog: chance(rs, tier === 1 ? 0.35 : 0.5),
    ownerHome: chance(rs, tier === 3 ? 0.6 : 0.45),
    seed: int(rs, 1, 2 ** 30),
  }));
}

export const BURGLARY_PAY: Record<1 | 2 | 3, [number, number]> = { 1: [150, 1500], 2: [1000, 8000], 3: [5000, 40000] };

export function burglaryOdds(s: GameState, t: Pick<BurglaryTarget, "tier" | "dog" | "ownerHome">): Odds {
  const tierAdj = t.tier === 1 ? 0.12 : t.tier === 2 ? 0 : -0.15;
  const bonus = tierAdj - (t.dog ? 0.07 : 0) - (t.ownerHome ? 0.08 : 0);
  return crimeOdds(s, "burglary", bonus);
}

/**
 * Burglary resolution. vars.played=1 means the minigame decided it
 * (vars.caught 0/1, vars.loot $). Otherwise it auto-resolves by odds.
 */
export function resolveBurglary(ctx: Ctx) {
  const { s, p, vars } = ctx;
  const tier = ([1, 2, 3].includes(Number(vars.tier)) ? Number(vars.tier) : 1) as 1 | 2 | 3;
  const t = { tier, dog: Number(vars.dog) === 1, ownerHome: Number(vars.ownerHome) === 1 };
  const o = burglaryOdds(s, t);
  const played = Number(vars.played) === 1;
  recordAttempt(s, "burglary");
  let caught: boolean;
  let loot: number;
  if (played) {
    caught = Number(vars.caught) === 1;
    loot = caught ? 0 : Math.max(0, Math.min(250000, Math.round(Number(vars.loot) || 0)));
  } else {
    caught = !chance(s, o.success);
    const [lo, hi] = BURGLARY_PAY[tier];
    loot = caught ? 0 : int(s, lo, hi);
  }
  if (p.age < 14) loot = Math.round(loot * 0.5);
  ctx.vars.loot = fmtMoney(loot);
  if (!caught) {
    if (loot > 0) recordSuccess(s, "burglary", "felony", 4);
    result(ctx, {
      title: "BURGLARY",
      emoji: "🏠",
      text: loot > 0 ? "I slipped out with the goods and pawned them for {loot}." : "I got in and out without a trace, and without anything worth pawning.",
      tone: loot > 0 ? "good" : "neutral",
      effects: loot > 0 ? [{ money: loot }, { stat: "happiness", d: [3, 8] }] : [],
    });
    return;
  }
  // caught: arrest roll
  if (chance(s, played ? 0.85 : o.arrestIfFail)) {
    result(ctx, { title: "BUSTED", emoji: "🚔", text: "I got caught mid-burglary. The cops were very interested in my bag of someone else's stuff.", tone: "bad", effects: [{ stat: "happiness", d: [-10, -4] }] });
    arrest(s, "burglary");
  } else {
    markUnsolved(p, "burglary", "felony");
    result(ctx, { title: "BURGLARY", emoji: "🏃", text: "I got spotted but dove out a window. Somebody definitely saw my face, though.", tone: "neutral", effects: [{ stat: "health", d: [-4, 0] }] });
  }
}

// ---------------- murder ----------------

export interface MurderMethod {
  id: string;
  label: string;
  emoji: string;
  /** success bonus */
  bonus: number;
  /** chance police pin a success on me */
  investigate: number;
  trait: "ath" | "smarts" | "crazy";
}

export const MURDER_METHODS: MurderMethod[] = [
  { id: "drink", label: "Spike their drink", emoji: "🧪", bonus: 0.05, investigate: 0.45, trait: "smarts" },
  { id: "accident", label: "Stage a tragic accident", emoji: "🪜", bonus: -0.05, investigate: 0.3, trait: "smarts" },
  { id: "brakes", label: "Tamper with their car", emoji: "🔧", bonus: 0, investigate: 0.4, trait: "smarts" },
  { id: "ambush", label: "Ambush them in an alley", emoji: "🌑", bonus: 0.1, investigate: 0.65, trait: "ath" },
  { id: "bees", label: "Release a crate of angry bees", emoji: "🐝", bonus: -0.3, investigate: 0.2, trait: "crazy" },
];

export interface MurderOdds {
  success: number;
  /** chance police pin it on me if it works */
  investigate: number;
  /** chance I'm arrested if it fails */
  caughtIfFail: number;
  /** overall arrest risk */
  caught: number;
}

export function murderOdds(s: GameState, npc: Person | undefined, methodId: string): MurderOdds {
  const p = s.player;
  const m = MURDER_METHODS.find((x) => x.id === methodId) ?? MURDER_METHODS[0];
  const trait = m.trait === "ath" ? p.hidden.athleticism : m.trait === "smarts" ? p.stats.smarts : p.hidden.craziness;
  let sc = 0.5 + m.bonus + ((trait - 50) / 50) * 0.15 + karmaLuck(p) - (clamp(p.wanted) / 100) * 0.1;
  if (npc) {
    sc -= ((npc.stats.health - 50) / 50) * 0.05;
    if (npc.age >= 75) sc += 0.08;
  }
  const success = clamp(sc, 0.05, 0.9);
  const investigate = clamp(m.investigate + clamp(p.wanted) / 400 - ((p.stats.smarts - 50) / 50) * 0.1 - karmaLuck(p) / 2, 0.05, 0.95);
  const caughtIfFail = clamp(0.55 - ((p.hidden.athleticism - 50) / 50) * 0.1, 0.2, 0.9);
  return { success, investigate, caughtIfFail, caught: success * investigate + (1 - success) * caughtIfFail };
}

export function murderTargetReason(npc: Person | undefined): string | false {
  if (!npc) return "Pick someone";
  if (!npc.alive) return "Already gone";
  if (npc.role === "pet") return "Absolutely not";
  if (npc.age < 16) return "Not a kid. Never.";
  return false;
}

export function commitMurder(ctx: Ctx, methodId: string) {
  const { s, p, npc } = ctx;
  if (!npc || murderTargetReason(npc)) return;
  const m = MURDER_METHODS.find((x) => x.id === methodId) ?? MURDER_METHODS[0];
  const o = murderOdds(s, npc, m.id);
  recordAttempt(s, "murder");
  addStress(p, 15);
  if (chance(s, o.success)) {
    count(s, "murders");
    count(s, "crimeSuccess");
    addNotoriety(p, 12);
    ctx.vars.method = m.label.toLowerCase();
    result(ctx, {
      title: "IT'S DONE",
      emoji: "☠️",
      text:
        m.id === "bees"
          ? "The bees did what bees do. {npc} is no longer with us. I'm not proud. Mostly I'm confused."
          : "I went with the plan ({method}). {npcfull} is gone, and I have to live with that.",
      tone: "bad",
      effects: [{ stat: "happiness", d: [-12, -2] }],
    });
    hooks.killNpc(s, npc, m.id === "bees" ? "a freak bee incident" : "mysterious circumstances");
    if (chance(s, o.investigate)) {
      log(s, "🕵️ Detectives traced the evidence back to me.", "bad");
      arrest(s, "murder");
    } else {
      markUnsolved(p, "murder", "violent");
      p.flags.coldMurder = true;
      s.scheduled.push({ eventId: "crime-echo-cold-case", atAge: p.age + int(s, 6, 15) });
    }
    return;
  }
  npc.relationship = 0;
  if (npc.role === "friend" || npc.role === "bestfriend") npc.role = "enemy";
  if (chance(s, o.caughtIfFail)) {
    result(ctx, { title: "BOTCHED", emoji: "🚨", text: "{npc} survived and went straight to the police. I'm in serious trouble.", tone: "bad", effects: [{ stat: "happiness", d: [-15, -5] }] });
    arrest(s, "attempted");
  } else {
    markUnsolved(p, "attempted", "violent");
    result(ctx, { title: "BOTCHED", emoji: "😬", text: "My plan for {npc} fell apart. {He} survived and will never look at me the same way again.", tone: "bad", effects: [{ stat: "happiness", d: [-8, -2] }] });
  }
}

// ---------------- bank heist (multi-step popup chain) ----------------

const BANKS = ["Third Federal Bank of Mild Regret", "Goldleaf Savings & Loan", "Granite Mutual Trust", "Harborview Credit Union", "The First Bank of Big Vaults"];

export function startHeist(ctx: Ctx) {
  const { s, p } = ctx;
  const base = 5 + Math.round((p.stats.smarts - 50) / 5) + Math.round(karmaLuck(p) * 100) - Math.round(clamp(p.wanted) / 5) - crimeHeat(p, "heist") * 8;
  const mob = p.flags.mob ? 5 + (Number(p.flags.mobRank) || 0) * 2 : 0;
  queueEvent(s, "heist-plan", undefined, {
    bank: pick(s, BANKS),
    prog: clamp(base + mob, 0, 60),
    lootMul: 1,
    crew: 0,
    base: int(s, 80000, 600000),
  });
}

export type GetawayId = "floor" | "swap" | "parade";
/** Final getaway odds (0..100) for a heist. Pure. */
export function getawayOdds(p: Player, prog: number, g: GetawayId): number {
  const stat = g === "floor" ? p.hidden.athleticism : g === "swap" ? p.stats.smarts : p.hidden.charisma;
  return Math.round(clamp((Number(prog) || 0) + (stat - 50) / 4, 3, 90));
}

export function heistPayout(vars: Record<string, string | number>): number {
  const base = Number(vars.base) || 100000;
  const mul = Number(vars.lootMul) || 1;
  const crew = Number(vars.crew) === 1 ? 0.6 : 1;
  return Math.round(base * mul * crew);
}

/** Final step of the heist chain. Money is paid here; text is in the event. */
export function finishHeist(s: GameState, vars: Record<string, string | number>, won: boolean) {
  recordAttempt(s, "heist");
  if (won) {
    addMoney(s, heistPayout(vars));
    count(s, "heists");
    recordSuccess(s, "heist", "felony", 15);
  } else {
    arrest(s, "heist");
  }
}

// ---------------- fugitives ----------------

/** Go on the run from an arrest (no conviction yet): the charge waits for me. */
export function goOnTheRun(s: GameState, chargeId: string) {
  const p = s.player;
  p.flags.fugitive = true;
  p.flags.fugitiveYears = 0;
  p.flags.fugitiveCharge = chargeId;
  p.wanted = clamp(p.wanted + 20);
  addStress(p, 15);
}

function clearFugitive(p: Player) {
  delete p.flags.fugitive;
  delete p.flags.fugitiveYears;
  delete p.flags.fugitiveYearsLeft;
  delete p.flags.fugitiveCharge;
}

/** A fugitive gets caught. Escapees go straight back with extra time; runaways face trial. */
export function recapture(s: GameState, extraYears: number) {
  const p = s.player;
  if (!p.flags.fugitive) return;
  const charge = typeof p.flags.fugitiveCharge === "string" ? p.flags.fugitiveCharge : "";
  const left = Math.max(1, Number(p.flags.fugitiveYearsLeft) || 2);
  clearFugitive(p);
  if (charge) arrest(s, charge, { extraYears: extraYears + 1 });
  else sendToPrison(s, left + Math.max(0, Math.round(extraYears)), "escaping custody");
}

// ---------------- yearly: heat, cold cases, fugitives ----------------

registerYearly({
  id: "crime",
  order: 61,
  run: (s) => {
    const p = s.player;
    // repetition heat cools off
    for (const k of Object.keys(p.flags)) {
      if (!k.startsWith("crimeHeat:")) continue;
      const v = (Number(p.flags[k]) || 0) - 1;
      if (v <= 0) delete p.flags[k];
      else p.flags[k] = v;
    }
    if (!p.flags.mob && notoriety(p) > 0) addNotoriety(p, -1);
    // juvenile records get sealed at 25 (non-violent only)
    if (p.age === 25 && p.criminalRecord.some((r) => r.age < 18)) {
      const before = p.criminalRecord.length;
      p.criminalRecord = p.criminalRecord.filter((r) => r.age >= 18 || crimeSeverity(r.crime) === "violent");
      if (p.criminalRecord.length < before) log(s, "📁 My juvenile record was sealed. Fresh-ish start.", "good");
    }
    if (p.prison) return;
    // fugitives
    if (p.flags.fugitive) {
      addStress(p, 6);
      const yrs = (Number(p.flags.fugitiveYears) || 0) + 1;
      p.flags.fugitiveYears = yrs;
      const q = p.age < 18 ? 0.45 : Math.max(0.08, 0.3 - yrs * 0.025);
      if (chance(s, q)) {
        queueEvent(s, "crime-fugitive-caught");
      } else if (yrs >= 20) {
        clearFugitive(p);
        log(s, "Twenty years on the run. Nobody's looking for me anymore. I think.", "good");
      }
      return;
    }
    // cold cases
    if (p.wanted > 0) {
      const unsolved = typeof p.flags.unsolved === "string" ? p.flags.unsolved : "";
      if (unsolved && chance(s, clamp(p.wanted) / 250)) {
        queueEvent(s, "crime-cold-case", undefined, { charge: unsolved, crime: chargeInfo(unsolved).label });
      }
      p.wanted = Math.max(0, Math.round(p.wanted * 0.7 - 3));
      if (p.wanted === 0) delete p.flags.unsolved;
    }
  },
});

// ---------------- actions ----------------

export const notJailed = (ctx: Ctx): string | false => (ctx.p.prison ? "Not from a cell" : false);

function simpleCrimeAction(c: CrimeDef): ActionDef {
  return {
    id: `crime-${c.id}`,
    label: c.label,
    emoji: c.emoji,
    group: "crime",
    description: c.blurb,
    minAge: c.minAge,
    perYear: c.perYear ?? 4,
    disabled: notJailed,
    run: (ctx) => commitCrime(ctx, c.id),
  };
}

registerActions([
  ...CRIMES.filter((c) => c.mode === "simple").map(simpleCrimeAction),
  {
    id: "crime-burglary",
    label: "Burglary",
    emoji: "🏠",
    group: "crime-special",
    description: "Pick a house, sneak in, grab loot",
    minAge: 14,
    perYear: 3,
    disabled: notJailed,
    run: (ctx) => {
      if (ctx.vars.tier === undefined) {
        // auto path (no house picked): use one of this year's targets
        const t = pick(ctx.s, burglaryTargets(ctx.s));
        ctx.vars.tier = t.tier;
        ctx.vars.dog = t.dog ? 1 : 0;
        ctx.vars.ownerHome = t.ownerHome ? 1 : 0;
      }
      resolveBurglary(ctx);
    },
  },
  {
    id: "crime-heist",
    label: "Bank Heist",
    emoji: "🏦",
    group: "crime-special",
    description: "Plan it, crack it, outrun it",
    minAge: 18,
    perYear: 1,
    disabled: notJailed,
    run: (ctx) => startHeist(ctx),
  },
  {
    id: "crime-murder",
    label: "Murder",
    emoji: "☠️",
    group: "crime-special",
    description: "Pick a person and a method",
    minAge: 16,
    perYear: 1,
    disabled: (ctx) => notJailed(ctx) || murderTargetReason(ctx.npc),
    run: (ctx) => {
      const method = typeof ctx.vars.method === "string" && MURDER_METHODS.some((m) => m.id === ctx.vars.method) ? ctx.vars.method : pick(ctx.s, MURDER_METHODS).id;
      commitMurder(ctx, method);
    },
  },
  {
    id: "crime-expunge",
    label: "Expunge My Record",
    emoji: "🧽",
    group: "crime-legal",
    description: "Pay a lawyer to clear old, non-violent convictions",
    minAge: 18,
    perYear: 1,
    disabled: (ctx) => expungeInfo(ctx.s).reason,
    run: (ctx) => {
      const { s, p } = ctx;
      const info = expungeInfo(s);
      if (info.reason) return;
      ctx.vars.cost = fmtMoney(info.cost);
      if (chance(s, EXPUNGE.odds)) {
        const drop = new Set(info.eligible);
        p.criminalRecord = p.criminalRecord.filter((_, i) => !drop.has(i));
        ctx.vars.n = drop.size;
        ctx.vars.plural = drop.size === 1 ? "" : "s";
        result(ctx, {
          title: "RECORD CLEARED",
          emoji: "🧽",
          text: "My lawyer got {n} conviction{plural} expunged for {cost}. Employers can't see them anymore. Deep breath.",
          tone: "good",
          effects: [{ money: -info.cost }, { stat: "happiness", d: [6, 14] }, { hidden: "karma", d: 2 }],
        });
      } else {
        result(ctx, {
          title: "DENIED",
          emoji: "⚖️",
          text: "The judge denied my expungement petition. My lawyer still billed me {cost}. Try again next year.",
          tone: "bad",
          effects: [{ money: -info.cost }, { stat: "happiness", d: [-6, -2] }],
        });
      }
    },
  },
  {
    id: "crime-turn-in",
    label: "Turn Myself In",
    emoji: "🙋",
    group: "crime-legal",
    description: "Confess to an open case or end life on the run",
    minAge: 10,
    perYear: 1,
    disabled: (ctx) => notJailed(ctx) || (!ctx.p.flags.fugitive && typeof ctx.p.flags.unsolved !== "string" ? "Nothing to confess" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      p.hidden.karma = clamp(p.hidden.karma + 5);
      if (p.flags.fugitive) {
        result(ctx, { title: "SURRENDER", emoji: "🙋", text: "I walked into a police station and said 'it's me, the one you're looking for.' They were thrilled.", tone: "neutral" });
        recapture(s, 0);
        return;
      }
      const charge = String(p.flags.unsolved);
      ctx.vars.crime = chargeInfo(charge).label;
      result(ctx, { title: "CONFESSION", emoji: "🙋", text: "I confessed to {crime}. My conscience feels lighter. My future feels heavier.", tone: "neutral" });
      arrest(s, charge);
    },
  },
]);
