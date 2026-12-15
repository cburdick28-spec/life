"use client";
// The Back Room: yearly auctions of strange collectibles (bid against rival collectors, odds shown)
// and a private museum that earns ticket money from whatever I put on display.
import { useState } from "react";
import { Btn, Empty, Money, Pill, Row, Section, type PanelProps } from "@/components/ui";
import { fmtMoney } from "@/engine/core";
import {
  auctionLots,
  bidBlock,
  bidOdds,
  closeMuseum,
  displayable,
  displayed,
  hasMuseum,
  museumBlock,
  museumCost,
  museumTicketIncome,
  museumUpkeep,
  openMuseum,
  placeBid,
  toggleDisplay,
  type Lot,
} from "@/engine/systems/heirlooms";
import { manageBlock } from "@/engine/systems/money";
import { Card, Note, OddsPill, StatTile } from "./kit";

export default function BackRoomTab({ s, act, onOpen }: PanelProps & { onOpen: (id: string) => void }) {
  const lots = auctionLots(s);
  const p = s.player;
  return (
    <>
      <div className="mb-3 rounded-3xl border border-white/10 bg-gradient-to-br from-[#2b1a1a] to-[#120d14] p-4">
        <h3 className="text-lg font-black">🕯️ The Back Room</h3>
        <p className="text-sm text-white/60">A velvet-curtained auction house that doesn’t ask questions. New lots every year. One bid per lot.</p>
      </div>
      {p.age < 18 ? <Note>The doorman says I need to be 18. He also says nice try.</Note> : null}
      {p.prison ? <Note tone="bad">No auctions from a prison cell.</Note> : null}
      <Section title={`This year's lots · ${s.year}`}>
        {lots.map((l) => (
          <LotRow key={l.key} s={s} act={act} lot={l} />
        ))}
      </Section>
      <Museum s={s} act={act} onOpen={onOpen} />
    </>
  );
}

function LotRow({ s, act, lot }: { s: PanelProps["s"]; act: PanelProps["act"]; lot: Lot }) {
  const [open, setOpen] = useState(false);
  const [ratio, setRatio] = useState(110);
  const bid = Math.max(1, Math.round((lot.estimate * ratio) / 100));
  const why = bidBlock(s, lot, bid);
  const alreadyBid = why === "Already bid this year";
  return (
    <div>
      <Row
        emoji={lot.def.emoji}
        title={lot.def.name}
        subtitle={alreadyBid ? "Bidding closed for me this year" : `Estimate ${fmtMoney(lot.estimate)}`}
        right={alreadyBid ? <Pill>Closed</Pill> : <span className="text-xs font-bold text-amber-200">{open ? "Hide" : "Bid"}</span>}
        disabled={alreadyBid}
        onClick={() => setOpen((o) => !o)}
      />
      {open && !alreadyBid ? (
        <div className="rise space-y-2 border-b border-white/5 bg-white/[0.03] p-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-white/60">My max bid ({ratio}% of estimate)</span>
            <OddsPill p={bidOdds(s, lot.estimate, bid)} />
          </div>
          <input type="range" min={50} max={200} step={5} value={ratio} onChange={(e) => setRatio(Number(e.target.value))} className="h-2 w-full cursor-pointer accent-amber-400" aria-label="Bid amount" />
          <div className="text-2xl font-black tabular-nums">{fmtMoney(bid)}</div>
          <p className="text-xs text-white/45">If I win, I pay just above the best rival bid, never more than my max. Its real worth is a mystery until appraised.</p>
          <Btn
            full
            disabled={!!why}
            onClick={() => {
              act((d) => void placeBid(d, lot.key, bid));
              setOpen(false);
            }}
          >
            {why || `Raise my paddle · up to ${fmtMoney(bid)}`}
          </Btn>
        </div>
      ) : null}
    </div>
  );
}

function Museum({ s, act, onOpen }: { s: PanelProps["s"]; act: PanelProps["act"]; onOpen: (id: string) => void }) {
  const p = s.player;
  const block = manageBlock(s);
  if (!hasMuseum(s)) {
    const why = museumBlock(s);
    return (
      <Section title="Private museum">
        <Row
          emoji="🏛️"
          title="Open my own museum"
          subtitle={`Display heirlooms & collectibles for ticket money · upkeep ~${fmtMoney(museumUpkeep(s))}/yr`}
          right={<Money n={museumCost(s)} className="font-semibold" />}
          disabled={!!why}
          reason={why || undefined}
          onClick={() => act((d) => void openMuseum(d))}
        />
      </Section>
    );
  }
  const items = s.assets.filter(displayable);
  const shown = displayed(s);
  const income = museumTicketIncome(s);
  const upkeep = museumUpkeep(s);
  return (
    <>
      <Card>
        <div className="mb-2 font-bold">🏛️ {String(p.flags.museumName ?? "My museum")}</div>
        <div className="flex gap-2">
          <StatTile label="On display">{shown.length}</StatTile>
          <StatTile label="Rep">{Math.round(Number(p.flags.museumRep) || 0)}</StatTile>
          <StatTile label="Next year" tone={income - upkeep >= 0 ? "good" : "bad"}>
            {fmtMoney(income - upkeep)}
          </StatTile>
        </div>
      </Card>
      <Section title="Exhibits (tap the right side to toggle)">
        {items.length === 0 ? (
          <Empty>Nothing to show yet. Win an auction or search the attic.</Empty>
        ) : (
          items.map((a) => (
            <div key={a.id} className="flex items-center border-b border-white/5 last:border-b-0">
              <div className="min-w-0 flex-1">
                <Row emoji={a.emoji} title={a.name} subtitle={a.meta.displayed ? "On display" : "In storage"} onClick={() => onOpen(a.id)} />
              </div>
              <button
                disabled={!!block}
                onClick={() => act((d) => void toggleDisplay(d, a.id))}
                className={`mr-3 shrink-0 rounded-full px-3 py-1 text-xs font-bold transition disabled:opacity-40 ${a.meta.displayed ? "bg-emerald-500/20 text-emerald-300" : "bg-white/10 text-white/60"}`}
              >
                {a.meta.displayed ? "Displayed" : "Display"}
              </button>
            </div>
          ))
        )}
      </Section>
      <Section>
        <Row emoji="🏚️" title="Close the museum" subtitle={`Sell the building for ${fmtMoney(Math.round(museumCost(s) * 0.5))}`} danger disabled={!!block} reason={block || undefined} onClick={() => act((d) => void closeMuseum(d))} />
      </Section>
    </>
  );
}
