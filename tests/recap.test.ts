// Life Story timeline + birthday Year in review helpers (src/lib/timeline.ts).
import { describe, expect, it } from "vitest";
import { ageUp, createLife, step } from "@/engine/game";
import type { GameState } from "@/engine/types";
import { buildTimeline, classify, filterTimeline, leadEmoji, lifeChapters, makeRecap, MINOR_PER_YEAR, statSnap, yearDeltas, yearScore } from "@/lib/timeline";

function withLog(log: GameState["log"]): GameState {
  const s = createLife({ seed: 42 });
  s.log = log;
  return s;
}

describe("classify / leadEmoji", () => {
  it("sorts lines into love, work, money and drama", () => {
    expect(classify("I got married at a 24-hour chapel.")).toContain("love");
    expect(classify("💼 I got hired as a Barista at Bean There!")).toContain("work");
    expect(classify("I won the lottery!")).toContain("money");
    expect(classify("⛓️ I was sentenced to 4 years in prison.")).toContain("drama");
    expect(classify("I ate a sandwich.")).toEqual([]);
    expect(classify("A stranger handed me an envelope.", 5000)).toEqual(["money"]);
  });

  it("splits a leading emoji (incl. ZWJ / variation selectors) off the text", () => {
    expect(leadEmoji("🎓 I graduated!")).toEqual({ emoji: "🎓", text: "I graduated!" });
    expect(leadEmoji("⛓️ Locked up.")).toEqual({ emoji: "⛓️", text: "Locked up." });
    expect(leadEmoji("No emoji here").emoji).toBe("");
  });
});

describe("buildTimeline", () => {
  it("keeps every major entry and at most a few good/bad lines per year, in journal order", () => {
    const entries = [
      { text: "Boring neutral line", tone: "neutral" as const },
      { text: "🎓 I graduated from high school!", tone: "major" as const },
      ...Array.from({ length: 6 }, (_, i) => ({ text: `I won $${i + 1},000 in a bet`, tone: "good" as const, money: (i + 1) * 1000 })),
      { text: "I stubbed my toe and the money is gone", tone: "bad" as const, deltas: { health: -12 } },
    ];
    const s = withLog([{ age: 18, year: 2040, entries }]);
    s.assets = [];
    s.player.criminalRecord = [];
    const tl = buildTimeline(s);
    expect(tl).toHaveLength(1);
    const items = tl[0].items;
    expect(items[0]).toMatchObject({ emoji: "🎓", text: "I graduated from high school!", milestone: true });
    expect(items.filter((i) => !i.milestone).length).toBe(MINOR_PER_YEAR);
    expect(items.some((i) => i.text === "Boring neutral line")).toBe(false);
  });

  it("adds houses, prison sentences and death that the journal didn't spell out", () => {
    const s = withLog([{ age: 0, year: 2000, entries: [{ text: "I was born.", tone: "major" }] }]);
    s.player.birthYear = 2000;
    s.player.age = 40;
    s.assets = [{ id: "h", kind: "house", name: "Lake Cottage", emoji: "🏡", purchasePrice: 1, value: 1, condition: 90, yearBought: 2030, meta: {} }];
    s.player.criminalRecord = [
      { crime: "shoplifting", age: 20, sentence: 0 },
      { crime: "grand theft", age: 25, sentence: 3 },
    ];
    s.dead = { age: 40, year: 2040, cause: "a falling piano" } as GameState["dead"];
    const tl = buildTimeline(s);
    expect(tl.map((a) => a.age)).toEqual([0, 25, 30, 40]);
    expect(tl.find((a) => a.age === 30)!.items[0]).toMatchObject({ emoji: "🏡", cats: ["money"], milestone: true });
    expect(tl.find((a) => a.age === 25)!.items[0].text).toMatch(/3 years for grand theft/);
    expect(tl.find((a) => a.age === 40)!.items[0].text).toMatch(/falling piano/);
  });

  it("filters by category and drops empty ages", () => {
    const s = withLog([
      { age: 20, year: 2020, entries: [{ text: "We got married!", tone: "major" }] },
      { age: 21, year: 2021, entries: [{ text: "💼 I got hired as a clerk!", tone: "major" }] },
    ]);
    s.assets = [];
    s.player.criminalRecord = [];
    const tl = buildTimeline(s);
    expect(filterTimeline(tl, "all")).toBe(tl);
    expect(filterTimeline(tl, "love").map((a) => a.age)).toEqual([20]);
    expect(filterTimeline(tl, "work").map((a) => a.age)).toEqual([21]);
    expect(filterTimeline(tl, "drama")).toEqual([]);
  });

  it("summarises chapters up to the current age", () => {
    const s = withLog([
      { age: 0, year: 2000, entries: [{ text: "I was born.", tone: "major" }] },
      { age: 15, year: 2015, entries: [{ text: "My first kiss!", tone: "good", deltas: { happiness: 9 } }] },
      { age: 24, year: 2024, entries: [{ text: "🎓 I graduated!", tone: "major" }] },
    ]);
    s.assets = [];
    s.player.criminalRecord = [];
    const ch = lifeChapters(buildTimeline(s), 26);
    expect(ch.map((c) => c.id)).toEqual(["childhood", "teens", "20s"]);
    expect(ch[2]).toMatchObject({ from: 20, to: 26, count: 1, milestones: 1 });
    expect(ch[2].highlight?.text).toBe("I graduated!");
    expect(ch[1].highlight?.text).toBe("My first kiss!");
  });

  it("works on real simulated lives without throwing", () => {
    let s = createLife({ seed: 9 });
    for (let i = 0; i < 40 && !s.dead; i++) {
      s = step(s, (d) => {
        d.queue = [];
        ageUp(d);
      });
    }
    const tl = buildTimeline(s);
    expect(tl.length).toBeGreaterThan(0);
    for (let i = 1; i < tl.length; i++) expect(tl[i].age).toBeGreaterThan(tl[i - 1].age);
    expect(lifeChapters(tl, s.player.age).length).toBeGreaterThan(0);
  });
});

