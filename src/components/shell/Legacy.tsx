"use client";
// Family Legacy: ancestors hall + current family tree.
import { fmtMoney, fullName, peopleByRole } from "@/engine/core";
import type { GameState, Person } from "@/engine/types";
import { Avatar, Empty, Section, Sheet } from "@/components/ui";

function Node({ p, label }: { p: Pick<Person, "first" | "last" | "gender" | "age" | "alive">; label: string }) {
  return (
    <div className="flex w-[88px] flex-col items-center gap-1 text-center">
      <Avatar gender={p.gender} age={p.age} size={40} dead={!p.alive} />
      <span className="w-full truncate text-xs font-semibold">{p.first}</span>
      <span className="text-[10px] text-white/45">
        {label} · {p.age}
      </span>
    </div>
  );
}

function Tier({ title, people, label }: { title: string; people: Person[]; label: (p: Person) => string }) {
  if (!people.length) return null;
  return (
    <div className="mb-3">
      <div className="mb-1 text-center text-[10px] font-bold uppercase tracking-wider text-white/35">{title}</div>
      <div className="flex flex-wrap justify-center gap-2">
        {people.map((p) => (
          <Node key={p.id} p={p} label={label(p)} />
        ))}
      </div>
    </div>
  );
}

export default function Legacy({ s, onClose }: { s: GameState; onClose: () => void }) {
  const p = s.player;
  const grand = peopleByRole(s, ["grandmother", "grandfather"], false);
  const parents = peopleByRole(s, ["mother", "father", "stepmother", "stepfather"], false);
  const sibs = peopleByRole(s, ["brother", "sister"], false);
  const spouse = peopleByRole(s, ["spouse", "partner", "fiance"]);
  const kids = peopleByRole(s, ["son", "daughter"], false);
  const grandkids = peopleByRole(s, ["grandson", "granddaughter"], false);
  const anc = [...s.legacy.ancestors].reverse();
  return (
    <Sheet title={`The ${s.legacy.familyName} Family`} emoji="🌳" onClose={onClose}>
      <Section title={`Family tree · generation ${s.legacy.generation}`}>
        <div className="p-3">
          <Tier title="Grandparents" people={grand} label={(x) => (x.role === "grandmother" ? "Grandma" : "Grandpa")} />
          <Tier title="Parents" people={parents} label={(x) => x.role.replace("step", "step-")} />
          <div className="mb-3 flex flex-wrap justify-center gap-2">
            {sibs.map((x) => (
              <Node key={x.id} p={x} label={x.role} />
            ))}
            <div className="rounded-2xl ring-2 ring-amber-400/70">
              <Node p={{ first: p.first, last: p.last, gender: p.gender, age: p.age, alive: p.alive }} label="You" />
            </div>
            {spouse.map((x) => (
              <Node key={x.id} p={x} label={x.role} />
            ))}
          </div>
          <Tier title="Children" people={kids} label={(x) => x.role} />
          <Tier title="Grandchildren" people={grandkids} label={() => "grandkid"} />
        </div>
      </Section>
      <Section title="Ancestors">
        {anc.length ? (
          anc.map((a, i) => (
            <div key={i} className="flex items-center gap-3 border-b border-white/5 px-3 py-2.5 last:border-b-0">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/5 text-xl">{a.ribbon.split(" ")[0] || "🪦"}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  {a.name} <span className="text-xs text-white/40">gen {a.generation}</span>
                </span>
                <span className="block truncate text-xs text-white/50">
                  {a.born}–{a.died} · {a.age}y · {a.jobTitle ?? "—"} · {a.cause}
                </span>
              </span>
              <span className="text-xs text-white/60">{fmtMoney(a.netWorth)}</span>
            </div>
          ))
        ) : (
          <Empty>You&apos;re the first of your line. When you die, continue as one of your kids to build a dynasty.</Empty>
        )}
      </Section>
      <p className="px-2 text-center text-xs text-white/35">{fullName(p)} is generation {s.legacy.generation}. Generations are unlimited.</p>
    </Sheet>
  );
}
