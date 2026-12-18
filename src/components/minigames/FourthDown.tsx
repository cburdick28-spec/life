"use client";
// Fourth & goal: read the (sometimes lying) pre-snap look, call a play, then time the snap.
// The engine re-judges the same inputs with fourthDownResult(), so this component is only the show.
import { useEffect, useMemo, useState } from "react";
import { Pill, cx } from "@/components/ui";
import { DEFENSES, PLAYS, fdSpeed, fdZone, fourthDownResult, fourthDownSetup, type ClutchSpec } from "@/systems/clutch";
import { ClutchResult, Meter, TapButton, useKeys, useSweep } from "./clutchKit";

const YARD = 24;
const GOAL_X = 250;
/** defender spots (relative: x yards past the ball toward the end zone, y lane 0..1) per defense */
const FORMATIONS: Record<string, [number, number][]> = {
  blitz: [[0.6, 0.2], [0.6, 0.32], [0.6, 0.44], [0.6, 0.56], [0.6, 0.68], [0.6, 0.8], [1.2, 0.38], [1.2, 0.62]],
  zone: [[0.6, 0.35], [0.6, 0.5], [0.6, 0.65], [2.6, 0.12], [2.6, 0.38], [2.6, 0.62], [2.6, 0.88], [1.6, 0.5]],
  man: [[0.6, 0.38], [0.6, 0.5], [0.6, 0.62], [1, 0.08], [1, 0.92], [1.2, 0.24], [1.2, 0.76], [2.4, 0.5]],
  spy: [[0.6, 0.36], [0.6, 0.5], [0.6, 0.64], [1.4, 0.5], [2.4, 0.18], [2.4, 0.82], [2.6, 0.5], [1, 0.1]],
};

