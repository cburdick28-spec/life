"use client";
// People tab: everyone in my life grouped, a detail view per person with role-specific
// interactions, a "Visit everyone" bulk button, and the will.
import { useState } from "react";
import { actionState, runAction } from "@/engine/actions";
import { fmtMoney, fullName } from "@/engine/core";
import type { GameState, Person } from "@/engine/types";
import { Avatar, Bar, Btn, Empty, Pill, Row, Section, Sheet, cx, type PanelProps } from "@/components/ui";
import RelActions from "@/components/relationships/RelActions";
import { groupsFor, myKids, personBlurb, relCategory, relLabel, skinFor, type RelCategory } from "@/engine/systems/relationships";
import { petEmoji } from "@/engine/systems/pets";

const SECTIONS: { id: RelCategory; title: string }[] = [
  { id: "romantic", title: "Partner" },
  { id: "elders", title: "Parents & Grandparents" },
  { id: "siblings", title: "Siblings" },
  { id: "kids", title: "Children & Grandchildren" },
  { id: "inlaws", title: "In-laws" },
  { id: "friends", title: "Friends" },
  { id: "exes", title: "Exes & Enemies" },
  { id: "pets", title: "Pets" },
  { id: "schoolwork", title: "School & Work" },
  { id: "other", title: "Others" },
];

const GROUP_TITLES: Record<string, string> = {
  "rel-romantic": "Romance",
  "rel-parent": "Family",
  "rel-sibling": "Siblings",
  "rel-child": "Parenting",
  "rel-grandkid": "Grandparenting",
  "rel-friend": "Friendship",
  "rel-ex": "History",
  "rel-estranged": "Estranged",
  "rel-pet": "Pet care",
  "rel-any": "Interact",
};

const ROLE_ORDER = ["spouse", "fiance", "partner", "mother", "father", "stepmother", "stepfather", "grandmother", "grandfather", "son", "daughter", "grandson", "granddaughter", "bestfriend", "friend"];

function sortPeople(a: Person, b: Person) {
  const ra = ROLE_ORDER.indexOf(a.role);
  const rb = ROLE_ORDER.indexOf(b.role);
  if (ra !== rb) return (ra < 0 ? 99 : ra) - (rb < 0 ? 99 : rb);
  if (!!a.meta.drifted !== !!b.meta.drifted) return a.meta.drifted ? 1 : -1;
  return b.age - a.age;
}

function Face({ s, n, size = 44 }: { s: GameState; n: Person; size?: number }) {
  if (n.role === "pet") {
    return (
      <span className="grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-white/15 to-white/5" style={{ width: size, height: size, fontSize: size * 0.6 }}>
        {petEmoji(n)}
      </span>
    );
  }
  return <Avatar gender={n.gender} age={n.age} skin={skinFor(s, n)} size={size} dead={!n.alive} />;
}

function PersonRow({ s, n, onOpen }: { s: GameState; n: Person; onOpen: () => void }) {
  const label = relLabel(n);
  return (
    <button onClick={onOpen} className="flex w-full items-center gap-3 border-b border-white/5 px-3 py-2.5 text-left transition last:border-b-0 hover:bg-white/5 active:bg-white/10">
      <Face s={s} n={n} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-1.5">
          <span className={cx("truncate font-semibold", !!n.meta.drifted && "text-white/60")}>{n.role === "pet" ? n.first : fullName(n)}</span>
          <span className="shrink-0 text-xs text-white/50">
            {label} · {n.alive ? n.age : `†${n.deathAge ?? n.age}`}
          </span>
        </span>
        {n.alive ? (
          <span className="mt-1 block">
            <Bar value={n.relationship} />
          </span>
        ) : (
          <span className="block truncate text-xs text-white/40">{personBlurb(s, n)}</span>
        )}
      </span>
      <span className="text-white/30">›</span>
    </button>
  );
}

function Detail({ s, act, close, n, onBack }: PanelProps & { n: Person; onBack: () => void }) {
  const p = s.player;
  const blurb = personBlurb(s, n);
  const isPet = n.role === "pet";
  return (
    <Sheet title={n.role === "pet" ? n.first : fullName(n)} onClose={close} onBack={onBack}>
      <div className="mb-4 flex items-center gap-3 px-1">
        <Face s={s} n={n} size={64} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-lg font-bold">{isPet ? `${n.first} ${n.last}` : fullName(n)}</div>
          <div className="text-sm capitalize text-white/60">
            {relLabel(n)} · {n.alive ? `${n.age} ${n.age === 1 ? "year" : "years"} old` : "deceased"}
          </div>
          {blurb ? <div className="mt-0.5 truncate text-xs text-white/50">{blurb}</div> : null}
        </div>
      </div>

      {n.alive ? (
        <Section title="Stats">
          <div className="space-y-2 p-3">
            <Bar label="Relationship" emoji="❤️" value={n.relationship} />
            {isPet ? (
              <>
                <Bar label="Health" emoji="💪" value={n.stats.health} />
                <Bar label="Temper" emoji="😾" value={n.craziness} color="bg-rose-400" />
              </>
            ) : (
              <>
                <Bar label="Happiness" emoji="😊" value={n.stats.happiness} />
                <Bar label="Health" emoji="💪" value={n.stats.health} />
                <Bar label="Smarts" emoji="🧠" value={n.stats.smarts} />
                <Bar label="Looks" emoji="✨" value={n.stats.looks} />
              </>
            )}
            {!isPet && n.age >= 18 && n.money > 0 ? (
              <div className="flex justify-between pt-1 text-sm text-white/60">
                <span>💰 Money</span>
                <span className="tabular-nums">{fmtMoney(n.money)}</span>
              </div>
            ) : null}
          </div>
        </Section>
      ) : (
        <Section>
          <Row emoji={isPet ? "🐾" : "🕯️"} title={blurb || "Gone"} subtitle={n.deathCause ? `Cause: ${n.deathCause}` : undefined} />
        </Section>
      )}

      {n.alive ? (
        <>
          {p.prison ? <div className="mb-3 rounded-xl bg-amber-400/10 px-3 py-2 text-xs text-amber-200">⛓️ I&apos;m in prison: only calls, visits and letters for now.</div> : null}
          {groupsFor(n).map((g) => (
            <RelActions key={g} s={s} act={act} group={g} npc={n} title={GROUP_TITLES[g] ?? "More"} />
          ))}
        </>
      ) : null}
    </Sheet>
  );
}

