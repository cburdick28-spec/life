"use client";
// Activities → Prison Life (only while locked up). Crews are free here, and every risky move shows its odds.
import { useState, type ReactNode } from "react";
import PrisonEscapeGame from "@/components/minigames/PrisonEscapeGame";
import { Bar, Btn, Pill, Row, Section, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { fmtMoney } from "@/engine/core";
import { GUARD_SPEED, HARD_LAYOUT, MAZE_SIZE } from "@/systems/maze";
import {
  APPEAL_TIERS,
  appealOdds,
  behavior,
  bribeCost,
  bribeOdds,
  crewJoinOdds,
  crewSize,
  escapeDistractions,
  escapeTools,
  escapeOdds,
  fightOdds,
  isLife,
  riotOdds,
  sentenceLabel,
  snitchOdds,
  type AppealTier,
} from "@/systems/prison";

const pct = (x: number) => Math.round(x * 100);

function Odds({ value, label = "✅" }: { value: number; label?: string }) {
  return <Pill tone={value >= 60 ? "good" : value >= 35 ? "gold" : "bad"}>{label} {value}%</Pill>;
}

export default function PrisonPanel({ s, act }: PanelProps) {
  const [view, setView] = useState<"main" | "appeal" | "escape">("main");
  const p = s.player;
  const pr = p.prison;
  if (!pr) {
    return <p className="p-4 text-center text-sm text-white/50">I&apos;m free. Let&apos;s keep it that way.</p>;
  }
  const juv = !!p.flags.juvie;
  const run = (id: string, vars?: Record<string, string | number>) => act((d) => runAction(d, id, undefined, vars ?? {}));
  const st = (id: string) => actionState(s, id);
  const life = isLife(pr);
  const served = life ? Number(p.flags.lifeServed) || 0 : pr.totalSentence - pr.yearsLeft;

  if (view === "escape") {
    const esc = st("prison-escape");
    if (!esc.ok) {
      return (
        <div className="space-y-3 p-2 text-center">
          <p className="text-sm text-white/60">{esc.reason}</p>
          <Btn full variant="secondary" onClick={() => setView("main")}>
            Back
          </Btn>
        </div>
      );
    }
    const seed = (s.seed ^ (p.age * 2654435761) ^ (s.year * 40503)) | 0;
    return (
      <div>
        <h3 className="mb-2 px-1 text-sm font-bold text-white/70">🏃 Escape attempt · {pr.security} security</h3>
        <PrisonEscapeGame
          key={seed}
          seed={seed}
          size={juv ? MAZE_SIZE.minimum : MAZE_SIZE[pr.security]}
          speed={juv ? GUARD_SPEED.minimum : GUARD_SPEED[pr.security]}
          distractions={escapeDistractions(p)}
          hard={!juv && HARD_LAYOUT[pr.security]}
          autoOdds={pct(escapeOdds(p))}
          onCancel={() => setView("main")}
          onAuto={() => {
            run("prison-escape");
            setView("main");
          }}
          onFinish={(won) => {
            run("prison-escape", { played: 1, won: won ? 1 : 0 });
            setView("main");
          }}
        />
      </div>
    );
  }

  if (view === "appeal") {
    const base = st("prison-appeal");
    return (
      <div>
        <div className="mb-2">
          <Btn small variant="ghost" onClick={() => setView("main")}>
            ← Prison
          </Btn>
        </div>
        <Section title="Pick a lawyer for my appeal">
          {(Object.keys(APPEAL_TIERS) as AppealTier[]).map((t) => {
            const tier = APPEAL_TIERS[t];
            const ok = actionState(s, "prison-appeal");
            const afford = p.money >= tier.cost;
            const reason = !ok.ok && ok.reason && !ok.reason.startsWith("Need") ? ok.reason : !afford ? `Need ${fmtMoney(tier.cost)}` : undefined;
            return (
              <Row
                key={t}
                emoji={tier.emoji}
                title={tier.label}
                subtitle={tier.cost ? fmtMoney(tier.cost) : "Free"}
                right={<Odds value={pct(appealOdds(p, t))} />}
                disabled={!!reason}
                reason={reason}
                onClick={() => {
                  run("prison-appeal", { tier: t });
                  setView("main");
                }}
              />
            );
          })}
        </Section>
        <p className="px-2 text-xs text-white/40">
          {base.ok ? "A win overturns the conviction and wipes it from my record." : base.reason}. Reading law books in the library improves the odds.
        </p>
      </div>
    );
  }

  const riot = riotOdds(p);
  const sn = snitchOdds(p);
  const rows: { id: string; emoji: string; title: string; sub: string; right?: ReactNode; onClick?: () => void; danger?: boolean }[] = [
    { id: "prison-workout", emoji: "🏋️", title: "Work out in the yard", sub: "Health, athleticism, respect" },
    { id: "prison-library", emoji: "📚", title: "Visit the library", sub: "Smarts, behavior, maybe appeal ammo" },
    { id: "prison-job", emoji: "🧺", title: "Work a prison job", sub: "Pennies an hour, good for parole" },
    { id: "prison-behave", emoji: "😇", title: "Keep my head down", sub: "Behavior +10. Parole loves this." },
    { id: "prison-smuggle-tool", emoji: "🪛", title: "Smuggle escape gear", sub: `Gear: ${escapeTools(p)}/3 · each = +1 distraction & +6% escape odds` },
  ];
  if (!pr.gang) {
    rows.push(
      { id: "prison-crew-join", emoji: "🤝", title: "Join a crew", sub: "Protection and backup", right: <Odds value={pct(crewJoinOdds(p))} /> },
      { id: "prison-crew-start", emoji: "🚩", title: "Start my own crew", sub: "Needs respect 30+" },
    );
  } else if (p.flags.crewLead) {
    rows.push({ id: "prison-crew-recruit", emoji: "📣", title: "Recruit for my crew", sub: `Crew size ${crewSize(p)} · riots need 8+` });
  }
  rows.push(
    { id: "prison-riot", emoji: "🔥", title: "Start a riot", sub: `Crew ${crewSize(p)} · ${pct(riot.death)}% I don't survive · could break me out`, right: <Odds value={pct(riot.success)} />, danger: true },
    { id: "prison-bribe", emoji: "💵", title: "Bribe a guard", sub: `${fmtMoney(bribeCost(pr))} · fail = +1 year`, right: <Odds value={pct(bribeOdds(p))} /> },
    { id: "prison-appeal", emoji: "⚖️", title: "File an appeal", sub: pr.appealed ? "Pending: wait 3 years between appeals" : "Pick a lawyer, see the odds", onClick: () => setView("appeal") },
    { id: "prison-snitch", emoji: "🐀", title: "Snitch on inmates", sub: `${pct(sn.cut)}% time off · ${pct(sn.exposed)}% I get exposed`, right: <Odds value={pct(sn.cut)} /> },
    { id: "prison-fight", emoji: "🥊", title: "Pick a fight", sub: "Win respect or lose teeth", right: <Odds value={pct(fightOdds(p))} /> },
  );

  const escape = st("prison-escape");
  return (
    <div>
      <div className="mb-4 rounded-2xl border border-white/10 bg-gradient-to-br from-zinc-500/20 to-transparent p-4">
        <div className="flex items-center gap-3">
          <span className="text-4xl">{juv ? "🏫" : "⛓️"}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold">{juv ? "Juvenile detention" : `${pr.security[0].toUpperCase()}${pr.security.slice(1)} security`}</p>
            <p className="truncate text-sm text-white/60">Convicted of {pr.crime}</p>
          </div>
          <Pill tone={life ? "bad" : pr.yearsLeft <= 1 ? "good" : "gold"}>{sentenceLabel(pr)}</Pill>
        </div>
        <div className="mt-3 space-y-2">
          <Bar label="Respect" emoji="💪" value={pr.respect} color="bg-violet-400" />
          <Bar label="Behavior" emoji="😇" value={behavior(p)} />
        </div>
        <p className="mt-2 text-xs text-white/50">
          Served {served} yr{served === 1 ? "" : "s"}.{" "}
          {life ? "Lifers can get parole after 25 years with behavior 80+." : "After half my sentence, behavior 70+ gives a real shot at parole."}
          {pr.gang ? ` Crew: ${pr.gang}${p.flags.crewLead ? " (my crew)" : ""}.` : ""}
        </p>
      </div>

      <Section title="The big one">
        <Row
          emoji="🏃"
          title="Escape"
          subtitle={escape.ok ? `Maze minigame · or auto-resolve at ${pct(escapeOdds(p))}%` : escape.reason}
          right={escape.ok ? <Odds value={pct(escapeOdds(p))} /> : undefined}
          disabled={!escape.ok}
          onClick={() => setView("escape")}
        />
      </Section>

      <Section title="Prison life">
        {rows.map((r) => {
          const a = st(r.id);
          const reason = r.id === "prison-appeal" && a.reason?.startsWith("Need") ? undefined : a.ok ? undefined : a.reason;
          return (
            <Row
              key={r.id}
              emoji={r.emoji}
              title={r.title}
              subtitle={r.sub}
              right={r.right}
              danger={r.danger}
              disabled={!!reason}
              reason={reason}
              onClick={r.onClick ?? (() => run(r.id))}
            />
          );
        })}
      </Section>
    </div>
  );
}
