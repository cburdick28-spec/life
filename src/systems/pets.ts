// Pets: shelter, breeder and exotic dealer (all free to access, no paywall), pet interactions,
// yearly pet life (aging/death is handled by life.ts via petLifespan + meta.lifespan).
import { addRel, addStat, bump, clamp, count, createPerson, fmtMoney, hooks, log, peopleByRole, used } from "@/engine/core";
import { result } from "@/engine/effects";
import { int, pick } from "@/engine/rng";
import { chance } from "@/engine/rng";
import { registerActions, registerEvents, registerYearly } from "@/engine/registry";
import type { ActionDef, Ctx, GameState, Gender, Person } from "@/engine/types";
import { addStress, num, PARENT_ROLES } from "./relationships";

export type Shop = "shelter" | "breeder" | "exotic";

export interface Species {
  id: string;
  /** shown as the role label, e.g. "corgi" */
  name: string;
  emoji: string;
  shop: Shop;
  price: [number, number];
  lifespan: number;
  /** 0-1: how likely an attack is when it's in a mood */
  danger: number;
  /** can be walked / ridden */
  walk?: "walk" | "ride" | "swim";
  /** listing ages */
  ages: [number, number];
}

export const SPECIES: Species[] = [
  // shelter
  { id: "mutt", name: "mutt", emoji: "🐕", shop: "shelter", price: [50, 250], lifespan: 13, danger: 0.02, walk: "walk", ages: [0, 9] },
  { id: "tabby", name: "tabby cat", emoji: "🐈", shop: "shelter", price: [40, 150], lifespan: 15, danger: 0.02, ages: [0, 10] },
  { id: "hamster", name: "hamster", emoji: "🐹", shop: "shelter", price: [15, 40], lifespan: 3, danger: 0, ages: [0, 1] },
  { id: "rabbit", name: "rabbit", emoji: "🐇", shop: "shelter", price: [30, 90], lifespan: 9, danger: 0, ages: [0, 4] },
  { id: "guinea", name: "guinea pig", emoji: "🐹", shop: "shelter", price: [20, 60], lifespan: 6, danger: 0, ages: [0, 3] },
  { id: "goldfish", name: "goldfish", emoji: "🐠", shop: "shelter", price: [5, 20], lifespan: 5, danger: 0, ages: [0, 2] },
  { id: "rat", name: "pet rat", emoji: "🐀", shop: "shelter", price: [10, 30], lifespan: 3, danger: 0.01, ages: [0, 1] },
  { id: "senior-dog", name: "senior dog", emoji: "🦮", shop: "shelter", price: [0, 50], lifespan: 13, danger: 0, walk: "walk", ages: [8, 11] },
  // breeder
  { id: "retriever", name: "golden retriever", emoji: "🐕", shop: "breeder", price: [1200, 3000], lifespan: 12, danger: 0, walk: "walk", ages: [0, 1] },
  { id: "corgi", name: "corgi", emoji: "🐕", shop: "breeder", price: [1500, 3500], lifespan: 13, danger: 0.01, walk: "walk", ages: [0, 1] },
  { id: "bulldog", name: "French bulldog", emoji: "🐶", shop: "breeder", price: [2500, 6000], lifespan: 11, danger: 0.01, walk: "walk", ages: [0, 1] },
  { id: "husky", name: "husky", emoji: "🐺", shop: "breeder", price: [1000, 2500], lifespan: 13, danger: 0.03, walk: "walk", ages: [0, 1] },
  { id: "poodle", name: "poodle", emoji: "🐩", shop: "breeder", price: [1200, 3000], lifespan: 14, danger: 0.01, walk: "walk", ages: [0, 1] },
  { id: "persian", name: "Persian cat", emoji: "🐈", shop: "breeder", price: [900, 3000], lifespan: 15, danger: 0.02, ages: [0, 1] },
  { id: "mainecoon", name: "Maine coon cat", emoji: "🐈‍⬛", shop: "breeder", price: [1000, 2500], lifespan: 14, danger: 0.02, ages: [0, 1] },
  { id: "parrot", name: "parrot", emoji: "🦜", shop: "breeder", price: [800, 4000], lifespan: 40, danger: 0.02, ages: [0, 5] },
  { id: "horse", name: "horse", emoji: "🐎", shop: "breeder", price: [8000, 40000], lifespan: 28, danger: 0.04, walk: "ride", ages: [2, 8] },
  { id: "pony", name: "pony", emoji: "🐴", shop: "breeder", price: [3000, 9000], lifespan: 30, danger: 0.03, walk: "ride", ages: [1, 6] },
  // exotic dealer
  { id: "turtle", name: "box turtle", emoji: "🐢", shop: "exotic", price: [200, 900], lifespan: 60, danger: 0, ages: [1, 20] },
  { id: "python", name: "ball python", emoji: "🐍", shop: "exotic", price: [300, 1500], lifespan: 25, danger: 0.08, ages: [1, 6] },
  { id: "iguana", name: "iguana", emoji: "🦎", shop: "exotic", price: [150, 700], lifespan: 18, danger: 0.03, ages: [1, 6] },
  { id: "hedgehog", name: "hedgehog", emoji: "🦔", shop: "exotic", price: [250, 700], lifespan: 5, danger: 0.02, ages: [0, 2] },
  { id: "ferret", name: "ferret", emoji: "🦦", shop: "exotic", price: [200, 600], lifespan: 8, danger: 0.04, ages: [0, 3] },
  { id: "tarantula", name: "tarantula", emoji: "🕷️", shop: "exotic", price: [80, 400], lifespan: 15, danger: 0.05, ages: [1, 5] },
  { id: "fox", name: "fennec fox", emoji: "🦊", shop: "exotic", price: [3000, 7000], lifespan: 12, danger: 0.08, walk: "walk", ages: [0, 3] },
  { id: "monkey", name: "capuchin monkey", emoji: "🐒", shop: "exotic", price: [8000, 20000], lifespan: 35, danger: 0.15, ages: [1, 6] },
  { id: "owl", name: "barn owl", emoji: "🦉", shop: "exotic", price: [2000, 6000], lifespan: 15, danger: 0.06, ages: [0, 4] },
  { id: "alligator", name: "alligator", emoji: "🐊", shop: "exotic", price: [4000, 15000], lifespan: 50, danger: 0.3, walk: "swim", ages: [1, 8] },
  { id: "tiger", name: "tiger", emoji: "🐅", shop: "exotic", price: [25000, 80000], lifespan: 20, danger: 0.35, walk: "walk", ages: [1, 6] },
  { id: "kangaroo", name: "kangaroo", emoji: "🦘", shop: "exotic", price: [6000, 18000], lifespan: 20, danger: 0.12, ages: [1, 5] },
  { id: "penguin", name: "penguin", emoji: "🐧", shop: "exotic", price: [12000, 30000], lifespan: 20, danger: 0.04, walk: "swim", ages: [1, 6] },
  { id: "sloth", name: "sloth", emoji: "🦥", shop: "exotic", price: [7000, 15000], lifespan: 25, danger: 0.01, ages: [1, 8] },
];

