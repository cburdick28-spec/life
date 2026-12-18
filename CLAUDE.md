# Lifespan: project brain

A browser life simulator in the BitLife genre. You press **Age**, a year passes, random things happen, you make choices, you die, and you keep going as your kid.
**Everything BitLife sells is free and built in.** No ads, no paywalls, no lock icons, ever.

Stack: Next.js 16 (App Router) + React 19 + TypeScript + Tailwind v4 + Zustand (UI store) + Immer (state updates) + seeded mulberry32 RNG. Everything runs on the client, saves go to localStorage, and the game deploys to Vercel. No backend yet.
Owner: Connor (student). He creates the GitHub repos. Claude commits and pushes to `main`.

> Also read `AGENTS.md` (Next.js 16 has breaking changes vs. training data; docs live in `node_modules/next/dist/docs/`).
> Full research: `docs/research-blueprint.md` (BitLife mechanics, complaints, legal notes, roadmap) + `docs/research-notes/*.md`.

---

## Hard rules

1. **Never use the BitLife brand.** That means no "BitLife", "Bitizen", "Bitizenship", "Candywriter", "God Mode", "Time Machine" or "Boss Mode" in code, UI text, metadata or URLs. Our names:
   - God Mode → **Creator Mode**
   - Time Machine → **Rewind**
   - Ribbons → **Badges**
   - Boss Mode → nothing; every career is simply available
2. **Write every line of game text yourself.** Never copy BitLife's event text, jokes, item names, ribbon names or crime-family names. The mechanics are free to reuse; the writing has to be original.
3. **No real celebrities or brands.** Use parody or fictional names. Real countries and cities are fine.
4. **Nothing is ever locked behind money (real money).** Things unlock only through in-game requirements: age, stats, cash, degrees and so on.
5. **Tone:** dark-comedy, cheeky, punchy, in first person ("I", "my"). It can be crude-ish (PG-13) but never graphic. No sexual content involving anyone under 18. Romance and hookup actions are 18+, while dating/crushes can start at 13 in a wholesome way. Keep violence non-graphic.
6. **Triple-check everything.** Before saying something is done, run:
   - `npx tsc --noEmit` (zero errors)
   - `npx eslint src` (zero errors)
   - `npx vitest run` (all green; the fuzz test plays 150 full lives)
   - `npm run build`, then a smoke test on a local server (`npm run start`, then curl or the browser)

## Architecture

```
src/engine/            pure TS, no React. Testable headless.
  types.ts             ALL game types (GameState, Player, Person, EventDef, ActionDef, Effect...)
  rng.ts               seeded mulberry32; state stored in GameState.rng (never use Math.random in engine)
  state.ts             createLife (random/custom/royal), emptyState, family generation, origin (Try Again)
  ageUp.ts             ageUp() 10-step pipeline, NPC aging + predetermined fates, death hooks, inheritance
  death.ts             deathChance() Gompertz formula, Badges (ribbons), epitaphs, death summary, continueAsHeir
  conditions.ts        declarative Conditions + JSON event-card compiler (the Reigns-style deck filter)
  effects.ts           applyEffects (Effect[] → state), result(), notify(), describeDeltas
  events.ts            weighted yearly draw, queueEvent, resolveChoice, karmaTilt, scheduled (consequence) echoes
  core.ts              helpers: log, addStat, addMoney, createPerson, peopleByRole, pickNpc, fillText, hooks, count/counter, netWorth, fmtMoney
  registry.ts          EVENTS / ACTIONS / YEARLY / ACHIEVEMENTS registries + register*() functions
  actions.ts           runAction / actionState (age limits, perYear limits, disabled reasons)
  game.ts              UI facade: step(state, fn) = Immer draft → mutate → finalize. Imports systems + content.
  world.ts             countries, cities, name pools
src/systems/*.ts       one file per domain (health, education, career, fame, royalty, politics, crime, prison, mafia,
                       money, market, landlord, heirlooms, business, relationships, pets, activities, cult + minigame
                       logic: blackjack, casino, lottery, drivingTest, maze, burglaryMap). Each registers yearly systems
                       + actions on import; systems/index.ts imports all. Import engine via "@/engine/...".
src/content/           data packs that register events/achievements/challenges (content/index.ts imports all)
  events/*.ts          TS event packs (childhood, teen, adult, elder, family, random, echoes, school, work, crime,
                       prison, love, kids, money, activities, moments) + story arcs (arcs, arcs2)
  cards/*.json         JSON event cards (see "JSON cards" below), loaded by content/cards.ts
  achievements.ts      achievements; challenges.ts = weekly seeded challenges
src/lib/store.ts       Zustand store: state, snapshots, overlay, act/ageUp/choose/tryAgain/rewind/continueAs/startChallenge
src/lib/timeline.ts    pure helpers: buildTimeline/filterTimeline/lifeChapters (Life Story) + statSnap/makeRecap (Year in review)
src/lib/save.ts        localStorage save, Rewind snapshots, hall of past lives, challenge archive, export/import codes
src/components/        React UI. ui.tsx = shared kit (Sheet, Row, Btn, Bar, Ring, Pill, Money, Tabs, ActionList, Avatar, PanelProps, SheetMode, useIsDesktop)
  shell/*              game shell: Game (layouts), TopBar, Journal, YearRecap, BottomNav, ProfilePane, ActionsPane, EventModal, NoticeModal, DeathScreen, NewLife, CreatorMode, Rewind, Legacy, Timeline, Achievements, Challenges, Settings, Menu
  panels/*             top-level tabs: CareerPanel, AssetsPanel, RelationshipsPanel, ActivitiesPanel
  career/ assets/ relationships/ activities/ crime/ minigames/   domain UI
src/app/               Next.js app (page renders the client-only game shell), icon.svg, manifest.ts
tests/                 vitest. sim.test.ts = headless fuzz of 150 full lives + 4 generations; core/events/career/crime/money/relationships/activities tests
docs/                  research-blueprint.md + research-notes/
```

