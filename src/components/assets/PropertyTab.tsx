"use client";
// Property Manager: rent out houses, screen tenants, set rent, evict, inspect, add amenities.
import { useState } from "react";
import { Bar, Btn, Empty, Money, Pill, Row, Section, type PanelProps } from "@/components/ui";
import { fmtMoney } from "@/engine/core";
import type { Asset } from "@/engine/types";
import {
  AMENITIES,
  CONTRACTORS,
  MANAGER_FEE,
  addAmenity,
  amenitiesOf,
  amenityBlock,
  amenityCost,
  amenitySlots,
  amenityValueGain,
  applicants,
  approveTenant,
  evictBlock,
  evictTenant,
  evictionFee,
  inspectBlock,
  inspectProperty,
  lastReport,
  listForRent,
  marketRent,
  rentBlock,
  rerollApplicants,
  rerollBlock,
  setRent,
  stopRenting,
  tenantOf,
  toggleManager,
  type ContractorId,
} from "@/engine/systems/landlord";
import { manageBlock, primaryHome } from "@/engine/systems/money";
import { Card, Note } from "./kit";

export default function PropertyTab({ s, act }: PanelProps) {
  const houses = s.assets.filter((a) => a.kind === "house");
  const [open, setOpen] = useState<string | null>(null);
  const rentals = houses.filter((a) => a.rental);
  const yearly = rentals.reduce((t, a) => t + (tenantOf(s, a) ? (a.rental?.rent ?? 0) * 12 : 0), 0);
  const home = primaryHome(s);
  if (!houses.length) {
    return (
      <Section title="Property Manager">
        <Empty>I don’t own any property yet. Buy a place in the Shop, then rent it out here and let someone else pay my mortgage.</Empty>
      </Section>
    );
  }
  return (
    <>
      <Note>
        {rentals.length ? (
          <>
            {rentals.length} {rentals.length === 1 ? "rental" : "rentals"} · about <b>{fmtMoney(yearly)}</b>/yr in rent.
          </>
        ) : (
          "Rent out a house to earn money every year. Tenants come with background checks, opinions and pets."
        )}
        {home ? ` I live in my ${home.name.toLowerCase()}.` : rentals.length === houses.length ? " Every house is rented, so I pay rent elsewhere." : ""}
      </Note>
      {houses.map((a) => (
        <HouseCard key={a.id} s={s} act={act} a={a} open={open === a.id} onToggle={() => setOpen(open === a.id ? null : a.id)} />
      ))}
    </>
  );
}

