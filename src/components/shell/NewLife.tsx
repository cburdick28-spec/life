"use client";
// Title screen + new life setup (random, custom, and free Creator options).
import { useEffect, useState } from "react";
import { TALENTS, type NewLifeOptions, type Wealth } from "@/engine/create";
import { fmtMoney } from "@/engine/core";
import type { Gender, HiddenKey, Sexuality, StatKey } from "@/engine/types";
import { COUNTRIES, countryById } from "@/engine/world";
import { loadHall, type HallEntry } from "@/lib/save";
import { challengeForWeek, weekIndex } from "@/content/challenges";
import { Btn, Pill, Section, Tabs, cx } from "@/components/ui";

const STATS: { key: StatKey; label: string; emoji: string }[] = [
  { key: "happiness", label: "Happiness", emoji: "😊" },
  { key: "health", label: "Health", emoji: "❤️" },
  { key: "smarts", label: "Smarts", emoji: "🧠" },
  { key: "looks", label: "Looks", emoji: "✨" },
];
const HIDDEN: { key: HiddenKey; label: string }[] = [
  { key: "karma", label: "Karma" },
  { key: "athleticism", label: "Athleticism" },
  { key: "discipline", label: "Discipline" },
  { key: "willpower", label: "Willpower" },
  { key: "charisma", label: "Charisma" },
  { key: "fertility", label: "Fertility" },
  { key: "craziness", label: "Craziness" },
];

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-3 px-3 py-2 text-sm">
      <span className="w-28 shrink-0 text-white/70">{label}</span>
      <input type="range" min={0} max={100} value={value} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 accent-pink-500" />
      <span className="w-9 text-right tabular-nums text-white/60">{value}</span>
    </label>
  );
}

