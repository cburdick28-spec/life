"use client";
// Blackjack minigame. All randomness happens in the engine (bj-* actions); this only renders state.
import { useState } from "react";
import { Btn, Money, Pill, cx, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { fmtMoney } from "@/engine/core";
import {
  BJ_CHIPS,
  BJ_HANDS_PER_YEAR,
  type BJOutcome,
  type Card,
  RANKS,
  SUITS,
  bjHandsLeft,
  canDouble,
  getHand,
  handValue,
} from "@/engine/systems/blackjack";
import { Chip, Fx } from "@/components/activities/kit";

const OUTCOME: Record<BJOutcome, { text: string; tone: "good" | "bad" | "neutral" }> = {
  blackjack: { text: "BLACKJACK! Pays 3:2", tone: "good" },
  win: { text: "You win!", tone: "good" },
  push: { text: "Push. Bet returned.", tone: "neutral" },
  lose: { text: "Dealer wins.", tone: "bad" },
  bust: { text: "Bust!", tone: "bad" },
  dealerBlackjack: { text: "Dealer blackjack.", tone: "bad" },
};

function PlayingCard({ c, hidden, i }: { c: Card; hidden?: boolean; i: number }) {
  const red = c.s === 1 || c.s === 2;
  return (
    <div
      className={cx(
        "ls-deal grid h-24 w-16 shrink-0 place-items-center rounded-xl border-2 shadow-lg sm:h-28 sm:w-20",
        hidden ? "border-white/20 bg-gradient-to-br from-indigo-500 to-fuchsia-600" : "border-white bg-white",
        i > 0 && "-ml-6",
      )}
      style={{ animationDelay: `${i * 80}ms` }}
      aria-label={hidden ? "Face-down card" : `${RANKS[c.r]} of ${["spades", "hearts", "diamonds", "clubs"][c.s]}`}
    >
      {hidden ? (
        <span className="text-2xl opacity-70">✦</span>
      ) : (
        <span className={cx("text-center font-black leading-none", red ? "text-rose-600" : "text-zinc-900")}>
          <span className="block text-2xl">{RANKS[c.r]}</span>
          <span className="block text-xl">{SUITS[c.s]}</span>
        </span>
      )}
    </div>
  );
}

function Hand({ cards, hideHole, label, n }: { cards: Card[]; hideHole?: boolean; label: string; n: number }) {
  const shown = hideHole ? cards.slice(0, 1) : cards;
  const v = handValue(shown);
  return (
    <div className="mb-3">
      <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/50">
        {label}
        <Pill tone={v.total > 21 ? "bad" : v.total === 21 ? "good" : "neutral"}>
          {hideHole ? `${v.total} + ?` : v.soft && v.total < 21 ? `Soft ${v.total}` : v.total}
        </Pill>
      </div>
      <div className="flex min-h-24 items-center pl-1 sm:min-h-28">
        {cards.map((c, i) => (
          <PlayingCard key={`${n}-${i}`} c={c} i={i} hidden={hideHole && i === 1} />
        ))}
      </div>
    </div>
  );
}

export default function Blackjack({ s, act }: Pick<PanelProps, "s" | "act">) {
  const p = s.player;
  const hand = getHand(s);
  const [bet, setBet] = useState(BJ_CHIPS[0]);
  const live = !!hand && !hand.done;
  const deal = actionState(s, "bj-deal");
  const left = bjHandsLeft(s);
  const affordable = p.money >= bet;
  const res = hand?.done && hand.outcome ? OUTCOME[hand.outcome] : null;
  const net = hand?.done ? hand.payout - hand.bet : 0;

  return (
    <div className="rounded-3xl border border-emerald-400/20 bg-gradient-to-b from-emerald-900/60 to-emerald-950/80 p-4">
      <Fx />
      <div className="mb-3 flex items-center justify-between text-xs text-emerald-100/70">
        <span>Dealer hits soft 17 · Blackjack pays 3:2 · No splits</span>
        <Pill>
          {left}/{BJ_HANDS_PER_YEAR} hands left
        </Pill>
      </div>
      {hand ? (
        <>
          <Hand cards={hand.dealer} hideHole={live} label="Dealer" n={hand.n} />
          <Hand cards={hand.player} label={`Me · bet ${fmtMoney(hand.bet)}${hand.doubled ? " (doubled)" : ""}`} n={hand.n} />
        </>
      ) : (
        <div className="grid h-40 place-items-center text-center text-emerald-100/60">
          <div>
            <div className="text-5xl">🃏</div>
            <div className="mt-2 text-sm">Pick a bet and deal.</div>
          </div>
        </div>
      )}

      {res ? (
        <div
          key={hand?.n}
          className={cx(
            "ls-pop mb-3 rounded-2xl px-4 py-3 text-center font-black",
            res.tone === "good" ? "ls-glow bg-amber-400 text-black" : res.tone === "bad" ? "bg-rose-500/90 text-white" : "bg-white/15",
          )}
        >
          {res.text}
          <div className="text-sm font-bold">{net > 0 ? `+${fmtMoney(net)}` : net < 0 ? `-${fmtMoney(-net)}` : "±$0"}</div>
        </div>
      ) : null}

      {live ? (
        <div className="grid grid-cols-3 gap-2">
          <Btn variant="good" onClick={() => act((d) => runAction(d, "bj-hit"))}>
            Hit
          </Btn>
          <Btn variant="secondary" onClick={() => act((d) => runAction(d, "bj-stand"))}>
            Stand
          </Btn>
          <Btn variant="primary" disabled={!canDouble(s)} onClick={() => act((d) => runAction(d, "bj-double"))}>
            Double
          </Btn>
        </div>
      ) : (
        <div>
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="text-emerald-100/70">Bet</span>
            <span>
              Wallet <Money n={p.money} className="font-bold" />
            </span>
          </div>
          <div className="mb-3 flex flex-wrap gap-2">
            {BJ_CHIPS.map((c) => (
              <Chip key={c} active={bet === c} disabled={p.money < c} onClick={() => setBet(c)}>
                {fmtMoney(c)}
              </Chip>
            ))}
          </div>
          <Btn full disabled={!deal.ok || !affordable} onClick={() => act((d) => runAction(d, "bj-deal", undefined, { bet }))}>
            {!deal.ok ? deal.reason : !affordable ? `Need ${fmtMoney(bet)}` : hand ? `Deal again · ${fmtMoney(bet)}` : `Deal · ${fmtMoney(bet)}`}
          </Btn>
        </div>
      )}
    </div>
  );
}
