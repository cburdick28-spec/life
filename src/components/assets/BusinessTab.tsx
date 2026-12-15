"use client";
// Founder: run my companies (staff, marketing, expansion, sale, IPO) and start new ones.
import { useState } from "react";
import { Bar, Btn, Money, Pill, Row, Section, type PanelProps } from "@/components/ui";
import { fmtMoney } from "@/engine/core";
import type { Asset } from "@/engine/types";
import {
  BIZ_TYPES,
  IPO_MIN_VALUE,
  MARKETING_LEVELS,
  MAX_LEVEL,
  bizProjection,
  bizType,
  businesses,
  expandBlock,
  expandBusiness,
  expandCost,
  expansionName,
  hire,
  hireBlock,
  ipoBlock,
  ipoBusiness,
  sellBizBlock,
  sellBusiness,
  setMarketing,
  startBlock,
  startBusiness,
  startupCost,
  valuation,
  wageOf,
} from "@/engine/systems/business";
import { manageBlock } from "@/engine/systems/money";
import { Card, StatTile } from "./kit";

export default function BusinessTab({ s, act }: PanelProps) {
  const mine = businesses(s);
  const [picking, setPicking] = useState<string | null>(null);
  const [name, setName] = useState("");
  return (
    <>
      {mine.map((a) => (
        <BizCard key={a.id} s={s} act={act} a={a} />
      ))}
      <Section title={mine.length ? "Start another company" : "Start a company"}>
        {BIZ_TYPES.map((t) => {
          const why = startBlock(s, t);
          const open = picking === t.id;
          return (
            <div key={t.id}>
              <Row
                emoji={t.emoji}
                title={t.name}
                subtitle={t.blurb}
                right={<Money n={startupCost(s, t)} className="font-semibold" />}
                disabled={!!why && !open}
                reason={why || undefined}
                onClick={() => {
                  setPicking(open ? null : t.id);
                  setName("");
                }}
              />
              {open ? (
                <div className="rise space-y-2 border-b border-white/5 bg-white/[0.03] p-3">
                  <input
                    value={name}
                    maxLength={40}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={`Name it (or I'll pick, e.g. "${t.names[0]}")`}
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-amber-300/50"
                  />
                  <div className="text-xs text-white/45">
                    Needs {t.staff} staff at ~{fmtMoney(wageOf(s, t))}/yr each · {t.risk >= 0.08 ? "high risk, high reward" : t.risk <= 0.04 ? "steady" : "moderate risk"}
                  </div>
                  <Btn
                    full
                    disabled={!!why}
                    onClick={() => {
                      const n = name;
                      act((d) => void startBusiness(d, t.id, n));
                      setPicking(null);
                    }}
                  >
                    {why || `Launch for ${fmtMoney(startupCost(s, t))}`}
                  </Btn>
                </div>
              ) : null}
            </div>
          );
        })}
      </Section>
    </>
  );
}

