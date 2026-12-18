"use client";
// Penalty kick: pick a corner, then stop the power meter. The keeper's dive is seeded (and reads weaker
// players more often); the engine re-judges the same inputs with penaltyResult(), so this is only the show.
import { useEffect, useMemo, useState } from "react";
import { Pill, cx } from "@/components/ui";
import { PEN_SWEET, penSpeed, penZone, penaltyResult, type ClutchSpec, type PenaltyResult } from "@/systems/clutch";
import { ClutchResult, Meter, TapButton, useKeys, useSweep } from "./clutchKit";

const GX = [30, 290]; // posts
const GY = [30, 150]; // crossbar → ground
const COL_W = (GX[1] - GX[0]) / 3;
const zoneX = (col: number) => GX[0] + COL_W * col + COL_W / 2;
const zoneY = (row: number) => (row === 1 ? 60 : 120);
const ZONE_NAMES = [
  ["Low left", "Low middle", "Low right"],
  ["Top left", "Top middle", "Top right"],
];

const LINES: Record<PenaltyResult["outcome"], [string, string]> = {
  goal: ["GOAL!", "Net bulges. Keeper on the floor. Me, sprinting at a camera."],
  saved: ["SAVED", "The keeper got a glove to it. I will see that glove in my sleep."],
  over: ["OVER THE BAR", "Somewhere in row Z, a fan now owns a souvenir."],
  post: ["OFF THE POST", "That clang echoed through my whole body."],
};