export const SHOPS: { id: Shop; label: string; emoji: string; blurb: string; minAge: number }[] = [
  { id: "shelter", label: "Shelter", emoji: "🏠", blurb: "Rescue someone who needs a couch", minAge: 6 },
  { id: "breeder", label: "Breeder", emoji: "🎀", blurb: "Pedigree pups, kittens, birds and horses", minAge: 18 },
  { id: "exotic", label: "Exotic Dealer", emoji: "🐅", blurb: "Questionable, legal-ish, magnificent", minAge: 18 },
];

const PET_NAMES = [
  "Biscuit", "Pickles", "Waffles", "Noodle", "Mochi", "Sir Barksalot", "Pancake", "Bean", "Ziggy", "Pepper",
  "Nugget", "Clementine", "Gizmo", "Turbo", "Dumpling", "Professor", "Meatball", "Princess Fluff", "Socks", "Rocket",
  "Tater", "Banjo", "Cleo", "Duke", "Olive", "Kevin", "Sprout", "Chairman Meow", "Fig", "Zeus",
];

export const MAX_PETS = 12;

export function speciesById(id: string): Species | undefined {
  return SPECIES.find((x) => x.id === id);
}

export function speciesOf(n: Person): Species | undefined {
  const id = n.meta.speciesId;
  return typeof id === "string" ? speciesById(id) : SPECIES.find((x) => x.name === n.species);
}

