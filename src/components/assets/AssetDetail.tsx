"use client";
// One owned asset: stats, sell (list price + odds), renovate/repair, insurance, heirloom & collectible actions.
import { useState } from "react";
import { Bar, Btn, Money, Pill, Row, Section, type PanelProps } from "@/components/ui";
import { fmtMoney } from "@/engine/core";
import type { Asset } from "@/engine/types";
import {
  SELLABLE,
  manageBlock,
  premium,
  renoBlock,
  renoCost,
  renoOptions,
  renovate,
  saleOdds,
  sellAsset,
  sellBlock,
  toggleInsurance,
} from "@/engine/systems/money";
import {
  RARITY_LABEL,
  appraisalFee,
  appraise,
  appraiseBlock,
  breakChance,
  dealerOffer,
  displayable,
  donateHeirloom,
  hasMuseum,
  heirloomEstimate,
  restoreBlock,
  restoreCost,
  restoreHeirloom,
  sellHeirloom,
  sellToCollector,
  toggleDisplay,
  type Rarity,
} from "@/engine/systems/heirlooms";
import { Card, Note, OddsPill } from "./kit";

const RARITY_TONE: Record<Rarity, "neutral" | "good" | "gold" | "bad"> = { common: "neutral", uncommon: "good", rare: "gold", legendary: "bad" };

export default function AssetDetail({ s, act, a }: PanelProps & { a: Asset }) {
  const block = manageBlock(s);
  const hidden = a.kind === "heirloom" && !a.meta.appraised;
  const [lo, hi] = a.kind === "heirloom" ? heirloomEstimate(a) : [a.value, a.value];
  const gain = a.value - a.purchasePrice;
  return (
    <>
      <Card>
        <div className="flex items-center gap-3">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/5 text-3xl">{a.emoji}</span>
          <div className="min-w-0 flex-1">
            <div className="text-xs uppercase tracking-wider text-white/45">{hidden ? "Estimated value" : "Market value"}</div>
            <div className="text-2xl font-black tabular-nums">{hidden ? `${fmtMoney(lo)} – ${fmtMoney(hi)}` : fmtMoney(a.value)}</div>
            <div className="mt-0.5 flex flex-wrap gap-1">
              {a.rarity ? <Pill tone={RARITY_TONE[a.rarity as Rarity]}>{RARITY_LABEL[a.rarity as Rarity]}</Pill> : null}
              {a.meta.haunted ? <Pill tone="bad">👻 Haunted</Pill> : null}
              {a.meta.classic ? <Pill tone="gold">Classic</Pill> : null}
              {a.meta.vintage ? <Pill tone="gold">Vintage</Pill> : null}
              {a.meta.lucky ? <Pill tone="good">🍀 Lucky</Pill> : null}
              {a.meta.broken ? <Pill tone="bad">Broken</Pill> : null}
            </div>
          </div>
        </div>
        <div className="mt-3">
          <Bar label="Condition" value={a.condition} />
        </div>
      </Card>

      <Section title="Details">
        {a.meta.location ? <Row emoji="📍" title="Location" subtitle={String(a.meta.location)} /> : null}
        <Row emoji="🧾" title={a.purchasePrice > 0 ? "Paid" : "Found"} subtitle={`Year ${a.yearBought}`} right={a.purchasePrice > 0 ? <Money n={a.purchasePrice} /> : "free"} />
        {!hidden && a.purchasePrice > 0 ? <Row emoji={gain >= 0 ? "📈" : "📉"} title={gain >= 0 ? "Gain" : "Loss"} right={<Money n={gain} />} /> : null}
        {a.mortgage ? (
          <Row emoji="🏦" title="Mortgage" subtitle={`${fmtMoney(Math.round(a.mortgage.yearlyPayment / 12))}/mo · ${a.mortgage.yearsLeft} yrs left`} right={<Money n={-a.mortgage.balance} />} />
        ) : null}
        {a.kind === "aircraft" && !s.player.flags.pilotLicense ? <Row emoji="🧑‍✈️" title="Hired pilot" subtitle="No pilot license, so I pay a pilot every year" /> : null}
        {premium(a) > 0 ? (
          <Row
            emoji="🛡️"
            title={a.meta.insured ? "Insured" : "Not insured"}
            subtitle={`${fmtMoney(premium(a))}/yr · covers 80% of repairs`}
            right={<span className="text-xs font-bold text-amber-200">{a.meta.insured ? "Cancel" : "Insure"}</span>}
            disabled={!!block}
            reason={block || undefined}
            onClick={() => act((d) => void toggleInsurance(d, a.id))}
          />
        ) : null}
      </Section>

      {a.kind === "heirloom" ? <HeirloomActions s={s} act={act} a={a} /> : null}
      {a.kind === "collectible" ? <CollectibleActions s={s} act={act} a={a} /> : null}

      {renoOptions(a).length ? (
        <Section title={a.kind === "house" ? "Renovate" : "Repair & restore"}>
          {renoOptions(a).map((o) => {
            const why = renoBlock(s, a, o);
            return (
              <Row
                key={o.id}
                emoji={o.emoji}
                title={o.label}
                subtitle={`+${o.gain[0]}–${o.gain[1]} condition`}
                right={<Money n={renoCost(a, o)} />}
                disabled={!!why}
                reason={why || undefined}
                onClick={() => act((d) => void renovate(d, a.id, o.id))}
              />
            );
          })}
        </Section>
      ) : null}

      {SELLABLE.includes(a.kind) ? <SellBox s={s} act={act} a={a} /> : null}
    </>
  );
}

