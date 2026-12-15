"use client";
// Licenses: driver's test (quiz minigame), motorcycle, boating, pilot.
import { Btn, Pill, Section, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { counter, fmtMoney } from "@/engine/core";
import { costOf } from "@/engine/systems/activities";
import { activeTest } from "@/engine/systems/drivingTest";
import DrivingTest from "@/components/minigames/DrivingTest";
import { ActRows, Fx, Hero } from "./kit";

export default function Licenses({ s, act }: PanelProps) {
  const p = s.player;
  const test = activeTest(s);
  const start = actionState(s, "lic-driver-start");
  const fee = costOf(s, "lic-driver-start");
  const attempts = counter(s, "driverAttempts");
  const last = typeof p.flags.drivingLastScore === "string" ? p.flags.drivingLastScore : null;
  const owned = [
    p.driversLicense && "🚗 Driver",
    p.flags.motoLicense && "🏍️ Motorcycle",
    p.flags.boatLicense && "🚤 Boating",
    p.flags.pilotLicense && "🛩️ Pilot",
  ].filter(Boolean) as string[];
  return (
    <div>
      <Fx />
      <Hero emoji="🪪" title="Licenses">
        {owned.length ? (
          <div className="flex flex-wrap gap-1">
            {owned.map((o) => (
              <Pill key={o} tone="good">
                {o}
              </Pill>
            ))}
          </div>
        ) : (
          "No licenses yet."
        )}
      </Hero>

      <Section title="Driver's license">
        {p.driversLicense ? (
          <div className="flex items-center gap-3 p-3">
            <span className="text-3xl">🚗</span>
            <div className="flex-1">
              <div className="font-bold">Licensed driver</div>
              <div className="text-xs text-white/50">{attempts > 1 ? `Passed on attempt #${attempts}.` : "Passed on the first try."}</div>
            </div>
            <Pill tone="good">✓</Pill>
          </div>
        ) : test.length ? (
          <div className="p-2">
            <DrivingTest key={test.join(",")} s={s} act={act} />
          </div>
        ) : (
          <div className="p-3">
            <div className="mb-3 flex flex-wrap gap-1">
              <Pill tone={fee > 0 ? "gold" : "good"}>{fee > 0 ? `Retake ${fmtMoney(fee)}` : "First try free"}</Pill>
              <Pill>5 questions · pass with 4</Pill>
              {last ? <Pill tone="bad">Last score {last}</Pill> : null}
            </div>
            <Btn full disabled={!start.ok} onClick={() => act((d) => runAction(d, "lic-driver-start"))}>
              {start.ok ? (attempts ? "Retake the test" : "Take the driver's test") : start.reason}
            </Btn>
          </div>
        )}
      </Section>

      <ActRows s={s} act={act} group="licenses" title="Other licenses" />
    </div>
  );
}
