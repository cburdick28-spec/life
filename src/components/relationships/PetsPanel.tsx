"use client";
// Activities > Pets (content only): shelter, breeder and exotic dealer. Exotic pets and breeders
// are a normal part of the game here, no paywall. Stock is deterministic per year (render-safe).
import { useState } from "react";
import { runAction } from "@/engine/actions";
import { fmtMoney, peopleByRole } from "@/engine/core";
import { Bar, Empty, Pill, Row, Section, Tabs, type PanelProps } from "@/components/ui";
import { MAX_PETS, SHOPS, attackOdds, buyBlock, listingFor, petEmoji, type Shop } from "@/engine/systems/pets";

export default function PetsPanel({ s, act }: PanelProps) {
  const [shop, setShop] = useState<Shop>("shelter");
  const p = s.player;
  const mine = peopleByRole(s, "pet");
  const info = SHOPS.find((x) => x.id === shop)!;
  const stock = listingFor(s, shop);
  return (
    <>
      <Tabs tabs={SHOPS.map((x) => ({ id: x.id, label: `${x.emoji} ${x.label}` }))} value={shop} onChange={setShop} />
      <div className="mb-2 flex items-center justify-between px-1 text-xs text-white/50">
        <span>{info.blurb}</span>
        {p.age < info.minAge ? <Pill tone="bad">Age {info.minAge}+</Pill> : p.age < 18 ? <Pill>Parents decide</Pill> : null}
      </div>
      <Section title="Available this year">
        {stock.map((l) => {
          const why = buyBlock(s, shop, l.idx);
          const risky = l.species.danger >= 0.08;
          return (
            <Row
              key={l.idx}
              emoji={l.species.emoji}
              title={`${l.name} ${l.gender === "male" ? "♂" : "♀"}`}
              subtitle={`${l.age === 0 ? "Baby" : `${l.age}-year-old`} ${l.species.name}${risky ? " · ⚠️ can bite" : ""} · lives ~${l.species.lifespan}y`}
              right={p.age < 18 ? (shop === "shelter" ? "Ask" : undefined) : l.price ? fmtMoney(l.price) : "Free"}
              disabled={!!why}
              reason={why || undefined}
              onClick={() => act((d) => runAction(d, "pet-buy", undefined, { shop, idx: l.idx }))}
            />
          );
        })}
      </Section>
      <Section title={`My pets (${mine.length}/${MAX_PETS})`}>
        {mine.length === 0 ? (
          <Empty>No pets yet. The house is suspiciously clean.</Empty>
        ) : (
          mine.map((n) => (
            <div key={n.id} className="flex items-center gap-3 border-b border-white/5 px-3 py-2.5 last:border-b-0">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/5 text-xl">{petEmoji(n)}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">
                  {n.first} <span className="font-normal text-white/50">· {n.species} · {n.age}y</span>
                  {attackOdds(n) >= 0.05 ? <span className="ml-1 text-xs text-rose-300">moody</span> : null}
                </div>
                <Bar value={n.relationship} />
              </div>
            </div>
          ))
        )}
      </Section>
      {mine.length ? <div className="px-1 text-xs text-white/40">Play, walk, vet visits and goodbyes are on each pet&apos;s page in People.</div> : null}
    </>
  );
}
