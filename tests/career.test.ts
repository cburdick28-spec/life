// Careers builder tests: education, jobs, special careers and their edge cases.
import { describe, expect, it } from "vitest";
import { createLife } from "@/engine/game";
import { actionState, runAction } from "@/engine/actions";
import { autoResolve, resolveChoice } from "@/engine/events";
import { ACTIONS, YEARLY } from "@/engine/registry";
import { counter, hooks } from "@/engine/core";
import type { GameState } from "@/engine/types";
import {
  applyCommunityCollege,
  applyGradSchool,
  applyUniversity,
  hasBachelor,
  hasDegree,
  inK12,
  isStudent,
  schoolNpcs,
} from "@/systems/education";
import {
  JOBS,
  TRACKS,
  applyForJob,
  hireChance,
  hireJob,
  jobById,
  jobReason,
  retire,
  workNpcs,
} from "@/systems/career";
import { reigningMonarchs } from "@/systems/royalty";
import { sendToPrison } from "@/systems/prison";

const sys = (id: string) => {
  const y = YEARLY.find((x) => x.id === id);
  if (!y) throw new Error(`no yearly ${id}`);
  return y;
};
/** Advance one year running only one yearly system (deterministic, no random events). */
function tick(s: GameState, ...ids: string[]) {
  s.player.age += 1;
  s.year += 1;
  s.yearCounters = {};
  for (const id of ids) sys(id).run(s);
}
function fresh(seed = 7, opts: Parameters<typeof createLife>[0] = {}): GameState {
  const s = createLife({ seed, country: "us", ...opts });
  s.player.flags.immortal = true;
  return s;
}
function adult(seed = 7, age = 22): GameState {
  const s = fresh(seed);
  s.player.age = age;
  s.player.education.stage = "done";
  s.player.education.highSchoolGrad = true;
  return s;
}
/** Retry an action until a predicate holds (resets per-year limits between tries). */
function until(s: GameState, run: () => void, ok: () => boolean, tries = 60) {
  for (let i = 0; i < tries && !ok(); i++) {
    s.yearCounters = {};
    s.queue = [];
    run();
  }
  return ok();
}
function logText(s: GameState) {
  return s.log.flatMap((y) => y.entries.map((e) => e.text)).join("\n");
}

