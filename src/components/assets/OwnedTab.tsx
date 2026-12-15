"use client";
// Owned: money overview, bank (loans, charity), and everything I own grouped by kind.
import { useState } from "react";
import { ActionList, Btn, Empty, Money, Pill, Row, Section, type PanelProps } from "@/components/ui";
import { fmtMoney } from "@/engine/core";
import type { Asset, AssetKind } from "@/engine/types";
import {
  costOfLiving,
  creditScore,
  donate,
  lastLedger,
  loanBalance,
  loanOffer,
  loanRate,
  primaryHome,
  repayLoan,
  takeLoan,
  manageBlock,
} from "@/engine/systems/money";
import { portfolioValue } from "@/engine/systems/market";
import { Card, CondDot, KIND_LABEL, StatTile } from "./kit";

const ORDER: AssetKind[] = ["house", "car", "boat", "aircraft", "jewelry", "instrument", "heirloom", "collectible", "business"];

const STATUS_LABEL = {
  kid: "Kid · parents pay",
  prison: "Prison · the state pays",
  parents: "Living with my parents",
  owner: "Homeowner",
  renter: "Renting",
  student: "Student housing",
} as const;

export function assetSubtitle(a: Asset): string {
  const bits: string[] = [];
  if (a.kind === "business") bits.push(`${Number(a.meta.employees) || 0} staff`);
  if (a.mortgage) bits.push(`owe ${fmtMoney(a.mortgage.balance)}`);
  if (a.rental) bits.push(a.rental.tenantId ? "rented out" : "vacant rental");
  if (a.meta.insured) bits.push("insured");
  if (a.meta.displayed) bits.push("on display");
  if (a.meta.broken) bits.push("broken");
  if (a.kind === "heirloom" && !a.meta.appraised) bits.push("not appraised");
  return bits.join(" · ");
}

export default function OwnedTab({ s, act, close, onOpen, onTab }: PanelProps & { onOpen: (id: string) => void; onTab: (t: "business") => void }) {
  const p = s.player;
  const groups = ORDER.map((k) => ({ k, items: s.assets.filter((a) => a.kind === k) })).filter((g) => g.items.length);
  const home = primaryHome(s);
  const col = costOfLiving(s);
  const ledger = lastLedger(p);
  const stocks = portfolioValue(s);
  const loan = loanBalance(p);
  return (
    <>
      <Section title="Money">
        <Row emoji="💵" title="Cash" right={<Money n={p.money} className="font-bold" />} />
        {stocks > 0 ? <Row emoji="📈" title="Investments" right={<Money n={stocks} />} /> : null}
        {loan > 0 ? <Row emoji="🏦" title="Bank loan" subtitle={`${(loanRate(p) * 100).toFixed(1)}% interest`} right={<Money n={-loan} />} /> : null}
        {p.education.studentLoans > 0 ? <Row emoji="🎓" title="Student loans" subtitle="4% interest, ~10-year payoff" right={<Money n={-p.education.studentLoans} />} /> : null}
        {p.age >= 18 ? <Row emoji="📊" title="Credit score" right={<Pill tone={creditScore(p) >= 700 ? "good" : creditScore(p) >= 580 ? "gold" : "bad"}>{creditScore(p)}</Pill>} /> : null}
        <Row
          emoji={home ? home.emoji : col.status === "parents" ? "🛏️" : "🏠"}
          title={STATUS_LABEL[col.status]}
          subtitle={col.total > 0 ? `About ${fmtMoney(col.total)}/yr to live${col.rent ? ` (rent ${fmtMoney(col.rent)})` : ""}${p.flags.couchSurfing ? " · couch-surfing" : ""}` : "No living costs"}
        />
        {ledger && ledger.year === s.year && (ledger.living + ledger.housing + ledger.upkeep + ledger.debt > 0 || ledger.allowance > 0) ? (
          <div className="flex gap-2 px-3 py-2.5">
            <StatTile label="Living">{fmtMoney(ledger.living + ledger.housing)}</StatTile>
            <StatTile label="Upkeep">{fmtMoney(ledger.upkeep)}</StatTile>
            <StatTile label={ledger.allowance ? "Allowance" : "Debt paid"} tone={ledger.allowance ? "good" : undefined}>
              {fmtMoney(ledger.allowance || ledger.debt)}
            </StatTile>
          </div>
        ) : null}
      </Section>

      {p.age >= 10 ? <Bank s={s} act={act} close={close} /> : null}
      <ActionList s={s} act={act} close={close} group="finance" title="Life admin" />

      {groups.length === 0 ? (
        <Section title="My stuff">
          <Empty>I own nothing. Very zen. Check the Shop tab, or search the attic.</Empty>
        </Section>
      ) : (
        groups.map((g) => (
          <Section key={g.k} title={`${KIND_LABEL[g.k]} · ${g.items.length}`} right={<span className="text-xs text-white/40">{fmtMoney(g.items.reduce((t, a) => t + a.value, 0))}</span>}>
            {g.items.map((a) => (
              <Row
                key={a.id}
                emoji={a.emoji}
                title={a.name}
                subtitle={
                  <>
                    {a.kind === "business" ? null : <CondDot value={a.condition} />} {assetSubtitle(a)}
                  </>
                }
                right={<Money n={a.value} className="font-semibold" />}
                onClick={() => (a.kind === "business" ? onTab("business") : onOpen(a.id))}
              />
            ))}
          </Section>
        ))
      )}
    </>
  );
}

