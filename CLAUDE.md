# Lifespan: project brain

A browser life simulator in the BitLife genre. You press **Age**, a year passes, random things happen, you make choices, you die, and you keep going as your kid.
**Everything BitLife sells is free and built in.** No ads, no paywalls, no lock icons, ever.

Stack: Next.js 16 (App Router) + React 19 + TypeScript + Tailwind v4. Everything runs on the client, saves go to localStorage, and the game deploys to Vercel. No backend yet.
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
  core.ts              helpers: log, result, notify, addStat, addMoney, createPerson, peopleByRole, fillText, applyEffects, count/counter, netWorth, fmtMoney
  registry.ts          EVENTS / ACTIONS / YEARLY / ACHIEVEMENTS registries + register*() functions
  events.ts            yearly random event picking, queueEvent, resolveChoice, scheduled (consequence) events
  actions.ts           runAction / actionState (age limits, perYear limits, disabled reasons)
  life.ts              ageUp() pipeline, NPC aging + mortality, death hooks, inheritance from relatives
  death.ts             Badges (ribbons), death summary, continueAsHeir (generations)
  create.ts            createLife (random/custom/royal), family generation
  game.ts              UI facade: step(state, fn) = clone → mutate → finalize. Imports systems + content.
  world.ts             countries, cities, name pools
  systems/*.ts         one file per domain; registers yearly systems + actions on import (systems/index.ts imports all)
src/content/           data packs that register events/achievements (content/index.ts imports all)
src/components/        React UI. ui.tsx = shared kit (Sheet, Row, Btn, Bar, Pill, Money, Tabs, ActionList, Avatar, PanelProps)
src/app/               Next.js app (page renders the client-only game shell)
tests/                 vitest. sim.test.ts = headless fuzz of full lives
```

### State flow
- The UI holds one `GameState`, and every change goes through `act(fn)`, which calls `step(state, fn)`: deep clone, mutate the clone, finalize (death summary, achievements).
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

## Core mechanics (tuned from community-tested BitLife behavior)
- **Karma bends fate.** Event outcomes tagged `tone: "good"` or `"bad"` get their weights tilted by `karmaTilt()` in events.ts (good ×0.7–1.35). Use `karmaTilt(s, "good")` in your own luck rolls: lottery, heirlooms, accidents, crime.
- **Lifespan.** The player's yearly death roll is a Gompertz curve shifted by the country's life expectancy.
  - Health ≥ 90 → ×0.45. Karma > 80 → ×0.8.
  - Hard ceiling at age **125** (`MAX_AGE` in life.ts).
  - Creator Mode `immortal` flag blocks all deaths.
- **NPCs and pets have predetermined lifespans** (`meta.fateAge`, rolled on their first yearly tick), plus a tiny accident chance.
- **Instant death risks:**
  - untreated high blood pressure (stroke)
  - witch doctor (1%)
  - reckless choices
- **Burnout illness.** Three or more consecutive years with health < 30 and happiness < 30 trigger a serious illness.
- **Salaries:**
  - Standard jobs start at roughly $16k–$80k × country `wealth` and grow with tenure and performance.
  - Fame careers scale into the millions with `p.fame.fame`.
  - Rich, low-tax countries: Monaco, Switzerland, Luxembourg, UAE, Singapore.
- **Crime families recruit** you with an invite popup after several successful crimes and notoriety.

## File ownership (parallel builders)
Each builder owns its files. Don't edit someone else's files. If you need a change in a shared file (types.ts, core.ts, registry.ts, events.ts, life.ts, ui.tsx), **add a new helper in your own file instead**, or note the request in your final report.

| Domain | Owns |
|---|---|
| Integrator (main) | `engine/{types,rng,core,registry,events,actions,life,death,create,game,world}.ts`, `systems/health.ts`, `components/ui.tsx`, `components/panels/ActivitiesPanel.tsx`, all shell UI (`app/*`, `components/shell/*`), `content/achievements.ts`, tests/sim.test.ts |
| Events writer | `content/events/{childhood,teen,adult,elder,family,random,echoes}.ts` |
| Careers | `systems/{education,career,fame,royalty,politics}.ts`, `content/events/{school,work}.ts`, `components/panels/CareerPanel.tsx`, `components/career/*` |
| Crime | `systems/{crime,prison,mafia}.ts`, `content/events/{crime,prison}.ts`, `components/crime/*`, `components/minigames/{Burglary,PrisonEscape}*` |
| Money/Assets | `systems/{money,market,landlord,heirlooms,business}.ts`, `content/events/money.ts`, `components/panels/AssetsPanel.tsx`, `components/assets/*` |
| Relationships | `systems/{relationships,pets}.ts`, `content/events/{love,kids}.ts`, `components/panels/RelationshipsPanel.tsx`, `components/relationships/*` |
| Activities | `systems/{activities,cult}.ts`, `content/events/activities.ts`, `components/activities/*`, `components/minigames/{Blackjack,Slots,...}*` |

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
- Bottom nav: Career · Assets · **[+ Age]** · People · Activities.
- Top-level panels (`CareerPanel`, `AssetsPanel`, `RelationshipsPanel`, `ActivitiesPanel`) render their own `<Sheet>`. Sub-panels (activity categories) render content only.
- Use the shared kit in `components/ui.tsx`. Show unavailable rows disabled, with a reason ("Age 18+", "Need $5,000"), never hidden.
- Never call `Math.random()` or `Date.now()` during render (Next 16 prerender rule). Do randomness only inside engine functions run by `act()`.