export function petEmoji(n: Person): string {
  if (!n.alive) return n.meta.ranAway ? "🏃" : "🪦";
  const sp = speciesOf(n);
  if (sp) return sp.emoji;
  const name = (n.species ?? "").toLowerCase();
  if (name.includes("cat")) return "🐈";
  if (name.includes("fish")) return "🐠";
  if (name.includes("bird") || name.includes("parrot")) return "🦜";
  return "🐾";
}

// ---------- deterministic shop listings (no Math.random, no state rng: safe during render) ----------

function seeded(seed: number) {
  return { rng: seed >>> 0 };
}

export interface Listing {
  idx: number;
  shop: Shop;
  species: Species;
  name: string;
  gender: Gender;
  age: number;
  price: number;
  craziness: number;
}

const SHOP_SALT: Record<Shop, number> = { shelter: 11, breeder: 23, exotic: 37 };

/** The shop's stock this year. Same inputs always give the same list. */
export function listingFor(s: GameState, shop: Shop): Listing[] {
  const r = seeded((s.seed ^ Math.imul(s.player.age + 1, 2654435761) ^ Math.imul(SHOP_SALT[shop], 40503) ^ Math.imul(s.year, 97)) >>> 0);
  const pool = SPECIES.filter((x) => x.shop === shop);
  const out: Listing[] = [];
  for (let i = 0; i < 5; i++) {
    const sp = pick(r, pool);
    out.push({
      idx: i,
      shop,
      species: sp,
      name: pick(r, PET_NAMES),
      gender: int(r, 0, 1) ? "male" : "female",
      age: int(r, sp.ages[0], sp.ages[1]),
      price: Math.round(int(r, sp.price[0], sp.price[1]) / 5) * 5,
      craziness: clamp(int(r, 0, 70) + (shop === "exotic" ? 25 : 0)),
    });
  }
  return out;
}

export const listingKey = (shop: Shop, idx: number) => `petbuy:${shop}:${idx}`;

/** Why this listing can't be bought right now (or false). Pure: safe in render. */
export function buyBlock(s: GameState, shop: Shop, idx: number): string | false {
  const p = s.player;
  const sh = SHOPS.find((x) => x.id === shop);
  const l = listingFor(s, shop)[idx];
  if (!sh || !l) return "Not available";
  if (!p.alive) return "You're dead";
  if (p.prison) return "I'm locked up";
  if (p.age < sh.minAge) return `Age ${sh.minAge}+`;
  if (used(s, listingKey(shop, idx)) > 0) return "Already adopted";
  if (peopleByRole(s, "pet").length >= MAX_PETS) return `Max ${MAX_PETS} pets`;
  if (p.age >= 18 && p.money < l.price) return `Need ${fmtMoney(l.price)}`;
  return false;
}

function createPet(s: GameState, l: Listing): Person {
  const pet = createPerson(s, {
    role: "pet",
    gender: l.gender,
    first: l.name,
    last: s.player.last,
    age: l.age,
    species: l.species.name,
    relationship: int(s, 45, 75),
    craziness: l.craziness,
    generosity: 50,
    stats: { happiness: int(s, 50, 90), health: int(s, 70, 100), smarts: int(s, 5, 60), looks: int(s, 30, 100) },
    meta: { speciesId: l.species.id, lifespan: l.species.lifespan, price: l.price, shop: l.shop, exotic: l.shop === "exotic" },
  });
  count(s, "petsOwned");
  return pet;
}

/** Give the player a pet outside the shops (events: partner or kid wants a pet). */
export function giftPet(s: GameState, speciesId = "mutt"): Person | undefined {
  if (peopleByRole(s, "pet").length >= MAX_PETS) return undefined;
  const sp = speciesById(speciesId) ?? SPECIES[0];
  return createPet(s, { idx: -1, shop: sp.shop, species: sp, name: pick(s, PET_NAMES), gender: int(s, 0, 1) ? "male" : "female", age: sp.ages[0], price: 0, craziness: int(s, 0, 50) });
}

