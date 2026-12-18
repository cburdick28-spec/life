"use client";
// The game shell. Mobile: sticky rings + journal + bottom tabs + floating +1 year.
// Desktop (≥1024px): 3 panes. Profile/stats · journal · actions.
import { useEffect } from "react";
import { useGame, type Tab } from "@/lib/store";
import { addToHall } from "@/lib/save";
import { fullName } from "@/engine/core";
import ActivitiesPanel from "@/components/panels/ActivitiesPanel";
import AssetsPanel from "@/components/panels/AssetsPanel";
import CareerPanel from "@/components/panels/CareerPanel";
import RelationshipsPanel from "@/components/panels/RelationshipsPanel";
import { useIsDesktop } from "@/components/ui";
import Achievements from "./Achievements";
import Challenges from "./Challenges";
import Goals from "./Goals";
import ActionsPane from "./ActionsPane";
import BottomNav, { AgeButton } from "./BottomNav";
import CreatorMode from "./CreatorMode";
import DeathScreen from "./DeathScreen";
import EventModal from "./EventModal";
import Journal from "./Journal";
import Legacy from "./Legacy";
import Menu from "./Menu";
import NewLife from "./NewLife";
import NoticeModal from "./NoticeModal";
import ProfilePane from "./ProfilePane";
import Rewind from "./Rewind";
import Settings from "./Settings";
import Timeline from "./Timeline";
import TopBar from "./TopBar";

const recorded = new Set<string>();

export default function Game() {
  const g = useGame();
  const { loaded, state, overlay } = g;
  const desktop = useIsDesktop();

  useEffect(() => {
    useGame.getState().init();
  }, []);

  // record finished lives in the hall of past lives
  useEffect(() => {
    if (!state?.dead) return;
    const key = `${state.seed}:${state.player.first}:${state.dead.age}:${state.legacy.generation}`;
    if (recorded.has(key)) return;
    recorded.add(key);
    addToHall({
      name: fullName(state.player),
      age: state.dead.age,
      ribbon: `${state.dead.ribbonEmoji} ${state.dead.ribbon}`,
      netWorth: state.dead.netWorth,
      family: state.legacy.familyName,
      generation: state.legacy.generation,
      died: state.dead.year,
      sealed: !!(state.player.flags.sealEdited || state.player.flags.sealRewound),
    });
  }, [state]);

  // keyboard: Space/Enter ages up when nothing is open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON") return;
      const st = useGame.getState();
      const s = st.state;
      if ((st.overlay && !desktop) || !s || s.dead || s.queue.length || s.notices.length) return;
      if (desktop && st.overlay && !["career", "people", "assets", "activities"].includes(st.overlay)) return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        st.ageUp();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [desktop]);

  if (!loaded) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <div className="text-center">
          <div className="text-5xl">⏳</div>
          <div className="mt-2 text-white/50">Loading your life…</div>
        </div>
      </div>
    );
  }

  if (!state) return <NewLife onStart={g.startLife} onChallenge={g.startChallenge} />;

  const close = () => g.setOverlay(null);
  const panelProps = { s: state, act: g.act, close };
  const showEvent = !state.dead && state.queue.length > 0;
  const showNotice = !showEvent && !state.dead && state.notices.length > 0;
  const activeTab: Tab = overlay === "career" || overlay === "people" || overlay === "assets" || overlay === "activities" ? overlay : "life";

  const modals = (
    <>
      {!desktop && overlay === "career" && <CareerPanel {...panelProps} />}
      {!desktop && overlay === "assets" && <AssetsPanel {...panelProps} />}
      {!desktop && overlay === "people" && <RelationshipsPanel {...panelProps} />}
      {!desktop && overlay === "activities" && <ActivitiesPanel {...panelProps} />}
      {overlay === "menu" && <Menu s={state} onClose={close} onOpen={g.setOverlay} act={g.act} />}
      {overlay === "creator" && <CreatorMode {...panelProps} />}
      {overlay === "rewind" && <Rewind s={state} snaps={g.snaps} onClose={close} onRewind={g.rewindTo} />}
      {overlay === "legacy" && <Legacy s={state} onClose={close} />}
      {overlay === "achievements" && <Achievements s={state} onClose={close} />}
      {overlay === "timeline" && <Timeline s={state} onClose={close} />}
      {overlay === "goals" && <Goals s={state} onClose={close} act={g.act} />}
      {overlay === "challenges" && <Challenges s={state} onClose={close} onStart={g.startChallenge} />}
      {overlay === "settings" && <Settings {...panelProps} onImport={(s) => g.replace(s, true)} onReset={g.reset} />}
      {showEvent && <EventModal s={state} onChoose={g.choose} onFate={g.fate} />}
      {showNotice && <NoticeModal s={state} onDismiss={g.dismissNotice} />}
      {state.dead && overlay !== "rewind" && (
        <DeathScreen
          s={state}
          canRewind={g.snaps.length > 0}
          canTryAgain={g.canTryAgain()}
          onContinue={g.continueAs}
          onNewLife={g.newLife}
          onTryAgain={g.tryAgain}
          onRewind={() => g.setOverlay("rewind")}
          onStory={() => g.setOverlay("timeline")}
        />
      )}
    </>
  );

  if (desktop) {
    return (
      <div className="mx-auto grid h-dvh max-w-[1400px] grid-cols-[320px_minmax(0,1fr)_400px]">
        <aside className="min-h-0 border-r border-white/5">
          <ProfilePane s={state} onOpen={g.setOverlay} />
        </aside>
        <section className="flex min-h-0 flex-col">
          <div className="flex items-center justify-between border-b border-white/5 px-5 py-3">
            <h1 className="bg-gradient-to-r from-amber-300 to-pink-400 bg-clip-text text-xl font-black text-transparent">Lifespan</h1>
            <span className="text-xs text-white/35">Space = +1 year · 1–4 = choose</span>
          </div>
          <Journal s={state} />
          <div className="border-t border-white/5 p-4">
            <AgeButton s={state} onAge={g.ageUp} big />
          </div>
        </section>
        <aside className="min-h-0 border-l border-white/5">
          <ActionsPane s={state} act={g.act} />
        </aside>
        {modals}
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-dvh max-w-md flex-col">
      <TopBar s={state} onMenu={() => g.setOverlay("menu")} />
      <Journal s={state} />
      <BottomNav s={state} active={activeTab} onTab={(t) => g.setOverlay(t === "life" ? null : t)} onAge={g.ageUp} />
      {modals}
    </div>
  );
}
