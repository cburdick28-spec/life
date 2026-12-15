# BitLife Core Loop, Stats, Life Stages, Activities, Events: Build-Ready Notes

Scope note: Fandom wiki pages other than "Stats" were blocked from fetching (client errors on Activities and Karma, including `?action=raw`), and Reddit was not reachable, so the most granular data (exact per-activity numbers, event weight tables) could not be retrieved. Most third-party guides describe mechanics qualitatively and give no formulas. No datamining or reverse-engineering writeup of the event system turned up in searches. Wherever a claim below comes only from general familiarity with the game and could not be sourced this session, it sits in a Gaps section and is labeled "UNVERIFIED".

Current-state anchor: the Irish App Store listing (stored copy retrieved 2026-10-31) shows **version 3.26 dated 22 Oct**, with a 2026 changelog running from 3.22.1 (6 Jan) through 3.26 — [App Store IE](https://apps.apple.com/ie/app/bitlife/id1374403536).

---

## 1. Core loop: the Age button, yearly event log, popup scenarios

### Takeaway
BitLife is a text-first, turn-based sim. One tap on "Age" advances exactly one year. It appends that year's events to a scrolling log under an "Age: X years" header, nudges stats by a few points, and can raise modal choice popups that must be resolved before anything else can be done. Between age-ups the player spends the year on menus (Occupation/School, Relationships, Activities, Assets/Shopping), and some actions are capped per year.

### Cited Findings
- You start as an infant, age year by year, and answer on-screen questions that shape the character's future. The four attributes (Happiness, Health, Smarts, Looks) shift with your decisions — [Pocket Gamer](https://www.pocketgamer.com/bitlife-life-simulator/tips-hints-and-cheats)
- Choices have **no timer**, and the player can let the game pick for them — [Pocket Gamer](https://www.pocketgamer.com/bitlife-life-simulator/tips-hints-and-cheats)
- The Age button advances the character one year. Each year brings events involving school, friends, medical issues, relationships and job offers — [Google Sites beginner guide (unofficial, low-authority)](https://sites.google.com/view/bitlife-76/how-to-play-bitlife)
- **Event log format:** each year's events form one long entry that starts with "Age: X years". Popup dialogs are modal and must be closed before you can do anything else — [AppleVis](https://applevis.com/comment/92159) (comments partly from 2018)
- **Context-sensitive primary button:** the "Infant" button shows the profile until the child is old enough, then becomes a "School" button. Occupation (jobs) is a separate button. Activities unlock with age and sit under School, Relationships and a "more" button — [AppleVis](https://applevis.com/comment/92159) (2018-era UI; may have been relabeled)
- Main stats are shown as **percentage bars** below the character. They're randomized at the start and **shift a few points each time the character ages** — [BitLife Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats)
- Random events drive much of the play, and outcomes are luck-based. Minigames include a Simon-style memory test, a prison-escape game, a minesweeper game in the military career and a train robbery — [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/BitLife)
- Minigame specifics: **Burglary** is a maze where you grab items and reach an exit, police can enter after some time, and the reward depends on the items taken. **Prison escape** is a maze where a guard moves two tiles toward you unless blocked by a wall or corner. Low-security prisons are easier, and an ad can skip it — [Destructoid](https://www.destructoid.com/?p=1120109)
- **Per-year action limits exist:** in blackjack, betting the lowest amount allows multiple attempts in one year — [Destructoid](https://www.destructoid.com/?p=1120109)
- **Time Machine** (paid) lets you retry an age. TV Tropes lists $0.99 for a one-time use and $14.98 for a permanent version that needs internet — [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/BitLife). The current App Store lists "Time Machine Use" at €0.99 — [App Store IE](https://apps.apple.com/ie/app/bitlife/id1374403536)
- **Boosts** (added May 2019) raise low stats. Non-Bitizen players must watch an ad to get one — [BitLife Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats)
- **Real-time meta loop:** attic heirlooms appear about every 24 hours. You search with a flashlight and can sell valuable items for cash — [Pocket Gamer](https://www.pocketgamer.com/bitlife-life-simulator/tips-hints-and-cheats)
- **Live-ops layer as of 2026:** the changelog mentions seasonal "Seasons" (New Year's, Valentine's, St. Patrick's, Easter 4/6–5/3, Villain Season 5/6–6/2), BitPass, Daily Adventures, SoundCloud integration, a Marketplace (Aura Ring added in 3.23.4), a **Loan feature** (3.23.6) and paid modes/packs (Ultimate Fighter Mode 3.24.2, Music Producer Job Pack 3.23, Movie Director Expansion Pack 3.24.7). Spanish-language support was announced as planned — [App Store IE](https://apps.apple.com/ie/app/bitlife/id1374403536)
- **Monetization SKUs (EUR):** Bitizenship €8.99 (also listed at €9.99), God Mode €9.99, Bitizenship + God Mode €14.99, Boss Mode €22.99, Landlord and Investor packs €7.99 each, Pro Athlete Job Pack €6.99, C.U.L.T. pack €8.99 — [App Store IE](https://apps.apple.com/ie/app/bitlife/id1374403536)

### Inferences
- Minimal loop to recreate: `ageUp()` → increment age → apply yearly stat drift (a few points ±) → apply passive systems (illness progression, job salary, aging penalties) → roll random events (some log-only, some modal choice popups queued one at a time) → write the "Age: N years" log block → reset per-year action counters → check death.
- Modal popups should block the main UI, which matches the AppleVis description. A "let the game choose" option is worth including, since Pocket Gamer confirms one exists.
- Since some activities can be repeated within a year (the blackjack example), the engine needs per-activity per-year counters rather than a single "one action per year" lock.

### Gaps
- No source gave the exact number of events rolled per year or how often a modal popup appears versus a log-only line.
- UNVERIFIED (general game knowledge, not sourced here): the modern bottom navigation is roughly **Occupation | Assets | (big green "+ Age") | Relationships | Activities**, with the name, title/occupation and bank balance shown at top. The log's first entry at birth says the character was born a [gender] in [city, country], gives a birthday and zodiac sign, and lists the parents with their names, ages and jobs, plus siblings and pets. Stat bars change color by value. Verify against current screenshots.
- No source documented how salary, expenses and allowance post during an age-up.

---

## 2. Stats: visible and hidden/secondary

### Takeaway
There are four visible 0–100% bars (Happiness, Health, Smarts, Looks), randomized at birth and drifting a few points per year. A larger set of hidden 0–100 attributes (Karma, Athleticism, Discipline, Fertility, Willpower, Craziness, plus NPC-only traits like Generosity, Religiousness, Petulance, Strictness and Professionalism) acts as modifiers on event and activity outcomes. Free players can't view them directly. God Mode lets you set your own only at New Life and edit NPCs' anytime.

### Cited Findings
**Visible stats (0–100%)** — [BitLife Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats):
- **Happiness:** the easiest to raise, and tragedies can drop it to 0. Raised by boosts, vacations, winning money, marriage, having a child and passing the driver's test. Lowered by losing money, divorce, a death in the family, arrest and assault.
- **Health:** rises slowly and rarely drops sharply. Raised by medical care, the gym, good diet, walking and meditation. Lowered by illness, STDs, bad diet, addiction and high stress.
- **Smarts:** hard to raise and hard to lower, and usually the stat that changes most each year. Raised by education, reading, the library and good decisions. Lowered by poor decisions, drugs and poor Memory Test results.
- **Looks:** inherited from parents. Raised by plastic surgery, the gym and the salon. Lowered by botched surgery, disease and aging. **100% looks qualifies the character for famous jobs.** Low looks can get you rejected by crushes, clubs and fertility clinics.
- **Context bars:** **Fame** (fame jobs; raised by social media, TV interviews, bestsellers and magazine features; lowered by bad appearances, aging and prison; unaffected by boosts), **Approval** (governors; raised by speeches about problems found in the newspaper; low approval can cost reelection), **Stress** (on the schedule; high stress can cause heart problems).
- Beauty of **90 or higher** makes a character a "world-class beauty" — [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/BitLife)
- **Depression:** low happiness can lead to depression, and depression makes each happiness gain smaller. Untreated depression can lead to a mental institution — [TheGamer](https://www.thegamer.com/bitlife-beginner-tips-tricks-strategy-guide/)
- Puberty can raise looks, and a small health drop can signal a serious condition — [TheGamer](https://www.thegamer.com/bitlife-beginner-tips-tricks-strategy-guide/)
- Practical thresholds used in guides: take a vacation when happiness is **20% or lower**, and pursue new love only with looks of **70% or higher** (guide advice, not a confirmed hard threshold) — [Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-life-simulator-how-to-increase-your-health-and-happiness/)

**Hidden stats (player)** — most range **0–100**. Sexuality is the exception (Straight, Bisexual or Gay) — [LevelWinner (v1.33 God Mode guide, Mar 2020)](https://www.levelwinner.com/?p=32943):
- **Karma:** affects how a character reacts to challenges and how long they live. Rises or falls with good or bad actions — [LevelWinner](https://www.levelwinner.com/?p=32943)
  - Raised by military service, saving lives, helping friends and loved ones, donating heirlooms, apologizing, giving gifts, helping the homeless, compliments, Mind & Body activities, and calling police on crimes (including friends') — [Pro Game Guides: Karma](https://progameguides.com/bitlife/what-does-karma-mean-in-bitlife/)
  - Lowered by insulting or arguing, assault, crimes leading to jail, skipping funerals, not saving lives in events, cheating, drugs, and knowingly passing on an STD — [Pro Game Guides: Karma](https://progameguides.com/bitlife/what-does-karma-mean-in-bitlife/)
  - Effects: higher karma helps you live longer and survive bad events like illness. The page says karma is hidden and only revealed at death under a specific condition (karma below happiness). That claim is odd and unconfirmed — [Pro Game Guides: Karma](https://progameguides.com/bitlife/what-does-karma-mean-in-bitlife/)
  - Good deeds raise it, and the game calls it "one of your stats" — [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/BitLife)
- **Athleticism:** determines school sports performance — [LevelWinner](https://www.levelwinner.com/?p=32943). High athleticism lets you join middle and high school teams, and a school team is the easy path to pro sports. Raised yearly by Walks (age 8+), Martial Arts (8+) and Gym (12+), and faster with the "Sports" special talent (basketball emoji) — [Prima Games: Athleticism](https://primagames.com/tips/how-to-increase-your-athleticism-in-bitlife)
- **Discipline:** affects school and work performance (underachiever vs overachiever) — [LevelWinner](https://www.levelwinner.com/?p=32943). It reduces the odds of addiction and slacking off — [Prima Games: Inner Peace](https://primagames.com/tips/how-to-achieve-inner-peace-in-bitlife)
- **Fertility:** ability to sire or bear children — [LevelWinner](https://www.levelwinner.com/?p=32943). Raises the chance of twins or triplets — [Prima Games: Inner Peace](https://primagames.com/tips/how-to-achieve-inner-peace-in-bitlife)
- **Willpower:** ability to resist temptation, e.g. overcoming drinking problems more easily — [LevelWinner](https://www.levelwinner.com/?p=32943); [Pro Game Guides: Willpower](https://progameguides.com/bitlife/what-does-willpower-mean-in-bitlife/). Added in the God Mode update. Free players can raise it through positive deeds — [Pro Game Guides: Willpower](https://progameguides.com/bitlife/what-does-willpower-mean-in-bitlife/)
- **Craziness:** lower values reduce the chance of being picked on, and higher values may raise the chance of a student-teacher hookup. Hidden for many NPCs — [LevelWinner](https://www.levelwinner.com/?p=32943)
- **Meditation** randomly boosts **one of** Discipline, Karma or Fertility — [Prima Games: Inner Peace](https://primagames.com/tips/how-to-achieve-inner-peace-in-bitlife)

**NPC-specific hidden traits** — [LevelWinner](https://www.levelwinner.com/?p=32943):
- Parents: **Religiousness** (whether they object to things like adult-film work or arranged marriage), **Generosity** (how likely they are to give money or pay tuition), **Money** (net worth)
- Step-parents: **Kindness**. Siblings: **Petulance** (fights, bad reactions)
- Classmates: **Popularity**, **Grades**. Faculty: Popularity, **Strictness** (lower means less risk of suspension or expulsion), **Professionalism** (lower means easier to seduce)
- Coworkers: Professionalism. Bosses: **Coolness**. Adopted children: **Behavior** (shown at adoption, possibly converting to Craziness afterward)
- Happiness and Health are hidden for most NPCs
- NPCs have a "craziness" rating, and police and teachers have a "professionalism" gauge — [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/BitLife)
- Parents' generosity and random rolls affect early wealth — [TheGamer](https://www.thegamer.com/bitlife-beginner-tips-tricks-strategy-guide/)

**Skill-style secondary stats:** athleticism, fighting moves and instrument skill all matter, e.g. swimming skill lowers the risk of drowning — [TheGamer](https://www.thegamer.com/bitlife-beginner-tips-tricks-strategy-guide/)

**Relationship meter:** each relationship has a bar. Gifts, compliments and time together raise it, and ending a relationship sets it to 0 — [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/BitLife)

### Inferences
- Model every character, player and NPC, with the same stat block: `{happiness, health, smarts, looks, karma, athleticism, discipline, fertility, willpower, craziness, generosity, religiousness, …}` on 0–100. Show the player only the four core bars plus context bars (Fame, Approval, Stress) when relevant.
- Hidden stats should mainly act as **probability modifiers** in event resolution: Willpower and Discipline as checks against addiction or slacking, Craziness for bully and hookup events, Generosity for parent-money events, Religiousness for parent-objection events, and Karma for survival rolls on illness and accidents.
- The Smarts description ("hard to raise but usually changes the most each year") suggests the yearly drift is a random walk with larger variance for Smarts in school years, plus deliberate actions like the library or studying.

### Gaps
- No source gives the size of the yearly drift, exact gain or loss per activity, or the karma point values.
- Whether free players can ever see Karma (e.g. on the death screen or via Bitizenship) is unclear. The Pro Game Guides claim is unusual and unconfirmed.
- UNVERIFIED: aging past middle age steadily erodes Looks and Health. Fandom confirms that aging lowers Looks, but no rate is documented.

---

## 3. Life stages and age-gated unlocks

### Takeaway
Life runs from age 0 (infant) through school (the primary button switches from Infant to School), an age-11 "teen systems" unlock (schedule, cliques, extracurriculars), an age-12 Mind & Body unlock (gym, meditation), driving at teen ages, adulthood at 18 (most Activities, jobs, university), then old age. Sources confirm only a handful of exact ages.

### Cited Findings
- The Infant button shows the profile until the child is old enough, then becomes School — [AppleVis](https://applevis.com/comment/92159)
- **Age 8:** Walks and Martial Arts (Mind & Body). **Age 12:** Gym — [Prima Games: Athleticism](https://primagames.com/tips/how-to-increase-your-athleticism-in-bitlife)
- **Age 12:** Meditate (Activities > Mind and Body > Meditate) — [Prima Games: Inner Peace](https://primagames.com/tips/how-to-achieve-inner-peace-in-bitlife)
- **Age 11:** manage a schedule, join cliques and take part in extracurriculars. Acting, instrument and martial arts classes before 18 need parental money — [TheGamer](https://www.thegamer.com/bitlife-beginner-tips-tricks-strategy-guide/)
- **Doctor access:** under 18 you can see only a medical doctor, and only with parents. One guide says the Office update raised the minimum doctor age from 0 to 4, which contradicts that — [GetDroidTips](https://www.getdroidtips.com/bitlife-health-guide-treat-illnesses/)
- Job hunting starts in high school and college. Job types: part-time, full-time, freelance and "Special Careers" — [Pocket Gamer](https://www.pocketgamer.com/bitlife-life-simulator/tips-hints-and-cheats)
- After high school: university, community college, the workforce or the military. Doctor and Lawyer need university plus a graduate program — [Google Sites guide (low authority)](https://sites.google.com/view/bitlife-76/how-to-play-bitlife)
- Majors are chosen by swiping through a list. The school screen offers study harder and drop out. The first driving test is free and retakes cost money — [AppleVis](https://applevis.com/comment/92159)
- Ages that are reachable (from the 2025 birthday scavenger hunt; these are target ages, not minimums): age 7 make seven friends in class, 14 burglary, 21 clubbing, 35 casino, 42 plastic surgery, 70 donate blood (Activities > Doctor; needs good health and no conditions) — [Destructoid](https://www.destructoid.com/?p=1120109)
- So **burglary is available by age 14** — [Destructoid](https://www.destructoid.com/?p=1120109)

### Inferences
- A suggested stage table for the clone. Only the starred ages are sourced: 0–(school start) infant/toddler (profile only, parent-driven events) → school child (class menu, friends; Walks and Martial Arts at 8*) → 11* schedule, cliques, extracurriculars → 12* gym and meditation → teen (burglary by 14*, driving test, part-time jobs) → 18 adult (full Activities, university or jobs) → elder (retirement, illness and death risk rising).
- Gate each activity by `minAge`, and where relevant by `requiresParent` (minors' doctor visits and paid classes) and by stats (looks for clubs and fertility clinics, health for blood donation).

### Gaps
- No source confirmed the exact ages for school entry, middle and high school transitions, the driver's test, adulthood unlocks (casino, lottery, nightlife, plastic surgery, emigrate, vacation, adoption), retirement or pension age.
- UNVERIFIED (general knowledge): elementary starts around 5–6, middle school around 11–12, high school around 14–18, and university is about 4 years from 18. The driver's test is about 16 (varies by country). Most adult Activities (casino, lottery, nightlife, plastic surgery, vacation, emigrate, love/dating apps, adoption, fertility) unlock at 18. Verify in-game before hard-coding.

---

## 4. Activities menu

### Takeaway
Activities is a large categorized menu whose items unlock by age and cost money. Sourced items include Mind & Body (walk, martial arts, gym, meditate), the Doctor submenu (six provider types plus blood donation), Crime (burglary minigame), Nightlife (clubbing), Casino (blackjack), Plastic surgery (even Botox), Pets (adoption, naming), Will & Testament, Licenses (driving retakes), shopping and real estate, Movie Theater, and Identity. Effects are mostly stat nudges, minigames or gateway popups.

### Cited Findings
- **Mind & Body:** Walk (8+), Martial Arts (8+), Gym (12+) → athleticism and health — [Prima Games: Athleticism](https://primagames.com/tips/how-to-increase-your-athleticism-in-bitlife). Meditate (12+) → random +Discipline, Karma or Fertility, and India-specific "inner peace" for a challenge — [Prima Games: Inner Peace](https://primagames.com/tips/how-to-achieve-inner-peace-in-bitlife). Meditation benefits mind and body — [Pocket Gamer](https://www.pocketgamer.com/bitlife-life-simulator/tips-hints-and-cheats)
- **Gym** raises health but can cause minor illnesses like athlete's foot — [Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-life-simulator-how-to-increase-your-health-and-happiness/)
- **Doctor submenu (six options):** Alternative Doctor, Emergency Room, Psychiatrist, Optometrist, Doctor, Witch Doctor — [Pro Game Guides: Cure diseases](https://progameguides.com/bitlife/how-to-cure-diseases-in-bitlife). Alternative treatments include colon cleansing, chiropractor and acupuncture — [Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-life-simulator-how-to-increase-your-health-and-happiness/). **Donate blood** is under Activities > Doctor — [Destructoid](https://www.destructoid.com/?p=1120109)
- **Crime > Burgle:** maze minigame (grab items, reach the exit before police enter, reward based on items taken) — [Destructoid](https://www.destructoid.com/?p=1120109). Crime is described as a downhill move that hurts your chances of success — [Pocket Gamer](https://www.pocketgamer.com/bitlife-life-simulator/tips-hints-and-cheats). Crimes, prison escapes and gangs exist — [Google Sites guide](https://sites.google.com/view/bitlife-76/how-to-play-bitlife)
- **Nightlife:** clubbing — [Destructoid](https://www.destructoid.com/?p=1120109). Low looks can get you rejected at clubs — [Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats)
- **Casino / gambling:** casino and horse track — [Pocket Gamer](https://www.pocketgamer.com/bitlife-life-simulator/tips-hints-and-cheats). Blackjack is the free-to-play casino game, and minimum bets allow multiple plays a year — [Destructoid](https://www.destructoid.com/?p=1120109)
- **Plastic surgery:** in the Activities menu, and Botox counts — [Destructoid](https://www.destructoid.com/?p=1120109). Raises looks, but a botched surgery lowers them — [Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats)
- **Salon:** raises looks — [Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats). Appearance can be changed after creation via the Salon — [LevelWinner](https://www.levelwinner.com/?p=32943)
- **Pets:** Activities > Pets (adopt, name) — [Destructoid](https://www.destructoid.com/?p=1120109)
- **Vacation / cruise:** happiness — [Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-life-simulator-how-to-increase-your-health-and-happiness/); [Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats)
- **Movie theater:** free and low-risk, and a good movie helps happiness — [Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-life-simulator-how-to-increase-your-health-and-happiness/)
- **Library:** raises smarts — [Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats)
- **Shopping:** helps define style. **Identity:** choose a "true identity" — [Pocket Gamer](https://www.pocketgamer.com/bitlife-life-simulator/tips-hints-and-cheats). Real estate (e.g. haunted property) is under Shopping — [Destructoid](https://www.destructoid.com/?p=1120109)
- **Will & Testament:** in the Activities tab, for legacy inheritance — [TheGamer](https://www.thegamer.com/bitlife-beginner-tips-tricks-strategy-guide/)
- **Rehab:** for addiction — [GetDroidTips](https://www.getdroidtips.com/bitlife-health-guide-treat-illnesses/)
- **Fertility clinics:** can reject low-looks characters — [Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats)
- **Surrender:** available at any age, with a confirmation prompt — [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/BitLife)
- **Loans:** added in 3.23.6 (2026) — [App Store IE](https://apps.apple.com/ie/app/bitlife/id1374403536)

### Inferences
- Data-drive the menu: `Activity {id, category, minAge, maxUsesPerYear, cost, requirements (stats, money, parent, country), effects[] | minigame | opensPopup}`. Many activities resolve as a short popup with a random outcome weighted by stats (e.g. surgery success vs botch, club entry gated by looks).
- Witch Doctor and plastic surgery suggest a "high variance" pattern: a big possible gain with a real chance of a big loss.

### Gaps
- No exact costs, success rates or stat deltas for any activity were found.
- Couldn't retrieve sourced details on Lottery, Emigrate, Love (dating, hookup), Adoption, the Fertility submenu (IVF, surrogacy, sperm donation), Licenses (boat, pilot, etc.), Lawsuit, or the full Crime list. The Fandom Activities page was blocked.
- UNVERIFIED (general knowledge): the menu also includes Adoption, Emigrate, Fertility, Lawsuit, Licenses, Lottery, Love (date/hookup/dating app), Salon & Spa, Shopping sub-stores (car dealership, jewelry, black market, real estate), Mind & Body (also includes things like yoga, diet and training options), and Social Media. Treat this as a checklist to verify.

---

## 5. Random events and choice-driven scenarios

### Takeaway
Each age-up can produce log-only events and modal choice popups. Popups carry a category tag in the top-right corner (e.g. "Leisure", "Big Cat"), have no timer, and can be auto-picked. Choices move stats and hidden stats (especially Karma), and hidden NPC and player traits change the odds. No source documents the actual weighting tables.

### Cited Findings
- Official events show a category tag in the **top-right corner** (examples: "Leisure", "Big Cat"), and fan-made scenarios show "Custom" — [Gamezebo: Scenario Creator (Jun 2019)](https://www.gamezebo.com/walkthroughs/bitlife-how-to-create-your-own-custom-scenarios-and-how-to-share-them-with-friends/)
- A **Scenario Creator** (main menu, bottom of list; iOS-only in 2019) starts from a default random-event popup whose text you edit. You can hide the UI, export or share, and good fan scenarios may be added to the game — [Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-how-to-create-your-own-custom-scenarios-and-how-to-share-them-with-friends/)
- Choices have no timer, and you can let the game pick — [Pocket Gamer](https://www.pocketgamer.com/bitlife-life-simulator/tips-hints-and-cheats)
- Each year brings events involving school, friends, medical issues, relationships and job offers, so no two lives play the same — [Google Sites guide](https://sites.google.com/view/bitlife-76/how-to-play-bitlife); [App Store IE](https://apps.apple.com/ie/app/bitlife/id1374403536)
- **Karma-moving choice types:** event options to save lives (or not), apologizing, calling police on crimes, helping the homeless, and the reverse — [Pro Game Guides: Karma](https://progameguides.com/bitlife/what-does-karma-mean-in-bitlife/). Choosing the kindest event options generally keeps karma high — [Pro Game Guides: Karma](https://progameguides.com/bitlife/what-does-karma-mean-in-bitlife/)
- **Trait-driven odds:** Craziness lowers or raises the chance of being picked on (bully events). Sibling Petulance drives fights. Parent Religiousness drives objections. Parent Generosity drives money gifts and tuition. Faculty Strictness drives suspension or expulsion. Willpower and Discipline drive resisting temptation and addiction — [LevelWinner](https://www.levelwinner.com/?p=32943)
- Childhood events include child "journal" entries and school bullying, and outcomes are luck-based — [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/BitLife)
- **Sudden death events** (e.g. car crashes) exist. Vehicle maintenance, staying healthy and avoiding the witch doctor may lower the odds — [TheGamer](https://www.thegamer.com/bitlife-beginner-tips-tricks-strategy-guide/)
- **Event-generated diseases:** the gym can trigger athlete's foot — [Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-life-simulator-how-to-increase-your-health-and-happiness/)
- **Happiness shock events:** death of a loved one, divorce, arrest and assault lower happiness. Winning money, marriage and having a child raise it — [Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats)

### Inferences
- A workable event schema: `Event {id, tag/category, text template with {npc} placeholders, conditions (age range, country, job, relationships, flags), weight (base × modifiers from hidden stats/karma), choices[{label, outcomes[{probability modified by stats, statDeltas, karmaDelta, relationshipDeltas, flags, followUpEvent}]}]}`. The "Custom" tag and editable-text Scenario Creator suggest events really are templated text plus choices.
- Include a "Random choice" button on every popup, and never use timers.
- Karma should move on nearly every moral choice and feed survival rolls (illness, accidents) and lifespan.

### Gaps
- No source found for event frequency per year, base weights, or how location (country) changes the event pool.
- No datamining or decompile writeup turned up.
- UNVERIFIED example scenarios (general knowledge, for content inspiration only): a classmate bullies you (options roughly: tell a teacher, insult them, fight back, do nothing); a stranger or dealer offers drugs (accept or decline); you find money on the ground; wild-animal encounters (the "Big Cat" tag hints at things like a tiger or mountain lion encounter where you choose to run, fight or play dead); someone is drowning (save them or not).

---

## 6. Character creation

### Takeaway
Free players set name, gender, country and city (or roll a random life). The paid God Mode unlocks appearance, personality and traits: setting your own hidden stats, sexuality and special talent, but only on the New Life screen.

### Cited Findings
- Free players can customize only **name, gender, country and city**. God Mode unlocks appearance, personality and traits — [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/BitLife)
- New Life from the menu lets you pick name, gender, country and city — [AppleVis](https://applevis.com/comment/92159)
- Your own hidden stats can be set **only on the New Life screen**. Age, gender, job and marital status can't be edited after that. God Mode can edit hidden stats of parents, siblings, children, classmates, faculty and coworkers through their profiles — [LevelWinner](https://www.levelwinner.com/?p=32943)
- **Special talents** are shown as emoji (basketball = Sports). Pick one in New Life with God Mode, or reroll until you get it — [Prima Games: Athleticism](https://primagames.com/tips/how-to-increase-your-athleticism-in-bitlife)
- Main stats are randomized at birth. Looks are inherited from parents — [Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats)
- **God Mode price conflict:** about $3 in March 2020 with 14 days of near-unlimited editing ([LevelWinner](https://www.levelwinner.com/?p=32943)); $4.99 one-time, previously $2.99 ([Pro Game Guides: God Mode](https://progameguides.com/bitlife/bitlife-god-mode-perks-price-is-it-worth-it/)); currently **€9.99** on the App Store ([App Store IE](https://apps.apple.com/ie/app/bitlife/id1374403536)). Prices have risen over time.
- God Mode edits include Smarts, Looks and Athleticism — [Pro Game Guides: God Mode](https://progameguides.com/bitlife/bitlife-god-mode-perks-price-is-it-worth-it/)
- **Starting family:** parents carry hidden Religiousness, Generosity and Money (net worth). Step-parents have Kindness and siblings have Petulance — [LevelWinner](https://www.levelwinner.com/?p=32943). Starting money comes from parents and varies — [AppleVis](https://applevis.com/comment/92159)

### Inferences
- Creation screen: name (with random-name button), gender, country to city, "Random Life" vs "Custom Life". A gated "advanced" panel can expose appearance, hidden-stat sliders (0–100), sexuality and special talent. Generate parents and siblings with their own stat blocks and traits at birth. Child looks should be derived from parents' looks plus noise.

### Gaps
- No source detailed the full list of special talents, or how countries and cities affect gameplay numerically (currency, laws, event pools).

---

## 7. Health, diseases, doctors, death (brief)

### Takeaway
Diseases are tagged conditions with categories. Most minor ones clear on their own within a year. Treatment is via six doctor types with varying reliability, and the Witch Doctor is a high-risk last resort. Death comes from low health or illness, sudden accidents, or old age, and karma and health improve survival. A dying character ends with a funeral summary, ribbons and a tombstone.

### Cited Findings
- **Disease categories:** viral/bacterial, STDs ("Tingly"), emotional, physical ailments, deadly diseases, odd illnesses. Tap a character's emoji to see ailments — [GetDroidTips](https://www.getdroidtips.com/bitlife-health-guide-treat-illnesses/)
- Colds and food poisoning clear within days, and most illnesses vanish within a year even without a doctor. If one doctor fails try another. If both fail, wait a year — [GetDroidTips](https://www.getdroidtips.com/bitlife-health-guide-treat-illnesses/)
- The **school nurse** treats minor illnesses for free but may not cure them. **Alternative doctors** don't always cure but can raise health and happiness. **Witch doctors** can raise stats but risk dropping them considerably — [GetDroidTips](https://www.getdroidtips.com/bitlife-health-guide-treat-illnesses/)
- Doctor and ER are best for most illnesses. The Psychiatrist handles mental illness and the ER handles life-threatening conditions. The Witch Doctor has a low random chance of helping — [Pro Game Guides: Cure diseases](https://progameguides.com/bitlife/how-to-cure-diseases-in-bitlife)
- Schizophrenia is possibly incurable. Addiction needs rehab, then avoiding the substance. Health or happiness drops from grief aren't fixed by doctors. A **Concern bar** in the profile tracks symptoms (added in the Mind & Body update) — [GetDroidTips](https://www.getdroidtips.com/bitlife-health-guide-treat-illnesses/)
- High stress can lead to heart problems. Illness, STDs, bad diet and addiction lower health — [Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats)
- Karma helps longevity and surviving illness — [Pro Game Guides: Karma](https://progameguides.com/bitlife/what-does-karma-mean-in-bitlife/). Karma affects lifespan — [LevelWinner](https://www.levelwinner.com/?p=32943)
- **Death screen:** ribbons (e.g. "Stupid", "Unlucky", "Wasteful", "Mediocre"), tombstone text, and a funeral summary of attendees. Surrender is possible at any age — [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/BitLife)
- Legacy: heirs inherit and you continue as a descendant — [TheGamer](https://www.thegamer.com/bitlife-beginner-tips-tricks-strategy-guide/)
- Guides on living to 120 exist, which implies extreme old age is reachable — [Pro Game Guides (title only, not fetched)](https://progameguides.com/bitlife/how-to-live-to-120-in-bitlife/)

### Inferences
- Model a disease as `{id, category, severity, healthDrainPerYear, selfResolveChance, treatmentSuccess by doctorType, visibleSymptoms}`. Run a yearly death check whose probability scales with age, low health and active deadly disease, reduced by karma.

### Gaps
- No costs, cure percentages, the full disease list, or the old-age death curve were found. The death and legacy deep dive belongs to another researcher.
