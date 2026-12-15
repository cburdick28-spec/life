"use client";
// Assets: everything money. Owned · Shop · Markets · Property · Business · Attic · Back Room.
import { useState } from "react";
import { Sheet, cx, type PanelProps } from "@/components/ui";
import { fmtMoney } from "@/engine/core";
import { trueNetWorth } from "@/engine/systems/money";
import { businesses } from "@/engine/systems/business";
import AssetDetail from "@/components/assets/AssetDetail";
import AtticTab from "@/components/assets/AtticTab";
import BackRoomTab from "@/components/assets/BackRoomTab";
import BusinessTab from "@/components/assets/BusinessTab";
import MarketsTab from "@/components/assets/MarketsTab";
import OwnedTab from "@/components/assets/OwnedTab";
import PropertyTab from "@/components/assets/PropertyTab";
import ShopTab from "@/components/assets/ShopTab";
import { Note, TabStrip, useToday } from "@/components/assets/kit";

type TabId = "owned" | "shop" | "markets" | "property" | "business" | "attic" | "backroom";

export default function AssetsPanel({ s, act, close }: PanelProps) {
  const [tab, setTab] = useState<TabId>("owned");
  const [detail, setDetail] = useState<string | null>(null);
  const today = useToday();
  const p = s.player;
  const asset = detail ? s.assets.find((a) => a.id === detail) : undefined;

  if (asset) {
    return (
      <Sheet title={asset.name} emoji={asset.emoji} onClose={close} onBack={() => setDetail(null)}>
        <AssetDetail s={s} act={act} close={close} a={asset} />
      </Sheet>
    );
  }

  const nw = trueNetWorth(s);
  const atticReady = !!today && s.lastAtticDay !== today && p.age >= 5 && !p.prison && p.alive;
  const tabs: { id: TabId; label: string; emoji: string; dot?: boolean }[] = [
    { id: "owned", label: "Owned", emoji: "🧾" },
    { id: "shop", label: "Shop", emoji: "🛍️" },
    { id: "markets", label: "Markets", emoji: "📈" },
    { id: "property", label: "Property", emoji: "🏘️" },
    { id: "business", label: "Business", emoji: "🚀", dot: businesses(s).some((b) => Number(b.meta.lastProfit) < 0) },
    { id: "attic", label: "Attic", emoji: "🔦", dot: atticReady },
    { id: "backroom", label: "Back Room", emoji: "🕯️" },
  ];
  const props = { s, act, close };

  return (
    <Sheet title="Assets" emoji="💰" onClose={close}>
      <div className="mb-3 flex items-stretch gap-2">
        <div className="flex-1 rounded-2xl border border-emerald-400/20 bg-gradient-to-br from-emerald-500/15 to-emerald-900/5 px-3 py-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-200/70">Cash</div>
          <div className={cx("text-xl font-black tabular-nums", p.money < 0 ? "text-rose-300" : "text-white")}>{fmtMoney(p.money)}</div>
        </div>
        <div className="flex-1 rounded-2xl border border-amber-300/20 bg-gradient-to-br from-amber-400/15 to-pink-700/5 px-3 py-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-200/70">Net worth</div>
          <div className={cx("text-xl font-black tabular-nums", nw < 0 ? "text-rose-300" : "text-white")}>{fmtMoney(nw)}</div>
        </div>
      </div>

      {p.prison ? <Note tone="bad">⛓️ I’m in prison. No shopping, trading or deals until I’m out. My stuff still ages, earns and costs money without me.</Note> : null}
      {!p.prison && p.money < 0 ? <Note tone="bad">💸 I’m {fmtMoney(-p.money)} in the hole. Purchases are blocked until I’m back above zero. The bank can help (for a price).</Note> : null}

      <TabStrip tabs={tabs} value={tab} onChange={setTab} />

      {tab === "owned" && <OwnedTab {...props} onOpen={setDetail} onTab={(t) => setTab(t)} />}
      {tab === "shop" && <ShopTab {...props} />}
      {tab === "markets" && <MarketsTab {...props} />}
      {tab === "property" && <PropertyTab {...props} />}
      {tab === "business" && <BusinessTab {...props} />}
      {tab === "attic" && <AtticTab {...props} onOpen={setDetail} />}
      {tab === "backroom" && <BackRoomTab {...props} onOpen={setDetail} />}
    </Sheet>
  );
}
