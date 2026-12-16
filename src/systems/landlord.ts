// System module: landlord (Property Manager). Rent out houses to tenant NPCs, run background checks,
// set rent, handle late rent / squatters / damage / evictions, add amenities, and file a yearly report.
import { bump, clamp, count, createPerson, ctxOf, fmtMoney, log, used } from "@/engine/core";
import { notify, result } from "@/engine/effects";
import { registerYearly } from "@/engine/registry";
import { chance, int, nextRaw, pick } from "@/engine/rng";
import type { Asset, Gender, GameState, Person } from "@/engine/types";
import { NAMES, countryById, surnameFor } from "@/engine/world";
import { addStress, baseOf, fin, gain, manageBlock, pay, roundNice, seeded, setBase, wealthOf, within } from "./money";

export interface Applicant {
  first: string;
  last: string;
  gender: Gender;
  age: number;
  credit: number;
  income: number;
  record: number;
  pets: boolean;
  job: string;
  quirk: string;
}

const JOBS = [
  "Night-shift nurse",
  "Junior accountant",
  "Barista",
  "Freelance clown",
  "Crypto day trader",
  "Middle-school teacher",
  "Unemployed (between visions)",
  "Software tester",
  "Tattoo artist",
  "Retired postal worker",
  "Personal trainer",
  "Podcast host",
  "Dentist",
  "Grad student",
  "Line cook",
  "Real estate influencer",
];

const QUIRKS = [
  "Plays the tuba at odd hours",
  "Owns 4 cats and a lawyer",
  "Wants to repaint everything black",
  "Very quiet. Suspiciously quiet.",
  "Grows 'tomatoes' under heat lamps",
  "Asked if the walls are load-bearing. Twice.",
  "Brought homemade cookies to the viewing",
  "Collects antique taxidermy",
  "Hosts a weekly drum circle",
  "Has glowing references (from their mom)",
  "Paid the deposit in coins",
  "Works from home, yells at clients",
  "Wants to install a home sauna",
  "Seems completely normal",
];

export const AMENITIES = [
  { id: "paint", name: "Fresh paint & floors", emoji: "🖌️", costPct: 0.02, valuePct: 0.03, rentPct: 0.04 },
  { id: "laundry", name: "In-unit laundry", emoji: "🧺", costPct: 0.025, valuePct: 0.03, rentPct: 0.06 },
  { id: "smart", name: "Smart-home gadgets", emoji: "📱", costPct: 0.03, valuePct: 0.03, rentPct: 0.05 },
  { id: "gym", name: "Home gym", emoji: "🏋️", costPct: 0.04, valuePct: 0.03, rentPct: 0.05 },
  { id: "solar", name: "Solar panels", emoji: "☀️", costPct: 0.05, valuePct: 0.05, rentPct: 0.03 },
  { id: "hottub", name: "Rooftop hot tub", emoji: "♨️", costPct: 0.06, valuePct: 0.04, rentPct: 0.08 },
  { id: "pool", name: "Swimming pool", emoji: "🏊", costPct: 0.08, valuePct: 0.07, rentPct: 0.09 },
] as const;
export type AmenityId = (typeof AMENITIES)[number]["id"];

export const CONTRACTORS = [
  { id: "cheap", name: "Cheap Chad's Handyman Hut", emoji: "🪚", rep: 35, costMult: 0.7, botch: 0.3, valueMult: 1 },
  { id: "solid", name: "Reliable Rita Renovations", emoji: "🧰", rep: 75, costMult: 1, botch: 0.06, valueMult: 1 },
  { id: "premium", name: "Priya Vance Design Studio", emoji: "📐", rep: 95, costMult: 1.45, botch: 0, valueMult: 1.5 },
] as const;
export type ContractorId = (typeof CONTRACTORS)[number]["id"];

export const MANAGER_FEE = 0.08;

export const isHouse = (a: Asset) => a.kind === "house";
export const rentals = (s: GameState) => s.assets.filter((a) => a.kind === "house" && !!a.rental);

