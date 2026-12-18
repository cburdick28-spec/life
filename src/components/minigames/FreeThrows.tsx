"use client";
// Free throws: two shots, release when the dot on the arc is in the green. Nerves speed the arc up
// for lower-rated players. The engine re-judges the same inputs with freeThrowResult().
import { useEffect, useMemo, useState } from "react";
import { Pill, cx } from "@/components/ui";
import { freeThrowResult, ftSpeed, ftZone, type ClutchSpec } from "@/systems/clutch";
import { ClutchResult, TapButton, useKeys, useSweep } from "./clutchKit";

const CX = 160;
const CY = 175;
const R = 110;
/** meter position 0..1 → point on the arc (left → top → right) */
const arcPt = (x: number, r = R) => {
  const a = Math.PI * (1 - x);
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)] as const;
};
function arcPath(from: number, to: number, r = R) {
  const [x1, y1] = arcPt(Math.max(0, from), r);
  const [x2, y2] = arcPt(Math.min(1, to), r);
  return `M${x1} ${y1} A${r} ${r} 0 0 1 ${x2} ${y2}`;
}

export default function FreeThrows({ spec, onDone }: { spec: ClutchSpec; onDone: (input: number[]) => void }) {
  const [xs, setXs] = useState<number[]>([]);
  const [flying, setFlying] = useState(false);
  const shot = xs.length;
  const aiming = shot < 2 && !flying;
  const speed = ftSpeed(spec.rating, shot, spec.final);
  const [pos, ref] = useSweep(speed, aiming, shot ? 0.35 : 0);
  const zone = ftZone(spec.rating);
  const nervous = speed >= 0.9;
  const res = useMemo(() => (xs.length ? freeThrowResult(spec.seed, spec.rating, spec.opp, [xs[0], xs[1] ?? 0.5]) : null), [xs, spec]);
  const done = shot === 2 && !flying;

  useEffect(() => {
    if (!flying) return;
    const t = setTimeout(() => setFlying(false), 900);
    return () => clearTimeout(t);
  }, [flying]);

  const release = () => {
    if (!aiming) return;
    setXs((v) => [...v, ref.current]);
    setFlying(true);
  };
  useKeys(aiming, (k) => {
    if (k === "Space" || k === "Enter") release();
  });

  const last = shot - 1;
  const lastMade = res && last >= 0 ? res.makes[last] : false;
  // ball: on release it flies to the rim; a miss bounces off to the side
  const ballAt = flying || (last >= 0 && !aiming) ? (lastMade ? { x: CX, y: 46 } : { x: CX + (xs[last] < 0.5 ? -34 : 34), y: 30 }) : { x: CX, y: 160 };
  const dot = arcPt(pos);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
        <Pill tone="gold">🏀 Me {spec.rating}</Pill>
        <Pill tone="neutral">📣 Opponent {spec.opp}</Pill>
        {nervous ? <Pill tone="bad">Nerves: arc is fast</Pill> : <Pill tone="good">Calm hands</Pill>}
      </div>

      <svg viewBox="0 0 320 190" className="w-full rounded-2xl bg-gradient-to-b from-orange-950 to-amber-900" aria-label={`Free throw ${Math.min(2, shot + 1)} of 2`}>
        {/* backboard + rim */}
        <rect x={CX - 40} y="8" width="80" height="44" rx="3" fill="rgba(255,255,255,.12)" stroke="rgba(255,255,255,.6)" strokeWidth="2" />
        <rect x={CX - 14} y="24" width="28" height="18" fill="none" stroke="rgba(255,255,255,.6)" strokeWidth="2" />
        <ellipse cx={CX} cy="50" rx="22" ry="5" fill="none" stroke="#f97316" strokeWidth="3.5" />
        <path d={`M${CX - 20} 52 L${CX - 12} 72 L${CX + 12} 72 L${CX + 20} 52`} fill="none" stroke="rgba(255,255,255,.4)" strokeWidth="1.5" strokeDasharray="3 3" />
        {/* arc meter */}
        <path d={arcPath(0, 1)} fill="none" stroke="rgba(0,0,0,.35)" strokeWidth="16" strokeLinecap="round" />
        <path d={arcPath(0.5 - zone * 1.6, 0.5 + zone * 1.6)} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="16" />
        <path d={arcPath(0.5 - zone, 0.5 + zone)} fill="none" stroke="rgba(52,211,153,.75)" strokeWidth="16" />
        {aiming ? <circle cx={dot[0]} cy={dot[1]} r="9" fill="white" stroke="#f97316" strokeWidth="3" /> : null}
        {/* ball */}
        <g style={{ transform: `translate(${ballAt.x}px, ${ballAt.y}px)`, transition: flying ? "transform .6s cubic-bezier(.3,.1,.3,1)" : "none" }}>
          <circle r="11" fill="#ea580c" stroke="#431407" strokeWidth="1.5" />
          <path d="M-11 0H11M0 -11V11" stroke="#431407" strokeWidth="1.2" />
        </g>
        {/* shot tracker */}
        {[0, 1].map((i) => (
          <circle key={i} cx={292} cy={140 + i * 22} r="7" fill={res && i < shot && !(flying && i === last) ? (res.makes[i] ? "#34d399" : "#fb7185") : "rgba(255,255,255,.15)"} />
        ))}
      </svg>

      {aiming ? (
        <div className="space-y-2">
          <p className="text-center text-sm text-white/70">
            Shot {shot + 1} of 2. Release when the dot is in the green{shot === 1 ? ". The second one always feels heavier." : "."}
          </p>
          <TapButton onTap={release}>🏀 Release (Space)</TapButton>
        </div>
      ) : null}

      {flying ? (
        <p className="text-center text-sm font-bold text-white/60" aria-live="polite">
          It&apos;s up…
        </p>
      ) : null}

      {!flying && shot === 1 && res ? (
        <p className={cx("text-center text-sm font-bold", res.makes[0] ? "text-emerald-300" : "text-rose-300")} aria-live="polite">
          {res.makes[0] ? (res.rolled[0] ? "First one rattled in!" : "First one: swish.") : "First one: clank. Shake it off."}
        </p>
      ) : null}

      {done && res ? (
        <ClutchResult
          ok={res.win}
          title={res.makes.every(Boolean) ? "BOTH DOWN!" : res.scramble ? (res.win ? "ONE, THEN CHAOS (WE SURVIVED)" : "ONE, THEN CHAOS") : "BOTH MISSED"}
          text={
            res.makes.every(Boolean)
              ? "Ice cold. The arena went so loud my ears are still ringing."
              : res.scramble
                ? res.win
                  ? "Only one dropped, but we won the scramble that followed. My heart rate is a phone number."
                  : "Only one dropped and the scramble went their way."
                : "Two bricks. The rim and I are no longer on speaking terms."
          }
          onContinue={() => onDone([xs[0], xs[1]])}
        />
      ) : null}
    </div>
  );
}