### State flow
- The Zustand store (`useGame`) holds one `GameState`. Every change goes through `act(fn)`, which calls `step(state, fn)`: Immer draft, mutate, finalize (death summary, achievements). If `fn` throws, the state is untouched and an "Oops" card shows.
- **Never call `structuredClone`/`JSON.parse(JSON.stringify())` on state inside engine code**, because Immer drafts can't be cloned.
- Engine functions **mutate** the state they're given. Never mutate state outside `act`/`step`.
- `GameState` must stay **pure JSON**: no functions, classes, Dates, Maps or undefined-heavy junk. Event and action definitions live in registries, not in state.
- Popups: `s.queue` holds pending choice events, and the UI shows `queue[0]`. `s.notices` holds result cards, and the UI shows them after the queue. Age up is blocked while the queue is non-empty.

### Writing events (`EventDef`)
```ts
registerEvents([{
  id: "teen-party-invite",        // unique, kebab-case, prefixed by pack
  tag: "Social", title: "HOUSE PARTY", emoji: "🎉",
  minAge: 14, maxAge: 18, weight: 10,      // weight can be (ctx)=>number
  once?: true, cooldown?: 5,               // don't repeat
  npc?: "classmate" | "parent" | "sibling" | "romantic" | "child" | "anyfriend" | Role,
  when?: (ctx) => ctx.p.stats.happiness > 30,
  text: "{npc} invited me to a party while {his} parents are out of town.",
  choices: [
    { label: "Go", emoji: "🥳", outcomes: [
      { weight: 3, text: "Best night ever.", effects: [{ stat: "happiness", d: [5, 12] }, { rel: 10 }], tone: "good" },
      { weight: 1, text: "Cops showed up. I hid in a closet for 2 hours.", effects: [{ stat: "happiness", d: -5 }], tone: "bad",
        then?: "some-followup-event-id" },
    ]},
    { label: "Stay home", outcomes: [{ text: "I stayed home and reorganized my sock drawer.", effects: [{ stat: "smarts", d: 1 }] }] },
  ],
}]);
```
- Events **without** `choices` are passive: they are logged straight to the journal with `effects`.
- Templates: `{name} {fullname} {last} {npc} {npcfull} {role} {he} {him} {his} {He} {His} {city} {country} {year} {age}` plus any custom `vars`.
- Effects (`Effect` in types.ts):
  - stats and traits: `{stat,d}` `{hidden,d}`
  - money and people: `{money}` `{rel}` (bound NPC) `{npcStat,d}`
  - flags: `{flag,value?}` `{unflag}`
  - fame: `{fame}` `{followers}`
  - crime and health: `{prison,crime}` `{record}` `{disease}` `{cure}`
  - death: `{die: cause}` `{npcDie: cause}`
  - other: `{schedule: eventId, inYears, keepNpc?}` (consequence echo), `{endRelationship:true}`, `{addPerson:{role,...}}`, `{fn:(ctx)=>void}` (escape hatch)
