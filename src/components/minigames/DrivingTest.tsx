"use client";
// Driver's test quiz: 5 road questions picked by the engine. Answers are graded by the lic-driver-submit action.
import { useState } from "react";
import { Btn, cx, type PanelProps } from "@/components/ui";
import { runAction } from "@/engine/actions";
import { DRIVING_PASS_MARK, activeTest, questionById } from "@/engine/systems/drivingTest";
import { Fx } from "@/components/activities/kit";

/** Mount with key={testId} so a new test starts fresh. */
export default function DrivingTest({ s, act }: Pick<PanelProps, "s" | "act">) {
  const ids = activeTest(s);
  const [answers, setAnswers] = useState<number[]>([]);
  const [i, setI] = useState(0);
  if (!ids.length) return null;
  const q = questionById(ids[Math.min(i, ids.length - 1)]);
  if (!q) return null;
  const done = answers.length >= ids.length;
  const choose = (k: number) => {
    const next = answers.slice(0, i);
    next[i] = k;
    setAnswers(next);
    if (i < ids.length - 1) setI(i + 1);
  };
  return (
    <div className="rounded-3xl border border-sky-400/25 bg-gradient-to-b from-sky-900/50 to-slate-950/80 p-4">
      <Fx />
      <div className="mb-3 flex items-center justify-between">
        <div className="text-xs font-bold uppercase tracking-wider text-sky-200/70">Written test · pass with {DRIVING_PASS_MARK}/{ids.length}</div>
        <div className="flex gap-1">
          {ids.map((id, k) => (
            <button
              key={id}
              onClick={() => k <= answers.length && setI(k)}
              aria-label={`Question ${k + 1}`}
              className={cx("h-2.5 w-6 rounded-full transition", k === i ? "bg-sky-300" : answers[k] !== undefined ? "bg-sky-500/60" : "bg-white/15")}
            />
          ))}
        </div>
      </div>
      <div key={q.id} className="ls-deal">
        <div className="mb-1 text-4xl">{q.emoji}</div>
        <div className="mb-4 text-lg font-bold leading-snug">
          {i + 1}. {q.q}
        </div>
        <div className="grid gap-2">
          {q.options.map((o, k) => (
            <button
              key={o}
              onClick={() => choose(k)}
              className={cx(
                "min-h-12 rounded-2xl border px-4 py-3 text-left font-semibold transition active:scale-[0.98]",
                answers[i] === k ? "border-sky-300 bg-sky-400/25" : "border-white/10 bg-white/5 hover:bg-white/10",
              )}
            >
              <span className="mr-2 text-sky-300">{"ABCD"[k]}.</span>
              {o}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4">
        <Btn full disabled={!done} onClick={() => act((d) => runAction(d, "lic-driver-submit", undefined, { answers: ids.map((_, k) => answers[k] ?? -1).join(",") }))}>
          {done ? "Hand in my test" : `Answer all ${ids.length} questions`}
        </Btn>
      </div>
    </div>
  );
}