describe("education", () => {
  it("moves through school stages by age and graduates at 18", () => {
    const s = fresh(11);
    const seen: Record<number, string> = {};
    for (let a = 1; a <= 18; a++) {
      tick(s, "education");
      seen[s.player.age] = s.player.education.stage;
    }
    expect(seen[2]).toBe("none");
    expect(seen[3]).toBe("preschool");
    expect(seen[4]).toBe("preschool");
    expect(seen[5]).toBe("elementary");
    expect(seen[10]).toBe("elementary");
    expect(seen[11]).toBe("middle");
    expect(seen[14]).toBe("high");
    expect(seen[17]).toBe("high");
    expect(seen[18]).toBe("done");
    expect(s.player.education.highSchoolGrad).toBe(true);
    // classmates/teachers removed after graduation
    expect(schoolNpcs(s).length).toBe(0);
  });

  it("spawns classmates and teachers while in school", () => {
    const s = fresh(12);
    for (let a = 1; a <= 6; a++) tick(s, "education");
    const roles = Object.values(s.people).map((n) => n.role);
    expect(roles).toContain("classmate");
    expect(roles).toContain("teacher");
  });

  it("babies are not in school and can't take school actions", () => {
    const s = fresh(13);
    tick(s, "education");
    expect(s.player.education.stage).toBe("none");
    expect(actionState(s, "edu-study").ok).toBe(false);
    expect(actionState(s, "job-apply").ok).toBe(false);
    expect(actionState(s, "gig-do").ok).toBe(false);
  });

  it("dropping out without parents works, and the GED restores eligibility", () => {
    const s = fresh(14);
    for (let a = 1; a <= 15; a++) tick(s, "education");
    for (const n of Object.values(s.people)) if (["mother", "father", "stepmother", "stepfather"].includes(n.role)) n.alive = false;
    runAction(s, "edu-dropout");
    expect(s.player.education.dropout).toBe(true);
    expect(inK12(s.player)).toBe(false);
    tick(s, "education");
    expect(s.player.education.stage).toBe("done");
    s.player.age = 18;
    s.player.money = 10_000;
    s.player.stats.smarts = 100;
    expect(until(s, () => runAction(s, "edu-ged"), () => s.player.education.highSchoolGrad)).toBe(true);
    expect(actionState(s, "edu-apply-uni").ok).toBe(true);
  });

  it("university takes 4 years, gives a BS, and charges loans (free where freeUni)", () => {
    const s = adult(21, 18);
    s.player.stats.smarts = 100;
    s.player.education.grades = 60;
    expect(until(s, () => applyUniversity(s, "cs", "loans"), () => isStudent(s.player))).toBe(true);
    expect(s.player.education.major).toBe("Computer Science");
    for (let i = 0; i < 4; i++) tick(s, "education");
    expect(hasDegree(s.player, "BS:Computer Science")).toBe(true);
    expect(hasBachelor(s.player)).toBe(true);
    expect(isStudent(s.player)).toBe(false);
    if (!s.player.education.scholarship) expect(s.player.education.studentLoans).toBeGreaterThan(0);

    const de = adult(22, 18);
    de.player.country = "de";
    de.player.stats.smarts = 100;
    expect(until(de, () => applyUniversity(de, "bio"), () => isStudent(de.player))).toBe(true);
    for (let i = 0; i < 4; i++) tick(de, "education");
    expect(hasDegree(de.player, "BS:Biology")).toBe(true);
    expect(de.player.education.studentLoans).toBe(0);
  });

  it("grad school: medical school gives an MD after 4 years; majors gate programs", () => {
    const s = adult(23, 22);
    s.player.education.degrees = ["BA:History"];
    s.player.stats.smarts = 100;
    expect(actionState(s, "edu-apply-grad").ok).toBe(true); // law is open
    applyGradSchool(s, "medical");
    expect(isStudent(s.player)).toBe(false); // History can't do medicine
    s.player.education.degrees = ["BS:Biology"];
    expect(until(s, () => applyGradSchool(s, "medical"), () => isStudent(s.player))).toBe(true);
    for (let i = 0; i < 4; i++) tick(s, "education");
    expect(hasDegree(s.player, "MD")).toBe(true);
  });

  it("community college gives an associate degree in 2 years", () => {
    const s = adult(24, 18);
    applyCommunityCollege(s, "hygiene");
    expect(isStudent(s.player)).toBe(true);
    tick(s, "education");
    tick(s, "education");
    expect(s.player.education.degrees).toContain("AS:Dental Hygiene");
    expect(jobReason(s, jobById("hygienist")!)).toBe(false);
  });

  it("school pauses in prison (no graduation, no crash)", () => {
    const s = fresh(25);
    for (let a = 1; a <= 16; a++) tick(s, "education");
    sendToPrison(s, 3, "theft");
    expect(s.player.prison).toBeTruthy();
    const before = s.player.education.highSchoolGrad;
    tick(s, "education");
    tick(s, "education");
    expect(s.player.education.highSchoolGrad).toBe(before);
  });
});