- `d` can be a number or `[min,max]`.
- `manual: true` means the event never fires randomly and only runs via `queueEvent`, `then` or `schedule`.
- `inPrison: true` lets an event fire while the player is in prison (prison-only events also add `when: ({p}) => !!p.prison`).
- **Consequence echoes** (a signature feature): use `{ schedule: "echo-bully-returns", inYears: [10, 20], keepNpc: true }` so old choices come back years later.

### Writing actions (`ActionDef`)
```ts
registerActions([{ id: "gym", label: "Gym", emoji: "🏋️", group: "mindbody", minAge: 12, perYear: 4,
  disabled: ({p}) => p.money < 20 && "Need $20",
  run: (ctx) => result(ctx, { title: "Gym", emoji: "🏋️", text: "I lifted. I grunted. I felt alive.",
    effects: [{ stat: "health", d: [2, 5] }, { money: -20 }, { fn: ({s}) => count(s, "gymVisits") }] }) }]);
```
- Groups render with `<ActionList group="mindbody" .../>`, or call `act(s => runAction(s, "gym"))` from custom UI.
- Per-NPC actions pass `npcId`, and the perYear limit is then tracked per person.
- Always finish with `result(ctx, ...)`, which logs the line and shows a result card, or with `queueEvent` for a follow-up popup.

### Yearly systems
`registerYearly({ id, order, run })`. Order bands:
- 10: NPCs
- 11: relationship drift
- 20: education
- 30: career
- 40: money/assets
- 45: market
- 50: health/death
- 60: prison/crime
- 70: fame
- 80: misc

After the systems run, the engine fires scheduled echoes, then random events.

### Standard lifetime counters (`count(s, key)`), used by Badges and achievements
`gymVisits crimes prisonYears yearsWorked vacations emigrations nightsOut gambles donated yearsOnThrone lotteryWins surgeries petsOwned kidsAdopted marriages divorces promotions fired escapes murders heists posts`

### Standard flags and meta
- Player flags:
  - `crimeBoss` (led a crime family)
  - `willHeir` (person id who gets everything)
  - `immortal` (Creator Mode)
  - `widowed`