registerActions([
  {
    id: "pet-buy",
    label: "Get a pet",
    emoji: "🐾",
    group: "pets-shop",
    minAge: 6,
    disabled: ({ s }) => (s.player.prison ? "I'm locked up" : peopleByRole(s, "pet").length >= MAX_PETS ? `Max ${MAX_PETS} pets` : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const shop: Shop = ctx.vars.shop === "breeder" || ctx.vars.shop === "exotic" ? ctx.vars.shop : "shelter";
      const idx = clamp(num(ctx.vars.idx, 0), 0, 4);
      const why = buyBlock(s, shop, idx);
      const l = listingFor(s, shop)[idx];
      if (why || !l) {
        s.notices.push({ title: "Pets", text: why || "Not available.", emoji: "🐾", tone: "neutral" });
        return;
      }
      ctx.vars.pet = l.name;
      ctx.vars.sp = l.species.name;
      ctx.vars.price = fmtMoney(l.price);
      if (p.age < 18) {
        // kids need a parent to sign the shelter papers
        const parent = peopleByRole(s, PARENT_ROLES).sort((a, b) => b.relationship - a.relationship)[0];
        if (!parent || !chance(s, clamp(0.3 + parent.relationship / 200, 0.1, 0.85))) {
          bump(s, listingKey(shop, idx));
          result(ctx, { title: "Pets", emoji: "🐾", tone: "bad", text: `I begged to adopt {pet} the {sp}. ${parent ? "The answer was a hard no." : "Nobody would sign the papers."} I cried in the car.`, effects: [{ stat: "happiness", d: [-5, -2] }] });
          return;
        }
        bump(s, listingKey(shop, idx));
        const pet = createPet(s, l);
        ctx.vars.parent = parent.role === "mother" ? "Mom" : parent.role === "father" ? "Dad" : parent.first;
        result(ctx, { title: "New pet!", emoji: speciesOf(pet)?.emoji ?? "🐾", tone: "good", text: "{parent} caved and let me adopt {pet} the {sp}! I promised to feed {pet} every day. We'll see.", effects: [{ stat: "happiness", d: [8, 14] }] });
        return;
      }
      bump(s, listingKey(shop, idx));
      const pet = createPet(s, l);
      const line =
        shop === "exotic"
          ? "I bought {pet} the {sp} for {price} from a man who only accepts cash and won't say his last name. My neighbors are concerned."
          : shop === "breeder"
            ? "I bought {pet} the {sp} from a breeder for {price}. {pet} came with paperwork fancier than my birth certificate."
            : "I adopted {pet} the {sp} from the shelter for {price}. {pet} looked at me like I hung the moon.";
      result(ctx, { title: "New pet!", emoji: speciesOf(pet)?.emoji ?? "🐾", tone: "good", text: line, effects: [{ money: -l.price }, { stat: "happiness", d: [6, 12] }, { hidden: "karma", d: shop === "shelter" ? [1, 3] : 0 }] });
    },
  },
]);

// ---------- pet interactions (group rel-pet) ----------

type PetCtx = Ctx & { npc: Person };
const isPet = (n?: Person): n is Person => !!n && n.role === "pet" && n.alive;

function petAction(o: Omit<ActionDef, "when" | "disabled" | "run"> & { check?: (c: PetCtx) => string | false; show?: (c: PetCtx) => boolean; run: (c: PetCtx) => void }): ActionDef {
  return {
    id: o.id,
    label: o.label,
    emoji: o.emoji,
    group: o.group,
    description: o.description,
    minAge: o.minAge,
    maxAge: o.maxAge,
    perYear: o.perYear,
    when: (ctx) => isPet(ctx.npc) && (!o.show || o.show(ctx as PetCtx)),
    disabled: (ctx) => {
      if (!ctx.npc) return "Pick a pet first";
      if (ctx.npc.role !== "pet") return "Not a pet";
      if (!ctx.npc.alive) return "They're gone";
      if (ctx.p.prison) return "I'm locked up";
      return o.check ? o.check(ctx as PetCtx) : false;
    },
    run: (ctx) => {
      if (!isPet(ctx.npc) || ctx.p.prison) return;
      o.run(ctx as PetCtx);
    },
  };
}

