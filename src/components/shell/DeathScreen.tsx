"use client";
// End of a life: badge, epitaph, recap card, and continue-as-heir (unlimited generations).
import { useState } from "react";
import { fmtMoney, fullName } from "@/engine/core";
import type { GameState } from "@/engine/types";
import { countryById } from "@/engine/world";
import { Avatar, Btn, Pill, Row, Section } from "@/components/ui";

function drawRecap(s: GameState): HTMLCanvasElement {
  const d = s.dead!;
  const p = s.player;
  const W = 1080;
  const H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, "#1b1036");
  grad.addColorStop(0.55, "#0b0d17");
  grad.addColorStop(1, "#3a1424");
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  g.textAlign = "center";
  g.fillStyle = "rgba(255,255,255,0.55)";
  g.font = "600 34px system-ui, sans-serif";
  g.fillText("MY LIFE IN LIFESPAN", W / 2, 110);
  g.font = "200px serif";
  g.fillText(d.ribbonEmoji, W / 2, 360);
  g.fillStyle = "#fbbf24";
  g.font = "900 72px system-ui, sans-serif";
  g.fillText(d.ribbon.toUpperCase(), W / 2, 470);
  g.fillStyle = "#ffffff";
  g.font = "800 64px system-ui, sans-serif";
  g.fillText(fullName(p), W / 2, 590);
  g.fillStyle = "rgba(255,255,255,0.7)";
  g.font = "400 40px system-ui, sans-serif";
  g.fillText(`${p.birthYear} – ${d.year} · ${countryById(p.country).name}`, W / 2, 650);
  g.fillText(`Died at ${d.age} from ${d.cause}`, W / 2, 710);
  g.fillStyle = "#34d399";
  g.font = "800 56px system-ui, sans-serif";
  g.fillText(`Net worth ${fmtMoney(d.netWorth)}`, W / 2, 810);
  g.fillStyle = "rgba(255,255,255,0.75)";
  g.font = "400 36px system-ui, sans-serif";
  d.highlights.slice(0, 5).forEach((h, i) => g.fillText(h.length > 48 ? h.slice(0, 47) + "…" : h, W / 2, 900 + i * 54));
  g.fillStyle = "rgba(255,255,255,0.5)";
  g.font = "italic 400 36px Georgia, serif";
  g.fillText(`“${d.epitaph}”`, W / 2, 1230);
  g.fillStyle = "rgba(255,255,255,0.35)";
  g.font = "600 28px system-ui, sans-serif";
  g.fillText(`Generation ${s.legacy.generation} · ${s.legacy.familyName} family`, W / 2, 1295);
  return c;
}

export default function DeathScreen({
  s,
  canRewind,
  canTryAgain,
  onContinue,
  onNewLife,
  onTryAgain,
  onRewind,
  onStory,
}: {
  s: GameState;
  canRewind: boolean;
  canTryAgain: boolean;
  onContinue: (heirId: string) => void;
  onNewLife: () => void;
  onTryAgain: () => void;
  onRewind: () => void;
  onStory: () => void;
}) {
  const d = s.dead!;
  const p = s.player;
  const [msg, setMsg] = useState("");
  const heirs = d.heirs.map((id) => s.people[id]).filter((x) => x && x.alive);
  const namedHeir = typeof p.flags.willHeir === "string" ? p.flags.willHeir : "";
  // a will naming someone who has died is void (estate splits evenly)
  const will = namedHeir && heirs.some((h) => h.id === namedHeir) ? namedHeir : "";

  const share = async () => {
    try {
      const canvas = drawRecap(s);
      const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/png"));
      if (!blob) throw new Error("no blob");
      const file = new File([blob], `lifespan-${p.first.toLowerCase()}.png`, { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (nav.canShare?.({ files: [file] }) && nav.share) {
        await nav.share({ files: [file], title: "My Lifespan recap" });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
      setMsg("Recap saved!");
    } catch {
      setMsg("Couldn't make the image on this device.");
    }
  };

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-[var(--bg)]/95 backdrop-blur">
      <div className="mx-auto max-w-md px-4 pb-12 pt-8">
        <div className="pop-in text-center">
          <div className="text-7xl">🪦</div>
          <h1 className="mt-3 text-3xl font-black">{fullName(p)}</h1>
          <p className="text-white/60">
            {p.birthYear} – {d.year} · died at {d.age}
          </p>
          <p className="mt-1 text-sm text-white/50">Cause: {d.cause}</p>
          <div className="mx-auto mt-5 max-w-xs rounded-3xl border border-amber-300/30 bg-gradient-to-br from-amber-400/15 to-pink-500/10 p-5">
            <div className="text-5xl">{d.ribbonEmoji}</div>
            <div className="mt-1 text-xl font-black text-amber-200">{d.ribbon}</div>
            <div className="text-sm text-white/70">{d.ribbonText}</div>
          </div>
          <p className="mt-4 font-serif italic text-white/60">“{d.epitaph}”</p>
          <div className="mt-3 flex justify-center gap-2">
            <Pill tone={d.netWorth >= 0 ? "good" : "bad"}>Net worth {fmtMoney(d.netWorth)}</Pill>
            {p.flags.sealEdited || p.flags.sealRewound ? <Pill tone="gold">Sealed life</Pill> : <Pill>Purist life</Pill>}
          </div>
        </div>

        {d.highlights.length ? (
          <div className="mt-6">
            <Section title="Life highlights">
              {d.highlights.map((h, i) => (
                <Row key={i} title={h} />
              ))}
            </Section>
          </div>
        ) : null}

        <Section title={heirs.length ? "Continue the family" : "The family line"}>
          {heirs.length ? (
            heirs.map((h) => (
              <Row
                key={h.id}
                emoji={<Avatar gender={h.gender} age={h.age} size={40} />}
                title={`Play as ${h.first}`}
                subtitle={`${h.gender === "male" ? "Son" : "Daughter"} · age ${h.age}${h.jobTitle ? ` · ${h.jobTitle}` : ""}${
                  will && will !== "" ? (will === h.id ? " · 📜 inherits everything" : " · not in the will (inherits nothing)") : ""
                }`}
                onClick={() => onContinue(h.id)}
              />
            ))
          ) : (
            <Row emoji="🍂" title="No living children" subtitle="The family line ends here… unless you rewind." />
          )}
        </Section>

        <div className="grid gap-2">
          <Btn full variant="secondary" onClick={onStory}>
            📖 View your life story
          </Btn>
          <Btn full onClick={share}>
            📸 Save life recap card
          </Btn>
          {msg ? <p className="text-center text-xs text-white/50">{msg}</p> : null}
          {canTryAgain ? (
            <Btn full variant="secondary" onClick={onTryAgain}>
              🔁 Try again (same birth)
            </Btn>
          ) : null}
          {canRewind ? (
            <Btn full variant="secondary" onClick={onRewind}>
              ⏪ Rewind (not ready to go)
            </Btn>
          ) : null}
          <Btn full variant="secondary" onClick={onNewLife}>
            🌱 New life
          </Btn>
        </div>
      </div>
    </div>
  );
}