export function amenitySlots(a: Asset): number {
  return Math.max(2, Math.round(fin(a.meta.slots, 3)));
}

export function amenitiesOf(a: Asset): AmenityId[] {
  return AMENITIES.filter((x) => !!a.meta[`amen_${x.id}`]).map((x) => x.id);
}

/** Fair monthly rent: ~5.5% gross yield, boosted by amenities, dragged by poor condition. */
export function marketRent(a: Asset): number {
  const amen = AMENITIES.reduce((t, x) => t + (a.meta[`amen_${x.id}`] ? x.rentPct : 0), 0);
  const cond = 0.7 + (0.3 * clamp(a.condition)) / 100;
  const haunted = a.meta.haunted ? 0.8 : 1;
  return Math.max(50, roundNice((fin(a.value) * 0.055 * (1 + amen) * cond * haunted) / 12));
}

export function tenantOf(s: GameState, a: Asset): Person | undefined {
  const id = a.rental?.tenantId;
  if (!id) return undefined;
  const t = s.people[id];
  return t && t.alive && t.role === "tenant" ? t : undefined;
}

export function rentBlock(s: GameState, a: Asset): string | false {
  const m = manageBlock(s);
  if (m) return m;
  if (s.player.age < 18) return "Age 18+";
  if (!isHouse(a)) return "Only houses can be rented";
  return false;
}

export function listForRent(s: GameState, id: string): boolean {
  const a = s.assets.find((x) => x.id === id);
  if (!a) return false;
  const why = rentBlock(s, a);
  if (why || a.rental) {
    if (why) notify(s, "Property Manager", why, "🏘️");
    return false;
  }
  a.rental = { rent: marketRent(a), vacant: true };
  result(ctxOf(s), {
    title: "Listed for rent",
    emoji: "🪧",
    text: `I listed my ${a.name.toLowerCase()} for rent at ${fmtMoney(a.rental.rent)}/month. Time to screen some strangers.`,
  });
  return true;
}

function dropTenant(s: GameState, a: Asset) {
  const t = a.rental?.tenantId ? s.people[a.rental.tenantId] : undefined;
  if (t && t.role === "tenant") delete s.people[t.id];
  if (a.rental) {
    delete a.rental.tenantId;
    a.rental.vacant = true;
  }
  delete a.meta.squatter;
  delete a.meta.warned;
}

export function stopRenting(s: GameState, id: string): boolean {
  const a = s.assets.find((x) => x.id === id);
  if (!a || !a.rental) return false;
  const why = manageBlock(s);
  if (why) {
    notify(s, "Property Manager", why, "🏘️");
    return false;
  }
  if (tenantOf(s, a)) {
    notify(s, "Property Manager", "Someone still lives there. Evict them first.", "🏘️");
    return false;
  }
  delete a.rental;
  delete a.meta.manager;
  notify(s, "Property Manager", `I took my ${a.name.toLowerCase()} off the rental market.`, "🏘️");
  return true;
}

/** Three applicants for a vacant rental. Pure: same until I ask for new ones or a year passes. */
export function applicants(s: GameState, id: string): Applicant[] {
  const a = s.assets.find((x) => x.id === id);
  if (!a) return [];
  const r = seeded(s.seed, s.year, "applicants", id, used(s, `reroll:${id}`));
  const pool = NAMES[countryById(s.player.country).names];
  const w = wealthOf(s);
  const out: Applicant[] = [];
  for (let i = 0; i < 3; i++) {
    const gender: Gender = nextRaw(r) < 0.5 ? "male" : "female";
    const credit = int(r, 380, 840);
    const shady = nextRaw(r) < (credit < 560 ? 0.4 : 0.12);
    out.push({
      first: pick(r, gender === "male" ? pool.male : pool.female),
      last: surnameFor(countryById(s.player.country).names, pick(r, pool.last), gender),
      gender,
      age: int(r, 19, 72),
      credit,
      income: roundNice((18_000 + nextRaw(r) * nextRaw(r) * 220_000) * w),
      record: shady ? int(r, 1, 3) : 0,
      pets: nextRaw(r) < 0.35,
      job: pick(r, JOBS),
      quirk: pick(r, QUIRKS),
    });
  }
  return out;
}

