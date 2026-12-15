"use client";
// Looks: salon, makeovers, glow-ups, cosmetic surgery, and free hair style/color editing.
import { useState } from "react";
import { Bar, Btn, Pill, Section, Tabs, cx, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { counter } from "@/engine/core";
import { HAIR_COLORS, HAIR_STYLES, hairOf } from "@/engine/systems/activities";
import { ActRows, Chip, Fx, Hero } from "./kit";

type Tab = "care" | "hair" | "surgery";

export default function Looks({ s, act }: PanelProps) {
  const p = s.player;
  const [tab, setTab] = useState<Tab>("care");
  const cur = hairOf(p);
  const [style, setStyle] = useState(cur.style);
  const [color, setColor] = useState(cur.color);
  const swatch = HAIR_COLORS.find((c) => c.id === color);
  const restyle = actionState(s, "looks-restyle");
  const unchanged = style === cur.style && color === cur.color;
  return (
    <div>
      <Fx />
      <Hero emoji="💇" title="Looks">
        <Bar label="Looks" emoji="✨" value={p.stats.looks} />
        <div className="mt-2 flex flex-wrap gap-1">
          <Pill>
            💈 {cur.style} · {HAIR_COLORS.find((c) => c.id === cur.color)?.label}
          </Pill>
          {counter(s, "surgeries") ? <Pill tone="gold">💉 {counter(s, "surgeries")} procedures</Pill> : null}
        </div>
      </Hero>
      <Tabs
        tabs={[
          { id: "care", label: "Glow up" },
          { id: "hair", label: "Hair" },
          { id: "surgery", label: "Surgery" },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "care" ? <ActRows s={s} act={act} group="looks" /> : null}
      {tab === "hair" ? (
        <div>
          <div className="mb-3 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
            <span className="grid h-14 w-14 place-items-center rounded-full text-2xl ring-2 ring-white/20" style={{ background: swatch?.swatch }}>
              💇
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-bold">{style}</div>
              <div className="text-sm text-white/60">{swatch?.label} · free, any time</div>
            </div>
          </div>
          <Section title="Style">
            <div className="flex flex-wrap gap-2 p-3">
              {HAIR_STYLES.map((h) => (
                <Chip key={h} active={style === h} onClick={() => setStyle(h)}>
                  {h}
                </Chip>
              ))}
            </div>
          </Section>
          <Section title="Color">
            <div className="flex flex-wrap gap-3 p-3">
              {HAIR_COLORS.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setColor(c.id)}
                  aria-label={c.label}
                  title={c.label}
                  className={cx("h-11 w-11 rounded-full ring-2 transition active:scale-90", color === c.id ? "scale-110 ring-amber-400" : "ring-white/15")}
                  style={{ background: c.swatch }}
                />
              ))}
            </div>
          </Section>
          <Btn full disabled={!restyle.ok || unchanged} onClick={() => act((d) => runAction(d, "looks-restyle", undefined, { style, color }))}>
            {restyle.ok ? (unchanged ? "That's my current look" : "Save this look") : restyle.reason}
          </Btn>
        </div>
      ) : null}
      {tab === "surgery" ? (
        <div>
          <p className="mb-3 px-1 text-xs text-white/50">
            Every procedure can go wrong, and the botch risk climbs 2% for each one I&apos;ve already had. A couple of the big ones carry a small fatal risk.
          </p>
          <ActRows s={s} act={act} group="surgery" />
        </div>
      ) : null}
    </div>
  );
}
