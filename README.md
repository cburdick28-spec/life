# 🌱 Lifespan

**One life. Every choice.** A text-based life simulator in the browser. You're born, press **+1 year**, make questionable decisions, die, and carry on as your kid. Build a dynasty.

Everything is unlocked from the start. No ads, no paywalls, no premium tier.

## Features

- **Full life loop:** birth → school → university → career → love → kids → old age → death → play as your heir (unlimited generations)
- **Careers:**
  - 60+ jobs with promotions, raises and pensions
  - special careers: fame (actor, musician, model, influencer), pro athlete, politics, astronaut, royalty, military, street hustle, founder
- **Crime and justice:**
  - 12 crimes with visible odds
  - trials and lawyers
  - prison with crews, riots, appeals, parole
  - a burglary minigame and a prison-escape maze
  - six crime families and record expungement
- **Money:**
  - houses, cars, boats and planes, with mortgages, renovations and selling
  - Property Manager (tenants)
  - stock market, businesses and IPOs
  - daily attic heirlooms, Back Room auctions and a private museum
- **People:** a full family tree, friends, dating, marriage, prenups, divorce, kids, grandkids, adoption, IVF, surrogacy, 30+ pet species (exotic included) and a will
- **Activities:**
  - gym, meditation and martial arts
  - doctors and plastic surgery
  - nightlife, a casino (blackjack, slots, roulette, horses) and lottery
  - travel and emigration, licenses
  - starting your own (very silly) movement
- **Free powers:**
  - ✨ **Creator Mode:** edit anyone's stats, looks or money; immortality
  - ⏪ **Rewind:** go back to any birthday
  - 🌬️ **Second Wind:** a free boost every 5 years
  - 🔁 **Try Again:** replay the same birth
- **Consequence echoes:** old choices come back years later
- **Karma** quietly bends fate. **Stress** grinds you down.
- **Weekly seeded challenges:** everyone gets the same starting life that week, and the archive of past challenges is free forever
- **Badges, achievements, Family Legacy tree and a shareable life-recap card**
- **Moddable JSON event cards** (`src/content/cards/*.json`)
- **Layout:**
  - mobile-first, with ring gauges and bottom tabs
  - a 3-pane desktop layout
  - keyboard shortcuts: Space = +1 year, 1–4 = choose

## Tech

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4 · Zustand · Immer · seeded mulberry32 RNG · Vitest. Saves live in `localStorage`, and there's no backend.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # vitest, including a fuzz test that plays 150 full lives
npm run build && npm start
```

Architecture, conventions and the content format are in [`CLAUDE.md`](./CLAUDE.md). The research behind the design is in [`docs/`](./docs).

## Legal

Lifespan is an independent, original game. It isn't affiliated with or endorsed by any other life simulator or its makers. All names, text, art and characters are original. Real countries appear, but every person in the game is fictional.