/** Chance the pet lashes out during an interaction. */
export function attackOdds(n: Person): number {
  const sp = speciesOf(n);
  const danger = sp?.danger ?? 0.02;
  return clamp(danger * (0.4 + n.craziness / 100) * (n.relationship < 40 ? 1.6 : n.relationship > 75 ? 0.5 : 1), 0, 0.6);
}

/** Returns true if the pet attacked (and handled it). */
function maybeAttack(ctx: PetCtx): boolean {
  const { s, npc } = ctx;
  if (!chance(s, attackOdds(npc))) return false;
  const sp = speciesOf(npc);
  const big = (sp?.danger ?? 0) >= 0.3;
  addRel(npc, -int(s, 3, 8));
  if (big && s.player.stats.health < 35 && chance(s, 0.08)) {
    result(ctx, { title: "Wild animal", emoji: sp?.emoji ?? "🐾", tone: "bad", text: "{npc} the {role} decided I was lunch. In hindsight, the exotic dealer's warning label was not a joke." });
    hooks.kill(s, `an attack by ${npc.first}, a pet ${npc.species ?? "animal"}`);
    return true;
  }
  result(ctx, {
    title: "Ouch!",
    emoji: sp?.emoji ?? "🐾",
    tone: "bad",
    text: big ? "{npc} the {role} lunged at me out of nowhere. I needed stitches and a long think about my choices." : "{npc} bit me. Not hard, but with real intent.",
    effects: [{ stat: "health", d: big ? [-20, -8] : [-4, -1] }, { stat: "happiness", d: [-5, -1] }],
  });
  return true;
}