function SellBox({ s, act, a }: { s: PanelProps["s"]; act: PanelProps["act"]; a: Asset }) {
  const [ratio, setRatio] = useState(100);
  const price = Math.max(1, Math.round((a.value * ratio) / 100));
  const why = sellBlock(s, a);
  const owed = a.mortgage?.balance ?? 0;
  return (
    <Section title="Sell">
      <div className="space-y-3 p-3">
        <div className="flex items-center justify-between text-sm">
          <span className="text-white/60">List price ({ratio}% of value)</span>
          <OddsPill p={saleOdds(a, price)} />
        </div>
        <input type="range" min={60} max={180} step={5} value={ratio} onChange={(e) => setRatio(Number(e.target.value))} className="h-2 w-full cursor-pointer accent-amber-400" aria-label="List price" />
        <div className="flex items-baseline justify-between">
          <span className="text-2xl font-black tabular-nums">{fmtMoney(price)}</span>
          {owed > 0 ? <span className="text-xs text-white/50">I’d net {fmtMoney(price - owed)} after the mortgage</span> : null}
        </div>
        <p className="text-xs text-white/45">If nobody bites at my price, I might get a lowball offer instead, or no buyers at all.</p>
        {a.rental?.tenantId ? <Note>Selling ends the current lease.</Note> : null}
        <Btn
          full
          disabled={!!why}
          onClick={() => {
            act((d) => void sellAsset(d, a.id, price));
          }}
        >
          {why || `List it for ${fmtMoney(price)}`}
        </Btn>
      </div>
    </Section>
  );
}

function HeirloomActions({ s, act, a }: { s: PanelProps["s"]; act: PanelProps["act"]; a: Asset }) {
  const block = manageBlock(s);
  const ap = appraiseBlock(s, a);
  const rs = restoreBlock(s, a);
  const [olo, ohi] = dealerOffer(s, a);
  return (
    <Section title="Keepsake">
      <Row emoji="🧐" title="Appraise" subtitle={a.meta.appraised ? "Appraised" : "Find out what it's really worth"} right={a.meta.appraised ? "✓" : <Money n={appraisalFee(a)} />} disabled={!!ap} reason={a.meta.appraised ? undefined : ap || undefined} onClick={() => act((d) => void appraise(d, a.id))} />
      <Row
        emoji="🪄"
        title="Restore"
        subtitle={`+20–50 condition · ${Math.round(breakChance(a) * 100)}% chance they break it`}
        right={<Money n={restoreCost(a)} />}
        disabled={!!rs}
        reason={rs || undefined}
        onClick={() => act((d) => void restoreHeirloom(d, a.id))}
      />
      {hasMuseum(s) && displayable(a) ? (
        <Row emoji="🏛️" title={a.meta.displayed ? "Take off display" : "Put on display"} subtitle="My private museum" disabled={!!block} reason={block || undefined} onClick={() => act((d) => void toggleDisplay(d, a.id))} />
      ) : null}
      <Row
        emoji="🏺"
        title="Sell to an antiques dealer"
        subtitle={a.meta.appraised ? "Fair offers once it's appraised" : "Dealers lowball unappraised items"}
        right={`${fmtMoney(olo)}–${fmtMoney(ohi)}`}
        disabled={!!block}
        reason={block || undefined}
        onClick={() => act((d) => void sellHeirloom(d, a.id))}
      />
      <Row
        emoji="🎁"
        title="Donate to a museum"
        subtitle="Good karma, a little plaque"
        disabled={!!block}
        reason={block || undefined}
        onClick={() => act((d) => void donateHeirloom(d, a.id))}
      />
    </Section>
  );
}

function CollectibleActions({ s, act, a }: { s: PanelProps["s"]; act: PanelProps["act"]; a: Asset }) {
  const block = manageBlock(s);
  const ap = appraiseBlock(s, a);
  return (
    <Section title="Collectible">
      <Row emoji="🧐" title="Appraise" subtitle={a.meta.appraised ? "Appraised" : "Was it a steal or a scam?"} right={a.meta.appraised ? "✓" : <Money n={appraisalFee(a)} />} disabled={!!ap} reason={a.meta.appraised ? undefined : ap || undefined} onClick={() => act((d) => void appraise(d, a.id))} />
      {hasMuseum(s) ? (
        <Row emoji="🏛️" title={a.meta.displayed ? "Take off display" : "Put on display"} subtitle="Earns ticket money every year" disabled={!!block} reason={block || undefined} onClick={() => act((d) => void toggleDisplay(d, a.id))} />
      ) : null}
      <Row
        emoji="🤫"
        title="Private sale to a collector"
        subtitle="80–110% of value, instantly"
        disabled={!!block}
        reason={block || undefined}
        onClick={() => act((d) => void sellToCollector(d, a.id))}
      />
      <Row
        emoji="🎁"
        title="Donate to a museum"
        disabled={!!block}
        reason={block || undefined}
        onClick={() => act((d) => void donateHeirloom(d, a.id))}
      />
    </Section>
  );
}