export default function PenaltyKick({ spec, onDone }: { spec: ClutchSpec; onDone: (input: number[]) => void }) {
  const [phase, setPhase] = useState<"aim" | "power" | "shot" | "done">("aim");
  const [col, setCol] = useState(2);
  const [row, setRow] = useState(1);
  const [power, setPower] = useState(0);
  const [pos, ref] = useSweep(penSpeed(spec.rating, spec.final), phase === "power");
  const zone = penZone(spec.rating);
  const res = useMemo(() => (phase === "shot" || phase === "done" ? penaltyResult(spec.seed, spec.rating, spec.opp, { col, row, power }) : null), [phase, spec, col, row, power]);

  useEffect(() => {
    if (phase !== "shot") return;
    const t = setTimeout(() => setPhase("done"), 1100);
    return () => clearTimeout(t);
  }, [phase]);

  const strike = () => {
    setPower(ref.current);
    setPhase("shot");
  };
  useKeys(phase === "aim" || phase === "power", (k) => {
    if (phase === "aim") {
      if (k === "ArrowLeft") setCol((c) => Math.max(0, c - 1));
      else if (k === "ArrowRight") setCol((c) => Math.min(2, c + 1));
      else if (k === "ArrowUp") setRow(1);
      else if (k === "ArrowDown") setRow(0);
      else if (k === "Space" || k === "Enter") setPhase("power");
    } else if (k === "Space" || k === "Enter") strike();
  });

  // where the keeper and ball end up
  const flying = phase === "shot" || phase === "done";
  const kDx = res ? (res.keeperCol - 1) * 78 : 0;
  const kRot = res ? (res.keeperCol - 1) * 55 : 0;
  let ball = { x: 160, y: 178, s: 1 };
  if (res) {
    if (res.outcome === "over") ball = { x: zoneX(col), y: 8, s: 0.6 };
    else if (res.outcome === "post") ball = { x: col === 0 ? GX[0] + 4 : GX[1] - 4, y: 48, s: 0.65 };
    else if (res.outcome === "saved") ball = { x: 160 + kDx * (col === 1 ? 0 : 1.05), y: row === 1 ? 72 : 118, s: 0.65 };
    else ball = { x: zoneX(col), y: zoneY(row), s: 0.6 };
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
        <Pill tone="gold">⚽ Me {spec.rating}</Pill>
        <Pill tone="neutral">🧤 Keeper {spec.opp}</Pill>
        {spec.final ? <Pill tone="bad">Final pressure</Pill> : null}
      </div>

      <svg viewBox="0 0 320 190" className="w-full rounded-2xl bg-gradient-to-b from-emerald-900 to-emerald-700" aria-label="Goal">
        <defs>
          <pattern id="pk-net" width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M0 0L10 10M10 0L0 10" stroke="rgba(255,255,255,.18)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect x={GX[0]} y={GY[0]} width={GX[1] - GX[0]} height={GY[1] - GY[0]} fill="url(#pk-net)" />
        {[0, 1].map((r) =>
          [0, 1, 2].map((c) => {
            const sel = row === r && col === c && !flying;
            return (
              <rect
                key={`${r}${c}`}
                x={GX[0] + COL_W * c}
                y={r === 1 ? GY[0] : 90}
                width={COL_W}
                height={60}
                role="button"
                tabIndex={phase === "aim" ? 0 : -1}
                aria-label={`Aim ${ZONE_NAMES[r][c]}`}
                aria-pressed={sel}
                className={cx(phase === "aim" && "cursor-pointer")}
                fill={sel ? "rgba(251,191,36,.28)" : "transparent"}
                stroke={phase === "aim" ? "rgba(255,255,255,.15)" : "transparent"}
                strokeDasharray="4 4"
                onClick={() => {
                  if (phase !== "aim") return;
                  setCol(c);
                  setRow(r);
                  setPhase("power");
                }}
              />
            );
          }),
        )}
        {/* frame */}
        <path d={`M${GX[0]} ${GY[1]} V${GY[0]} H${GX[1]} V${GY[1]}`} fill="none" stroke="white" strokeWidth="5" strokeLinecap="round" />
        <line x1="0" y1={GY[1]} x2="320" y2={GY[1]} stroke="rgba(255,255,255,.5)" strokeWidth="2" />
        {/* aim crosshair */}
        {!flying ? <circle cx={zoneX(col)} cy={zoneY(row)} r="9" fill="none" stroke="#fbbf24" strokeWidth="2.5" className={phase === "power" ? "ls-glow" : undefined} /> : null}
        {/* keeper */}
        <g style={{ transform: `translate(${160 + kDx}px, ${res && res.keeperCol !== 1 ? 112 : 104}px) rotate(${kRot}deg)`, transition: "transform .55s cubic-bezier(.2,.8,.3,1)" }}>
          <rect x="-11" y="-14" width="22" height="34" rx="6" fill="#f472b6" />
          <circle cx="0" cy="-22" r="8" fill="#fde68a" />
          <rect x="-26" y="-16" width="15" height="6" rx="3" fill="#f472b6" />
          <rect x="11" y="-16" width="15" height="6" rx="3" fill="#f472b6" />
          <circle cx="-28" cy="-13" r="5" fill="#a3e635" />
          <circle cx="28" cy="-13" r="5" fill="#a3e635" />
          <rect x="-9" y="20" width="7" height="16" rx="3" fill="#1f2937" />
          <rect x="2" y="20" width="7" height="16" rx="3" fill="#1f2937" />
        </g>
        {/* ball */}
        <g style={{ transform: `translate(${ball.x}px, ${ball.y}px) scale(${ball.s})`, transition: "transform .5s ease-out" }}>
          <circle r="9" fill="white" stroke="#111" strokeWidth="1.5" />
          <path d="M0 -4 L4 -1 L2.5 4 L-2.5 4 L-4 -1 Z" fill="#111" />
        </g>
      </svg>

      {phase === "aim" ? (
        <p className="text-center text-sm text-white/70">
          Tap a spot in the goal (or arrows + Enter). <span className="text-white/45">Top corners beat even a correct dive, but only with a clean strike.</span>
        </p>
      ) : null}

      {phase === "power" ? (
        <div className="space-y-2">
          <Meter pos={pos} center={PEN_SWEET} zone={zone} soft={zone * 2.2} label="Power" />
          <div className="flex justify-between px-1 text-[11px] uppercase tracking-wider text-white/40">
            <span>Weak</span>
            <span>Clean</span>
            <span>Blasted</span>
          </div>
          <TapButton onTap={strike}>⚽ Strike! (Space)</TapButton>
          <button type="button" className="w-full text-xs text-white/40 underline" onClick={() => setPhase("aim")}>
            Change my spot
          </button>
        </div>
      ) : null}

      {phase === "shot" ? <p className="text-center text-sm font-bold text-white/70" aria-live="polite">The keeper moves…</p> : null}

      {phase === "done" && res ? (
        <ClutchResult ok={res.goal} title={LINES[res.outcome][0]} text={`${LINES[res.outcome][1]}${res.strike === "clean" ? "" : res.strike === "scuffed" ? " (I didn't quite catch it.)" : " (I absolutely did not catch it.)"}`} onContinue={() => onDone([col, row, power])} />
      ) : null}
    </div>
  );
}
