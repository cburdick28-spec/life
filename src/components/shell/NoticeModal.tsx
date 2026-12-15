"use client";
import { useEffect } from "react";
import { fmtMoney } from "@/engine/core";
import type { GameState, StatKey } from "@/engine/types";
import { Btn, Modal, cx } from "@/components/ui";

const EMO: Record<StatKey, string> = { happiness: "😊 Happiness", health: "❤️ Health", smarts: "🧠 Smarts", looks: "✨ Looks" };

export default function NoticeModal({ s, onDismiss }: { s: GameState; onDismiss: () => void }) {
  const n = s.notices[0];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
        e.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);
  if (!n) return null;
  const deltas = Object.entries(n.deltas ?? {}).filter(([, v]) => v) as [StatKey, number][];
  return (
    <Modal onClose={onDismiss}>
      <div
        className={cx(
          "px-5 pb-3 pt-5",
          n.tone === "good" && "bg-gradient-to-br from-emerald-500/20 to-transparent",
          n.tone === "bad" && "bg-gradient-to-br from-rose-500/20 to-transparent",
          n.tone === "major" && "bg-gradient-to-br from-amber-400/20 to-transparent",
        )}
      >
        {n.emoji ? <div className="mb-2 text-4xl">{n.emoji}</div> : null}
        <h2 className="text-lg font-black">{n.title}</h2>
        <p className="mt-1 text-[15px] leading-relaxed text-white/90">{n.text}</p>
        {deltas.length || n.money ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {deltas.map(([k, v]) => (
              <span key={k} className={cx("rounded-lg px-2 py-1 text-xs font-bold", v > 0 ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300")}>
                {EMO[k]} {v > 0 ? "+" : ""}
                {v}
              </span>
            ))}
            {n.money ? (
              <span className={cx("rounded-lg px-2 py-1 text-xs font-bold", n.money > 0 ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300")}>
                💵 {n.money > 0 ? "+" : ""}
                {fmtMoney(n.money)}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="p-4 pt-2">
        <Btn full onClick={onDismiss}>
          {s.notices.length > 1 ? `OK (${s.notices.length - 1} more)` : "OK"}
        </Btn>
      </div>
    </Modal>
  );
}
