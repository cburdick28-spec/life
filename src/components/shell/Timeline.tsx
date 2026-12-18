"use client";
// Life Story: the whole life as a scrapbook timeline, grouped by age, with chapters and filters.
import { useMemo, useState } from "react";
import { fullName } from "@/engine/core";
import type { GameState } from "@/engine/types";
import { buildTimeline, filterTimeline, lifeChapters, TIMELINE_FILTERS, type TimelineAge, type TimelineFilter, type TimelineItem } from "@/lib/timeline";
import { Empty, Sheet, Tabs, cx } from "@/components/ui";

const EMPTY_TEXT: Record<TimelineFilter, string> = {
  all: "Nothing worth a scrapbook page yet. Go live a little.",
  love: "No romance on record. My heart is a quiet, empty apartment.",
  work: "No career moments yet. My résumé is a sticky note.",
  money: "No money moments yet. My wallet echoes.",
  drama: "Zero drama. Suspiciously well-behaved.",
};

function Item({ it }: { it: TimelineItem }) {
  return (
    <li
      className={cx(
        "flex items-start gap-2 rounded-xl px-2 py-1.5 text-sm leading-snug",
        it.milestone ? "border border-amber-300/20 bg-amber-400/[0.07]" : "bg-white/[0.03]",
      )}
    >
      <span className="w-5 shrink-0 text-center text-base leading-5" aria-hidden>
        {it.emoji}
      </span>
      <span
        className={cx(
          "min-w-0 flex-1 break-words",
          it.tone === "major" && "font-semibold text-amber-100",
          it.tone === "good" && "text-emerald-200",
          it.tone === "bad" && "text-rose-200",
          it.tone === "neutral" && "text-white/80",
        )}
      >
        {it.text}
      </span>
    </li>
  );
}

function AgeBlock({ a }: { a: TimelineAge }) {
  const big = a.items.some((i) => i.milestone);
  return (
    <div id={`tl-age-${a.age}`} className="relative scroll-mt-2 pb-3 pl-7">
      <span
        className={cx("absolute left-0 top-0.5 grid h-5 w-5 place-items-center rounded-full border-2 text-[9px] font-black", big ? "border-amber-300 bg-amber-400 text-black" : "border-white/25 bg-[var(--panel)] text-white/60")}
        aria-hidden
      >
        {big ? "★" : ""}
      </span>
      <div className="mb-1 flex items-baseline gap-2">
        <span className="text-sm font-black">Age {a.age}</span>
        <span className="text-[11px] text-white/35">{a.year}</span>
      </div>
      <ul className="space-y-1">
        {a.items.map((it, i) => (
          <Item key={i} it={it} />
        ))}
      </ul>
    </div>
  );
}

export default function Timeline({ s, onClose }: { s: GameState; onClose: () => void }) {
  const [filter, setFilter] = useState<TimelineFilter>("all");
  const [onlyBig, setOnlyBig] = useState(false);
  const all = useMemo(() => buildTimeline(s), [s]);
  const age = s.dead?.age ?? s.player.age;
  const chapters = useMemo(() => lifeChapters(all, age), [all, age]);
  const shown = useMemo(() => {
    const f = filterTimeline(all, filter);
    return onlyBig ? f.map((a) => ({ ...a, items: a.items.filter((i) => i.milestone) })).filter((a) => a.items.length) : f;
  }, [all, filter, onlyBig]);

  const moments = all.reduce((n, a) => n + a.items.length, 0);
  const milestones = all.reduce((n, a) => n + a.items.filter((i) => i.milestone).length, 0);

  const jump = (from: number, to: number) => {
    const target = shown.find((a) => a.age >= from && a.age <= to);
    if (target) document.getElementById(`tl-age-${target.age}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <Sheet title="Life Story" emoji="📖" onClose={onClose}>
      <div className="mb-3 px-1">
        <div className="truncate text-base font-black">{fullName(s.player)}</div>
        <div className="text-xs text-white/50">
          {s.player.birthYear}–{s.dead ? s.dead.year : "now"} · {moments} {moments === 1 ? "moment" : "moments"} · {milestones} {milestones === 1 ? "milestone" : "milestones"}
        </div>
      </div>

      <div className="-mx-3 mb-3 overflow-x-auto px-3 pb-1">
        <div className="flex gap-2">
          {chapters.map((c) => (
            <button
              key={c.id}
              onClick={() => jump(c.from, c.to)}
              disabled={!c.count}
              className="w-36 shrink-0 rounded-2xl border border-white/10 bg-white/[0.04] p-2.5 text-left transition hover:bg-white/[0.08] disabled:opacity-40"
            >
              <div className="flex items-center gap-1.5">
                <span aria-hidden>{c.emoji}</span>
                <span className="truncate text-sm font-bold">{c.label}</span>
              </div>
              <div className="text-[10px] text-white/40">
                Ages {c.from}–{c.to} · {c.milestones}★
              </div>
              <div className="mt-1 line-clamp-2 text-[11px] leading-snug text-white/65">{c.highlight ? `${c.highlight.emoji} ${c.highlight.text}` : "A quiet stretch."}</div>
            </button>
          ))}
        </div>
      </div>

      <Tabs tabs={TIMELINE_FILTERS} value={filter} onChange={setFilter} />
      <div className="mb-3 flex justify-end px-1">
        <button
          onClick={() => setOnlyBig((v) => !v)}
          aria-pressed={onlyBig}
          className={cx("rounded-full px-2.5 py-1 text-xs font-semibold transition", onlyBig ? "bg-amber-400 text-black" : "bg-white/5 text-white/60 hover:bg-white/10")}
        >
          ★ Milestones only
        </button>
      </div>

      {shown.length ? (
        <div className="relative">
          <span className="absolute bottom-3 left-[9px] top-2 w-0.5 rounded bg-white/10" aria-hidden />
          {shown.map((a) => (
            <AgeBlock key={a.age} a={a} />
          ))}
        </div>
      ) : (
        <Empty>{onlyBig ? "No milestones here yet." : EMPTY_TEXT[filter]}</Empty>
      )}
    </Sheet>
  );
}