function WillSection({ s, act }: Pick<PanelProps, "s" | "act">) {
  const p = s.player;
  const kids = myKids(s);
  if (p.age < 18 || kids.length === 0) return null;
  const heirId = typeof p.flags.willHeir === "string" ? p.flags.willHeir : undefined;
  const heir = heirId ? s.people[heirId] : undefined;
  const split = actionState(s, "rel-will-split");
  return (
    <Section title="My will" right={<Pill tone="gold">{heir && heir.alive ? `All to ${heir.first}` : "Split evenly"}</Pill>}>
      {kids.map((k) => {
        const st = actionState(s, "rel-will", k.id);
        const chosen = heirId === k.id;
        return (
          <Row
            key={k.id}
            emoji={chosen ? "📜" : "👤"}
            title={`Leave everything to ${k.first}`}
            subtitle={chosen ? "Current heir: gets all cash, property and stocks" : `${relLabel(k)}, ${k.age}`}
            right={chosen ? <Pill tone="good">Heir</Pill> : undefined}
            disabled={chosen || !st.ok}
            reason={!chosen && !st.ok ? st.reason : undefined}
            onClick={() => act((d) => runAction(d, "rel-will", k.id))}
          />
        );
      })}
      <Row emoji="⚖️" title="Split it evenly" subtitle="Every child gets an equal share" disabled={!split.ok} reason={split.ok ? undefined : split.reason} onClick={() => act((d) => runAction(d, "rel-will-split"))} />
    </Section>
  );
}

export default function RelationshipsPanel({ s, act, close }: PanelProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [showLate, setShowLate] = useState(false);
  const selected = openId ? s.people[openId] : undefined;

  if (selected) return <Detail s={s} act={act} close={close} n={selected} onBack={() => setOpenId(null)} />;

  const everyone = Object.values(s.people).filter((n) => n.role !== "follower");
  const alive = everyone.filter((n) => n.alive);
  const late = everyone
    .filter((n) => !n.alive)
    .filter((n) => ["elders", "siblings", "romantic", "kids", "inlaws", "friends", "exes", "pets"].includes(relCategory(n)))
    .sort((a, b) => (b.deathAge ?? 0) - (a.deathAge ?? 0));
  const visitAll = actionState(s, "rel-visit-all");

  return (
    <Sheet title="People" emoji="👥" onClose={close}>
      {s.player.prison ? <div className="mb-3 rounded-xl bg-amber-400/10 px-3 py-2 text-xs text-amber-200">⛓️ I&apos;m in prison. I can call, write and ask for visits.</div> : null}
      <div className="mb-4 flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">🚐 Visit everyone</div>
          <div className="truncate text-xs text-white/50">{visitAll.ok ? "Spend time with all close family and friends at once" : visitAll.reason}</div>
        </div>
        <Btn small disabled={!visitAll.ok} onClick={() => act((d) => runAction(d, "rel-visit-all"))}>
          Go
        </Btn>
      </div>

      {alive.length === 0 ? <Empty>It&apos;s just me. Very peaceful. Slightly ominous.</Empty> : null}

      {SECTIONS.map((sec) => {
        const list = alive.filter((n) => relCategory(n) === sec.id).sort(sortPeople);
        if (!list.length) return null;
        return (
          <Section key={sec.id} title={sec.title} right={<span className="text-xs text-white/40">{list.length}</span>}>
            {list.map((n) => (
              <PersonRow key={n.id} s={s} n={n} onOpen={() => setOpenId(n.id)} />
            ))}
          </Section>
        );
      })}

      <WillSection s={s} act={act} />

      {late.length ? (
        <Section
          title={`Late relatives & pets (${late.length})`}
          right={
            <button className="text-xs font-semibold text-white/60 hover:text-white" onClick={() => setShowLate((v) => !v)}>
              {showLate ? "Hide" : "Show"}
            </button>
          }
        >
          {showLate ? (
            late.map((n) => <PersonRow key={n.id} s={s} n={n} onOpen={() => setOpenId(n.id)} />)
          ) : (
            <Row emoji="🕯️" title="In memory" subtitle={late.slice(0, 3).map((n) => n.first).join(", ") + (late.length > 3 ? "…" : "")} onClick={() => setShowLate(true)} />
          )}
        </Section>
      ) : null}
    </Sheet>
  );
}