describe("jobs", () => {
  it("has 60+ full-time jobs with 3-6 rung ladders", () => {
    expect(JOBS.length).toBeGreaterThanOrEqual(60);
    for (const j of JOBS) {
      expect(j.ladder.length).toBeGreaterThanOrEqual(3);
      expect(j.ladder.length).toBeLessThanOrEqual(6);
      for (const r of j.ladder) expect(r.pay[0]).toBeLessThanOrEqual(r.pay[1]);
    }
    expect(new Set(JOBS.map((j) => j.id)).size).toBe(JOBS.length);
  });

  it("degrees gate jobs", () => {
    const s = adult(31);
    const doctor = jobById("doctor")!;
    expect(jobReason(s, doctor)).toMatch(/MD/);
    s.player.education.degrees = ["BS:Biology", "MD"];
    s.player.stats.smarts = 90;
    expect(jobReason(s, doctor)).toBe(false);
  });

  it("applying queues an interview with odds, and a good interview hires", () => {
    const s = adult(32);
    s.player.stats.smarts = 90;
    const ok = until(
      s,
      () => {
        expect(applyForJob(s, "cashier")).toBe(true);
        expect(s.queue[0]?.eventId).toBe("job-interview");
        s.queue[0].vars.pct = 100;
        resolveChoice(s, 0);
      },
      () => s.player.career?.jobId === "cashier",
      10,
    );
    expect(ok).toBe(true);
    expect(s.player.career!.title).toBe("Cashier");
    expect(workNpcs(s).some((n) => n.role === "boss")).toBe(true);
  });

  it("criminal records hurt odds and block background-check jobs", () => {
    const s = adult(33);
    const cashier = jobById("cashier")!;
    const clean = hireChance(s, cashier);
    s.player.criminalRecord.push({ crime: "armed robbery", age: 20, sentence: 4 });
    expect(hireChance(s, cashier)).toBeLessThan(clean);
    expect(jobReason(s, jobById("police")!)).toMatch(/felony/i);
  });

  it("pays salary after tax, counts years, raises and promotes high performers", () => {
    const s = adult(34);
    hireJob(s, "swe", "Test Labs");
    const c = s.player.career!;
    const startSalary = c.salary;
    const money0 = s.player.money;
    for (let i = 0; i < 12; i++) {
      s.player.career!.performance = 100;
      tick(s, "career");
    }
    expect(s.player.money).toBeGreaterThan(money0);
    expect(counter(s, "yearsWorked")).toBe(12);
    expect(counter(s, "promotions")).toBeGreaterThan(0);
    expect(s.player.career!.level).toBeGreaterThan(0);
    expect(s.player.career!.salary).toBeGreaterThan(startSalary);
    expect(logText(s)).not.toMatch(/undefined|NaN/);
  });

  it("fires terrible performers", () => {
    const s = adult(35);
    hireJob(s, "janitor");
    for (let i = 0; i < 30 && s.player.career; i++) {
      s.player.career.performance = 0;
      tick(s, "career");
    }
    expect(s.player.career).toBeNull();
    expect(counter(s, "fired")).toBe(1);
    expect(workNpcs(s).length).toBe(0);
  });

  it("retirement pays a pension yearly when tenure and performance are good", () => {
    const s = adult(36, 60);
    hireJob(s, "accountant");
    s.player.career!.yearsTotal = 25;
    s.player.career!.performance = 80;
    const pension = retire(s);
    expect(pension).toBeGreaterThan(0);
    expect(s.player.retired).toBe(true);
    expect(s.player.career).toBeNull();
    const m = s.player.money;
    tick(s, "career");
    expect(s.player.money).toBeGreaterThan(m);
  });

  it("prison costs the job and blocks applications", () => {
    const s = adult(37);
    hireJob(s, "cashier");
    sendToPrison(s, 2, "theft");
    expect(s.player.career).toBeNull();
    tick(s, "career");
    expect(workNpcs(s).length).toBe(0);
    expect(jobReason(s, jobById("cashier")!)).toBeTruthy();
    expect(actionState(s, "job-apply").ok).toBe(false);
    expect(actionState(s, "pt-apply").ok).toBe(false);
  });

  it("handles heir careers it didn't create (jobId 'inherited')", () => {
    const s = adult(38, 30);
    s.player.career = { jobId: "inherited", title: "Plumber", company: "Local Company", salary: 40_000, level: 1, performance: 90, yearsInRole: 1, yearsTotal: 1, partTime: false, meta: {} };
    for (let i = 0; i < 6; i++) {
      if (s.player.career) s.player.career.performance = 90;
      tick(s, "career");
    }
    expect(s.player.career).toBeTruthy();
    // a matching legacy title is migrated onto the real ladder (Plumber → plumber job), so it keeps climbing
    expect(jobById(s.player.career!.jobId)).toBeTruthy();
    expect(s.player.career!.level).toBeGreaterThanOrEqual(1);
    expect(logText(s)).not.toMatch(/undefined|NaN/);
  });

  it("part-time jobs and freelance gigs work for teens", () => {
    const s = fresh(39);
    s.player.age = 15;
    s.player.education.stage = "high";
    expect(until(s, () => runAction(s, "pt-apply"), () => !!s.player.career?.partTime)).toBe(true);
    const m = s.player.money;
    tick(s, "career");
    expect(s.player.money).toBeGreaterThan(m);
    const s2 = fresh(40);
    s2.player.age = 13;
    expect(until(s2, () => runAction(s2, "gig-do", undefined, { gig: "gig-lawn", rate: "low" }), () => s2.player.money > 0)).toBe(true);
  });

  it("survives the player dying mid-career", () => {
    const s = adult(41);
    hireJob(s, "lawyer");
    delete s.player.flags.immortal;
    hooks.kill(s, "testing");
    expect(s.player.alive).toBe(false);
    expect(() => tick(s, "education", "career", "politics", "royalty", "fame")).not.toThrow();
  });
});

