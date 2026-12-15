"use client";
// Casino (18+): blackjack, slots, roulette and the racetrack. All results come from the engine.
import { useState } from "react";
import { Btn, Money, Pill, Section, Tabs, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { counter, fmtMoney } from "@/engine/core";
import { HORSES, HORSE_MIN_BET, horseWinChance } from "@/engine/systems/activities";
import Blackjack from "@/components/minigames/Blackjack";
import Roulette from "@/components/minigames/Roulette";
import Slots from "@/components/minigames/Slots";
import { Chip, Fx, Hero } from "./kit";

type Tab = "bj" | "slots" | "roulette" | "horses";
const HORSE_BETS = [20, 100, 500, 2_000];

function Racetrack({ s, act }: Pick<PanelProps, "s" | "act">) {
  const [horse, setHorse] = useState(0);
  const [bet, setBet] = useState(HORSE_BETS[0]);
  const st = actionState(s, "casino-horses");
  const h = HORSES[horse];
  return (
    <div>
      <Section title="Today's field">
        {HORSES.map((x, i) => (
          <button
            key={x.name}
            onClick={() => setHorse(i)}
            className={`flex w-full items-center gap-3 border-b border-white/5 px-3 py-2.5 text-left transition last:border-b-0 ${horse === i ? "bg-amber-400/15" : "hover:bg-white/5"}`}
          >
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/5 text-xl">🏇</span>
            <span className="flex-1 font-semibold">
              #{i + 1} {x.name}
            </span>
            <Pill tone="gold">{x.odds}-1</Pill>
            <Pill>{Math.round(horseWinChance(x.odds) * 100)}%</Pill>
          </button>
        ))}
      </Section>
      <div className="mb-3 flex flex-wrap gap-2">
        {HORSE_BETS.map((b) => (
          <Chip key={b} active={bet === b} disabled={s.player.money < b} onClick={() => setBet(b)}>
            {fmtMoney(b)}
          </Chip>
        ))}
      </div>
      <Btn full disabled={!st.ok || s.player.money < bet} onClick={() => act((d) => runAction(d, "casino-horses", undefined, { horse, bet }))}>
        {!st.ok ? st.reason : s.player.money < bet ? `Need ${fmtMoney(bet)}` : `Bet ${fmtMoney(bet)} on ${h.name} (wins ${fmtMoney(bet * h.odds)})`}
      </Btn>
      <p className="mt-2 text-center text-xs text-white/40">Minimum {fmtMoney(HORSE_MIN_BET)} · 5 races a year</p>
    </div>
  );
}

export default function Casino({ s, act }: PanelProps) {
  const [tab, setTab] = useState<Tab>("bj");
  const p = s.player;
  const net = Number(p.flags.bjNet) || 0;
  return (
    <div>
      <Fx />
      <Hero emoji="🎰" title="The Gilded Lobster Casino" tone="gold">
        <div className="flex flex-wrap items-center gap-2">
          <span>
            Wallet <Money n={p.money} className="font-bold text-white" />
          </span>
          <Pill>🎲 {counter(s, "gambles")} bets</Pill>
          {net !== 0 ? <Pill tone={net > 0 ? "good" : "bad"}>🃏 {net > 0 ? "+" : "-"}{fmtMoney(Math.abs(net))}</Pill> : null}
        </div>
        {p.flags.gamblingHabit ? <div className="mt-2 text-xs text-rose-300">⚠️ I might have a gambling problem. The house always wins in the end.</div> : null}
      </Hero>
      {p.flags.casinoBanned ? (
        <div className="mb-3 rounded-2xl bg-rose-500/15 px-3 py-2 text-sm text-rose-200">The pit boss banned me from the blackjack tables. The other games still take my money.</div>
      ) : null}
      <Tabs
        tabs={[
          { id: "bj", label: "Blackjack" },
          { id: "slots", label: "Slots" },
          { id: "roulette", label: "Roulette" },
          { id: "horses", label: "Horses" },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "bj" ? p.flags.casinoBanned ? <BannedNote /> : <Blackjack s={s} act={act} /> : null}
      {tab === "slots" ? <Slots s={s} act={act} /> : null}
      {tab === "roulette" ? <Roulette s={s} act={act} /> : null}
      {tab === "horses" ? <Racetrack s={s} act={act} /> : null}
    </div>
  );
}

function BannedNote() {
  return <div className="grid h-40 place-items-center rounded-3xl bg-white/5 text-center text-white/60">🚫 Banned from blackjack. Worth it.</div>;
}
