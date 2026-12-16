"use client";
// Career hub: School/University · Jobs · Gigs · Special careers · My Job. Owned by the Careers builder.
import { useState } from "react";
import { Sheet, cx, type PanelProps } from "@/components/ui";
import { fmtMoney } from "@/engine/core";
import { careerLabel } from "@/engine/systems/career";
import { educationSummary, gradeLabel, inK12, isStudent } from "@/engine/systems/education";
import GigsTab from "@/components/career/GigsTab";
import JobsTab from "@/components/career/JobsTab";
import MyJobTab from "@/components/career/MyJobTab";
import SchoolTab from "@/components/career/SchoolTab";
import SpecialTab from "@/components/career/SpecialTab";
import { TabStrip } from "@/components/career/kit";
import type { GameState } from "@/engine/types";

type TabId = "school" | "jobs" | "gigs" | "special" | "myjob";

function defaultTab(s: GameState): TabId {
  const p = s.player;
  if (inK12(p) || isStudent(p)) return "school";
  if (p.career || p.royalty || p.flags.campaignOffice) return "myjob";
  if (p.age >= 18) return "jobs";
  if (p.age >= 13) return "gigs";
  return "school";
}

export default function CareerPanel({ s, act, close }: PanelProps) {
  const p = s.player;
  const [tab, setTab] = useState<TabId>(() => defaultTab(s));
  const schoolLabel = isStudent(p) ? (p.education.stage === "grad" ? "Grad School" : p.flags.eduCC ? "College" : "University") : p.age >= 18 ? "Education" : "School";
  const tabs: { id: TabId; label: string; emoji: string; dot?: boolean }[] = [
    { id: "school", label: schoolLabel, emoji: "🎒" },
    { id: "jobs", label: "Jobs", emoji: "💼" },
    { id: "gigs", label: "Gigs", emoji: "🧰" },
    { id: "special", label: "Special", emoji: "🌟" },
    { id: "myjob", label: p.royalty ? "My Role" : "My Job", emoji: p.royalty ? "👑" : "🪪", dot: !!p.career && p.career.performance <= 30 },
  ];
  const props = { s, act, close };
  const sub = inK12(p) || isStudent(p) ? gradeLabel(p) : educationSummary(p);
  return (
    <Sheet title="Career" emoji="💼" onClose={close}>
      <div className="mb-3 flex items-stretch gap-2">
        <div className="min-w-0 flex-[3] rounded-2xl border border-sky-300/20 bg-gradient-to-br from-sky-500/15 to-indigo-900/10 px-3 py-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-200/70">{p.career ? (p.career.track ? "Career" : p.career.partTime ? "Part-time" : "Job") : "Status"}</div>
          <div className="truncate text-base font-black">{p.prison ? "Inmate" : careerLabel(p)}</div>
          <div className="truncate text-xs text-white/50">{sub}</div>
        </div>
        <div className="min-w-0 flex-[2] rounded-2xl border border-emerald-400/20 bg-gradient-to-br from-emerald-500/15 to-emerald-900/5 px-3 py-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-200/70">{p.career?.salary ? "Salary" : p.pension ? "Pension" : "Cash"}</div>
          <div className={cx("truncate text-base font-black tabular-nums", p.money < 0 && "text-rose-300")}>{fmtMoney(p.career?.salary ? p.career.salary : p.pension ? p.pension : p.money)}</div>
          <div className="truncate text-xs text-white/50">{p.education.studentLoans > 0 ? `Loans ${fmtMoney(p.education.studentLoans)}` : `Age ${p.age}`}</div>
        </div>
      </div>
      <TabStrip tabs={tabs} value={tab} onChange={setTab} />
      {tab === "school" && <SchoolTab {...props} />}
      {tab === "jobs" && <JobsTab {...props} />}
      {tab === "gigs" && <GigsTab {...props} />}
      {tab === "special" && <SpecialTab {...props} />}
      {tab === "myjob" && <MyJobTab {...props} />}
    </Sheet>
  );
}
