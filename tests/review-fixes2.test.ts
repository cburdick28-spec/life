import { describe, expect, it } from "vitest";
import { createLife } from "@/engine/game";
import { consequence } from "@/systems/clutch";
import { retireAthlete } from "@/systems/fame";

describe("review fixes (clutch)", () => {
  it("no clutch reward after the player left the club, and retiring clears pending clutch popups", () => {
    const s = createLife({ seed: 7 } as never);
    const v = { kind: "title", stake: "flip", sport: "soccer", team: "Nowhere FC", league: "es-1", tier: 1 };
    expect(consequence(s, v as never, true)).toBe("none");
    s.queue.push({ uid: "x", eventId: "clutch-moment", vars: v });
    s.player.career = { track: "athlete", title: "Pro", company: "Nowhere FC", salary: 1, meta: { seasons: 1 }, performance: 50 } as never;
    retireAthlete(s);
    expect(s.queue.some((e) => e.eventId === "clutch-moment")).toBe(false);
  });
});