describe("special careers (all free, all reachable)", () => {
  it("registers every promised track", () => {
    for (const id of ["actor", "musician", "model", "influencer", "athlete", "politics", "astronaut", "military", "hustle"]) expect(TRACKS[id]).toBeTruthy();
  });

  it("actor: agent → audition → credits", () => {
    const s = adult(51, 20);
    s.player.flags.skillActing = 100;
    s.player.stats.looks = 100;
    expect(until(s, () => runAction(s, "fame-actor-start"), () => s.player.career?.track === "actor")).toBe(true);
    until(s, () => runAction(s, "actor-audition", undefined, { kind: "commercial" }), () => Number(s.player.career?.meta.credits) > 0);
    expect(Number(s.player.career!.meta.credits)).toBeGreaterThan(0);
    tick(s, "career", "fame");
    expect(counter(s, "yearsWorked")).toBe(1);
  });

  it("musician, model and influencer can start", () => {
    const a = adult(52, 20);
    a.player.flags.skillMusic = 60;
    runAction(a, "fame-music-start", undefined, { mode: "band" });
    expect(a.player.career?.track).toBe("musician");
    expect(String(a.player.career?.meta.band)).not.toBe("");

    const b = adult(53, 20);
    b.player.stats.looks = 100;
    expect(until(b, () => runAction(b, "fame-model-start"), () => b.player.career?.track === "model")).toBe(true);

    const c = adult(54, 20);
    c.player.fame.followers = 25_000;
    runAction(c, "fame-influencer-start");
    expect(c.player.career?.track).toBe("influencer");
  });

  it("star pay scales into the millions at max fame", () => {
    const s = adult(55, 30);
    s.player.flags.skillMusic = 100;
    runAction(s, "fame-music-start", undefined, { mode: "solo" });
    s.player.fame.fame = 100;
    const m = s.player.money;
    runAction(s, "music-tour");
    expect(s.player.money - m).toBeGreaterThan(5_000_000);
  });

  it("athlete: drafted from school sports, plays seasons, retires", () => {
    const s = adult(56, 19);
    s.player.hidden.athleticism = 95;
    s.player.stats.health = 95;
    s.player.flags.sportYears = 5;
    s.player.flags.mainSport = "basketball";
    expect(until(s, () => runAction(s, "fame-athlete-start", undefined, { sport: "basketball" }), () => s.player.career?.track === "athlete")).toBe(true);
    expect(s.player.career!.salary).toBeGreaterThan(400_000);
    for (let i = 0; i < 25 && s.player.career; i++) tick(s, "career", "fame");
    expect(s.player.career).toBeNull(); // retired by age 44 at the latest
    expect(s.player.flags.retiredAthlete).toBe(true);
    expect(logText(s)).not.toMatch(/undefined|NaN/);
  });

  it("politics: campaign → election → office with approval and term limits", () => {
    const s = adult(57, 30);
    s.player.hidden.charisma = 100;
    s.player.fame.fame = 100;
    s.player.money = 10_000_000;
    const won = until(
      s,
      () => {
        runAction(s, "pol-run", undefined, { office: "board", budget: 2 });
        tick(s, "politics");
      },
      () => s.player.career?.track === "politics",
      30,
    );
    expect(won).toBe(true);
    expect(s.player.career!.meta.office).toBe("board");
    for (let i = 0; i < 12 && s.player.career?.track === "politics"; i++) {
      s.player.career!.meta.approval = 95;
      tick(s, "career", "politics");
    }
    expect(Number(s.player.flags.termsAs_board)).toBeGreaterThanOrEqual(1);
    expect(s.player.flags.highestOffice).toBe(0);
  });

  it("astronaut: flight school → academy → interview → missions", () => {
    const s = adult(58, 24);
    s.player.education.degrees = ["BS:Physics"];
    s.player.stats.smarts = 100;
    s.player.stats.health = 100;
    s.player.hidden.athleticism = 100;
    s.player.money = 1_000_000;
    expect(until(s, () => runAction(s, "astro-next"), () => !!s.player.flags.astroPilot)).toBe(true);
    expect(until(s, () => runAction(s, "astro-next"), () => s.player.career?.track === "astronaut")).toBe(true);
    const c = s.player.career!;
    c.meta.fit = 100;
    c.meta.flight = 100;
    c.meta.tech = 100;
    tick(s, "career");
    tick(s, "career");
    expect(s.player.career!.meta.phase).toBe("graduate");
    // every interview question lists the correct answer first
    const joined = until(
      s,
      () => {
        runAction(s, "astro-reapply");
        if (s.queue.length) resolveChoice(s, 0);
      },
      () => s.player.career?.meta.phase === "agency",
      5,
    );
    expect(joined).toBe(true);
    expect(s.player.career!.title).toBe("Astronaut Candidate");
    runAction(s, "astro-mission");
    expect(logText(s)).toMatch(/Mission/);
  });

  it("military: enlist, rank, discharge with honors", () => {
    const s = adult(59, 20);
    s.player.stats.health = 90;
    expect(until(s, () => runAction(s, "mil-enlist", undefined, { branch: "navy" }), () => s.player.career?.track === "military")).toBe(true);
    expect(s.player.career!.title).toBe("Seaman Recruit");
    for (let i = 0; i < 5; i++) {
      s.player.career!.performance = 90;
      tick(s, "career");
      s.queue = [];
    }
    runAction(s, "mil-discharge");
    expect(s.player.career).toBeNull();
    expect(s.player.flags.veteran).toBe(true);
  });

  it("street hustle: start, work, grow rep", () => {
    const s = adult(60, 17);
    runAction(s, "hustle-start");
    expect(s.player.career?.track).toBe("hustle");
    for (let i = 0; i < 4; i++) runAction(s, "hustle-work", undefined, { hustle: "goods", spot: "market" });
    expect(Number(s.player.career!.meta.rep)).toBeGreaterThan(5);
    tick(s, "career");
    expect(counter(s, "yearsWorked")).toBe(1);
  });

  it("royalty: ascend when the reigning parents die, count years on the throne, abdicate", () => {
    const s = createLife({ seed: 61, royal: true });
    s.player.flags.immortal = true;
    expect(s.player.royalty).toBeTruthy();
    expect(reigningMonarchs(s).length).toBeGreaterThan(0);
    s.player.royalty!.heirRank = 1;
    s.player.age = 25;
    tick(s, "royalty");
    expect(s.player.royalty!.onThrone).toBe(false);
    for (const m of reigningMonarchs(s)) m.alive = false;
    tick(s, "royalty");
    expect(s.player.royalty!.onThrone).toBe(true);
    expect(s.player.royalty!.title === "King" || s.player.royalty!.title === "Queen").toBe(true);
    tick(s, "royalty");
    expect(counter(s, "yearsOnThrone")).toBeGreaterThanOrEqual(1);
    runAction(s, "royal-decree");
    runAction(s, "royal-abdicate");
    expect(s.player.royalty!.onThrone).toBe(false);
  });

  it("social media: accounts, posts and the yearly follower update", () => {
    const s = adult(62, 16);
    runAction(s, "sm-create", undefined, { platform: "loopr" });
    expect(s.player.flags.sm_loopr).toBe(true);
    runAction(s, "sm-post", undefined, { platform: "loopr", kind: "dance" });
    expect(counter(s, "posts")).toBe(1);
    autoResolve(s);
    expect(() => tick(s, "fame")).not.toThrow();
    expect(Number.isFinite(s.player.fame.followers)).toBe(true);
  });
});