function BizCard({ s, act, a }: { s: PanelProps["s"]; act: PanelProps["act"]; a: Asset }) {
  const t = bizType(a.meta.type);
  if (!t) return null;
  const proj = bizProjection(s, a);
  const val = valuation(a, t);
  const lvl = Number(a.meta.level) || 0;
  const mk = Math.round(Number(a.meta.marketing) || 0);
  const block = manageBlock(s);
  const ex = expandBlock(s, a);
  const sell = sellBizBlock(s, a);
  const ipo = ipoBlock(s, a);
  const last = Number(a.meta.lastProfit) || 0;
  const years = Number(a.meta.years) || 0;
  return (
    <Card>
      <div className="mb-3 flex items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/5 text-2xl">{a.emoji}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-lg font-bold">{a.name}</div>
          <div className="truncate text-xs text-white/50">
            {t.name} · {years ? `${years} ${years === 1 ? "year" : "years"} old` : "brand new"}
            {lvl ? ` · ${expansionName(lvl - 1)}` : ""}
          </div>
        </div>
        <Pill tone={last >= 0 ? "good" : "bad"}>{years ? (last >= 0 ? "Profitable" : "Losing money") : "Launching"}</Pill>
      </div>
      <div className="mb-3 flex gap-2">
        <StatTile label="Valuation">{fmtMoney(val)}</StatTile>
        <StatTile label={years ? "Last profit" : "Projected"} tone={(years ? last : proj.profit) >= 0 ? "good" : "bad"}>
          {fmtMoney(years ? last : proj.profit)}
        </StatTile>
      </div>
      <div className="mb-3 space-y-1.5">
        <Bar label="Reputation" emoji="⭐" value={Number(a.meta.rep) || 0} />
      </div>
      <div className="mb-3 rounded-xl bg-black/20 p-2.5 text-xs text-white/60">
        <div className="flex justify-between">
          <span>Projected revenue</span>
          <Money n={proj.revenue} />
        </div>
        <div className="flex justify-between">
          <span>Wages ({Number(a.meta.employees) || 0} staff)</span>
          <Money n={-proj.wages} />
        </div>
        <div className="flex justify-between">
          <span>Rent & overhead</span>
          <Money n={-proj.overhead} />
        </div>
        {proj.marketing ? (
          <div className="flex justify-between">
            <span>Marketing</span>
            <Money n={-proj.marketing} />
          </div>
        ) : null}
        <div className="mt-1 flex justify-between border-t border-white/10 pt-1 font-bold text-white/80">
          <span>Projected profit</span>
          <Money n={proj.profit} />
        </div>
      </div>

      <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-white/45">Staff</div>
      <div className="mb-3 flex items-center gap-2">
        <Btn small variant="secondary" disabled={!!hireBlock(s, a, -1)} onClick={() => act((d) => void hire(d, a.id, -1))}>
          Fire one
        </Btn>
        <span className="flex-1 text-center font-bold tabular-nums">{Number(a.meta.employees) || 0} employees</span>
        <Btn small variant="secondary" disabled={!!hireBlock(s, a, 1)} onClick={() => act((d) => void hire(d, a.id, 1))}>
          Hire one
        </Btn>
      </div>

      <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-white/45">Marketing</div>
      <div className="mb-3 flex gap-1 rounded-xl bg-white/5 p-1">
        {MARKETING_LEVELS.map((m, i) => (
          <button
            key={m.label}
            disabled={!!block}
            onClick={() => act((d) => void setMarketing(d, a.id, i))}
            className={`flex-1 rounded-lg px-2 py-1.5 text-sm font-semibold transition disabled:opacity-40 ${mk === i ? "bg-white/15 text-white" : "text-white/50 hover:text-white/80"}`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <Section>
        <Row
          emoji="📈"
          title={lvl >= MAX_LEVEL ? "Fully expanded" : `Expand: ${expansionName(lvl).toLowerCase()}`}
          subtitle="+70% revenue, bigger overhead, needs more staff"
          right={lvl >= MAX_LEVEL ? "✓" : <Money n={expandCost(a, t)} />}
          disabled={!!ex}
          reason={lvl >= MAX_LEVEL ? undefined : ex || undefined}
          onClick={() => act((d) => void expandBusiness(d, a.id))}
        />
        <Row emoji="🤝" title="Sell the company" subtitle={`Offers around ${fmtMoney(val)}`} disabled={!!sell} reason={sell || undefined} onClick={() => act((d) => void sellBusiness(d, a.id))} />
        <Row
          emoji="🔔"
          title="Take it public (IPO)"
          subtitle={`Cash out 30%, keep 70% as stock · needs ${fmtMoney(IPO_MIN_VALUE)}+`}
          disabled={!!ipo}
          reason={ipo || undefined}
          onClick={() => act((d) => void ipoBusiness(d, a.id))}
        />
      </Section>
    </Card>
  );
}