export default function FourthDown({ spec, onDone }: { spec: ClutchSpec; onDone: (input: number[]) => void }) {
  const setup = useMemo(() => fourthDownSetup(spec.seed), [spec.seed]);
  const [phase, setPhase] = useState<"call" | "snap" | "play" | "done">("call");
  const [play, setPlay] = useState(0);
  const [snap, setSnap] = useState(0.5);
  const [pos, ref] = useSweep(fdSpeed(spec.rating, spec.final), phase === "snap");
  const zone = fdZone(spec.rating);
  const res = useMemo(() => (phase === "play" || phase === "done" ? fourthDownResult(spec.seed, spec.rating, spec.opp, play, snap) : null), [phase, spec, play, snap]);

  useEffect(() => {
    if (phase !== "play") return;
    const t = setTimeout(() => setPhase("done"), 1100);
    return () => clearTimeout(t);
  }, [phase]);

  const call = (i: number) => {
    setPlay(i);
    setPhase("snap");
  };
  const hike = () => {
    setSnap(ref.current);
    setPhase("play");
  };
  useKeys(phase === "call" || phase === "snap", (k) => {
    if (phase === "call" && ["1", "2", "3", "4"].includes(k)) call(Number(k) - 1);
    else if (phase === "snap" && (k === "Space" || k === "Enter")) hike();
  });

  const shown = res ? DEFENSES[setup.defense] : DEFENSES[setup.hint];
  const ballX = GOAL_X - setup.dist * YARD;
  const endX = res ? (res.score ? GOAL_X + 26 : ballX + YARD * 0.4) : ballX;
  const endY = res && PLAYS[play].id === "pass" ? 26 : res && PLAYS[play].id === "option" ? 122 : 75;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
        <Pill tone="gold">🏈 Me {spec.rating}</Pill>
        <Pill tone="neutral">🛡️ Defense {spec.opp}</Pill>
        <Pill tone="bad">4th & goal from the {setup.dist}</Pill>
      </div>

      <svg viewBox="0 0 320 150" className="w-full rounded-2xl bg-gradient-to-r from-green-800 to-green-700" aria-label={`Field. Defense: ${shown.label}`}>
        <rect x={GOAL_X} y="0" width={320 - GOAL_X} height="150" fill="rgba(244,114,182,.35)" />
        <text x={GOAL_X + 35} y="80" textAnchor="middle" fill="rgba(255,255,255,.35)" fontSize="13" fontWeight="900" transform={`rotate(90 ${GOAL_X + 35} 75)`}>
          END ZONE
        </text>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((y) => (
          <line key={y} x1={GOAL_X - y * YARD} y1="0" x2={GOAL_X - y * YARD} y2="150" stroke="rgba(255,255,255,.18)" />
        ))}
        <line x1={GOAL_X} y1="0" x2={GOAL_X} y2="150" stroke="white" strokeWidth="3" />
        {/* offense */}
        {[0.3, 0.4, 0.5, 0.6, 0.7].map((y) => (
          <circle key={y} cx={ballX - 10} cy={y * 150} r="6" fill="none" stroke="#fde68a" strokeWidth="2.5" />
        ))}
        {/* defense */}
        {(FORMATIONS[shown.id] ?? FORMATIONS.blitz).map(([dx, y], i) => (
          <text
            key={i}
            x={ballX + dx * YARD}
            y={y * 150 + 5}
            textAnchor="middle"
            fontSize="15"
            fontWeight="900"
            fill={res ? "#fb7185" : "rgba(251,113,133,.75)"}
            style={{ transition: "all .4s ease" }}
          >
            ✕
          </text>
        ))}
        {/* ball */}
        <g style={{ transform: `translate(${phase === "play" || phase === "done" ? endX : ballX}px, ${phase === "play" || phase === "done" ? endY : 75}px)`, transition: "transform .8s cubic-bezier(.3,.7,.3,1)" }}>
          <ellipse rx="8" ry="5" fill="#92400e" stroke="white" strokeWidth="1" />
          <line x1="-3" y1="0" x2="3" y2="0" stroke="white" strokeWidth="1" />
        </g>
      </svg>

      {phase === "call" ? (
        <>
          <div className="rounded-xl bg-white/5 px-3 py-2 text-sm">
            <span className="font-bold text-amber-200">Pre-snap look:</span> {DEFENSES[setup.hint].label}. <span className="text-white/50">{DEFENSES[setup.hint].blurb}. Defenses disguise things, so trust it about two times in three.</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {PLAYS.map((pl, i) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => call(i)}
                className="min-h-16 rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-left transition hover:bg-white/10 active:scale-[0.98]"
              >
                <div className="font-bold">
                  {pl.emoji} {pl.label} <span className="text-xs text-white/30">{i + 1}</span>
                </div>
                <div className="text-xs text-white/50">{pl.blurb}</div>
              </button>
            ))}
          </div>
        </>
      ) : null}

      {phase === "snap" ? (
        <div className="space-y-2">
          <p className="text-center text-sm text-white/70">
            {PLAYS[play].emoji} {PLAYS[play].label}. Snap it when the marker hits the green.
          </p>
          <Meter pos={pos} center={0.5} zone={zone} soft={zone * 2.2} label="Snap timing" />
          <TapButton onTap={hike}>HUT! (Space)</TapButton>
        </div>
      ) : null}

      {phase === "play" ? <p className="text-center text-sm font-bold text-white/70" aria-live="polite">Bodies everywhere…</p> : null}

      {phase === "done" && res ? (
        <>
          <p className={cx("text-center text-xs text-white/55")}>
            They were really in {DEFENSES[res.setup.defense].label.toLowerCase()}. Timing: {res.timing}. My look was worth {Math.round(res.odds * 100)}%.
          </p>
          <ClutchResult
            ok={res.score}
            title={res.score ? "TOUCHDOWN!" : "STOPPED SHORT"}
            text={res.score ? "I spiked the ball so hard it may still be bouncing." : "A pile of very large people said no."}
            onContinue={() => onDone([play, snap])}
          />
        </>
      ) : null}
    </div>
  );
}
