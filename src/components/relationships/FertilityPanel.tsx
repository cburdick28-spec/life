"use client";
// Activities > Family Planning (content only). Costs and odds are shown on every row.
import { actionState, runAction } from "@/engine/actions";
import { fmtMoney } from "@/engine/core";
import { Empty, Pill, Row, Section, type PanelProps } from "@/components/ui";
import { ADOPTION_TIERS, FERT_COSTS, SURROGACY_ODDS, babyOnTheWay, conceptionOdds, currentPartner, ivfOdds, pct } from "@/engine/systems/relationships";

export default function FertilityPanel({ s, act }: PanelProps) {
  const p = s.player;
  if (p.age < 18) return <Empty>Family planning opens at 18.</Empty>;
  const partner = currentPartner(s);
  const natural = conceptionOdds(s, partner);
  const ivf = ivfOdds(s);
  const ivfSt = actionState(s, "fert-ivf");
  const surSt = actionState(s, "fert-surrogacy");
  const adoptSt = actionState(s, "fert-adopt");
  return (
    <>
      <Section title="My odds this year" right={babyOnTheWay(s) ? <Pill tone="good">Baby on the way 🤰</Pill> : undefined}>
        <Row
          emoji="❤️"
          title="Natural (Try for a baby)"
          subtitle={partner ? (natural > 0 ? `${pct(natural)} per try with ${partner.first}` : `Not possible with ${partner.first}: try IVF, surrogacy or adoption`) : "Need a partner (People tab)"}
        />
        <Row emoji="🧪" title="IVF" subtitle={ivf > 0 ? `${pct(ivf)} success · ${fmtMoney(FERT_COSTS.ivf)} · 18% twins` : "Needs someone who can carry"} />
        <Row emoji="🤰" title="Surrogacy" subtitle={`${pct(SURROGACY_ODDS)} success · ${fmtMoney(FERT_COSTS.surrogacy)}`} />
      </Section>

      <Section title="Clinic">
        <RelActionsRow s={s} act={act} id="fert-ivf" emoji="🧪" title="IVF" subtitle={`${fmtMoney(FERT_COSTS.ivf)} · ${pct(ivf)} odds`} st={ivfSt} />
        <RelActionsRow s={s} act={act} id="fert-surrogacy" emoji="🤰" title="Surrogacy" subtitle={`${fmtMoney(FERT_COSTS.surrogacy)} · ${pct(SURROGACY_ODDS)} odds`} st={surSt} />
      </Section>

      <Section title="Adoption agency">
        {ADOPTION_TIERS.map((t) => {
          const short = p.money < t.cost;
          const ok = adoptSt.ok && !short;
          const reason = !adoptSt.ok ? adoptSt.reason : short ? `Need ${fmtMoney(t.cost)}` : undefined;
          return (
            <Row
              key={t.id}
              emoji={t.emoji}
              title={`Adopt a ${t.label.toLowerCase()}`}
              subtitle={`Ages ${t.ages[0]}-${t.ages[1]} · ${fmtMoney(t.cost)} in fees`}
              disabled={!ok}
              reason={ok ? undefined : reason}
              onClick={() => act((d) => runAction(d, "fert-adopt", undefined, { tier: t.id }))}
            />
          );
        })}
      </Section>

      <CheckupAndSnip s={s} act={act} />
    </>
  );
}

function RelActionsRow({ act, id, emoji, title, subtitle, st }: Pick<PanelProps, "s" | "act"> & { id: string; emoji: string; title: string; subtitle: string; st: { ok: boolean; reason?: string } }) {
  return <Row emoji={emoji} title={title} subtitle={subtitle} disabled={!st.ok} reason={st.ok ? undefined : st.reason} onClick={() => act((d) => runAction(d, id))} />;
}

function CheckupAndSnip({ s, act }: Pick<PanelProps, "s" | "act">) {
  const rows = [
    { id: "fert-checkup", emoji: "🩺", title: "Fertility checkup", subtitle: `${fmtMoney(FERT_COSTS.checkup)} · see my fertility score`, show: true },
    { id: "fert-snip", emoji: "✂️", title: "Permanent birth control", subtitle: `${fmtMoney(FERT_COSTS.snip)} · no more surprises`, show: !s.player.flags.sterile },
    { id: "fert-reverse", emoji: "🔄", title: "Reverse it", subtitle: `${fmtMoney(FERT_COSTS.reverse)} · 55% odds`, show: !!s.player.flags.sterile },
  ];
  return (
    <Section title="Health">
      {rows
        .filter((r) => r.show)
        .map((r) => {
          const st = actionState(s, r.id);
          return <RelActionsRow key={r.id} s={s} act={act} id={r.id} emoji={r.emoji} title={r.title} subtitle={r.subtitle} st={st} />;
        })}
    </Section>
  );
}
