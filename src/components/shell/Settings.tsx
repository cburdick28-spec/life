"use client";
import { useState } from "react";
import type { GameState } from "@/engine/types";
import { exportSave, importSave } from "@/lib/save";
import { Btn, Modal, Row, Section, Sheet, type PanelProps } from "@/components/ui";

export default function Settings({ s, act, close, onImport, onReset }: PanelProps & { onImport: (s: GameState) => void; onReset: () => void }) {
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [confirm, setConfirm] = useState(false);
  const toggle = (k: "autoResolve" | "matureEvents") => act((d) => void (d.settings[k] = !d.settings[k]));
  return (
    <Sheet title="Settings" emoji="⚙️" onClose={close}>
      <Section title="Gameplay">
        <Row emoji="🎲" title="Auto-resolve popups" subtitle="Fate picks every choice for you (speed run mode)" right={s.settings.autoResolve ? "ON" : "OFF"} onClick={() => toggle("autoResolve")} />
        <Row
          emoji="🎂"
          title="Year in review"
          subtitle="Stat changes banner after each birthday"
          right={s.settings.yearRecap !== false ? "ON" : "OFF"}
          onClick={() => act((d) => void (d.settings.yearRecap = d.settings.yearRecap === false))}
        />
        <Row emoji="🌶️" title="Spicy events" subtitle="Partying, vices, crude humor (PG-13)" right={s.settings.matureEvents ? "ON" : "OFF"} onClick={() => toggle("matureEvents")} />
      </Section>
      <Section title="Save">
        <div className="space-y-2 p-3">
          <Btn
            full
            variant="secondary"
            onClick={async () => {
              const c = exportSave(s);
              try {
                await navigator.clipboard.writeText(c);
                setMsg("Save code copied to clipboard.");
              } catch {
                setCode(c);
                setMsg("Copy the code below.");
              }
            }}
          >
            📤 Export save code
          </Btn>
          <textarea value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste a save code here to import" rows={3} className="w-full rounded-xl border border-white/10 bg-black/30 p-2 font-mono text-xs" />
          <Btn
            full
            variant="secondary"
            disabled={!code.trim()}
            onClick={() => {
              const st = importSave(code);
              if (st) onImport(st);
              else setMsg("That save code didn't work.");
            }}
          >
            📥 Import save
          </Btn>
          {msg ? <p className="text-center text-xs text-white/50">{msg}</p> : null}
        </div>
      </Section>
      <Section title="Danger zone">
        <Row emoji="🗑️" title="Abandon this life" subtitle="Deletes the current save and starts over" danger onClick={() => setConfirm(true)} />
      </Section>
      <p className="px-2 text-center text-[11px] text-white/30">Lifespan · everything unlocked · no ads · saves stay on this device</p>
      {confirm ? (
        <Modal onClose={() => setConfirm(false)}>
          <div className="p-5 text-center">
            <div className="text-4xl">🗑️</div>
            <h2 className="mt-2 text-lg font-black">Abandon this life?</h2>
            <p className="mt-1 text-sm text-white/60">This can&apos;t be undone.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Btn variant="secondary" onClick={() => setConfirm(false)}>
                Keep playing
              </Btn>
              <Btn variant="danger" onClick={onReset}>
                Delete
              </Btn>
            </div>
          </div>
        </Modal>
      ) : null}
    </Sheet>
  );
}
