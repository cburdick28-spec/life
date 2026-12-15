"use client";
// Shop: this year's listings by category. Tap a listing to see the buy card (cash / mortgage).
import { useState } from "react";
import { Btn, Empty, Money, Row, Section, Tabs, type PanelProps } from "@/components/ui";
import { fmtMoney } from "@/engine/core";
import { SHOP_CATS, buyBlock, buyListing, listings, mortgageQuote, type Listing, type ShopCat } from "@/engine/systems/money";
import { CondDot, Note } from "./kit";

export default function ShopTab({ s, act }: PanelProps) {
  const p = s.player;
  const [cat, setCat] = useState<ShopCat>(p.age >= 18 ? "house" : "instrument");
  const [open, setOpen] = useState<string | null>(null);
  const meta = SHOP_CATS.find((c) => c.id === cat)!;
  const list = listings(s, cat);
  return (
    <>
      <Tabs
        tabs={SHOP_CATS.map((c) => ({ id: c.id, label: c.emoji }))}
        value={cat}
        onChange={(c) => {
          setCat(c);
          setOpen(null);
        }}
      />
      <div className="-mt-1 mb-2 px-1 text-xs text-white/45">
        {meta.label} · new listings every year{cat === "house" ? ` in ${p.city}` : ""}
        {p.age < meta.minAge ? ` · Age ${meta.minAge}+` : ""}
      </div>
      {cat === "aircraft" && !p.flags.pilotLicense ? <Note>No pilot license: I’d have to pay a pilot every year. (Licenses are under Activities.)</Note> : null}
      {list.length === 0 ? (
        <Section>
          <Empty>Nothing for sale right now.</Empty>
        </Section>
      ) : (
        <Section>
          {list.map((l) => {
            const cashWhy = buyBlock(s, l, "cash");
            const mortWhy = l.kind === "house" ? buyBlock(s, l, "mortgage") : "n/a";
            const canAny = !cashWhy || !mortWhy;
            const isOpen = open === l.key;
            return (
              <div key={l.key}>
                <Row
                  emoji={l.emoji}
                  title={l.name}
                  subtitle={
                    <>
                      <CondDot value={l.condition} /> {l.blurb}
                    </>
                  }
                  right={
                    <span className="text-right">
                      <Money n={l.price} className="block font-bold text-white" />
                      {l.kind === "house" ? <span className="block text-[11px] text-white/45">{fmtMoney(mortgageQuote(s, l.price).monthly)}/mo</span> : null}
                    </span>
                  }
                  disabled={!canAny && !isOpen}
                  reason={canAny ? undefined : (cashWhy || undefined)}
                  onClick={() => setOpen(isOpen ? null : l.key)}
                />
                {isOpen ? <BuyCard s={s} act={act} l={l} onDone={() => setOpen(null)} /> : null}
              </div>
            );
          })}
        </Section>
      )}
    </>
  );
}

function BuyCard({ s, act, l, onDone }: { s: PanelProps["s"]; act: PanelProps["act"]; l: Listing; onDone: () => void }) {
  const cashWhy = buyBlock(s, l, "cash");
  const q = mortgageQuote(s, l.price);
  const mortWhy = l.kind === "house" ? buyBlock(s, l, "mortgage") : false;
  return (
    <div className="rise space-y-2 border-b border-white/5 bg-white/[0.03] px-3 py-3">
      <div className="text-sm text-white/70">{l.blurb}</div>
      <Btn
        full
        disabled={!!cashWhy}
        onClick={() => {
          act((d) => void buyListing(d, l.key, "cash"));
          onDone();
        }}
      >
        {cashWhy ? `Cash: ${cashWhy}` : `Pay ${fmtMoney(l.price)} cash`}
      </Btn>
      {l.kind === "house" ? (
        <>
          <Btn
            full
            variant="secondary"
            disabled={!!mortWhy}
            onClick={() => {
              act((d) => void buyListing(d, l.key, "mortgage"));
              onDone();
            }}
          >
            {mortWhy ? `Mortgage: ${mortWhy}` : `Mortgage: ${fmtMoney(q.down)} down`}
          </Btn>
          <div className="text-center text-xs text-white/45">
            20% down · {(q.rate * 100).toFixed(2)}% APR · 30 years · {fmtMoney(q.monthly)}/month
          </div>
        </>
      ) : null}
    </div>
  );
}