- NPC `meta`:
  - `parentId` on grandchildren (= id of the player's child)
  - `yearsMarried` on spouse, `yearsTogether` on partners
  - `notParent` on a spouse who isn't the heir's parent
  - `spouseOf` (the child's spouse → child id)
  - `sexuality`, `degree`, `heirs`

### JSON cards (moddable deck)
Put plain-JSON event cards in `src/content/cards/*.json`. `compileCard()` turns them into EventDefs. Fields:
- `stage`: infant 0-2, child 3-12, teen 13-17, adult 18-64, elder 65+. Use `minAge`/`maxAge` to refine.
- `if`: conditions, e.g. `[{ "stat": "smarts", "gte": 60 }, { "has": "partner" }, { "notFlag": "x" }, { "value": "money", "gte": 1000 }, { "counter": "crimes", "gt": 3 }]`.
- `weightBy`: on outcomes, e.g. `{ "stat": "smarts", "per": 25 }`.
- `effects`: same as Effect minus `fn`. Includes `{ "stress": 5 }`.
Any new JSON file must be imported in `content/cards.ts`.

### Stress
`p.stress` is a 0-100 context bar.
- Raised by work, school, debt, prison and breakups.
- Lowered by relaxing activities.
- At 70 or above it drains happiness and health yearly.
- It decays 3–9 per year.
- Change it with the effect `{ stress: n }` or `p.stress = clamp(...)`.

### UI layout
- **Mobile:** sticky top bar with four ring gauges, the journal, and bottom tabs **Life · School/Work · People · Things · Do**, plus a floating **+1 year** button.
  - Tabs unlock with age (`TAB_GATES` in BottomNav.tsx): School 3+, Do 4+, Things 6+. Locked tabs show "Age N+".
- **Desktop (≥1024px):** 3 panes.
  - Left: profile, rings, stress, quick facts, menu.
  - Center: journal + big +1 year button.
  - Right: actions (the same panels rendered inline via `SheetMode` = "inline").
- Keys: Space/Enter = +1 year, 1–4 = pick a choice.
- Death screen: badge, epitaph, **View your life story**, recap card PNG, continue as heir, **Try Again** (same birth seed), Rewind, New Life.
- **Life Story** (`overlay: "timeline"`, Menu / profile pane / death screen): scrapbook timeline by age built from the journal (every `major` entry + up to 3 notable good/bad lines a year), plus houses (`yearBought`), prison sentences and death. Filters All/Love/Work/Money/Drama (keyword classification in `lib/timeline.ts`), "Milestones only", and chapter cards (Childhood, Teens, 20s…) that jump to that stretch. Write `major` tone for real milestones so they land in the scrapbook; start a line with an emoji to give it an icon.
- **Year in review**: after each +1 year the store diffs `statSnap` (stats, stress, bank, net worth) against the start of the year (`yearStart`, UI-only, not saved) and shows a slim sticky banner at the top of the journal. It never blocks, fades after 8s (paused while popups are open or on hover) and can be turned off in Settings (`settings.yearRecap`, undefined = on).

## Core mechanics (tuned from community-tested BitLife behavior)
- **Karma bends fate.** Event outcomes tagged `tone: "good"` or `"bad"` get their weights tilted by `karmaTilt()` in events.ts (good ×0.7–1.35). Use `karmaTilt(s, "good")` in your own luck rolls: lottery, heirlooms, accidents, crime.
- **Lifespan (design-doc formula, `deathChance()` in death.ts):**
  - `p = 0.0001·e^(0.085·effectiveAge)`, where effectiveAge = age + (78 − country life expectancy)
  - × `(1 + (50 − health)/25)` when health < 50
  - × `(1.2 − karma/250)`
  - capped at 25%/yr while health ≥ 90
  - certain at **125** (`MAX_AGE`)
  - The Creator Mode `immortal` flag blocks all deaths.
- **NPCs and pets have predetermined lifespans** (`meta.fateAge`, rolled on their first yearly tick), plus a tiny accident chance.
- **Instant death risks:**
  - untreated high blood pressure (stroke)
  - witch doctor (1%)
  - reckless choices
- **Burnout illness.** Three or more consecutive years with health < 30 and happiness < 30 trigger a serious illness.
- **Salaries:**
  - Standard jobs start at roughly $16k–$80k × country `wealth`, with **3–8% annual raises** by performance, plus promotions.
  - Fame careers scale into the millions with `p.fame.fame`.
  - Rich, low-tax countries: Monaco, Switzerland, Luxembourg, UAE, Singapore.
- **Crime families recruit** you with an invite popup after several successful crimes and notoriety.
- **Prison escape maze** (`systems/maze.ts`):
  - Guard speed by security: minimum 1 step per move, medium 1–2, maximum 1–2 on "trap" layouts.
  - 👣 shows where the guard moves next.
  - Distractions freeze the guard for 3 moves: 1 free, +1 with a crew, +1 per smuggled gear item ("Smuggle Escape Gear" action, max 3).
  - Bot win rates: about 85% / 70% / 30%.
- **Hobbies & Skills** (`systems/hobbies.ts`, `p.hobbies`):
  - 12 hobbies, practiced 4×/yr per hobby.
  - Tiers: Beginner → Hobbyist → Skilled → Expert → Master.
  - Compete at 35+; earn yearly side income at 70+.
  - A matching talent makes you learn 60% faster; skills fade if you skip a year.
- **Life Goals** (`systems/goals.ts`, `p.goals`):
  - A popup at 16 offers 4 goals, and you can manage them from the Menu (max 3 active).
  - Completing one gives +15 happiness, +3 karma and −15 stress.
  - Checked in `finalize()`.
- **Story arcs** (`content/events/arcs.ts` + `arcs2.ts`):
  - 8 multi-year storylines: neighbor feud, garage startup, mysterious letters, the band, the creepy house, the lifelong rival, the heist crew, the rescue dog.
  - `arcs2.ts` adds 4 more: the safe deposit box (`vault`), the food truck (`truck`), the long-lost sibling (`sibling`), the lighthouse (`lighthouse`). `ARC2_ENDINGS` lists each arc's real endings + its walk-away ending (which doesn't count toward `arcsDone` or the `arc2-*` achievements). nameVar there also sets `{keyHeC}`/`{keyHisC}` (capitalized) and `{keyG}`.
  - Each chapter is a `manual` popup. The `next(arc, chapter, [minYears, maxYears])` effect schedules the following chapter and carries `vars` (names) forward; `end(arc, ending)` finishes the arc.
  - Max 2 arcs active at once **across both packs** (`arcSlotsUsed()` / `MAX_ACTIVE_ARCS` in arcs.ts count every `arc:*` flag). Progress is stored in `p.flags["arc:<id>"]`, endings in `p.flags["arcDone:<id>"]`.
  - Starter events roll character names inside `when` (via `nameVar`).
- **Moments pack** (`content/events/moments.ts`, ids `mo-*`): ~87 small slice-of-life events for every stage (baby → elder) plus 5 manual echoes (`mo-echo-*`). Luck rolls that change the text are made in `when` (`luckRoll`), because event text renders *before* effects run.
- **Heirs start between jobs.** `continueAsHeir` no longer carries an NPC job title over as a placeholder career (it couldn't be promoted). Old saves with `jobId: "inherited"` are migrated in career.ts onto the real ladder with that title ("Nurse" → Staff Nurse); unmatched titles keep the legacy behavior.
- **Sports leagues** (`systems/leagues.ts` data + sim, `systems/proLeague.ts` seasons/offers):
  - All names are original; never use real league or club names.
  - Football (soccer): Spain (Primera/Segunda/Tercera Liga), England (Crown League One–Three), Germany (Erste/Zweite/Dritte Liga), Italy (Serie Uno/Due/Tre) and France (Ligue Première/Seconde/Troisième). 16 clubs per division; top 3 promoted, bottom 3 relegated; the top 4 of each first division play the Continental Cup.
  - Gridiron: National Gridiron League (32 teams, 12-team playoffs). Dynasty: `DYNASTY_TEAM` = "New England Harborhawks" (original name, never "Patriots") is always elite (strength ~89–95) and gridiron draftees land there 80% of the time (`DYNASTY_DRAFT_ODDS`). Old saves' "Boston Harborhawks" is renamed via `LEGACY_TEAM_NAMES`.
  - Hoops: Premier Hoops Association (30 teams) plus the Hoops Development League (24), with call-ups between them.
  - Pro athletes in these sports get a league and club at the draft (division by rating). Each season simulates the real table (`meta.table`, `meta.pos`); titles and playoffs replace the generic title roll, and transfer offers or call-ups arrive as popups.
  - Fans can browse every table and go to games (Do → Sports Leagues).
- **Sports career depth** (academy, national teams, club life, coaching):
  - **Youth Academy** (`systems/academy.ts`, flags `academy*`): ages 10-17, athleticism 45+, an activity alongside school (School tab card; Special tab if not in K-12). Soccer kids in a league country join a real club's academy (tier by athleticism); elsewhere a generic youth academy; gridiron/hoops join a prep program tied to a pro partner club (gridiron partner = `DYNASTY_TEAM` 80% of the time). Yearly (order 25): rating growth, youth tournaments, scouts, release if below `expectedRating(age)`, and from 16 (soccer) / 17 (gridiron, hoops) to 18 a first-team contract popup that starts the athlete track directly (`signAcademyContract`, `meta.homegrown`). No offer by 18 → released (`academyGrad`).
  - **National team** (`systems/nationalTeam.ts`, order 35, flags `nt*`): call-ups by rating vs. `callUpBar(country)`. **Global Cup** (soccer, years ≡ 2 mod 4, 16 nations, 4 groups → QF → SF → final) and **International Games** (gridiron & hoops, years ≡ 0 mod 4, 8 nations, 2 groups → semis → final + bronze). `runTournament` is pure sim on the seeded rng; `logTournament` logs and rewards.
  - **Club life** (`systems/clubLife.ts`, called from the athlete track in fame.ts after each league season): tenure per club, fan expectation (`meta.expect`) rises at the dynasty team or defending champions; falling short (dynasty: no title; champs: outside top 4/playoffs) costs happiness and, if rating is poor, benches (`meta.benched`) then cuts the player to a weaker club. `legacyStreak` = titles in a row. Captaincy after 4+ seasons at one club with rating 75+. 10+ seasons at one club → testimonial popup at retirement (`onAthleteRetire`, which also stores `exSport/exRating/exLeague/exClub`).
  - **After retirement** (`systems/coaching.ts`): **Coach** track (26+, retired pro or 6+ sports seasons + Smarts 55): runs a club in a real league via `simulateTable` with `coachStrength` (team × 0.55 + skill × 0.45), promotion/relegation, playoffs, sackings, offers from bigger clubs. **TV Pundit** track (retired pro or coach, Fame 10+): fame-scaled pay, on-air form.
- **Clutch Moments** (`systems/clutch.ts` logic, `components/minigames/{ClutchMoment,PenaltyKick,FourthDown,FreeThrows,clutchKit}.tsx`):
  - `clutchHook()` (one call at the end of `proLeague.leagueSeason`) may queue the manual `clutch-moment` popup: soccer title race (within 3 pts), promotion push (first team outside), relegation scrap (just below = flip, just above = hold), Continental Cup final; gridiron/hoops playoff game or championship game. Max one per season (plus the derby popup from rivalry.ts, which always gets its own); not while injured.
  - Stakes: `flip` (a make rewrites the season: title, survival, promotion, cup, playoff run), `hold` (a miss relegates), `glory` (already won; a make is bonus fame).
  - EventModal hands this event to `ClutchMoment`: play the minigame (penalty kick / fourth & goal / two free throws) or "let the moment pass" (choice 1, auto odds `autoOdds()` by rating vs. opponent). Minigames send only inputs; `playClutch(s, input)` re-judges them with the same pure seeded functions and resolves choice 0.
  - Counters: `clutchMade clutchMissed clutchPlayed clutchFinals clutchFinalMisses clutchEscapes clutchStreak`. Achievements: Ice in the Veins, Hero of the Final, The Great Escape, Choke Artist.
  - Other systems can add moment kinds with `registerClutchKind(kind, { intro, result, apply })` (copy + own consequences; generic make/miss bookkeeping still runs). `stillMine()` is exported.
- **Rivalries & Derbies** (`systems/rivalry.ts`):
  - `rivalOf(team, league?)` is pure and cached per league (`rivalPairs`): same-city clubs pair first, then US leagues pair list neighbours (division-style), soccer pairs the most similar clubs by stable level. Every club has exactly one rival in its home league, symmetric. A club playing outside its home division (promotion/relegation) has no derby that season (occasional "we miss them" line).
  - `derbyHook()` (1 line after `clutchHook` in `proLeague.leagueSeason`) and `coachDerby()` (1 line in `coachSeason`): 2 legs (soccer, verdict on aggregate, draws possible) or a 2-game series (gridiron/hoops, a split goes to the rematch). Book per club in career.meta (`derbyClub h2hW h2hD h2hL derbyClubWins derbyLossRun fanLove`); lifetime flags `derbyWins derbyDraws derbyLosses derbyGoals derbyDays derbyDaysWon/Lost/Drawn derbyHeroStreak/Best derbyDreadRun/Best derbyLegendBest braggingRights trashTalks`.
  - Healthy athlete + rival in the division = GUARANTEED clutch moment (`kind: "derby"`, stake `glory`): leg/game 1 is simulated, the decider is the minigame (`decider()` builds its score from the seed so text and effect agree). **Priority:** the derby always gets its own popup, queued after any other clutch moment that season (so a season can have two). Injured athletes and coaches are always auto-simulated (smaller swings).
  - `derby-press` popup (first derby at a club, then 50%) before the moment: Classy / Trash talk (sets `trash` on the queued moment = 1.6× swings, `derbyGrudge` flag + `derby-grudge-echo` 2-4 yrs later) / No comment.
  - Win: fans, happiness, fame, hero streak. Loss: fans, happiness/stress, mocking chant. 3 straight losses at a club → fans turn; athletes may get `derby-transfer-request`, coaches lose board confidence. `retireAthlete` calls `clearPendingDerby()`; rewards need `stillMine`.
  - Achievements: Derby Legend (5 derby days won at one club), Bragging Rights (derby + title in one season), Derby Day Dread (5 straight losses). UI: `rivalInfo()` line ("⚔️ Rival: X · H2H 4-2-1") on athlete & coach cards, rival row + "Derbies" list in `LeagueTable.tsx`, "Go to a derby" fan action, derby badge/pills in `ClutchMoment`. Tests: `tests/rivalry.test.ts`.

## File ownership (parallel builders)
Each builder owns its files. Don't edit someone else's files. If you need a change in a shared file (types.ts, core.ts, effects.ts, registry.ts, events.ts, ageUp.ts, ui.tsx), **add a new helper in your own file instead**, or note the request in your final report.

| Domain | Owns |
|---|---|
| Integrator (main) | `engine/*.ts`, `systems/health.ts`, `components/ui.tsx`, `components/panels/ActivitiesPanel.tsx`, all shell UI (`app/*`, `components/shell/*`), `content/achievements.ts`, tests/sim.test.ts |
| Events writer | `content/events/{childhood,teen,adult,elder,family,random,echoes}.ts` |
| Careers | `src/systems/{education,career,fame,royalty,politics}.ts`, `content/events/{school,work}.ts`, `components/panels/CareerPanel.tsx`, `components/career/*` |
| Crime | `src/systems/{crime,prison,mafia}.ts`, `content/events/{crime,prison}.ts`, `components/crime/*`, `components/minigames/{Burglary,PrisonEscape}*` |
| Money/Assets | `src/systems/{money,market,landlord,heirlooms,business}.ts`, `content/events/money.ts`, `components/panels/AssetsPanel.tsx`, `components/assets/*` |
| Relationships | `src/systems/{relationships,pets}.ts`, `content/events/{love,kids}.ts`, `components/panels/RelationshipsPanel.tsx`, `components/relationships/*` |
| Clutch | `src/systems/clutch.ts`, `components/minigames/{ClutchMoment,PenaltyKick,FourthDown,FreeThrows,clutchKit}.tsx`, `tests/clutch.test.ts` (hooks: 1 line in `proLeague.ts`, a few lines in `shell/EventModal.tsx`) |
| Activities | `src/systems/{activities,cult}.ts`, `content/events/activities.ts`, `components/activities/*`, `components/minigames/{Blackjack,Slots,...}*` |
| Sports depth | `src/systems/{academy,nationalTeam,clubLife,coaching}.ts`, `components/career/{AcademyCard,SportsLifeCard}.tsx`, `tests/academy.test.ts` (hooks: fame.ts athlete yearly/retire/info, SchoolTab/SpecialTab/MyJobTab entries) |

Builders: when testing, use only `npx tsc --noEmit`, `npx eslint <your files>` and `npx vitest run`. You may add your own `tests/<domain>.test.ts`. Don't run `next build` or `next dev`; the integrator does that, and the machine has 2 CPU cores.

## Paid BitLife features → our free built-ins
| BitLife (paid) | Lifespan (free) |
|---|---|
| Remove Ads | No ads, ever |
| God Mode | **Creator Mode**: edit self and NPCs any time (stats, hidden traits, looks, sexuality, money, talent), royal or rich birth, immortality toggle |
| Time Machine | **Rewind**: return to any earlier birthday in this life (snapshot per year) |
| Bitizenship perks | Built in: dark mode, unlimited generations, exotic pets & breeders, prison crews, hitmen, bands, boss/teacher interactions, appearance editing |
| Boss Mode / job packs | Every special career is in the Career tab: fame (actor/musician/model/influencer), pro athlete, politics, astronaut, royalty, crime family, street hustle, founder/business, military |
| Landlord / Investor / Cult / Black Market packs | Property Manager, Markets (stocks), Start a Movement, Back Room auctions |
| Challenge Vault | Weekly seeded challenges, archive free |

## Signature upgrades over BitLife
1. **Consequence echoes**: old choices come back years later (`schedule` effect).
2. **Transparent odds**: show the % on risky actions and career gates.
3. **Real recovery**: record expungement, rehab, comeback arcs.
4. **Dynasty**: unlimited generations, family tree, ancestors hall.
5. **Shareable life recap card** at death.
6. **Collapsible journal**: past years fold into one line, with jump-to-age.

## UI conventions
- Dark theme by default, mobile-first, max width `max-w-md`.
- Mobile bottom tabs: Life · School/Work · People · Things · Do, plus a floating **+1 year** button. Desktop uses 3 panes (see UI layout).
- Top-level panels (`CareerPanel`, `AssetsPanel`, `RelationshipsPanel`, `ActivitiesPanel`) render their own `<Sheet>`. Sub-panels (activity categories) render content only.
- Use the shared kit in `components/ui.tsx`. Show unavailable rows disabled, with a reason ("Age 18+", "Need $5,000"), never hidden.
- Never call `Math.random()` or `Date.now()` during render (Next 16 prerender rule). Do randomness only inside engine functions run by `act()`.