describe("every careers action is safe at every age", () => {
  it("runs all my actions without NaN, undefined or unfilled templates", () => {
    const mine = ACTIONS.filter((a) => /^(edu|job|pt|gig|mil|astro|hustle|fame|actor|music|model|inf|ath|pol|royal|sm|lesson)-/.test(a.id));
    expect(mine.length).toBeGreaterThan(80);
    for (const [i, age] of [0, 4, 9, 13, 15, 18, 22, 35, 50, 75].entries()) {
      for (const royal of [false, true]) {
        const s = createLife({ seed: 900 + i, royal });
        s.player.flags.immortal = true;
        for (let a = 0; a < age; a++) tick(s, "education");
        s.player.money = 5_000_000;
        s.player.fame.followers = age >= 13 ? 200_000 : 0;
        for (const a of mine) {
          const npc = Object.values(s.people).find((n) => n.alive);
          for (const id of [undefined, npc?.id]) {
            if (!actionState(s, a.id, id).ok) continue;
            expect(() => runAction(s, a.id, id)).not.toThrow();
            autoResolve(s);
          }
        }
        tick(s, "education", "career", "politics", "royalty", "fame");
        autoResolve(s);
        const txt = logText(s);
        expect(txt).not.toMatch(/undefined|NaN/);
        expect(txt).not.toMatch(/\{(name|npc|npcfull|role|he|him|his|He|His|job|company|who|platform|band)\}/);
        expect(Number.isFinite(s.player.money)).toBe(true);
      }
    }
  });
});
