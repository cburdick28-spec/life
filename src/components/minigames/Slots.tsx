"use client";
// Slots minigame. The engine decides the reels (casino-slots action); the UI animates toward that result.
import { useEffect, useRef, useState } from "react";
import { Btn, Money, Pill, cx, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { fmtMoney } from "@/engine/core";
import { SLOT_BETS, SLOT_PAYTABLE, SLOT_SYMBOLS, slotEmoji } from "@/engine/systems/casino";
import { Chip, Fx } from "@/components/activities/kit";

const STRIP = [...SLOT_SYMBOLS, ...SLOT_SYMBOLS].map((x) => x.emoji);
const REEL_STOP_MS = [700, 1000, 1300];

function Reel({ symbol, spinning }: { symbol: string; spinning: boolean }) {
  return (
    <div className="relative h-24 flex-1 overflow-hidden rounded-2xl border-2 border-amber-300/40 bg-gradient-to-b from-zinc-100 to-zinc-300 shadow-inner">
      {spinning ? (
        <div className="ls-reel absolute inset-x-0 top-0 flex flex-col items-center blur-[1px]">
          {[...STRIP, ...STRIP].map((e, i) => (
            <span key={i} className="grid h-24 place-items-center text-5xl">
              {e}
            </span>
          ))}
        </div>
      ) : (
        <span key={symbol} className="ls-pop grid h-full place-items-center text-5xl">
          {symbol}
        </span>
      )}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-5 bg-gradient-to-b from-black/30 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-black/30 to-transparent" />
    </div>
  );
}

export default function Slots({ s, act }: Pick<PanelProps, "s" | "act">) {
  const p = s.player;
  const [bet, setBet] = useState(SLOT_BETS[0]);
  const [stopped, setStopped] = useState(3);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const reels = typeof p.flags.slotsLast === "string" ? p.flags.slotsLast.split(",") : ["seven", "seven", "seven"];
  const lastWin = Number(p.flags.slotsWin) || 0;
  const lastBet = Number(p.flags.slotsBet) || 0;
  const spun = typeof p.flags.slotsLast === "string";
  const spinning = stopped < 3;
  const st = actionState(s, "casino-slots");
  const affordable = p.money >= bet;

  const spin = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setStopped(0);
    act((d) => runAction(d, "casino-slots", undefined, { bet }));
    REEL_STOP_MS.forEach((ms, i) => timers.current.push(setTimeout(() => setStopped(i + 1), ms)));
  };

  const net = lastWin - lastBet;
  return (
    <div className="rounded-3xl border border-amber-400/30 bg-gradient-to-b from-fuchsia-900/60 to-indigo-950/80 p-4">
      <Fx />
      <div className="mb-3 text-center text-xs font-black uppercase tracking-[0.3em] text-amber-300">★ Lucky Lane ★</div>
      <div className={cx("mb-3 flex gap-2 rounded-2xl bg-black/40 p-2", !spinning && spun && net > 0 && "ls-glow")}>
        {[0, 1, 2].map((i) => (
          <Reel key={i} symbol={slotEmoji(reels[i] ?? "seven")} spinning={i >= stopped} />
        ))}
      </div>
      <div className="mb-3 h-10 text-center">
        {!spun ? (
          <span className="text-sm text-white/50">Three of a kind pays. Two cherries pays 2x.</span>
        ) : spinning ? (
          <span className="text-sm text-white/60">Spinning...</span>
        ) : net > 0 ? (
          <span className="ls-pop inline-block rounded-full bg-amber-400 px-4 py-1.5 font-black text-black">WIN {fmtMoney(lastWin)}!</span>
        ) : (
          <span className="ls-pop inline-block text-sm text-white/60">No luck. -{fmtMoney(lastBet)}</span>
        )}
      </div>
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="text-white/60">Bet per spin</span>
        <span>
          Wallet <Money n={p.money} className="font-bold" />
        </span>
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        {SLOT_BETS.map((b) => (
          <Chip key={b} active={bet === b} disabled={p.money < b || spinning} onClick={() => setBet(b)}>
            {fmtMoney(b)}
          </Chip>
        ))}
      </div>
      <Btn full disabled={!st.ok || !affordable || spinning} onClick={spin}>
        {spinning ? "..." : !st.ok ? st.reason : !affordable ? `Need ${fmtMoney(bet)}` : `🎰 Spin · ${fmtMoney(bet)}`}
      </Btn>
      <details className="mt-3 text-sm text-white/70">
        <summary className="cursor-pointer select-none text-xs font-bold uppercase tracking-wider text-white/50">Payouts (≈91% return)</summary>
        <div className="mt-2 grid grid-cols-2 gap-1">
          {SLOT_PAYTABLE.map((r) => (
            <div key={r.label} className="flex items-center justify-between rounded-lg bg-white/5 px-2 py-1">
              <span>{r.label}</span>
              <Pill tone="gold">{r.mult}x</Pill>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
