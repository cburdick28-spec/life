"use client";
// The Attic: once per real day, pick a box, get a keepsake (with a little reveal animation).
import { useRef, useState } from "react";
import { Empty, Money, Pill, Row, Section, cx, type PanelProps } from "@/components/ui";
import { fmtMoney } from "@/engine/core";
import { ATTIC_BOXES, RARITY_LABEL, atticBlock, heirloomEstimate, localDay, rarityOdds, searchAttic, type Rarity } from "@/engine/systems/heirlooms";
import { CondDot, Note, useToday } from "./kit";

const RARITY_STYLE: Record<Rarity, string> = {
  common: "from-slate-400/30 to-slate-600/10 border-slate-300/30",
  uncommon: "from-emerald-400/30 to-emerald-700/10 border-emerald-300/40",
  rare: "from-sky-400/35 to-indigo-700/15 border-sky-300/50",
  legendary: "from-amber-300/50 to-pink-600/25 border-amber-200/70",
};
const RARITY_PILL: Record<Rarity, "neutral" | "good" | "gold" | "bad"> = { common: "neutral", uncommon: "good", rare: "gold", legendary: "bad" };

export default function AtticTab({ s, act, onOpen }: PanelProps & { onOpen: (id: string) => void }) {
  const today = useToday();
  const [opening, setOpening] = useState<number | null>(null);
  const [revealId, setRevealId] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const block = today ? atticBlock(s, today) : "Loading…";
  const doneToday = !!today && s.lastAtticDay === today;
  const heirlooms = s.assets.filter((a) => a.kind === "heirloom").slice().reverse();
  const lastFind = typeof s.player.flags.lastAtticFind === "string" ? s.assets.find((a) => a.id === s.player.flags.lastAtticFind) : undefined;

  const pickBox = (i: number) => {
    if (opening !== null || block) return;
    setOpening(i);
    setRevealId(null);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const day = localDay();
      act((d) => void searchAttic(d, day, i));
      setOpening(null);
      setRevealId("pending");
    }, 850);
  };

  // after the act lands, reveal the newest find
  const showReveal = revealId === "pending" && lastFind && doneToday ? lastFind : null;
  const odds = rarityOdds(s);

  return (
    <>
      <style>{`
        @keyframes attic-shake { 0%,100%{transform:rotate(0)} 20%{transform:rotate(-8deg)} 40%{transform:rotate(7deg)} 60%{transform:rotate(-5deg)} 80%{transform:rotate(4deg)} }
        @keyframes attic-reveal { 0%{transform:scale(.4) rotate(-12deg);opacity:0} 60%{transform:scale(1.08) rotate(3deg);opacity:1} 100%{transform:scale(1) rotate(0)} }
        @keyframes attic-glow { 0%,100%{box-shadow:0 0 0 0 rgba(251,191,36,.0)} 50%{box-shadow:0 0 32px 6px rgba(251,191,36,.35)} }
        .attic-shake{animation:attic-shake .45s ease-in-out infinite}
        .attic-reveal{animation:attic-reveal .6s cubic-bezier(.2,.9,.3,1.3) both}
        .attic-glow{animation:attic-glow 1.6s ease-in-out infinite}
        @media (prefers-reduced-motion: reduce){.attic-shake,.attic-reveal,.attic-glow{animation:none}}
      `}</style>

      <div className="mb-3 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-[#2a2238] to-[#14111d] p-4">
        <div className="mb-1 flex items-center justify-between">
          <h3 className="text-lg font-black">🔦 The Attic</h3>
          <Pill tone={doneToday ? "neutral" : "gold"}>{doneToday ? "Searched today" : "1 search today"}</Pill>
        </div>
        <p className="mb-3 text-sm text-white/60">Dusty boxes full of family junk. Or treasure. One search per day, resets at midnight.</p>

        {showReveal && showReveal.rarity ? (
          <button onClick={() => onOpen(showReveal.id)} className={cx("attic-reveal mb-3 flex w-full items-center gap-3 rounded-2xl border bg-gradient-to-br p-3 text-left", RARITY_STYLE[showReveal.rarity as Rarity], showReveal.rarity === "legendary" && "attic-glow")}>
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-black/30 text-4xl">{showReveal.emoji}</span>
            <span className="min-w-0 flex-1">
              <Pill tone={RARITY_PILL[showReveal.rarity as Rarity]}>{RARITY_LABEL[showReveal.rarity as Rarity]}</Pill>
              <span className="mt-1 block font-bold leading-tight">{showReveal.name}</span>
              <span className="block text-xs text-white/60">
                Est. {fmtMoney(heirloomEstimate(showReveal)[0])} – {fmtMoney(heirloomEstimate(showReveal)[1])} · tap to appraise
              </span>
            </span>
          </button>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          {ATTIC_BOXES.map((b, i) => (
            <button
              key={b.id}
              disabled={!!block || opening !== null}
              onClick={() => pickBox(i)}
              className={cx(
                "group rounded-2xl border border-white/10 bg-white/5 p-3 text-left transition enabled:hover:-translate-y-0.5 enabled:hover:bg-white/10 disabled:opacity-45",
                opening === i && "border-amber-300/60 bg-amber-300/10 !opacity-100",
              )}
            >
              <span className={cx("mb-1 block text-3xl", opening === i && "attic-shake")}>{b.emoji}</span>
              <span className="block text-sm font-semibold leading-tight">{b.name}</span>
              <span className="block text-[11px] text-white/45">{b.blurb}</span>
            </button>
          ))}
        </div>
        {block && !doneToday ? <p className="mt-2 text-center text-xs text-white/50">{block}</p> : null}
        {doneToday ? <p className="mt-2 text-center text-xs text-white/50">Come back tomorrow for another search.</p> : null}
        <p className="mt-3 text-center text-[11px] text-white/40">
          Odds: common {Math.round(odds.common * 100)}% · uncommon {Math.round(odds.uncommon * 100)}% · rare {(odds.rare * 100).toFixed(1)}% · legendary {(odds.legendary * 100).toFixed(1)}%
          <br />
          Being a good person helps. The iron chest has better odds but tenants of its own.
        </p>
      </div>

      {s.player.prison ? <Note tone="bad">No attic in prison. I checked under the bunk.</Note> : null}

      <Section title={`My heirlooms · ${heirlooms.length}`}>
        {heirlooms.length === 0 ? (
          <Empty>Nothing yet. Pick a box!</Empty>
        ) : (
          heirlooms.map((a) => {
            const [lo, hi] = heirloomEstimate(a);
            return (
              <Row
                key={a.id}
                emoji={a.emoji}
                title={a.name}
                subtitle={
                  <>
                    {a.rarity ? RARITY_LABEL[a.rarity as Rarity] : ""} · <CondDot value={a.condition} />
                    {a.meta.broken ? " · broken" : ""}
                  </>
                }
                right={a.meta.appraised ? <Money n={a.value} className="font-semibold" /> : <span className="text-xs text-white/50">{`~${fmtMoney(Math.round((lo + hi) / 2))}`}</span>}
                onClick={() => onOpen(a.id)}
              />
            );
          })
        )}
      </Section>
    </>
  );
}