export function rerollBlock(s: GameState, a: Asset): string | false {
  const why = rentBlock(s, a);
  if (why) return why;
  if (used(s, `reroll:${a.id}`) >= 3) return "No more applicants this year";
  return false;
}

export function rerollApplicants(s: GameState, id: string): boolean {
  const a = s.assets.find((x) => x.id === id);
  if (!a) return false;
  const why = rerollBlock(s, a);
  if (why) {
    notify(s, "Property Manager", why, "🏘️");
    return false;
  }
  bump(s, `reroll:${id}`);
  return true;
}

export function approveTenant(s: GameState, id: string, index: number): Person | null {
  const a = s.assets.find((x) => x.id === id);
  if (!a || !a.rental) return null;
  const why = rentBlock(s, a);
  if (why || tenantOf(s, a)) {
    notify(s, "Property Manager", why || "There's already a tenant.", "🏘️");
    return null;
  }
  const ap = applicants(s, id)[Math.floor(fin(index))];
  if (!ap) return null;
  return moveIn(s, a, ap);
}

function moveIn(s: GameState, a: Asset, ap: Applicant): Person {
  const t = createPerson(s, {
    role: "tenant",
    first: ap.first,
    last: ap.last,
    gender: ap.gender,
    age: ap.age,
    relationship: 50,
    jobTitle: ap.job,
    salary: ap.income,
    money: Math.round(ap.income * 0.2),
    meta: { creditScore: ap.credit, record: ap.record, pets: ap.pets, quirk: ap.quirk, propertyId: a.id, satisfaction: 65 },
  });
  if (!a.rental) a.rental = { rent: marketRent(a), vacant: true };
  a.rental.tenantId = t.id;
  a.rental.vacant = false;
  delete a.meta.squatter;
  count(s, "tenantsHosted");
  result(ctxOf(s), {
    title: "New tenant",
    emoji: "🔑",
    text: `${ap.first} ${ap.last} (${ap.job.toLowerCase()}) moved into my ${a.name.toLowerCase()} at ${fmtMoney(a.rental.rent)}/month. First impression: ${ap.quirk.toLowerCase()}.`,
    tone: "good",
  });
  return t;
}

export function setRent(s: GameState, id: string, monthly: number): boolean {
  const a = s.assets.find((x) => x.id === id);
  if (!a || !a.rental) return false;
  const why = manageBlock(s);
  if (why) {
    notify(s, "Property Manager", why, "🏘️");
    return false;
  }
  const mkt = marketRent(a);
  const v = Math.round(within(fin(monthly, mkt), mkt * 0.5, mkt * 2));
  const old = a.rental.rent;
  a.rental.rent = v;
  const t = tenantOf(s, a);
  if (t && v > old * 1.05) t.meta.satisfaction = clamp(fin(t.meta.satisfaction, 60) - Math.round(((v - old) / Math.max(1, old)) * 60));
  return true;
}

export function evictBlock(s: GameState, a: Asset): string | false {
  const m = manageBlock(s);
  if (m) return m;
  if (!tenantOf(s, a)) return "No tenant";
  const fee = evictionFee(s);
  if (fin(s.player.money) < fee) return `Need ${fmtMoney(fee)} for lawyers`;
  return false;
}

export const evictionFee = (s: GameState) => Math.round(2000 * wealthOf(s));

