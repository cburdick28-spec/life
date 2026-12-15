"use client";
// Desktop right pane: the same panels as mobile, rendered inline instead of as sheets.
import { useState } from "react";
import type { GameState } from "@/engine/types";
import type { Tab } from "@/lib/store";
import ActivitiesPanel from "@/components/panels/ActivitiesPanel";
import AssetsPanel from "@/components/panels/AssetsPanel";
import CareerPanel from "@/components/panels/CareerPanel";
import RelationshipsPanel from "@/components/panels/RelationshipsPanel";
import { SheetMode, cx } from "@/components/ui";
import { locked, tabMeta } from "./BottomNav";

type PaneTab = Exclude<Tab, "life">;
const PANE_TABS: PaneTab[] = ["career", "people", "assets", "activities"];

export default function ActionsPane({ s, act }: { s: GameState; act: (fn: (s: GameState) => void) => void }) {
  const [tab, setTab] = useState<PaneTab>("activities");
  const [nonce, setNonce] = useState(0);
  const effective: PaneTab = locked(s, tab) !== null ? "people" : tab;
  const close = () => setNonce((n) => n + 1); // "close" = back to the panel's root
  const props = { s, act, close };
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4">
      <div className="flex gap-1 rounded-2xl bg-white/5 p-1">
        {PANE_TABS.map((t) => {
          const m = tabMeta(s, t);
          const gate = locked(s, t);
          return (
            <button
              key={t}
              disabled={gate !== null}
              onClick={() => {
                setTab(t);
                setNonce((n) => n + 1);
              }}
              className={cx("flex-1 rounded-xl px-2 py-2 text-sm font-semibold transition disabled:opacity-35", effective === t ? "bg-white/15" : "text-white/60 hover:text-white")}
            >
              {gate !== null ? `🔒 ${gate}+` : `${m.emoji} ${m.label}`}
            </button>
          );
        })}
      </div>
      <div className="min-h-0 flex-1" key={`${effective}-${nonce}`}>
        <SheetMode.Provider value="inline">
          {effective === "career" && <CareerPanel {...props} />}
          {effective === "people" && <RelationshipsPanel {...props} />}
          {effective === "assets" && <AssetsPanel {...props} />}
          {effective === "activities" && <ActivitiesPanel {...props} />}
        </SheetMode.Provider>
      </div>
    </div>
  );
}