function HouseCard({ s, act, a, open, onToggle }: { s: PanelProps["s"]; act: PanelProps["act"]; a: Asset; open: boolean; onToggle: () => void }) {
  const t = tenantOf(s, a);
  const status = !a.rental ? (primaryHome(s)?.id === a.id ? "My home" : "Not listed") : t ? (a.meta.squatter ? "Squatter!" : "Rented") : "Vacant";
  const tone = status === "Rented" ? "good" : status === "Vacant" || status === "Squatter!" ? "bad" : "neutral";
  const rpt = lastReport(a);
  const why = rentBlock(s, a);
  return (
    <Card>
      <button className="flex w-full items-center gap-3 text-left" onClick={onToggle} aria-expanded={open}>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/5 text-2xl">{a.emoji}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{a.name}</span>
          <span className="block truncate text-xs text-white/50">
            {a.rental ? `${fmtMoney(a.rental.rent)}/mo · market ${fmtMoney(marketRent(a))}` : `Could rent for ~${fmtMoney(marketRent(a))}/mo`}
          </span>
        </span>
        <Pill tone={tone}>{status}</Pill>
      </button>

      {open ? (
        <div className="rise mt-3 space-y-3">
          <Bar label="Condition" value={a.condition} />
          {!a.rental ? (
            <Btn full disabled={!!why} onClick={() => act((d) => void listForRent(d, a.id))}>
              {why || "List it for rent"}
            </Btn>
          ) : (
            <>
              <RentControls s={s} act={act} a={a} />
              {t ? <TenantBox s={s} act={act} a={a} /> : <Applicants s={s} act={act} a={a} />}
              <Section>
                <Row
                  emoji="🧑‍💼"
                  title={a.meta.manager ? "Property manager hired" : "Hire a property manager"}
                  subtitle={`Takes ${Math.round(MANAGER_FEE * 100)}% of rent, fills vacancies automatically`}
                  right={<span className="text-xs font-bold text-amber-200">{a.meta.manager ? "Fire" : "Hire"}</span>}
                  disabled={!!manageBlock(s)}
                  onClick={() => act((d) => void toggleManager(d, a.id))}
                />
                {!t ? <Row emoji="🪧" title="Take off the rental market" onClick={() => act((d) => void stopRenting(d, a.id))} disabled={!!manageBlock(s)} /> : null}
              </Section>
            </>
          )}
          <Amenities s={s} act={act} a={a} />
          {rpt ? (
            <div className="rounded-xl bg-black/20 p-3 text-sm">
              <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-white/45">Last year’s report</div>
              <div className="flex justify-between">
                <span className="text-white/60">Rent collected ({rpt.months}/12 months)</span>
                <Money n={rpt.rent} />
              </div>
              <div className="flex justify-between">
                <span className="text-white/60">Upkeep & fees</span>
                <Money n={-rpt.costs} />
              </div>
              <div className="flex justify-between font-bold">
                <span>Net</span>
                <Money n={rpt.net} />
              </div>
              {rpt.note ? <p className="mt-1 text-xs text-white/50">{rpt.note}</p> : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

function RentControls({ s, act, a }: { s: PanelProps["s"]; act: PanelProps["act"]; a: Asset }) {
  const mkt = marketRent(a);
  const rent = a.rental?.rent ?? mkt;
  const block = manageBlock(s);
  const ratio = rent / Math.max(1, mkt);
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-white/45">
        <span>Monthly rent</span>
        <span className={ratio > 1.15 ? "text-rose-300" : ratio < 0.9 ? "text-emerald-300" : ""}>{ratio > 1.15 ? "Tenants will grumble" : ratio < 0.9 ? "Tenants love it" : "Fair price"}</span>
      </div>
      <div className="flex items-center gap-2">
        <Btn small variant="secondary" disabled={!!block} onClick={() => act((d) => void setRent(d, a.id, rent * 0.9))}>
          −10%
        </Btn>
        <span className="flex-1 text-center text-lg font-black tabular-nums">{fmtMoney(rent)}</span>
        <Btn small variant="secondary" disabled={!!block} onClick={() => act((d) => void setRent(d, a.id, rent * 1.1))}>
          +10%
        </Btn>
        <Btn small variant="ghost" disabled={!!block} onClick={() => act((d) => void setRent(d, a.id, mkt))}>
          Market
        </Btn>
      </div>
    </div>
  );
}

function TenantBox({ s, act, a }: { s: PanelProps["s"]; act: PanelProps["act"]; a: Asset }) {
  const t = tenantOf(s, a)!;
  const ev = evictBlock(s, a);
  const ins = inspectBlock(s, a);
  const credit = Number(t.meta.creditScore) || 0;
  return (
    <Section title="Tenant">
      <Row
        emoji={t.gender === "male" ? "🧔" : "👩"}
        title={`${t.first} ${t.last}, ${t.age}`}
        subtitle={`${t.jobTitle ?? "Unknown job"} · credit ${credit}${Number(t.meta.record) ? ` · ${t.meta.record} priors` : ""}${t.meta.pets ? " · pets" : ""}`}
        right={<Pill tone={Number(t.meta.satisfaction) >= 60 ? "good" : Number(t.meta.satisfaction) >= 35 ? "gold" : "bad"}>{Math.round(Number(t.meta.satisfaction) || 0)}% happy</Pill>}
      />
      {t.meta.quirk ? <Row emoji="📝" title="Notes" subtitle={String(t.meta.quirk)} /> : null}
      <Row emoji="🔍" title="Inspect the property" subtitle="Catch problems early (tenants hate it)" disabled={!!ins} reason={ins || undefined} onClick={() => act((d) => void inspectProperty(d, a.id))} />
      <Row emoji="🚪" title="Evict" subtitle={`Lawyer fees ${fmtMoney(evictionFee(s))}`} danger disabled={!!ev} reason={ev || undefined} onClick={() => act((d) => void evictTenant(d, a.id))} />
    </Section>
  );
}

function Applicants({ s, act, a }: { s: PanelProps["s"]; act: PanelProps["act"]; a: Asset }) {
  const apps = applicants(s, a.id);
  const why = rentBlock(s, a);
  const rr = rerollBlock(s, a);
  return (
    <Section title="Applicants · background checks" right={<button className="text-xs font-bold text-amber-200 disabled:opacity-40" disabled={!!rr} onClick={() => act((d) => void rerollApplicants(d, a.id))}>{rr ? rr : "New applicants ↻"}</button>}>
      {apps.map((ap, i) => (
        <Row
          key={`${ap.first}-${i}`}
          emoji={ap.gender === "male" ? "🧔" : "👩"}
          title={
            <>
              {ap.first} {ap.last}, {ap.age}{" "}
              <span className={ap.credit >= 700 ? "text-emerald-300" : ap.credit >= 580 ? "text-amber-200" : "text-rose-300"}>· {ap.credit}</span>
            </>
          }
          subtitle={`${ap.job} · ${fmtMoney(ap.income)}/yr${ap.record ? ` · ${ap.record} ${ap.record === 1 ? "arrest" : "arrests"}` : " · clean record"}${ap.pets ? " · pets" : ""} · ${ap.quirk}`}
          right={<span className="text-xs font-bold text-emerald-300">Approve</span>}
          disabled={!!why}
          reason={why || undefined}
          onClick={() => act((d) => void approveTenant(d, a.id, i))}
        />
      ))}
    </Section>
  );
}

function Amenities({ s, act, a }: { s: PanelProps["s"]; act: PanelProps["act"]; a: Asset }) {
  const [contractor, setContractor] = useState<ContractorId>("solid");
  const have = amenitiesOf(a);
  const slots = amenitySlots(a);
  const c = CONTRACTORS.find((x) => x.id === contractor)!;
  return (
    <Section title={`Amenities · ${have.length}/${slots} slots`}>
      <div className="flex gap-1 p-2">
        {CONTRACTORS.map((x) => (
          <button
            key={x.id}
            onClick={() => setContractor(x.id)}
            className={`flex-1 rounded-lg px-1.5 py-1.5 text-center text-[11px] font-semibold transition ${contractor === x.id ? "bg-white/15 text-white" : "text-white/50 hover:text-white/80"}`}
          >
            {x.emoji} {x.name.split(" ")[0]} {x.name.split(" ")[1]}
            <span className="block text-[10px] font-normal text-white/45">rep {x.rep}</span>
          </button>
        ))}
      </div>
      <div className="px-3 pb-1 text-[11px] text-white/45">
        {c.name}: {c.botch ? `${Math.round(c.botch * 100)}% chance of a botched job` : "never botches"}
        {c.costMult !== 1 ? ` · ${c.costMult > 1 ? "+" : ""}${Math.round((c.costMult - 1) * 100)}% price` : ""}
        {c.valueMult > 1 ? " · extra value" : ""}
      </div>
      {AMENITIES.map((am) => {
        const owned = have.includes(am.id);
        const why = amenityBlock(s, a, am.id, contractor);
        return (
          <Row
            key={am.id}
            emoji={am.emoji}
            title={am.name}
            subtitle={owned ? "Installed" : `+${fmtMoney(amenityValueGain(a, am.id, contractor))} value · +${Math.round(am.rentPct * 100)}% rent`}
            right={owned ? "✓" : <Money n={amenityCost(a, am.id, contractor)} />}
            disabled={owned || !!why}
            reason={owned ? undefined : why || undefined}
            onClick={owned ? undefined : () => act((d) => void addAmenity(d, a.id, am.id, contractor))}
          />
        );
      })}
    </Section>
  );
}