export function evictTenant(s: GameState, id: string): boolean {
  const a = s.assets.find((x) => x.id === id);
  if (!a) return false;
  const why = evictBlock(s, a);
  if (why) {
    notify(s, "Eviction", why, "🏘️");
    return false;
  }
  const t = tenantOf(s, a)!;
  const fee = evictionFee(s);
  const trashed = chance(s, 0.25 + fin(t.meta.record) * 0.1);
  if (trashed) {
    a.condition = clamp(a.condition - int(s, 8, 20));
    setBase(a, baseOf(a));
  }
  const name = t.first;
  dropTenant(s, a);
  count(s, "evictions");
  result(ctxOf(s), {
    title: "Eviction",
    emoji: "🚪",
    text: `I evicted ${name} from my ${a.name.toLowerCase()}. Legal fees: ${fmtMoney(fee)}.${trashed ? " On the way out they took the light fixtures and left a 'review' on the wall in marker." : " They left quietly, which was somehow worse."}`,
    effects: [{ money: -fee }],
    tone: "bad",
  });
  return true;
}

export function inspectBlock(s: GameState, a: Asset): string | false {
  const m = manageBlock(s);
  if (m) return m;
  if (!tenantOf(s, a)) return "No tenant";
  if (used(s, `inspect:${a.id}`)) return "Already inspected this year";
  return false;
}

export function inspectProperty(s: GameState, id: string): string | null {
  const a = s.assets.find((x) => x.id === id);
  if (!a) return null;
  const why = inspectBlock(s, a);
  if (why) {
    notify(s, "Inspection", why, "🔍");
    return null;
  }
  bump(s, `inspect:${id}`);
  const t = tenantOf(s, a)!;
  const risk = 0.15 + fin(t.meta.record) * 0.15 + (t.meta.pets ? 0.1 : 0);
  t.meta.satisfaction = clamp(fin(t.meta.satisfaction, 60) - 4);
  let text: string;
  if (chance(s, risk)) {
    a.meta.warned = true;
    text = pick(s, [
      `I inspected my ${a.name.toLowerCase()} and found an unlicensed iguana breeding operation in the bathtub. I gave ${t.first} a written warning.`,
      `${t.first} had knocked down a wall "for the flow". I issued a warning and stared into the void for a while.`,
      `The smoke detectors were wrapped in shower caps. ${t.first} got a stern warning.`,
      `There were 11 people living there. The lease says 1. ${t.first} got a warning and a lecture about math.`,
    ]);
  } else {
    text = pick(s, [
      `I inspected my ${a.name.toLowerCase()}. Spotless. ${t.first} even had a candle going. Suspicious, but fine.`,
      `Inspection passed. ${t.first} offered me tea. I declined, because boundaries.`,
      `Everything checked out. ${t.first} had alphabetized the spice rack.`,
    ]);
  }
  result(ctxOf(s), { title: "Inspection", emoji: "🔍", text });
  return text;
}

export function amenityCost(a: Asset, amenityId: AmenityId, contractorId: ContractorId): number {
  const am = AMENITIES.find((x) => x.id === amenityId);
  const c = CONTRACTORS.find((x) => x.id === contractorId);
  if (!am || !c) return 0;
  return Math.max(500, roundNice(baseOf(a) * am.costPct * c.costMult));
}

export function amenityBlock(s: GameState, a: Asset, amenityId: AmenityId, contractorId: ContractorId): string | false {
  const m = manageBlock(s);
  if (m) return m;
  if (!isHouse(a)) return "Houses only";
  if (a.meta[`amen_${amenityId}`]) return "Already installed";
  if (amenitiesOf(a).length >= amenitySlots(a)) return "No free slots";
  const cost = amenityCost(a, amenityId, contractorId);
  if (fin(s.player.money) < cost) return `Need ${fmtMoney(cost)}`;
  return false;
}

/** Projected value gain (the contractor's sales pitch). */
export function amenityValueGain(a: Asset, amenityId: AmenityId, contractorId: ContractorId): number {
  const am = AMENITIES.find((x) => x.id === amenityId);
  const c = CONTRACTORS.find((x) => x.id === contractorId);
  if (!am || !c) return 0;
  return Math.round(baseOf(a) * am.valuePct * c.valueMult);
}