describe("year in review", () => {
  const base = { age: 30, happiness: 50, health: 60, smarts: 70, looks: 40, stress: 30, money: 1000, netWorth: 1000 };

  it("reports only non-zero deltas, with stress going down counted as good", () => {
    const d = yearDeltas(base, { ...base, age: 31, happiness: 58, health: 55, stress: 20, money: 3000, netWorth: 3000 });
    expect(d.map((x) => x.key)).toEqual(["happiness", "health", "stress", "money"]);
    expect(d.find((x) => x.key === "stress")).toMatchObject({ d: -10, good: true });
    expect(d.find((x) => x.key === "health")).toMatchObject({ d: -5, good: false });
  });

  it("shows net worth only when it moved differently from the bank", () => {
    const d = yearDeltas(base, { ...base, money: 500, netWorth: 250_000 });
    expect(d.map((x) => x.key)).toEqual(["money", "netWorth"]);
  });

  it("headlines good, bad and quiet years", () => {
    expect(makeRecap(base, { ...base, age: 31 })).toMatchObject({ age: 31, headline: "A quiet year", deltas: [] });
    expect(makeRecap(base, { ...base, age: 31, happiness: 70, health: 70 }).headline).toBe("Banner year");
    expect(makeRecap(base, { ...base, age: 31, happiness: 30, health: 40 }).headline).toBe("Brutal year");
    expect(yearScore(yearDeltas(base, { ...base, money: 1_000_000, netWorth: 1_000_000 }))).toBeLessThanOrEqual(8);
  });

  it("statSnap reads the live player", () => {
    const s = createLife({ seed: 5 });
    const a = statSnap(s);
    const next = step(s, (d) => void (d.player.stats.happiness = Math.max(0, d.player.stats.happiness - 10)));
    const r = makeRecap(a, statSnap(next));
    expect(r.deltas.find((x) => x.key === "happiness")?.good).toBe(false);
  });
});

describe("timeline ordering", () => {
  it("keeps the death line last in its year", () => {
    const s = withLog([{ age: 90, year: 2090, entries: [{ text: "I died from old age.", tone: "major" }, { text: "🏆 Achievement unlocked: Still Here", tone: "major" }] }]);
    s.assets = [];
    s.player.criminalRecord = [];
    s.dead = { age: 90, year: 2090, cause: "old age" } as GameState["dead"];
    const items = buildTimeline(s)[0].items;
    expect(items).toHaveLength(2);
    expect(items[1]).toMatchObject({ emoji: "🪦", text: "I died from old age." });
    expect(classify("Nobody in this house has had a quiet day")).not.toContain("money");
  });
});