function Bank({ s, act }: PanelProps) {
  const p = s.player;
  const [open, setOpen] = useState(false);
  const offer = loanOffer(s);
  const loan = loanBalance(p);
  const block = manageBlock(s);
  const cash = Math.max(0, Math.floor(p.money));
  const loanSteps = [1000, 5000, 25_000, 100_000, 1_000_000].filter((x) => x < offer.max);
  const giveSteps = [10, 100, 1000, 10_000, 1_000_000].filter((x) => x <= cash);
  return (
    <Card>
      <button className="flex w-full items-center gap-3 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/5 text-xl">🏦</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Bank & charity</span>
          <span className="block truncate text-xs text-white/50">
            {offer.reason ? `Loans: ${offer.reason}` : `Can borrow up to ${fmtMoney(offer.max)} at ${(offer.rate * 100).toFixed(1)}%`}
          </span>
        </span>
        <span className="text-white/40">{open ? "▾" : "▸"}</span>
      </button>
      {open ? (
        <div className="mt-3 space-y-3">
          {p.age >= 18 ? (
            <div>
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-white/45">Borrow ({offer.years}-year loan)</div>
              <div className="flex flex-wrap gap-1.5">
                {offer.reason ? (
                  <span className="text-sm text-white/50">{offer.reason}</span>
                ) : (
                  <>
                    {loanSteps.map((x) => (
                      <Btn key={x} small variant="secondary" onClick={() => act((d) => void takeLoan(d, x))}>
                        {fmtMoney(x)}
                      </Btn>
                    ))}
                    <Btn small variant="secondary" onClick={() => act((d) => void takeLoan(d, offer.max))}>
                      Max {fmtMoney(offer.max)}
                    </Btn>
                  </>
                )}
              </div>
            </div>
          ) : null}
          {loan > 0 ? (
            <div>
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-white/45">Repay (owe {fmtMoney(loan)})</div>
              <div className="flex flex-wrap gap-1.5">
                {[0.25, 0.5, 1].map((f) => {
                  const amt = Math.min(cash, Math.ceil(loan * f));
                  return (
                    <Btn key={f} small variant="good" disabled={!!block || amt <= 0} onClick={() => act((d) => void repayLoan(d, Math.ceil(loanBalance(d.player) * f)))}>
                      {f === 1 ? "All I can" : `${f * 100}%`} · {fmtMoney(amt)}
                    </Btn>
                  );
                })}
              </div>
            </div>
          ) : null}
          <div>
            <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-white/45">Donate to charity</div>
            <div className="flex flex-wrap gap-1.5">
              {block ? (
                <span className="text-sm text-white/50">{block}</span>
              ) : giveSteps.length ? (
                giveSteps.map((x) => (
                  <Btn key={x} small variant="secondary" onClick={() => act((d) => void donate(d, x))}>
                    {fmtMoney(x)}
                  </Btn>
                ))
              ) : (
                <span className="text-sm text-white/50">Need $10</span>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