export function addAmenity(s: GameState, id: string, amenityId: AmenityId, contractorId: ContractorId): boolean {
  const a = s.assets.find((x) => x.id === id);
  const am = AMENITIES.find((x) => x.id === amenityId);
  const c = CONTRACTORS.find((x) => x.id === contractorId);
  if (!a || !am || !c) return false;
  const why = amenityBlock(s, a, amenityId, contractorId);
  if (why) {
    notify(s, "Upgrade", why, "🧰");
    return false;
  }
  const cost = amenityCost(a, amenityId, contractorId);
  const botched = chance(s, c.botch);
  a.meta[`amen_${amenityId}`] = true;
  if (botched) {
    a.condition = clamp(a.condition - int(s, 4, 10));
    setBase(a, baseOf(a));
  } else {
    setBase(a, baseOf(a) * (1 + am.valuePct * c.valueMult));
  }
  const t = tenantOf(s, a);
  if (t) t.meta.satisfaction = clamp(fin(t.meta.satisfaction, 60) + (botched ? -5 : 8));
  result(ctxOf(s), {
    title: am.name,
    emoji: am.emoji,
    text: botched
      ? `${c.name} installed a ${am.name.toLowerCase()} in my ${a.name.toLowerCase()} for ${fmtMoney(cost)}. It technically exists. Nothing else about it is good.`
      : `${c.name} added a ${am.name.toLowerCase()} to my ${a.name.toLowerCase()} for ${fmtMoney(cost)}. It's now worth ${fmtMoney(a.value)}.`,
    effects: [{ money: -cost }],
    tone: botched ? "bad" : "good",
  });
  return true;
}

export function toggleManager(s: GameState, id: string): boolean {
  const a = s.assets.find((x) => x.id === id);
  if (!a || !a.rental) return false;
  const why = manageBlock(s);
  if (why) {
    notify(s, "Property Manager", why, "🏘️");
    return false;
  }
  if (a.meta.manager) delete a.meta.manager;
  else a.meta.manager = true;
  notify(
    s,
    "Property Manager",
    a.meta.manager
      ? `I hired a property manager for my ${a.name.toLowerCase()}. They take ${Math.round(MANAGER_FEE * 100)}% and handle the screaming.`
      : `I fired my property manager. I am the screaming-handler now.`,
    "🧑‍💼",
  );
  return true;
}

export interface RentalReport {
  rent: number;
  months: number;
  costs: number;
  net: number;
  note: string;
}

export function lastReport(a: Asset): RentalReport | null {
  if (a.meta.rpt_year === undefined) return null;
  return {
    rent: fin(a.meta.rpt_rent),
    months: fin(a.meta.rpt_months),
    costs: fin(a.meta.rpt_costs),
    net: fin(a.meta.rpt_net),
    note: String(a.meta.rpt_note ?? ""),
  };
}