registerActions([
  petAction({
    id: "pet-play",
    label: "Play",
    emoji: "🎾",
    group: "rel-pet",
    minAge: 3,
    perYear: 3,
    run: (ctx) => {
      if (maybeAttack(ctx)) return;
      const { s, npc } = ctx;
      ctx.vars.game = pick(s, ["fetch until my arm fell off", "with a laser pointer until we were both dizzy", "tug-of-war with my sock", "hide and seek. I lost. I always lose"]);
      addRel(npc, int(s, 4, 10));
      npc.meta.lastAttention = s.player.age;
      addStress(s, -int(s, 1, 3));
      result(ctx, { title: "Playtime", emoji: "🎾", tone: "good", text: "I played {game} with {npc}.", effects: [{ stat: "happiness", d: [2, 6] }] });
    },
  }),
  petAction({
    id: "pet-walk",
    label: "Walk / ride",
    emoji: "🦮",
    group: "rel-pet",
    minAge: 6,
    perYear: 2,
    check: ({ npc }) => (!speciesOf(npc)?.walk ? `You can't walk a ${npc.species ?? "pet"}` : false),
    run: (ctx) => {
      const { s, npc } = ctx;
      const w = speciesOf(npc)?.walk;
      if (!w) return;
      if (maybeAttack(ctx)) return;
      addRel(npc, int(s, 4, 9));
      npc.meta.lastAttention = s.player.age;
      npc.stats.health = clamp(npc.stats.health + int(s, 0, 4));
      const text =
        w === "ride"
          ? "I took {npc} for a ride through the hills. I felt like the main character. {npc} felt like a taxi."
          : w === "swim"
            ? "I took {npc} for a swim. The lifeguard asked me to leave the public pool immediately."
            : "I walked {npc} around the neighborhood. {npc} sniffed every single tree like it was breaking news.";
      result(ctx, { title: "Out and about", emoji: "🦮", tone: "good", text, effects: [{ stat: "health", d: [1, 3] }, { stat: "happiness", d: [1, 4] }] });
    },
  }),
  petAction({
    id: "pet-treat",
    label: "Give a treat",
    emoji: "🦴",
    group: "rel-pet",
    minAge: 3,
    perYear: 2,
    run: (ctx) => {
      const { s, npc } = ctx;
      addRel(npc, int(s, 3, 7));
      npc.meta.lastAttention = s.player.age;
      result(ctx, { title: "Treat", emoji: "🦴", tone: "good", text: "I gave {npc} a treat. {npc} looked at me like I was a god. A small, snack-dispensing god." });
    },
  }),
  petAction({
    id: "pet-vet",
    label: "Take to the vet",
    emoji: "💉",
    group: "rel-pet",
    description: "$150. Heals your pet.",
    minAge: 12,
    perYear: 1,
    check: ({ p }) => (p.money < 150 ? "Need $150" : false),
    run: (ctx) => {
      const { s, npc } = ctx;
      if (s.player.money < 150) return;
      npc.stats.health = clamp(npc.stats.health + int(s, 15, 35));
      addRel(npc, -int(s, 0, 3));
      result(ctx, {
        title: "Vet visit",
        emoji: "💉",
        text: pick(s, ["The vet gave {npc} a clean bill of health and a lollipop for me.", "{npc} screamed at the vet the entire time. Healthy lungs, at least."]),
        effects: [{ money: -150 }],
      });
    },
  }),
  petAction({
    id: "pet-sell",
    label: "Sell",
    emoji: "🏷️",
    group: "rel-pet",
    description: "Find them a new owner",
    minAge: 18,
    check: ({ npc }) => (num(npc.meta.price) <= 0 ? "Nobody's buying" : false),
    run: (ctx) => {
      const { s, npc } = ctx;
      const span = num(npc.meta.lifespan, 12);
      const value = Math.round(num(npc.meta.price) * clamp(1 - npc.age / Math.max(1, span), 0.1, 1) * (int(s, 60, 110) / 100));
      ctx.vars.amt = fmtMoney(value);
      npc.alive = false;
      npc.meta.sold = true;
      npc.deathAge = npc.age;
      npc.deathCause = "a new home";
      result(ctx, { title: "Sold", emoji: "🏷️", text: "I sold {npc} to a new owner for {amt}. {npc} didn't look back. Rude.", effects: [{ money: value }, { stat: "happiness", d: [-6, -1] }] });
    },
  }),
  petAction({
    id: "pet-release",
    label: "Release into the wild",
    emoji: "🌲",
    group: "rel-pet",
    minAge: 10,
    run: (ctx) => {
      const { npc } = ctx;
      const sp = speciesOf(npc);
      npc.alive = false;
      npc.meta.released = true;
      npc.deathAge = npc.age;
      npc.deathCause = "the great outdoors";
      const wild = (sp?.danger ?? 0) >= 0.3;
      result(ctx, {
        title: "Released",
        emoji: "🌲",
        tone: "bad",
        text: wild
          ? "I released {npc} the {role} into the woods behind the mall. The local news is calling it \"a situation\"."
          : "I set {npc} free in the park. {npc} stared at me, confused, then wandered toward a hot dog stand.",
        effects: [{ hidden: "karma", d: wild ? [-12, -6] : [-6, -2] }, { stat: "happiness", d: [-6, -2] }],
      });
    },
  }),
]);

// ---------- yearly pet life (order 15) ----------

function petsYear(s: GameState) {
  const p = s.player;
  for (const pet of peopleByRole(s, "pet")) {
    const neglected = num(pet.meta.lastAttention, p.age - 1) < p.age - 1;
    addRel(pet, neglected ? -int(s, 2, 7) : -int(s, 0, 2));
    const span = num(pet.meta.lifespan, 12);
    if (pet.age > span * 0.6) pet.stats.health = clamp(pet.stats.health - int(s, 2, 8));
    if (pet.stats.health <= 0) {
      hooks.killNpc(s, pet, "illness");
      continue;
    }
    // neglected pets wander off
    if (pet.relationship < 15 && chance(s, 0.2)) {
      pet.alive = false;
      pet.meta.ranAway = true;
      pet.deathAge = pet.age;
      pet.deathCause = "running away";
      log(s, `${pet.first} the ${pet.species ?? "pet"} ran away. I put up posters. Nobody called.`, "bad");
      addStat(s, "happiness", -int(s, 3, 8));
      continue;
    }
    // moody exotics
    const sp = speciesOf(pet);
    if (sp && sp.danger >= 0.08 && !p.prison && chance(s, attackOdds(pet) * 0.5)) {
      addStat(s, "health", -int(s, 3, sp.danger >= 0.3 ? 15 : 6));
      log(s, `${pet.first} the ${pet.species ?? "pet"} attacked me while I was making breakfast. The insurance company has questions.`, "bad");
    }
    if (pet.relationship >= 70) addStress(s, -int(s, 0, 2));
  }
}

