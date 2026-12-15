"use client";
// Roulette minigame (single zero). The engine picks the pocket (casino-roulette); the wheel spins to it.
import { useEffect, useRef, useState } from "react";
import { Btn, Money, cx, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { fmtMoney } from "@/engine/core";
import { ROULETTE_BETS, ROULETTE_KINDS, type RouletteKind, WHEEL_ORDER, pocketColor } from "@/engine/systems/casino";
import { Chip, Fx } from "@/components/activities/kit";

const SEG = 360 / WHEEL_ORDER.length;
const SPIN_MS = 3200;
const COLOR = { green: "#10b981", red: "#e11d48", black: "#18181b" } as const;
const GRADIENT = `conic-gradient(${WHEEL_ORDER.map((n, i) => `${COLOR[pocketColor(n)]} ${i * SEG}deg ${(i + 1) * SEG}deg`).join(", ")})`;

/** Wheel rotation (deg) that puts pocket n under the top pointer. */
const restAngle = (n: number) => {
  const idx = Math.max(0, WHEEL_ORDER.indexOf(n));
  return (360 - (idx + 0.5) * SEG) % 360;
};

export default function Roulette({ s, act }: Pick<PanelProps, "s" | "act">) {
  const p = s.player;
  const last = Number.isFinite(Number(p.flags.rouletteLast)) && p.flags.rouletteLast !== undefined ? Number(p.flags.rouletteLast) : null;
  const spinId = Number(p.flags.rouletteSpin) || 0;
  const [bet, setBet] = useState(ROULETTE_BETS[0]);
  const [kind, setKind] = useState<RouletteKind>("red");
  const [pickNum, setPickNum] = useState(17);
  const [rot, setRot] = useState(() => (last === null ? 0 : restAngle(last)));
  const [spinning, setSpinning] = useState(false);
  const [seenSpin, setSeenSpin] = useState(spinId);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // When the engine reports a new spin, rotate the wheel to the landed pocket (state adjusted during render, per React docs).
  if (spinId !== seenSpin) {
    setSeenSpin(spinId);
    if (last !== null) {
      const target = restAngle(last);
      const base = rot - (((rot % 360) + 360) % 360);
      setRot(base + 360 * 5 + target);
    }
  }

  const st = actionState(s, "casino-roulette");
  const affordable = p.money >= bet;
  const won = Number(p.flags.rouletteWin) || 0;

  const spin = () => {
    if (timer.current) clearTimeout(timer.current);
    setSpinning(true);
    act((d) => runAction(d, "casino-roulette", undefined, kind === "number" ? { bet, kind, pick: pickNum } : { bet, kind }));
    timer.current = setTimeout(() => setSpinning(false), SPIN_MS);
  };

  return (
    <div className="rounded-3xl border border-rose-400/20 bg-gradient-to-b from-rose-950/70 to-zinc-950/90 p-4">
      <Fx />
      <div className="relative mx-auto mb-4 aspect-square w-60 max-w-full">
        <div className="absolute left-1/2 top-[-6px] z-10 -translate-x-1/2 text-2xl text-amber-300 drop-shadow" aria-hidden>
          ▼
        </div>
        <div
          className="absolute inset-0 rounded-full border-[6px] border-amber-700 shadow-2xl"
          style={{ background: GRADIENT, transform: `rotate(${rot}deg)`, transition: spinning ? `transform ${SPIN_MS}ms cubic-bezier(.15,.75,.2,1)` : "none" }}
        >
          {WHEEL_ORDER.map((n, i) => (
            <span
              key={n}
              className="absolute left-1/2 top-1/2 text-[9px] font-bold text-white"
              style={{ transform: `translate(-50%, -50%) rotate(${(i + 0.5) * SEG}deg) translateY(-104px)` }}
            >
              {n}
            </span>
          ))}
        </div>
        <div className="absolute inset-[28%] grid place-items-center rounded-full border-4 border-amber-700/80 bg-zinc-900 shadow-inner">
          {spinning || last === null ? (
            <span className="text-3xl">{spinning ? "🎡" : "?"}</span>
          ) : (
            <span key={spinId} className="ls-pop grid h-14 w-14 place-items-center rounded-full text-2xl font-black text-white" style={{ background: COLOR[pocketColor(last)] }}>
              {last}
            </span>
          )}
        </div>
      </div>

      <div className="mb-3 h-8 text-center">
        {spinning ? (
          <span className="text-sm text-white/60">No more bets...</span>
        ) : last === null ? (
          <span className="text-sm text-white/50">Red/black/odd/even pay 1:1. A single number pays 35:1.</span>
        ) : won > 0 ? (
          <span className="ls-pop inline-block rounded-full bg-amber-400 px-4 py-1 font-black text-black">WIN {fmtMoney(won)}!</span>
        ) : (
          <span className="ls-pop inline-block text-sm text-white/60">
            {last} {pocketColor(last)}. The house takes it.
          </span>
        )}
      </div>

      <div className="mb-2 text-xs font-bold uppercase tracking-wider text-white/50">Bet on</div>
      <div className="mb-3 grid grid-cols-4 gap-2">
        {ROULETTE_KINDS.map((k) => (
          <Chip
            key={k.id}
            active={kind === k.id}
            disabled={spinning}
            onClick={() => setKind(k.id)}
            className={cx(k.id === "number" && "col-span-2", k.id === "red" && kind !== "red" && "text-rose-300")}
          >
            {k.label} <span className="opacity-60">{k.pays}</span>
          </Chip>
        ))}
      </div>
      {kind === "number" ? (
        <div className="mb-3 grid grid-cols-8 gap-1">
          {Array.from({ length: 37 }, (_, n) => (
            <button
              key={n}
              disabled={spinning}
              onClick={() => setPickNum(n)}
              className={cx(
                "h-9 rounded-lg text-sm font-bold text-white transition active:scale-90",
                pickNum === n ? "ring-2 ring-amber-300" : "opacity-80",
                n === 0 && "col-span-2",
              )}
              style={{ background: COLOR[pocketColor(n)] }}
            >
              {n}
            </button>
          ))}
        </div>
      ) : null}
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="text-white/60">Chips</span>
        <span>
          Wallet <Money n={p.money} className="font-bold" />
        </span>
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        {ROULETTE_BETS.map((b) => (
          <Chip key={b} active={bet === b} disabled={p.money < b || spinning} onClick={() => setBet(b)}>
            {fmtMoney(b)}
          </Chip>
        ))}
      </div>
      <Btn full disabled={!st.ok || !affordable || spinning} onClick={spin}>
        {spinning ? "Spinning..." : !st.ok ? st.reason : !affordable ? `Need ${fmtMoney(bet)}` : `Spin · ${fmtMoney(bet)} on ${kind === "number" ? `#${pickNum}` : ROULETTE_KINDS.find((k) => k.id === kind)?.label}`}
      </Btn>
    </div>
  );
}
