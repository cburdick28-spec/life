"use client";
// Activities hub (owned by the integrator). Category components are owned by domain builders.
import { useState, type ComponentType } from "react";
import Casino from "@/components/activities/Casino";
import Cult from "@/components/activities/Cult";
import Doctor from "@/components/activities/Doctor";
import Hobbies from "@/components/activities/Hobbies";
import SportsFan from "@/components/activities/SportsFan";
import Licenses from "@/components/activities/Licenses";
import Looks from "@/components/activities/Looks";
import Lottery from "@/components/activities/Lottery";
import MindBody from "@/components/activities/MindBody";
import Nightlife from "@/components/activities/Nightlife";
import Travel from "@/components/activities/Travel";
import SocialMediaPanel from "@/components/career/SocialMediaPanel";
import CrimePanel from "@/components/crime/CrimePanel";
import PrisonPanel from "@/components/crime/PrisonPanel";
import Underworld from "@/components/crime/Underworld";
import FertilityPanel from "@/components/relationships/FertilityPanel";
import LovePanel from "@/components/relationships/LovePanel";
import PetsPanel from "@/components/relationships/PetsPanel";
import type { GameState } from "@/engine/types";
import { ActionList, Row, Section, Sheet, type PanelProps } from "@/components/ui";

export interface Category {
  id: string;
  label: string;
  emoji: string;
  blurb: string;
  minAge?: number;
  when?: (s: GameState) => boolean;
  Comp: ComponentType<PanelProps>;
}

const free = (s: GameState) => !s.player.prison;

function Bank(props: PanelProps) {
  return <ActionList {...props} group="bank" title="Banking & quick money moves" />;
}

export const CATEGORIES: Category[] = [
  { id: "prison", label: "Prison Life", emoji: "⛓️", blurb: "Survive, scheme, or break out", when: (s) => !!s.player.prison, Comp: PrisonPanel },
  { id: "hobbies", label: "Hobbies & Skills", emoji: "🎸", blurb: "Guitar, coding, chess, cooking… get good, compete, get paid", minAge: 5, when: free, Comp: Hobbies },
  { id: "sports", label: "Sports Leagues", emoji: "🏟️", blurb: "Tables for every league, go to games", minAge: 5, when: free, Comp: SportsFan },
  { id: "mindbody", label: "Mind & Body", emoji: "🧘", blurb: "Gym, meditation, reading, martial arts", minAge: 4, when: free, Comp: MindBody },
  { id: "doctor", label: "Doctor", emoji: "🩺", blurb: "Get treated (or get weird)", when: free, Comp: Doctor },
  { id: "love", label: "Love", emoji: "💘", blurb: "Dating, hookups, finding the one", minAge: 13, when: free, Comp: LovePanel },
  { id: "fertility", label: "Family Planning", emoji: "🍼", blurb: "IVF, adoption, surrogacy", minAge: 18, when: free, Comp: FertilityPanel },
  { id: "pets", label: "Pets", emoji: "🐾", blurb: "Adopt anything from a hamster to a tiger", minAge: 6, when: free, Comp: PetsPanel },
  { id: "social", label: "Social Media", emoji: "📱", blurb: "Post, grow, go viral", minAge: 13, when: free, Comp: SocialMediaPanel },
  { id: "nightlife", label: "Nightlife", emoji: "🪩", blurb: "Clubs, bars, chaos", minAge: 18, when: free, Comp: Nightlife },
  { id: "casino", label: "Casino", emoji: "🎰", blurb: "Blackjack, slots, regret", minAge: 18, when: free, Comp: Casino },
  { id: "lottery", label: "Lottery", emoji: "🎟️", blurb: "Long shots", minAge: 18, when: free, Comp: Lottery },
  { id: "travel", label: "Travel", emoji: "✈️", blurb: "Vacations & moving abroad", minAge: 18, when: free, Comp: Travel },
  { id: "looks", label: "Looks", emoji: "💇", blurb: "Salon, makeovers, plastic surgery", minAge: 12, when: free, Comp: Looks },
  { id: "bank", label: "Bank", emoji: "🏦", blurb: "Loans, donations, quick investing", minAge: 10, when: free, Comp: Bank },
  { id: "licenses", label: "Licenses", emoji: "🪪", blurb: "Driver's, pilot, boating", minAge: 16, when: free, Comp: Licenses },
  { id: "crime", label: "Crime", emoji: "🦹", blurb: "Shoplift, burgle, heist", minAge: 10, when: free, Comp: CrimePanel },
  { id: "underworld", label: "Underworld", emoji: "🕴️", blurb: "Crime families & hitmen", minAge: 18, when: free, Comp: Underworld },
  { id: "cult", label: "Start a Movement", emoji: "🕯️", blurb: "Found a cult. What could go wrong?", minAge: 21, when: free, Comp: Cult },
];

export default function ActivitiesPanel({ s, act, close }: PanelProps) {
  const [open, setOpen] = useState<string | null>(null);
  const cat = CATEGORIES.find((c) => c.id === open);
  const visible = CATEGORIES.filter((c) => (c.minAge === undefined || s.player.age >= c.minAge) && (!c.when || c.when(s)));
  if (cat) {
    const C = cat.Comp;
    return (
      <Sheet title={cat.label} emoji={cat.emoji} onClose={close} onBack={() => setOpen(null)}>
        <C s={s} act={act} close={close} />
      </Sheet>
    );
  }
  return (
    <Sheet title="Activities" emoji="⭐" onClose={close}>
      {visible.length === 0 ? (
        <Section>
          <Row emoji="🍼" title="You're a baby" subtitle="Activities unlock as you grow up." />
        </Section>
      ) : (
        <Section>
          {visible.map((c) => (
            <Row key={c.id} emoji={c.emoji} title={c.label} subtitle={c.blurb} onClick={() => setOpen(c.id)} />
          ))}
        </Section>
      )}
    </Sheet>
  );
}