registerYearly({ id: "pets", order: 15, run: petsYear });

// ---------- a few pet events ----------

registerEvents([
  {
    id: "pets-chewed",
    tag: "Pets",
    title: "CRIME SCENE",
    emoji: "👟",
    npc: "pet",
    minAge: 4,
    cooldown: 4,
    weight: 6,
    when: ({ npc }) => !!npc && ["dog", "mutt", "retriever", "corgi", "bulldog", "husky", "poodle", "fox"].some((k) => (npc.species ?? "").includes(k) || (speciesOf(npc)?.id ?? "") === k),
    text: "{npc} chewed my favorite shoes into modern art. {He} is sitting next to the evidence, wagging.",
    choices: [
      { label: "Forgive", emoji: "🥹", outcomes: [{ text: "I forgave {npc} instantly. Those eyes are a weapon.", tone: "good", effects: [{ rel: [3, 6] }] }] },
      { label: "Stern talk", emoji: "☝️", outcomes: [{ text: "I gave {npc} a stern talk. {He} yawned in my face.", effects: [{ rel: [-3, 0] }] }] },
      { label: "Obedience school ($200)", emoji: "🎓", when: ({ p }) => p.money >= 200, outcomes: [{ text: "I enrolled {npc} in obedience school. {He} graduated top of the class and still eats shoes.", effects: [{ money: -200 }, { rel: [0, 4] }] }] },
    ],
  },
  {
    id: "pets-zoomies",
    tag: "Pets",
    emoji: "💨",
    npc: "pet",
    minAge: 3,
    cooldown: 3,
    weight: 5,
    text: "{npc} got the zoomies at 2am and knocked a lamp over. Then {he} went to sleep like nothing happened.",
    effects: [{ stat: "happiness", d: [0, 3] }, { rel: [1, 3] }],
  },
  {
    id: "pets-viral",
    tag: "Pets",
    emoji: "📸",
    npc: "pet",
    minAge: 13,
    cooldown: 8,
    weight: 3,
    text: "I posted a photo of {npc} looking extremely judgmental. It went viral. {He} has more fans than I do.",
    effects: [{ followers: [200, 5000] }, { stat: "happiness", d: [3, 6] }],
  },
  {
    id: "pets-neighbor-complaint",
    tag: "Pets",
    title: "THE NEIGHBORS",
    emoji: "🏘️",
    npc: "pet",
    minAge: 18,
    cooldown: 5,
    weight: 6,
    when: ({ npc }) => !!npc && !!npc.meta.exotic,
    text: "My neighbor knocked on the door to \"discuss\" {npc} the {role}. Apparently {he} has been staring at their kids through the fence.",
    choices: [
      { label: "Apologize, build a taller fence ($3,000)", emoji: "🧱", when: ({ p }) => p.money >= 3000, outcomes: [{ text: "I built a taller fence. {npc} now stares at the fence. Progress.", effects: [{ money: -3000 }, { hidden: "karma", d: 1 }] }] },
      { label: "Deny everything", emoji: "🙅", outcomes: [{ weight: 2, text: "I said I've never heard of {npc}. {npc} roared in the background. Awkward.", effects: [{ hidden: "karma", d: -1 }] }, { weight: 1, text: "The neighbor called animal control. I paid a fine and a lecture.", tone: "bad", effects: [{ money: -1500 }] }] },
    ],
  },
  {
    id: "pets-old-age",
    tag: "Pets",
    emoji: "🧓",
    npc: "pet",
    minAge: 6,
    cooldown: 6,
    weight: 4,
    when: ({ npc }) => !!npc && npc.age >= num(npc.meta.lifespan, 12) * 0.7,
    text: "{npc} is getting old. {He} sleeps most of the day and snores like a lawnmower. I've never loved anything more.",
    effects: [{ rel: [3, 6] }, { stat: "happiness", d: [1, 3] }],
  },
]);
