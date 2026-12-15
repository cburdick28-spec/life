"use client";
// Mobile bottom tabs (Life · Work/School · People · Things · Do) + floating "+1 year" button.
import type { GameState } from "@/engine/types";
import type { Tab } from "@/lib/store";
import { cx } from "@/components/ui";

/** Progressive reveal: tabs unlock with age (shown locked, never hidden). */
export const TAB_GATES: Record<Exclude<Tab, "life">, number> = { career: 3, people: 0, activities: 4, assets: 6 };

export function tabMeta(s: GameState, t: Tab): { emoji: string; label: string } {
  const p = s.player;
  switch (t) {
    case "life":
      return { emoji: "📖", label: "Life" };
    case "career":
      return p.age < 18 && !p.career ? { emoji: "🎒", label: "School" } : { emoji: "💼", label: "Work" };
    case "people":
      return { emoji: "❤️", label: "People" };
    case "assets":
      return { emoji: "🏠", label: "Things" };
    case "activities":
      return { emoji: "⭐", label: "Do" };
  }
}

export function locked(s: GameState, t: Tab): number | null {
  if (t === "life") return null;
  const gate = TAB_GATES[t];
  return s.player.age < gate ? gate : null;
}

export const TABS: Tab[] = ["life", "career", "people", "assets", "activities"];

export function AgeButton({ s, onAge, big }: { s: GameState; onAge: () => void; big?: boolean }) {
  const blocked = s.queue.length > 0 || !!s.dead;
  return (
    <button
      onClick={onAge}
      disabled={blocked}
      aria-label="Age up one year"
      title={blocked ? "Make your choice first" : "Age up (Space)"}
      className={cx(
        "rounded-full bg-gradient-to-br from-amber-400 to-pink-500 font-black text-black shadow-lg shadow-pink-500/30 transition active:scale-95 disabled:opacity-40",
        big ? "w-full py-4 text-xl" : "grid h-[68px] w-[68px] place-items-center",
        !blocked && !big && "pulse-ring",
      )}
    >
      {big ? (
        "+1 year"
      ) : (
        <span className="leading-none">
          <span className="block text-xl">+1</span>
          <span className="block text-[10px]">YEAR</span>
        </span>
      )}
    </button>
  );
}

export default function BottomNav({ s, active, onTab, onAge }: { s: GameState; active: Tab; onTab: (t: Tab) => void; onAge: () => void }) {
  return (
    <>
      <div className="pointer-events-none fixed bottom-[86px] right-[max(1rem,calc(50vw-14rem+1rem))] z-20">
        <div className="pointer-events-auto">
          <AgeButton s={s} onAge={onAge} />
        </div>
      </div>
      <nav className="flex gap-1 border-t border-white/10 bg-[var(--panel)] px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5">
        {TABS.map((t) => {
          const m = tabMeta(s, t);
          const gate = locked(s, t);
          return (
            <button
              key={t}
              onClick={() => onTab(t)}
              disabled={gate !== null}
              aria-label={gate !== null ? `${m.label} unlocks at age ${gate}` : m.label}
              className={cx(
                "flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 transition active:scale-95 disabled:opacity-35",
                active === t ? "bg-white/10 text-white" : "text-white/65 hover:bg-white/5",
              )}
            >
              <span className="text-xl leading-none">{gate !== null ? "🔒" : m.emoji}</span>
              <span className="text-[10px] font-semibold">{gate !== null ? `Age ${gate}+` : m.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
