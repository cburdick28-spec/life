"use client";
// Lottery (18+): scratch-offs, the weekly draw (1 or 10 tickets), and pools. Karma quietly helps.
import { Btn, Money, Pill, Section, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { counter, fmtMoney } from "@/engine/core";
import { DRAW_PRICE, DRAW_TIERS, JACKPOT_ODDS, POOL_BUYIN, POOL_TICKETS, SCRATCH_PRICE, SCRATCH_TIERS, jackpotOf } from "@/engine/systems/lottery";
import { ActRow, Fx, actionById } from "./kit";

const oneIn = (p: number) => `1 in ${Math.round(1 / p).toLocaleString("en-US")}`;

function BuyButtons({ s, act, id, price }: Pick<PanelProps, "s" | "act"> & { id: string; price: number }) {
  const st = actionState(s, id);
  return (
    <div className="grid grid-cols-2 gap-2 p-3">
      {[1, 10].map((n) => {
        const cost = price * n;
        const ok = st.ok && s.player.money >= cost;
        return (
          <Btn key={n} variant={n === 10 ? "primary" : "secondary"} disabled={!ok} onClick={() => act((d) => runAction(d, id, undefined, { n }))}>
            {!st.ok ? st.reason : `Buy ${n} · ${fmtMoney(cost)}`}
          </Btn>
        );
      })}
    </div>
  );
}

export default function Lottery({ s, act }: PanelProps) {
  const p = s.player;
  const jackpot = jackpotOf(s);
  const pool = actionById("lot-pool");
  const annuity = Number(p.flags.annuityYears) || 0;
  return (
    <div>
      <Fx />
      <div className="ls-glow mb-4 rounded-3xl border border-amber-300/40 bg-gradient-to-br from-amber-400/30 via-pink-500/20 to-indigo-500/20 p-5 text-center">
        <div className="text-xs font-black uppercase tracking-[0.3em] text-amber-200">This week&apos;s jackpot</div>
        <div className="my-1 text-4xl font-black tabular-nums">{fmtMoney(jackpot)}</div>
        <div className="text-xs text-white/60">Odds {oneIn(JACKPOT_ODDS)} per ticket. Rumor says good karma helps.</div>
        <div className="mt-2 flex flex-wrap justify-center gap-1">
          <Pill>🎟️ {counter(s, "lotteryTickets")} tickets bought</Pill>
          {counter(s, "lotteryWins") ? <Pill tone="good">🏆 {counter(s, "lotteryWins")} big wins</Pill> : null}
          {annuity > 0 ? <Pill tone="gold">💸 {annuity} yearly payments left</Pill> : null}
        </div>
      </div>

      <Section title={`Weekly draw · ${fmtMoney(DRAW_PRICE)} a ticket`} right={<Money n={p.money} className="text-xs text-white/60" />}>
        <div className="flex flex-wrap gap-1 px-3 pt-3">
          <Pill tone="gold">Jackpot {oneIn(JACKPOT_ODDS)}</Pill>
          {DRAW_TIERS.map((t) => (
            <Pill key={t.label}>
              {fmtMoney(t.prize)} · {oneIn(t.odds)}
            </Pill>
          ))}
        </div>
        <BuyButtons s={s} act={act} id="lot-draw" price={DRAW_PRICE} />
      </Section>

      <Section title={`Scratch-offs · ${fmtMoney(SCRATCH_PRICE)} each`}>
        <div className="flex flex-wrap gap-1 px-3 pt-3">
          {SCRATCH_TIERS.map((t) => (
            <Pill key={t.label} tone={t.prize >= 25_000 ? "gold" : "neutral"}>
              {fmtMoney(t.prize)} · {oneIn(t.odds)}
            </Pill>
          ))}
        </div>
        <BuyButtons s={s} act={act} id="lot-scratch" price={SCRATCH_PRICE} />
      </Section>

      {pool ? (
        <Section title="Pools">
          <ActRow s={s} act={act} a={pool} subtitle={`Chip in ${fmtMoney(POOL_BUYIN)}, share ${POOL_TICKETS} tickets and split any winnings`} />
        </Section>
      ) : null}
      <p className="px-1 text-center text-xs text-white/40">Lottery tickets lose money on average. That&apos;s the whole business model.</p>
    </div>
  );
}