export default function NewLife({ onStart, onChallenge }: { onStart: (opts: NewLifeOptions, sealed: boolean) => void; onChallenge: (id: string, week: number) => void }) {
  const [week] = useState(() => weekIndex(new Date()));
  const weekly = challengeForWeek(week);
  const [mode, setMode] = useState<"random" | "custom">("random");
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [gender, setGender] = useState<Gender>("female");
  const [country, setCountry] = useState("us");
  const [city, setCity] = useState("");
  const [creator, setCreator] = useState(false);
  const [royal, setRoyal] = useState(false);
  const [wealth, setWealth] = useState<Wealth>("average");
  const [stats, setStats] = useState<Record<StatKey, number>>({ happiness: 80, health: 90, smarts: 60, looks: 60 });
  const [hidden, setHidden] = useState<Record<HiddenKey, number>>({ karma: 60, athleticism: 50, discipline: 50, willpower: 50, charisma: 50, fertility: 60, craziness: 20 });
  const [sexuality, setSexuality] = useState<Sexuality>("straight");
  const [talent, setTalent] = useState("");
  const [hall, setHall] = useState<HallEntry[]>([]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read localStorage after mount
    setHall(loadHall());
  }, []);

  const c = countryById(country);

  const start = () => {
    if (mode === "random") return onStart({}, false);
    const opts: NewLifeOptions = {
      first: first.trim() || undefined,
      last: last.trim() || undefined,
      gender,
      country,
      city: city || undefined,
    };
    if (creator) {
      Object.assign(opts, { royal: royal && !!c.monarchy, wealth, stats, hidden, sexuality, talent: talent || undefined });
    }
    onStart(opts, creator);
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pb-10 pt-10">
      <div className="mb-8 text-center">
        <div className="mb-3 text-6xl">🌱</div>
        <h1 className="bg-gradient-to-r from-amber-300 to-pink-400 bg-clip-text text-5xl font-black tracking-tight text-transparent">Lifespan</h1>
        <p className="mt-2 text-white/60">One life. Every choice. No ads, nothing locked.</p>
      </div>

      <Tabs
        tabs={[
          { id: "random", label: "🎲 Random life" },
          { id: "custom", label: "✏️ Custom life" },
        ]}
        value={mode}
        onChange={setMode}
      />

      {mode === "custom" ? (
        <>
          <Section title="Who are you?">
            <div className="grid grid-cols-2 gap-2 p-3">
              <input value={first} onChange={(e) => setFirst(e.target.value)} placeholder="First name (random)" maxLength={20} className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 outline-none focus:border-pink-400" />
              <input value={last} onChange={(e) => setLast(e.target.value)} placeholder="Last name (random)" maxLength={24} className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 outline-none focus:border-pink-400" />
              <div className="col-span-2 flex gap-2">
                {(["female", "male"] as Gender[]).map((g) => (
                  <button key={g} onClick={() => setGender(g)} className={cx("flex-1 rounded-xl px-3 py-2 font-semibold", gender === g ? "bg-pink-500 text-black" : "bg-white/5 text-white/70")}>
                    {g === "female" ? "👩 Female" : "👨 Male"}
                  </button>
                ))}
              </div>
              <select
                value={country}
                onChange={(e) => {
                  setCountry(e.target.value);
                  setCity("");
                }}
                className="rounded-xl border border-white/10 bg-[var(--panel)] px-3 py-2"
              >
                {COUNTRIES.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.flag} {x.name}
                  </option>
                ))}
              </select>
              <select value={city} onChange={(e) => setCity(e.target.value)} className="rounded-xl border border-white/10 bg-[var(--panel)] px-3 py-2">
                <option value="">Random city</option>
                {c.cities.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
            </div>
          </Section>

          <Section title="Creator options" right={<Pill tone="gold">Free</Pill>}>
            <label className="flex items-center gap-3 px-3 py-3">
              <input type="checkbox" checked={creator} onChange={(e) => setCreator(e.target.checked)} className="h-5 w-5 accent-pink-500" />
              <span className="flex-1">
                <span className="block font-semibold">Customize stats, talent, wealth & royalty</span>
                <span className="block text-xs text-white/50">Lives made this way get an ✨ Edited seal.</span>
              </span>
            </label>
            {creator ? (
              <div className="border-t border-white/5 pb-2">
                <label className={cx("flex items-center gap-3 px-3 py-2", !c.monarchy && "opacity-40")}>
                  <input type="checkbox" disabled={!c.monarchy} checked={royal && !!c.monarchy} onChange={(e) => setRoyal(e.target.checked)} className="h-5 w-5 accent-amber-400" />
                  <span>👑 Born royal {c.monarchy ? "" : `(${c.name} has no monarchy)`}</span>
                </label>
                <div className="flex gap-1 px-3 py-2">
                  {(["poor", "average", "rich", "loaded"] as Wealth[]).map((w) => (
                    <button key={w} onClick={() => setWealth(w)} className={cx("flex-1 rounded-lg px-2 py-1.5 text-xs font-bold capitalize", wealth === w ? "bg-emerald-500 text-black" : "bg-white/5 text-white/60")}>
                      {w}
                    </button>
                  ))}
                </div>
                {STATS.map((st) => (
                  <Slider key={st.key} label={`${st.emoji} ${st.label}`} value={stats[st.key]} onChange={(v) => setStats({ ...stats, [st.key]: v })} />
                ))}
                <div className="px-3 pt-2 text-xs font-bold uppercase tracking-wider text-white/40">Hidden traits</div>
                {HIDDEN.map((h) => (
                  <Slider key={h.key} label={h.label} value={hidden[h.key]} onChange={(v) => setHidden({ ...hidden, [h.key]: v })} />
                ))}
                <div className="grid grid-cols-2 gap-2 px-3 py-2">
                  <select value={sexuality} onChange={(e) => setSexuality(e.target.value as Sexuality)} className="rounded-xl border border-white/10 bg-[var(--panel)] px-3 py-2 text-sm">
                    <option value="straight">Straight</option>
                    <option value="gay">Gay</option>
                    <option value="bi">Bisexual</option>
                  </select>
                  <select value={talent} onChange={(e) => setTalent(e.target.value)} className="rounded-xl border border-white/10 bg-[var(--panel)] px-3 py-2 text-sm">
                    <option value="">No special talent</option>
                    {TALENTS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : null}
          </Section>
        </>
      ) : (
        <Section>
          <div className="p-4 text-sm text-white/60">
            A random person, in a random country, into a random family. Could be a prince. Could be a disaster. Probably both.
          </div>
        </Section>
      )}

      <Btn full onClick={start}>
        Start life →
      </Btn>

      <button
        onClick={() => onChallenge(weekly.id, week)}
        className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-amber-300/20 bg-amber-400/10 px-4 py-3 text-left transition hover:bg-amber-400/15"
      >
        <span className="text-2xl">{weekly.emoji}</span>
        <span className="flex-1">
          <span className="block text-xs font-bold uppercase tracking-wider text-amber-300/80">Weekly challenge</span>
          <span className="block font-semibold">{weekly.name}</span>
          <span className="block text-xs text-white/50">{weekly.blurb} Same starting life for everyone this week.</span>
        </span>
        <span className="text-white/40">›</span>
      </button>

      {hall.length ? (
        <div className="mt-8">
          <Section title="Past lives">
            {hall.slice(0, 8).map((h, i) => (
              <div key={i} className="flex items-center gap-3 border-b border-white/5 px-3 py-2 text-sm last:border-b-0">
                <span className="text-lg">{h.ribbon.split(" ")[0]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {h.name} {h.sealed ? "✨" : ""}
                  </span>
                  <span className="block truncate text-xs text-white/45">
                    Died at {h.age} · {h.ribbon.split(" ").slice(1).join(" ")} · Gen {h.generation}
                  </span>
                </span>
                <span className="text-xs text-white/60">{fmtMoney(h.netWorth)}</span>
              </div>
            ))}
          </Section>
        </div>
      ) : null}
      <p className="mt-6 text-center text-[11px] text-white/30">Lifespan is an independent fan-made game. Not affiliated with any other life simulator.</p>
    </div>
  );
}