/** Yearly rent collection, tenant behaviour and the annual report (order 41). */
export function landlordYear(s: GameState) {
  const p = s.player;
  if (!p.alive) return;
  let totalNet = 0;
  let props = 0;
  const notes: string[] = [];
  for (const a of rentals(s)) {
    if (!a.rental) continue;
    props++;
    a.rental.rent = Math.max(0, Math.round(fin(a.rental.rent, marketRent(a))));
    // tenant record may be gone (died, heir changeover)
    if (a.rental.tenantId && !tenantOf(s, a)) {
      const ghost = s.people[a.rental.tenantId];
      if (ghost && !ghost.alive) notes.push(`My tenant ${ghost.first} passed away. The lease, legally speaking, did too.`);
      if (ghost && ghost.role === "tenant") delete s.people[ghost.id];
      delete a.rental.tenantId;
      a.rental.vacant = true;
    }
    // a manager fills vacancies with the best-credit applicant
    if (!tenantOf(s, a) && a.meta.manager) {
      const best = applicants(s, a.id).sort((x, y) => y.credit - x.credit)[0];
      if (best) {
        const t = createPerson(s, {
          role: "tenant",
          first: best.first,
          last: best.last,
          gender: best.gender,
          age: best.age,
          relationship: 50,
          jobTitle: best.job,
          salary: best.income,
          meta: { creditScore: best.credit, record: best.record, pets: best.pets, quirk: best.quirk, propertyId: a.id, satisfaction: 65 },
        });
        a.rental.tenantId = t.id;
        a.rental.vacant = false;
      }
    }
    const upkeep = Math.round(fin(a.value) * (a.meta.amen_solar ? 0.008 : 0.01));
    let months = 0;
    let note = "";
    const t = tenantOf(s, a);
    const mkt = marketRent(a);
    if (!t) {
      note = "Sat empty all year.";
    } else {
      const credit = fin(t.meta.creditScore, 650);
      const ratio = a.rental.rent / Math.max(1, mkt);
      if (a.meta.squatter) {
        months = 0;
        note = `${t.first} paid nothing and is legally a squatter now.`;
      } else if (credit < 520 && chance(s, 0.12)) {
        a.meta.squatter = true;
        months = int(s, 0, 4);
        note = `${t.first} stopped paying rent and stopped answering the door.`;
      } else if (chance(s, within((720 - credit) / 600 + (ratio - 1) * 0.3, 0.02, 0.6))) {
        months = int(s, 7, 11);
        note = `${t.first} was late on rent ${12 - months} times, each with a creative excuse.`;
      } else {
        months = 12;
        note = `${t.first} paid on time every month.`;
      }
      // damage
      const dmgChance = (0.05 + fin(t.meta.record) * 0.06 + (t.meta.pets ? 0.05 : 0)) * (a.meta.warned ? 0.5 : 1);
      if (chance(s, dmgChance)) {
        const d = int(s, 5, 20);
        a.condition = clamp(a.condition - d);
        setBase(a, baseOf(a));
        note += ` ${pick(s, ["A 'small kitchen fire' happened.", "The dog ate a door.", "Someone tried indoor fireworks.", "There's now a skylight. There wasn't a skylight before."])}`;
      }
      // satisfaction & leaving
      const amen = Object.keys(a.meta).filter((k) => k.startsWith("amen_") && a.meta[k]).length;
      const sat = clamp(Math.round(55 + amen * 6 - (ratio - 1) * 70 + (a.condition - 60) / 3 + int(s, -8, 8)));
      t.meta.satisfaction = sat;
      const leave = a.meta.squatter ? 0 : sat < 30 ? 0.45 : sat < 50 ? 0.15 : 0.06;
      if (chance(s, leave)) {
        note += ` ${t.first} moved out${sat < 40 ? ", leaving a one-star review taped to the fridge" : ""}.`;
        dropTenant(s, a);
      }
    }
    const rentIn = Math.round(a.rental.rent * months);
    const fee = a.meta.manager ? Math.round(rentIn * MANAGER_FEE) : 0;
    const costs = upkeep + fee;
    const net = rentIn - costs;
    if (rentIn > 0) gain(s, rentIn);
    pay(s, costs);
    if (rentIn > 0) count(s, "rentIncome", rentIn);
    totalNet += net;
    a.meta.rpt_year = s.year;
    a.meta.rpt_rent = rentIn;
    a.meta.rpt_months = months;
    a.meta.rpt_costs = costs;
    a.meta.rpt_net = net;
    a.meta.rpt_note = note.trim();
    if (net < 0) addStress(s, 2);
  }
  if (props > 0) {
    log(
      s,
      `🏘️ Landlord report: ${props} ${props === 1 ? "rental" : "rentals"}, ${totalNet >= 0 ? "netted" : "lost"} ${fmtMoney(Math.abs(totalNet))} this year.`,
      totalNet >= 0 ? "good" : "bad",
      { money: totalNet || undefined },
    );
  }
  for (const n of notes) log(s, n, "neutral");
}

registerYearly({ id: "landlord", order: 41, run: landlordYear });
