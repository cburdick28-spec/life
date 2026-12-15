"use client";
// Markets: portfolio summary, the pick-of-the-year advisor, and every ticker with a sparkline + trade card.
import { useState } from "react";
import { Btn, Pill, Row, Section, type PanelProps } from "@/components/ui";
import { fmtMoney } from "@/engine/core";
import type { Stock } from "@/engine/types";
import {
  advisorBlock,
  advisorFee,
  buyStock,
  fmtPrice,
  fmtShares,
  hireAdvisor,
  lastChange,
  marketView,
  portfolioCost,
  portfolioValue,
  securityInfo,
  sellStock,
  tradeBlock,
  type SecurityKind,
} from "@/engine/systems/market";
import { Card, Note, Sparkline, StatTile, pctText } from "./kit";

const GROUPS: { title: string; kinds: SecurityKind[] }[] = [
  { title: "Funds & bonds", kinds: ["index", "bond"] },
  { title: "Stocks", kinds: ["stock"] },
  { title: "My public companies", kinds: ["ipo"] },
  { title: "Crypto", kinds: ["crypto"] },
];

export default function MarketsTab({ s, act }: PanelProps) {
  const [open, setOpen] = useState<string | null>(null);
  const market = marketView(s);
  const value = portfolioValue(s);
  const cost = portfolioCost(s);
  const pl = value - cost;
  const tb = tradeBlock(s);
  const ab = advisorBlock(s);
  const tip = typeof s.player.flags.advisorPick === "string" ? s.player.flags.advisorPick : null;
  return (
    <>
      <div className="mb-3 flex gap-2">
        <StatTile label="Portfolio">{fmtMoney(value)}</StatTile>
        <StatTile label="Profit / loss" tone={pl >= 0 ? "good" : "bad"}>
          {s.holdings.length ? `${pl >= 0 ? "+" : ""}${fmtMoney(pl)}` : "—"}
        </StatTile>
      </div>
      {tb ? <Note tone={s.player.prison ? "bad" : "neutral"}>{tb === "Age 18+" ? "I need to be 18 to open a brokerage account. I can still watch." : tb}</Note> : null}
      <Section title="Advisor">
        <Row
          emoji="🧐"
          title={tip ? `This year's pick: ${tip}` : "Pay for a pick of the year"}
          subtitle={tip ? "Right about 2 in 3 times. Results next birthday." : "One hot tip, decent odds, zero guarantees"}
          right={tip ? <Pill tone="gold">Tip</Pill> : fmtMoney(advisorFee(s))}
          disabled={!tip && !!ab}
          reason={!tip && ab ? ab : undefined}
          onClick={tip ? () => setOpen(tip) : () => act((d) => void hireAdvisor(d))}
        />
      </Section>
      {GROUPS.map((g) => {
        const rows = market.filter((m) => g.kinds.includes(securityInfo(m.symbol, m).kind));
        if (!rows.length) return null;
        return (
          <Section key={g.title} title={g.title}>
            {rows.map((m) => (
              <div key={m.symbol}>
                <TickerRow s={s} m={m} isTip={tip === m.symbol} onClick={() => setOpen(open === m.symbol ? null : m.symbol)} />
                {open === m.symbol ? <TradeCard s={s} act={act} m={m} /> : null}
              </div>
            ))}
          </Section>
        );
      })}
    </>
  );
}

function TickerRow({ s, m, isTip, onClick }: { s: PanelProps["s"]; m: Stock; isTip: boolean; onClick: () => void }) {
  const info = securityInfo(m.symbol, m);
  const ch = lastChange(m);
  const held = s.holdings.find((h) => h.symbol === m.symbol);
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 border-b border-white/5 px-3 py-2.5 text-left transition last:border-b-0 hover:bg-white/5">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/5 text-xl">{info.emoji}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="font-bold">{m.symbol}</span>
          {isTip ? <span title="Advisor pick">⭐</span> : null}
          {held ? <span className="rounded bg-white/10 px-1 text-[10px] font-bold text-white/70">OWNED</span> : null}
        </span>
        <span className="block truncate text-xs text-white/50">{m.name}</span>
      </span>
      <Sparkline data={m.history} />
      <span className="w-20 shrink-0 text-right">
        <span className="block text-sm font-semibold tabular-nums">{fmtPrice(m.price)}</span>
        <span className={ch >= 0 ? "text-xs font-bold text-emerald-300" : "text-xs font-bold text-rose-300"}>{pctText(ch)}</span>
      </span>
    </button>
  );
}

function TradeCard({ s, act, m }: { s: PanelProps["s"]; act: PanelProps["act"]; m: Stock }) {
  const info = securityInfo(m.symbol, m);
  const h = s.holdings.find((x) => x.symbol === m.symbol);
  const cash = Math.max(0, Math.floor(s.player.money));
  const tb = tradeBlock(s);
  const buyWhy = tb || (s.player.money < 0 ? "Pay off your debt first" : cash < 1 ? "No cash" : false);
  const presets = [100, 1000, 10_000, 100_000].filter((x) => x <= cash);
  const posValue = h ? h.shares * m.price : 0;
  const posPl = h ? posValue - h.shares * h.avgCost : 0;
  const hist = m.history;
  const first = hist.length ? hist[0] : m.price;
  return (
    <Card className="rise mx-2 mt-2">
      <p className="mb-2 text-sm text-white/70">{info.blurb}</p>
      <div className="mb-3 flex gap-2">
        <StatTile label={`${hist.length}y range`}>{`${fmtPrice(Math.min(...hist))} – ${fmtPrice(Math.max(...hist))}`}</StatTile>
        <StatTile label={`${hist.length}y change`} tone={m.price >= first ? "good" : "bad"}>
          {pctText(first > 0 ? m.price / first - 1 : 0)}
        </StatTile>
      </div>
      {h ? (
        <div className="mb-3 flex gap-2">
          <StatTile label="I own">{fmtShares(h.shares)}</StatTile>
          <StatTile label="Worth" tone={posPl >= 0 ? "good" : "bad"}>
            {fmtMoney(posValue)}
          </StatTile>
        </div>
      ) : null}
      <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-white/45">Buy</div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {buyWhy ? (
          <span className="text-sm text-white/50">{buyWhy}</span>
        ) : (
          <>
            {presets.map((x) => (
              <Btn key={x} small variant="secondary" onClick={() => act((d) => void buyStock(d, m.symbol, x))}>
                {fmtMoney(x)}
              </Btn>
            ))}
            <Btn small variant="secondary" onClick={() => act((d) => void buyStock(d, m.symbol, Math.floor(d.player.money * 0.25)))} disabled={cash < 4}>
              25% of cash
            </Btn>
            <Btn small onClick={() => act((d) => void buyStock(d, m.symbol, Math.floor(d.player.money)))}>
              All in
            </Btn>
          </>
        )}
      </div>
      {h ? (
        <>
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-white/45">
            Sell · avg cost {fmtPrice(h.avgCost)} · {posPl >= 0 ? "+" : ""}
            {fmtMoney(posPl)}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[0.25, 0.5, 1].map((f) => (
              <Btn key={f} small variant={f === 1 ? "danger" : "secondary"} disabled={!!s.player.prison} onClick={() => act((d) => void sellStock(d, m.symbol, (d.holdings.find((x) => x.symbol === m.symbol)?.shares ?? 0) * f))}>
                {f === 1 ? "Sell all" : `Sell ${f * 100}%`}
              </Btn>
            ))}
          </div>
        </>
      ) : null}
    </Card>
  );
}
