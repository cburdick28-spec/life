"use client";
// Activities > Love (renders inside the Activities sheet: content only).
import { fullName, roleLabel } from "@/engine/core";
import { Avatar, Bar, Empty, Pill, Row, Section, type PanelProps } from "@/components/ui";
import RelActions from "./RelActions";
import { currentPartner, lookingForLabel, skinFor } from "@/engine/systems/relationships";

export default function LovePanel({ s, act }: PanelProps) {
  const p = s.player;
  if (p.age < 13) return <Empty>Romance unlocks at 13. For now, juice boxes and recess.</Empty>;
  const partner = currentPartner(s);
  return (
    <>
      <Section title="My love life" right={<Pill>Into {lookingForLabel(p)}</Pill>}>
        {partner ? (
          <div className="flex items-center gap-3 px-3 py-2.5">
            <Avatar gender={partner.gender} age={partner.age} skin={skinFor(s, partner)} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{fullName(partner)}</div>
              <div className="mb-1 text-xs capitalize text-white/50">
                {roleLabel(partner)} · {partner.age}
              </div>
              <Bar value={partner.relationship} />
            </div>
          </div>
        ) : (
          <Row emoji="🫥" title="Single" subtitle={p.age < 18 ? "Dating at this age is hand-holding and milkshakes only." : "One partner at a time. Go find someone."} />
        )}
      </Section>
      {p.prison ? <div className="mb-3 rounded-xl bg-amber-400/10 px-3 py-2 text-xs text-amber-200">⛓️ Love will have to wait until I&apos;m out.</div> : null}
      <RelActions s={s} act={act} group="love" title={p.age < 18 ? "Crushes" : "Meet someone"} />
      {partner ? <div className="px-1 text-xs text-white/40">Date nights, proposals and weddings live on {partner.first}&apos;s page in People.</div> : null}
    </>
  );
}
