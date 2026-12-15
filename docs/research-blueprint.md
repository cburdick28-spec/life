# Rebuild BitLife's Engine, Then Unlock Everything

BitLife runs on a small engine with a very large content library. One "Age" button moves the character forward exactly one year. Four visible 0–100 bars (Happiness, Health, Smarts, Looks) drift a few points, and hidden traits like Karma and Discipline shift the odds of what happens. Each year produces templated events, some as plain journal lines and some as choice cards that block the screen until answered. School, jobs, relationships, crime and prison, property, death and generations all run off that one yearly tick. The feeling of depth comes from volume: **144 careers by 2019, roughly 157 achievements, 40 death "ribbons" and about 160 collectible heirlooms**. A solo developer can store all of that as JSON and run it through a pure TypeScript engine inside Next.js.

Candywriter, BitLife's developer, earns money from ads plus a ladder of one-time purchases. The visible US price list alone (Bitizenship + God Mode, Boss Mode and three $7.99 expansions) comes to **about $61**, and ads and paywalls are what players complain about most ([unitQ](https://www.unitq.com/unitq-scorecards/bitlife/); [App Store US](https://apps.apple.com/US/app/id1374403536)). That makes the requirement to include everything for free the recreation's strongest selling point, not a giveaway. Every paid feature maps onto a free system with its own original name. God Mode becomes a "Creator Mode" that stamps any life it touches as edited, so challenges stay fair.

On the legal side, game mechanics are free to copy in both the US and Spain. BitLife's name, its coined terms, event text, ribbon and item names, art and a near-identical screen layout are not. Candywriter's agents send DMCA takedown notices directly to hosting companies.

BitLife's exact numbers (event rates, salaries, odds, death curves) are not public, and the fan wiki and Reddit could not be reached during research. Every number marked **(ours)** below is a suggested starting value for tuning, not a BitLife fact.

The plan has three stages:
1. A four-to-five-week MVP that plays a full life from birth to death.
2. Three phases that fold in every paid pack.
3. Online features BitLife has never had.

## One tap equals one year, and every system hangs off it

The whole game rests on one input. Players "just press the age button to age a year" and repeat until the character dies ([AppleVis](https://www.applevis.com/comment/108450)). Each tap adds one journal block headed "Age: X years". Any popup it raises is modal and must be closed before anything else can be done ([AppleVis](https://applevis.com/comment/92159)). Choices have **no timer**, and the player can let the game choose for them ([Pocket Gamer](https://www.pocketgamer.com/bitlife-life-simulator/tips-hints-and-cheats)).

Between taps, the player spends the year in four category menus: school or job, assets, relationships and activities. Each menu opens a list, and each list item opens its own action list. The school slot becomes the job slot once the character is employed ([AppleVis](https://www.applevis.com/comment/108450)). Some actions are capped per year and others repeat freely. Betting the minimum in blackjack lets you play several times in one year ([Destructoid](https://www.destructoid.com/?p=1120109)). Burglary can be attempted several times a year, and the list of targets refreshes on every age-up ([Gamer Journalist](https://gamerjournalist.com/bitlife-burglary-burgle-houses)). Skill-based minigames break up the dice rolls: a Simon-style memory test, a prison-escape maze, a military minesweeper and a train robbery ([TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/BitLife)).

Pacing matters more than any single system. Across the localized versions, players simulated **more than 72 million lives in twelve months**. The average character lived just **48 years**, and the oldest reached 124 ([Goodgame Studios](https://goodgamestudios.com/company/press/releases/72-million-virtual-lives-in-one-year-bitlife-impresses-internationally/)). Lives are short, often ended early, and cheap to restart, which is the "just one more life" pull that fan essays describe ([Mograph](https://mograph.com/renders/living-a-thousand-lives-why-bitlife-is-so-addictive/)). The recreation should treat speed as a feature. Each Age tap should resolve in well under a second, and a full life should take roughly five to twenty minutes **(ours)**. The yearly tick should run as a fixed pipeline so systems never compete over order **(ours)**:

```text
ageUp(state, rng)  — suggested order (ours)
 1. age +1 for the player and every living NPC and pet
 2. passive stat drift and aging curves
 3. disease progression, addiction checks, stress effects
 4. money: salary, pension, rent/mortgage, loans, investments, living costs
 5. NPC life: relationship decay, NPC births/marriages/deaths, inheritance
 6. year-end evaluations: grades, job performance, promotions, firing, prison countdown
 7. module hooks (fame, crown, syndicate, property manager, markets, ...)
 8. draw from the event deck → journal lines + queued choice cards
 9. death check (health 0, hazard roll, event deaths)
10. reset per-year counters, write the "Age N" journal block
```

### Four visible bars sit on top of a dozen hidden dials

The visible stats are four percentage bars. They are randomized at birth and shift a few points at each age-up ([Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats)). Each behaves differently:
- **Happiness** is the easiest to raise, and a tragedy can crash it to zero.
- **Health** rises slowly and rarely drops sharply.
- **Smarts** is hard to move on purpose, yet it "usually changes the most each year."
- **Looks** is inherited from the parents and wears down with age. At **100%** it qualifies a character for fame jobs. Low Looks gets you rejected by crushes, nightclubs and fertility clinics ([Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats)).

Looks of 90 or more marks a "world-class beauty" ([TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/BitLife)). Long periods of low happiness cause depression, which shrinks every later happiness gain until it is treated ([TheGamer](https://www.thegamer.com/bitlife-beginner-tips-tricks-strategy-guide/)). Extra bars appear only when a system needs them. Fame belongs to fame jobs, Approval to elected governors, and Stress to work hours, with high stress risking heart problems ([Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats)).

Underneath sit hidden traits on the same 0–100 scale. They work as odds modifiers, not scores ([LevelWinner](https://www.levelwinner.com/?p=32943)):
- **Karma** rises with good deeds: military service, saving lives, apologizing, donating, helping the homeless, even calling the police on a friend's crime. It falls with insults, assault, cheating and drugs. Higher Karma helps the character live longer and survive illness ([Pro Game Guides: Karma](https://progameguides.com/bitlife/what-does-karma-mean-in-bitlife/)).
- **Athleticism** gates school sports and the route to pro sports. Walks and martial arts train it from age 8, and the gym from age 12 ([Prima Games](https://primagames.com/tips/how-to-increase-your-athleticism-in-bitlife)).
- **Discipline** governs school and work performance and resists slacking and addiction.
- **Fertility** drives conception and the chance of twins. Meditation randomly raises one of Discipline, Karma or Fertility ([Prima Games: Inner Peace](https://primagames.com/tips/how-to-achieve-inner-peace-in-bitlife)).
- **Willpower** resists temptation such as drinking ([Pro Game Guides: Willpower](https://progameguides.com/bitlife/what-does-willpower-mean-in-bitlife/)).
- **Craziness** changes the odds of being bullied, of making enemies and of pets attacking ([LevelWinner](https://www.levelwinner.com/?p=32943); [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)).

NPCs carry traits specific to their role that drive their events. Parents have Religiousness (how likely they are to object), Generosity (money and tuition) and Money (net worth). Siblings have Petulance. Teachers have Strictness and Professionalism. Bosses have Coolness ([LevelWinner](https://www.levelwinner.com/?p=32943)).

The cleanest build gives every person, player and NPC alike, the same stat block. The UI shows only the four core bars plus whichever extra bars are active.

| Stat | Shown? | Suggested design values **(ours)** |
|---|---|---|
| Happiness | Bar | Birth 70–100. Yearly drift ±4, pulled 10% toward 60. Below 20 for two straight years sets a depression flag that halves gains until a psychiatrist treats it. |
| Health | Bar | Birth 85–100. Drift 0 to −1/yr under 40, −1 to −3/yr at 50–69, −2 to −5/yr at 70+. Health 0 means instant death. |
| Smarts | Bar | Birth normal(50, 18). ±3 random walk. +1 to +4/yr in school, scaled by Grades. Library +1–3, up to 3 uses a year. |
| Looks | Bar | Average of the parents' Looks + normal(0, 12). Puberty event at 12–15: 0 to +15. −0.5/yr after 35, −1.5/yr after 60. |
| Karma | Hidden | Starts at 50. Moral choices ±2–10. Lowers the death hazard by up to 20% and raises survival rolls. |
| Athleticism, Discipline, Willpower, Fertility, Craziness | Hidden | Birth normal(50, 20). Each multiplies one family of rolls by up to ±30–50%. |
| Fame, Approval, Respect, Notoriety, Stress | Context bar | Shown only while the module that owns it is active. |

### Ages, not menus, pace the reveal

Life stages unlock menus a few at a time. The infant slot shows only the profile until the child is old enough for school ([AppleVis](https://applevis.com/comment/92159)). Some activities open at 12 and most at 18 ([AppleVis](https://www.applevis.com/comment/108450)).

Sources disagree in places:
- **Gym:** age 12 in one guide ([Prima Games](https://primagames.com/tips/how-to-increase-your-athleticism-in-bitlife)), and Athleticism gains from the gym only after 14 in another ([LevelWinner v1.23](https://www.levelwinner.com/bitlife-school-update-guide-version-1-23-grades-and-popularity-cheating-on-tests-school-bullying-student-teacher-interactions-and-college-life-explained/)).
- **Dating:** starts at 14 ([LevelWinner](https://www.levelwinner.com/bitlife-relationships-guide-a-complete-guide-to-exes-and-flings/)), yet flirting with classmates is possible around 10–11 in mixed-gender schools ([LevelWinner v1.23](https://www.levelwinner.com/bitlife-school-update-guide-version-1-23-grades-and-popularity-cheating-on-tests-school-bullying-student-teacher-interactions-and-college-life-explained/)).
- **Doctor visits:** one guide notes an update raised the minimum age for seeing a doctor, contradicting the claim that children can see one only with their parents ([GetDroidTips](https://www.getdroidtips.com/bitlife-health-guide-treat-illnesses/)).

Since these details shift between versions, our recreation should pick its own clean thresholds.

| Stage | Ages | What unlocks | Basis |
|---|---|---|---|
| Infant | 0–4 | Profile only; events driven by the parents; family pets | BitLife ([AppleVis](https://applevis.com/comment/92159)); ages **(ours)** |
| Child | 5–10 | School (Grades, Popularity), classmates, nurse. Walks and martial arts at 8 | School starts ~5 depending on country ([LevelWinner v1.23](https://www.levelwinner.com/bitlife-school-update-guide-version-1-23-grades-and-popularity-cheating-on-tests-school-bullying-student-teacher-interactions-and-college-life-explained/)); age 8 ([Prima Games](https://primagames.com/tips/how-to-increase-your-athleticism-in-bitlife)) |
| Tween | 11–12 | Schedule, cliques and extracurriculars at 11; gym and meditation at 12 | ([TheGamer](https://www.thegamer.com/bitlife-beginner-tips-tricks-strategy-guide/); [Prima Games](https://primagames.com/tips/how-to-achieve-inner-peace-in-bitlife)) |
| Teen | 13–17 | Freelance gigs and social media at 13; part-time jobs and dating at 14; burglary reachable by 14; physical intimacy at 16; driving test at 16 **(ours)** | ([Pro Game Guides](https://progameguides.com/bitlife/bitlife-part-time-jobs-guide/); [Dot Esports](https://dotesports.com/bitlife/news/how-to-be-famous-in-bitlife); [Destructoid](https://www.destructoid.com/?p=1120109); [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)) |
| Young adult | 18–29 | Most Activities, university, military, full-time jobs, weddings, syndicate entry | ([LevelWinner Mafia](https://www.levelwinner.com/bitlife-mafia-update-guide-everything-you-need-to-know-about-bitlife-version-1-46-aka-the-mafia-update/); [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)) |
| Adult | 30–64 | Career peak, property, children, politics | **(ours)** |
| Elder | 65+ | Retirement at any age, pensions, a rising death hazard | Retirement at any age ([LevelWinner v1.22](https://www.levelwinner.com/bitlife-back-to-school-update-guide-version-1-22-intelligence-test-mini-game-retirement-plans-career-collecting-work-hours-and-stress-levels-explained/)) |

### Creation decides the starting hand

Free players choose name, gender, country and city. God Mode adds appearance, personality and traits ([TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/BitLife)), plus a special talent shown as an emoji that fast-tracks careers ([Prima Games](https://primagames.com/tips/how-to-increase-your-athleticism-in-bitlife)) and the option of a royal birth ([Gamepur](https://www.gamepur.com/guides/bitlife-god-mode-cost-abilities-is-it-worth-it)). The feature has grown over time. In 2020 you could set your own hidden stats only on the New Life screen ([LevelWinner](https://www.levelwinner.com/?p=32943)). Guides from 2022–2023 describe a broader editor covering talents, appearance and attributes, for your own character and for other characters ([Pro Game Guides: God Mode](https://progameguides.com/bitlife/bitlife-god-mode-perks-price-is-it-worth-it/); [Gamepur](https://www.gamepur.com/guides/bitlife-god-mode-cost-abilities-is-it-worth-it)). Even then, it cannot pick conception method, siblings or birthdate ([Gamepur](https://www.gamepur.com/guides/bitlife-god-mode-cost-abilities-is-it-worth-it)).

The family is generated at birth. Starting money comes from the parents ([AppleVis](https://applevis.com/comment/92159)). A character can be adopted at birth, born to immigrant parents with joint nationality, or gain a stepfamily when a divorced parent remarries ([Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-stepfamily-update-stepparents-stepsiblings-stepchildren-arranged-marriage-free-healthcare-and-more/)).

Our creation screen should offer two paths: a one-tap Random Life, and a Custom Life with the full Creator Mode editor always available. Suggested starting odds **(ours)**:
- **Family wealth:** Poor 25%, Working 35%, Middle 25%, Well-off 12%, Rich 3%. Wealth drives allowance, tuition help and early inheritance.
- **Special talent:** 25% chance at birth, drawn from eight options: athletics, acting, music, art, intellect, charm, business, crime.
- **Royal birth:** 1% when born in a monarchy.

## Random events are weighted cards, not dice rolls

BitLife's event layer is the least documented part of the game. No source gave frequencies or weights, and no data-mined breakdown turned up, but the overall shape is clear. Official popups show a category tag in the top-right corner, such as "Leisure" or "Big Cat". The game once shipped a Scenario Creator: players edited the text of a default random-event popup, exported it and shared it, and good fan scenarios could be added to the game ([Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-how-to-create-your-own-custom-scenarios-and-how-to-share-them-with-friends/)). That means events are template text plus choices.

Choices move stats and Karma, and hidden traits tilt the outcomes. Petulance drives sibling fights, Religiousness drives parental objections, Generosity drives money gifts, Strictness drives suspensions, and Willpower and Discipline resist addiction ([LevelWinner](https://www.levelwinner.com/?p=32943)). Sudden-death events such as car crashes exist, and keeping a vehicle maintained and staying healthy lowers the odds ([TheGamer](https://www.thegamer.com/bitlife-beginner-tips-tricks-strategy-guide/)).

The writing voice is the product. Popups put a one-word, all-caps header over a second-person prompt. The 2026 example reported by Analyst News is a drug offer framed as a punchline ([Analyst News](https://www.analystnews.org/posts/inside-bitlife-the-addictive-cartoon-app-where-kids-can-live-a-life-of-crime)). The writing is "a bit bawdy, but it's all meant in a humorous vein," and murder is handled "in a light-hearted fashion" ([Common Sense Media](https://www.commonsensemedia.org/app-reviews/bitlife-life-simulator)). The same reviewers note that choices "sometimes don't appear" to have consequences ([Common Sense Media](https://www.commonsensemedia.org/app-reviews/bitlife-life-simulator)). That weakness is an opening for the recreation.

Instead of a flat random table, build the deck the way the card game Reigns does:
- Every card has conditions and a weight.
- The deck is filtered against the current game state every turn.
- Recently played cards are excluded.
- A life situation adds a cluster of high-weight cards that shrink back out over time. During a war, Reigns adds about ten war cards ([Game Developer](https://gamedeveloper.com/design/game-design-deep-dive-creating-an-adaptive-narrative-in-i-reigns-i-)).

Reigns' designer found that players invent stories to connect unrelated events. Because some cards react to past choices, "potentially every card becomes meaningful" ([Game Developer](https://gamedeveloper.com/design/game-design-deep-dive-creating-an-adaptive-narrative-in-i-reigns-i-)). A suggested schema **(ours)**:

```ts
type EventCard = {
  id: string;
  tag: string;                 // category chip shown on the card, e.g. "School", "Wildlife"
  when: Condition[];           // age range, stage, job, country, flags, stat thresholds, NPC exists
  weight: number;              // base weight (default 10)
  weightMods?: { stat: StatKey; per10: number }[]; // e.g. craziness raises bully-card weight
  cooldownYears?: number;      // don't repeat for N years
  once?: boolean;
  text: string;                // i18n key; template slots like {npc.name}, {npc.job}, {city}
  choices?: Choice[];          // omitted = log-only line
};
type Choice  = { label: string; requires?: Condition[]; outcomes: Outcome[] };
type Outcome = {
  chance: number | Formula;    // e.g. "0.4 + athleticism/250"
  effects: Effect[];           // stat deltas, karma, money, relationship, add disease, start module
  log: string;
  setFlags?: string[];         // memory for callbacks ("bullied_by:npc42")
  followUp?: { id: string; inYears: [number, number] };
};
```

Suggested pacing **(ours)**: 1–3 journal-only events per year, and at most two choice cards. There is about a 40% chance of a choice card in a given year, rising to 60% during the teen years and in eventful situations like prison, war or fame. Every card gets a "Let fate decide" button, matching BitLife's auto-pick, and no timer.

Writing rules for the original voice: second person, present tense, three sentences or fewer, a punchline last, and absurd facts delivered deadpan. Keep it crude-suggestive, never graphic. BitLife is rated 17+ or 18+ on the App Store but 14+ by Common Sense ([App Store US](https://apps.apple.com/US/app/id1374403536); [Common Sense Media](https://www.commonsensemedia.org/app-reviews/bitlife-life-simulator)). A game passed around among classmates should ship with a "Mild / Spicy" content toggle that defaults to Mild.

### Activities are a catalog of small, priced gambles

Sourced items in the Activities menu include:
- Mind & Body: walk, martial arts, gym, meditate ([Prima Games](https://primagames.com/tips/how-to-increase-your-athleticism-in-bitlife)).
- A Doctor submenu with six providers: Alternative Doctor, Emergency Room, Psychiatrist, Optometrist, Doctor and Witch Doctor ([Pro Game Guides](https://progameguides.com/bitlife/how-to-cure-diseases-in-bitlife)), plus blood donation ([Destructoid](https://www.destructoid.com/?p=1120109)).
- Nightlife and clubbing, casino blackjack and the horse track, plastic surgery including Botox, pets, real estate under shopping ([Destructoid](https://www.destructoid.com/?p=1120109); [Pocket Gamer](https://www.pocketgamer.com/bitlife-life-simulator/tips-hints-and-cheats)).
- The salon, the library and vacations ([Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats)).
- A free, low-risk movie theater ([Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-life-simulator-how-to-increase-your-health-and-happiness/)).
- Will & Testament ([TheGamer](https://www.thegamer.com/bitlife-beginner-tips-tricks-strategy-guide/)) and rehab ([GetDroidTips](https://www.getdroidtips.com/bitlife-health-guide-treat-illnesses/)).
- Fertility: IVF for about $10,000 and tubal ligation for "a couple thousand dollars" ([Gamezebo](https://www.gamezebo.com/2019/01/21/bitlife-life-simulator-january-update-whats-a-prenup-what-is-tubal-ligation-and-what-is-in-vitro-fertilisation/)).
- A driving test that is free the first time, with paid retakes ([AppleVis](https://applevis.com/comment/92159)).
- Surrender, available at any age behind a confirmation ([TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/BitLife)).
- Loans, added in 2026 ([App Store IE](https://apps.apple.com/ie/app/bitlife/id1374403536)).

The recurring pattern is high variance. Surgery and the Witch Doctor offer a large gain with a real chance of a large loss ([GetDroidTips](https://www.getdroidtips.com/bitlife-health-guide-treat-illnesses/)), and even the gym can give you athlete's foot ([Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-life-simulator-how-to-increase-your-health-and-happiness/)). Store each activity as data: `{id, category, minAge, maxUsesPerYear, cost, requirements, outcomes | minigame}`.

| Category | Min age **(ours)** | Suggested cost and effect **(ours)** |
|---|---|---|
| Mind & Body (walk, martial arts, gym, meditate, yoga) | 8 / 8 / 12 / 12 / 12 | Free to $50. Health or Athleticism +1–3. Meditate gives +2–5 to one of Discipline, Karma or Fertility. Gym has a 3% chance of a minor ailment. |
| Doctor (6 providers + blood donation) | Any age with parents; alone at 18 | Doctor $200–$2,000, cures 60–85%. ER $5,000, +5–15 Health. Witch Doctor $100: 15% chance of a big gain, 25% chance of a big loss. |
| Nightlife and Love (club, date, dating app, hookup) | 18 / 14 / 18 / 16 | $50–$300. Door check: Looks ≥ 30 ± random. Partner pool weighted by Looks and Fame. |
| Casino and betting (blackjack, horse track, lottery) | 18 | Blackjack playable as a minigame, minimum bet repeatable up to 5 times a year. Lottery ticket $1–$20 with 1-in-2,000,000 jackpot odds. |
| Looks (salon, plastic surgery) | 12 / 18 | Surgery $2,000–$20,000: 85% success for +3–10 Looks, 15% botched for −5–20. |
| Leisure (movie, library, vacation, emigrate) | 8 / 5 / 18 / 18 | Movie $15, +2–6 Happiness. Vacation $1,000–$20,000, +10–25 Happiness. |
| Fertility, adoption, will, licenses, lawsuits, loans, identity | 18 | IVF $10,000 (matches BitLife). Driving retake $50. Loans at 8–20% APR depending on credit. |
| Rehab | Any | $10,000–$40,000. Success = 40% + Willpower/2. |

### Illness is a tag with a cure table

Diseases fall into categories: viral or bacterial, STDs, emotional, physical, deadly and "odd". Colds clear within days, and most illnesses vanish within a year with no treatment. The school nurse is free but unreliable, alternative doctors may lift Health and Happiness without curing anything, and a symptom "Concern bar" sits in the profile ([GetDroidTips](https://www.getdroidtips.com/bitlife-health-guide-treat-illnesses/)). The Doctor and the ER handle most problems, the Psychiatrist handles mental illness, and the Witch Doctor rarely helps ([Pro Game Guides](https://progameguides.com/bitlife/how-to-cure-diseases-in-bitlife)).

Model each disease as `{category, severity, healthDrainPerYear, selfResolveChance, cureChanceByProvider, revealsSymptoms}`. For example, the flu has a 90% chance of clearing on its own and drains 2 Health a year. A cancer-type disease has a 0% chance of clearing on its own, drains 8–15 Health a year, and is cured 35% of the time by the Doctor or ER, 0% by alternative medicine and 5% by the Witch Doctor **(ours)**. These are starting values for balancing.

## School and work share one fill-the-bar pattern

### School

School runs on two bars, **Grades** and **Popularity**. Grades are seeded from Smarts, Popularity from Looks plus Smarts, and "Study Harder" raises both ([LevelWinner v1.23](https://www.levelwinner.com/bitlife-school-update-guide-version-1-23-grades-and-popularity-cheating-on-tests-school-bullying-student-teacher-interactions-and-college-life-explained/)). Every school interaction is a small odds table with a punishment ladder attached:
- **Classmates (six actions):** compliment, conversation, flirt, gift, insult, mess with them.
- **Teachers (six actions):** act up, compliment, disrespect, gift, insult, suck up.
- **Principal's office (three responses):** insult, argue, apologize. Apologizing is best for grades but costs the most Happiness.
- **Discipline ladder:** detention, then suspension, then expulsion, after which the student is automatically re-enrolled at another school.

Other school mechanics ([LevelWinner v1.23](https://www.levelwinner.com/bitlife-school-update-guide-version-1-23-grades-and-popularity-cheating-on-tests-school-bullying-student-teacher-interactions-and-college-life-explained/)):
- **Dropping out:** parents block it about **90% of the time**, and low-Smarts students get out more often.
- **Clubs:** open in 6th–7th grade. Some, such as Academic Decathlon, require minimum Grades.
- **Sports:** a student can play at most two. Sports require good Grades, Health and Athleticism.
- **Cliques:** around fourteen exist, each with its own entry requirements. Rejection costs about 30 Happiness.

Fraternities and sororities exist only at US and Canadian universities, and joining involves a trivia hazing question ([LevelWinner v1.23](https://www.levelwinner.com/bitlife-school-update-guide-version-1-23-grades-and-popularity-cheating-on-tests-school-bullying-student-teacher-interactions-and-college-life-explained/)). An Intelligence Test minigame is a four-color Simon sequence that starts at four notes and grows by one each round. One mistake ends it, and it produces an IQ-like score where 80 or below lowers Smarts ([LevelWinner v1.22](https://www.levelwinner.com/bitlife-back-to-school-update-guide-version-1-22-intelligence-test-mini-game-retirement-plans-career-collecting-work-hours-and-stress-levels-explained/)).

After high school, the undergraduate major decides which graduate schools are open, and the majors on offer are re-randomized every year ([AppGamer](https://www.appgamer.com/bitlife/strategy-guide/school-guide)). Guides aim for Smarts above 90 by graduation ([Pro Game Guides](https://progameguides.com/bitlife/bitlife-schools-guide/)). Academic scholarships depend on Smarts. Athletic scholarships go to students who stayed on a school team from middle school with Athleticism kept high ([Attack of the Fanboy](https://attackofthefanboy.com/guides/how-to-get-a-scholarship-for-college-in-bitlife/)). The major-to-grad-school table below matches BitLife's structure according to two guides that agree with each other ([Pro Game Guides](https://progameguides.com/bitlife/bitlife-schools-guide/); [AppGamer](https://www.appgamer.com/bitlife/strategy-guide/school-guide)). Our version should use it as a starting point and rename or extend the majors.

| Major | Grad schools it unlocks | Careers those lead to |
|---|---|---|
| Chemistry | Pharmacy, Veterinary, Dental, Medical, Graduate | Pharmacist, Vet, Dentist, Doctor, Researcher |
| Nursing | Nursing, Dental, Medical | Nurse, Dentist, Doctor |
| Psychology | Medical | Doctor (psychiatry) |
| English / History | Law, Graduate | Lawyer to Judge; Teacher, Librarian, Archaeologist |
| Political Science | Law | Lawyer, the path into politics |
| Finance / Information Systems / Mathematics | Business, Graduate | Corporate ladder to CEO |
| Computer Science / Education | Graduate | Teacher, Researcher |

Suggested education values **(ours)**:
- **Program lengths:** university 4 years; law school 3, medical 4, business 2.
- **Tuition:** $20,000–$60,000 a year, covered first by parents according to their Generosity and wealth. The remainder is an optional student loan at 6% over 10 years.
- **Scholarships:** Smarts of 85 or more gives a 50% chance of a half scholarship.

### Jobs

Jobs come in three tiers ([Pro Game Guides](https://progameguides.com/bitlife/bitlife-part-time-jobs-guide/); [TheGamer](https://www.thegamer.com/bitlife-how-to-make-money/)):
- **Freelance gigs** from age 13: one-off, repeatable, and you set your own rate. Ask too much and no work comes.
- **Part-time jobs** from age 14: about **$5–$10 an hour**, and they carry over from year to year.
- **Full-time jobs:** gated by education.

On the job, a **Performance bar** shows green, orange or red, and guides recommend "Work Harder" two or three times a year until it fills. Hours default to **40 a week**, and longer hours feed a Stress bar that risks burnout. A recruiter costs about $900–$1,000 and filters listings to jobs you qualify for, though interviews still decide the outcome. There were **144 careers** in v1.22, and "Career Collections" reward years served in a given career. Retirement is allowed at any age, but pensions go only to employees who performed well ([LevelWinner v1.22](https://www.levelwinner.com/bitlife-back-to-school-update-guide-version-1-22-intelligence-test-mini-game-retirement-plans-career-collecting-work-hours-and-stress-levels-explained/)). Coworkers and supervisors live in a separate tab under the job ([Pro Game Guides](https://progameguides.com/bitlife/how-to-have-perfect-relationships-in-bitlife/)), and an Office update added the option to report colleagues to HR ([Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-office-update-manage-relationships-with-co-workers-and-supervisors-report-colleagues-to-hr-and-more-new-features-detailed/)). Interviews are question popups ([Prima Games](https://primagames.com/tips/how-to-become-an-astronaut-in-bitlife)).

| Tier **(ours)** | Example jobs | Gate | Starting pay | Top of ladder |
|---|---|---|---|---|
| Gig | Tutor, dog walker, handyman | 13+ | $5–$15/hr, player sets the rate | — |
| Part-time | Barista, valet, mover | 14+ | $5–$10/hr, 10–25 hrs/week | $14/hr |
| Entry full-time | Cashier, warehouse, driver | None or high school | $22k–$35k | $45k |
| Trade / college | Electrician, dental hygienist | Community college | $35k–$55k | $85k |
| Degree | Accountant, engineer, teacher | Major-specific degree | $45k–$80k | $150k |
| Professional | Doctor, lawyer, pharmacist, vet | Grad school | $80k–$180k | $400k+ |
| Executive ladder | Associate to CEO | Business school + years in role | $120k | $1M–$10M |

Suggested performance rules **(ours)**:
- **Bar bands:** green is 66 or above, red is 33 or below.
- **Work Harder:** +4 to +10 each time, up to three times a year, scaled by Discipline.
- **Promotion:** after at least two years in a role with performance of 70+, there's a 35% chance at year end. Asking outright succeeds 50% of the time, but a refusal costs 10 performance.
- **Firing:** 25% chance when red at year end, 60% when red plus a scandal event.
- **Raises:** 3–8% a year.
- **Pension:** half of final salary multiplied by (years of service ÷ 30), paid only if the bar isn't red at retirement.

### Special careers become plugins with their own bars

BitLife's "Special Careers" sit behind a top-hat banner. Locked careers show a grey briefcase and must be bought with real money ([Attack of the Fanboy](https://attackofthefanboy.com/guides/how-to-unlock-special-careers-in-bitlife/); [Prima Games](https://primagames.com/tips/bitlife-highest-paying-jobs-and-special-careers-listed)). Each career is its own small sim that follows one shared loop:
1. Build a prerequisite in childhood (a talent or lessons).
2. Pass an audition or interview.
3. Take yearly actions that fill a career bar.
4. Collect payouts plus side income from fame.

| BitLife career | Gate and loop in BitLife (sourced) | Our free module **(ours)** |
|---|---|---|
| Actor | Actor talent, acting lessons from childhood, high Looks. Start as an Extra and audition for TV and film ([GameSkinny](https://www.gameskinny.com/culture/bitlife-job-packs-ranked-worst-to-best/)) | Spotlight: Screen |
| Musician | Instrument or voice lessons plus luck. Albums, concerts, world tours ([GameSkinny](https://www.gameskinny.com/culture/bitlife-job-packs-ranked-worst-to-best/)) | Stage & Studio (includes a producer track) |
| Model | High Looks, modeling lessons, headshots, auditions ([GameSkinny](https://www.gameskinny.com/culture/bitlife-job-packs-ranked-worst-to-best/)) | Spotlight: Runway |
| Pro athlete | Athlete talent. School, then college, then the pros. Injuries are a risk ([Pro Game Guides](https://progameguides.com/bitlife/how-to-get-special-careers-in-bitlife/)) | Pro Sports |
| Astronaut | STEM degree, then a pilot's license (40 hours of flight school), then a 2-year academy training Fitness, Flight and Technical (with astronomy quizzes), then an agency interview. Missions carry a death risk ([Prima Games](https://primagames.com/tips/how-to-become-an-astronaut-in-bitlife)) | Spaceflight |
| Politician | School board, then mayor, then governor, then president or prime minister. Paid campaigns, approval targets of 80–90%, 5-year terms, speeches tied to the news headlines ([Pro Game Guides](https://progameguides.com/bitlife/bitlife-how-to-become-president/)) | Public Office |
| Business | Earn millions first, then start up or acquire. Costs run from hundreds of thousands to millions, and ventures can fail ([GameSkinny](https://www.gameskinny.com/culture/bitlife-job-packs-ranked-worst-to-best/)). Businesses can be inherited since 2022 ([Fandom: Updates](https://bitlife-life-simulator.fandom.com/wiki/Updates)) | Founder |
| Street Hustler | No requirements, open after high school. Four hustles (panhandler, scam artist, street performer, busker), and the choice of street balances foot traffic against crime ([Prima Games](https://primagames.com/tips/how-to-become-a-street-hustler-in-bitlife)) | Street Hustle |
| Royalty | A status, not a career pack. Random chance at birth in 17 monarchies, or marry in. You take the throne when the monarch dies or abdicates. Royal duties build Respect, and a reigning monarch can order executions, with backlash if Respect is low ([Pro Game Guides](https://progameguides.com/bitlife/how-to-become-king-or-queen-in-bitlife/)) | Crown |
| Fame | 300,000 followers grants fame. Social media opens at 13, and Looks above 65 is recommended ([Dot Esports](https://dotesports.com/bitlife/news/how-to-be-famous-in-bitlife)). Fame unlocks interviews, commercials and book deals ([Prima Games](https://primagames.com/tips/bitlife-highest-paying-jobs-and-special-careers-listed)) | Spotlight core (followers, verification, sponsorships) |
| Military | Open after high school. Minesweeper-style deployments can kill you ([TheGamer](https://www.thegamer.com/bitlife-how-to-make-money/); [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/YMMV/BitLife)) | Service |
| Mafia | See the crime section | Syndicate |
| Movie Director, Ultimate Fighter, Magic, Vampire | Only release headlines are public, 2025–2026 ([BitLife What's New](https://bitlifeapp.com/whats-new)) | Director's Chair, Fight Circuit, Arcana, Nightborn |

Players' sharpest career complaint is luck. One reviewer says "it is SO hard to get a record deal even with max singing," and another asks for a sports-career overhaul ([App Store US](https://apps.apple.com/US/app/id1374403536)). Every gate in our modules should show its odds and what improves them, for example "Record deal: 12%, raised by Singing 80+ and Fame 40+" **(ours)**.

## Crime, prison and the mob form a self-contained risk game

Activities → Crimes offers seven crimes: bank robbery, burglary, grand theft auto, pickpocketing, porch piracy, shoplifting and train robbery ([Escapist](https://www.escapistmagazine.com/how-to-get-the-thief-ribbon-in-bitlife/)). Murder sits in a separate menu with methods named as jokes. Crazier methods are less likely to succeed, and attacking family can wreck the relationship even if the attempt fails ([WriterParty](https://writerparty.com/party/bitlife-crime-and-prison-guide-all-about-committing-crimes-and-handling-prison/)). Bank robbery carries the highest risk and reward. Repeating the same crime within a short span lowers your odds ([LevelWinner Mafia](https://www.levelwinner.com/bitlife-mafia-update-guide-everything-you-need-to-know-about-bitlife-version-1-46-aka-the-mafia-update/)). Train robbery works only at specific real-world clock times ([Prima Games](https://primagames.com/tips/how-to-become-a-mafia-boss-in-bitlife)). Minors go to juvenile detention instead of prison ([The Nerd Stash](https://thenerdstash.com/bitlife-how-to-escape-prison/)).

Burglary is the standout minigame:
1. Pick a house. Nicer houses have more loot and tighter security.
2. Study a floor map showing cameras, dogs and whether the owner is home.
3. Move with direction buttons and grab items.
4. Leave before the police arrive.
5. Your loot is sold at a pawn shop automatically.

([Gamer Journalist](https://gamerjournalist.com/bitlife-burglary-burgle-houses)). Lawyer tiers, plea deals and jury odds were not documented anywhere reachable, so the trial system below is entirely ours.

| Crime | Base success **(ours)** | Payout **(ours)** | Arrest if it fails **(ours)** | Sentence **(ours)** |
|---|---|---|---|---|
| Shoplift | 80% | $20–$500 | 50% | Fine to 1 yr |
| Porch pirate | 75% | $20–$1,500 | 40% | 0–1 yr |
| Pickpocket | 70% | $5–$800 | 50% | 0–2 yrs |
| Grand theft auto | 60% (−20 points for luxury cars) | 30–60% of the car's value | 70% | 1–5 yrs |
| Burglary | Minigame | Loot, auto-pawned | Caught = arrested | 2–8 yrs |
| Train robbery | 25% (real-clock bonus window as an easter egg) | $10k–$500k | 80% | 5–15 yrs |
| Bank robbery | 15% | $50k–$2M | 90% | 10–25 yrs |
| Murder / attempted murder | 40–70% by method | — | 60% investigated | 25 yrs to life / 5–15 yrs |

Further rules **(ours)**:
- **Heat:** each repeat of the same crime within three years costs 10 points of success.
- **Trial:** a public defender is free with a 75% conviction rate. A mid-tier lawyer costs $20,000 (55%), and an elite one costs $150,000 (35%).
- **Juveniles:** sentences are halved and the record is sealed at 25.

### Prison

Prison is a yearly menu ([The Nerd Stash](https://thenerdstash.com/bitlife-how-to-escape-prison/); [WriterParty](https://writerparty.com/party/bitlife-crime-and-prison-guide-all-about-committing-crimes-and-handling-prison/)):
- **Serve time.**
- **Appeal** with a paid attorney. Success isn't guaranteed.
- **Riot:** a minigame where you gather at least 10 inmates while avoiding guards. About 20 is safer.
- **Escape:** a grid maze where the guard moves **two squares for every one of yours**. The guard chases only in straight lines and can be trapped behind walls. Maps are randomized, and you get one attempt per year.

Failed escapes lengthen the sentence. A 2018 guide says by 2 years ([Touch Tap Play](https://www.touchtapplay.com/bitlife-crime-guide-how-to-escape-from-jail/)), while TV Tropes reports up to 15 ([TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/YMMV/BitLife)). Adults who escape become fugitives, and fugitives and ex-convicts struggle to land respectable jobs ([LevelWinner crime guide](https://www.levelwinner.com/bitlife-crime-prison-life-guide-tips-tricks-for-criminal-minds/)). Players hate that a criminal record is "impossible to clear" and locks them into "bottom-of-the-barrel" work ([TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/YMMV/BitLife)).

Our prison should fix that **(ours)**:
- **Expungement:** available after 7 clean years for non-violent crimes.
- **Parole:** after serving half the sentence, a 35% chance per year if behavior is 70 or above.
- **Escape grids:** 4×4 in minimum security, 6×6 in medium, 8×8 in maximum. A failed attempt adds 1–3 years and raises the security level by one.
- **Shared engine:** one tile-grid engine (player, chasers with step multipliers, walls, pickups, timers) runs escape, burglary and riot.
- **Map check:** every generated map is checked with a breadth-first search to confirm it can be solved.
- **Auto-resolve:** a button on every minigame resolves it with stat-based odds. BitLife lets you skip the escape by watching an ad ([Destructoid](https://www.destructoid.com/?p=1120109)).

### The mob: a fixed-size org chart with exits that kill you

BitLife's Mafia update (Dec 2020) added six crime families at age 18+, entered with a record of petty crimes ([LevelWinner Mafia](https://www.levelwinner.com/bitlife-mafia-update-guide-everything-you-need-to-know-about-bitlife-version-1-46-aka-the-mafia-update/)):
- **Org chart:** a boss, one underboss, two or three captains, three soldiers and three associates.
- **Bars:** Notoriety, Standing, one Relationship bar per crewmate, and Evidence and Case bars for the informant path.
- **Promotion:** from associate to soldier, you complete a contract hit. After you take the oath, leaving means death.
- **Extortion:** up to $25,000 per business per year, with Scare and Shake Down options driven by the owner's Fear percentage.
- **Informant path:** four to five years of snitching, ending in witness protection or "taking your chances".
- **Income share:** the share of stolen money you keep rises with rank (table below).

The structure is reusable, but the family names and boss titles should be ours: fictional syndicates in fictional districts.

| Rank (rename in ours) | Share of take kept in BitLife | Promotion route |
|---|---|---|
| Associate | 10% | Menial jobs, prove credibility |
| Soldier | 10% | Complete a contract, take the oath |
| Captain | 25% | Earn about $50k–$100k a year for the family |
| Underboss | 50% | Standing plus Notoriety, or eliminate the rank above |
| Boss | 75% | Succession or a coup |

## Relationships run on one decaying bar per person

The Relationships tab is a grouped list ([Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)):
- Parents, step-parents, siblings and half-siblings, children, grandchildren, nieces and nephews.
- **One lover at a time**, plus exes.
- Friends, including one best friend and occasional enemies.
- Pets.
- Memorial lists for Late Relatives and Late Pets, showing age and cause of death.

Each entry shows a name, the role in parentheses and a single strength bar, with no numbers. The shared action menu is Compliment, Conversation, Gift, Spend Time and Insult, and a bad conversation can turn into an argument. The argument branch offers apologize, agree to disagree, complain to mother, insult or assault, and assaulting family can lead to a lawsuit. When the bar is low, positive actions fail or backfire. The bar "drops as characters age up," so you have to keep in touch ([Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)).

Each role adds extras. Siblings can Rumble or Squabble. Friends can be taken to parties and concerts, pranked, gossiped about or asked out. Exes can be texted, stalked or rekindled with at a bar of roughly 70–80%. A restraining order blocks contact for 3 years, and breaking it means a year in prison ([LevelWinner](https://www.levelwinner.com/bitlife-relationships-guide-a-complete-guide-to-exes-and-flings/)). "Spend time with all" requires watching an ad for players without Bitizenship ([Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)). Players value that button because it "removes all of the repetitiveness" ([AltLife reviews](https://apps.apple.com/us/app/altlife-life-simulator/id1567044511?uo=4)).

Romance follows a simple state machine: dating, then engaged, then married, then divorced or widowed, with flings on the side ([Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships); [LevelWinner](https://www.levelwinner.com/bitlife-relationships-guide-a-complete-guide-to-exes-and-flings/); [Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-stepfamily-update-stepparents-stepsiblings-stepchildren-arranged-marriage-free-healthcare-and-more/)):
- **Ages:** intimacy at 16+ with birth control as a toggle; weddings at 18+.
- **Proposals:** can be rejected, which lowers the bar.
- **Breakups:** caused by being caught two-timing, too little attention, big gambling losses, or a partner who rejects your orientation.
- **Arranged marriages:** parents can push one.

A prenup protects assets from before the marriage, but money earned during the marriage is still split. The prenup prompt appears when either partner has substantial wealth ([Gfinity](https://www.gfinityesports.com/guides/bitlife-prenup-explained/)). Divorce and widowhood pay real money: the "Gold Digger" ribbon requires collecting at least $1.5 million that way ([Fandom: Ribbons](https://bitlife-life-simulator.fandom.com/wiki/Ribbons)). Shared finances with a spouse arrived in 2021 ([Fandom: Updates](https://bitlife-life-simulator.fandom.com/wiki/Updates)). Babies get a name and surname choice at birth. Abandoning a child cuts ties, and reconnecting later needs the child to be at least 6 and willing ([Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)). Custody, child support and alimony were not documented in any source, so they are open design space.

Families change on their own over time. Parents remarry and bring in step-siblings, and a child whose parents both die goes to an orphanage ([Gamezebo 1.31](https://www.gamezebo.com/walkthroughs/bitlife-version-1-31-update-guide-weekly-challenges-relationship-counselling-embezzlement-and-more/)). Pets have their own menu: Walk, Bathe, Treat, Vet, Ride, Sell and Release. They can attack owners they dislike, and "family pets" come with the household you're born into ([Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)). Players reported that grandparents, cousins, aunts and uncles were missing, and that triplets were labeled "twin brother" ([App Store US](https://apps.apple.com/US/app/id1374403536)). A full extended family is an easy win for us.

| Mechanic | Suggested value **(ours)** |
|---|---|
| Starting bar | Parents 70–100, siblings 50–90, new friends 30–60, new partner 50–70 |
| Success chance | 0.75 + 0.006 × (bar − 50), adjusted ±10 by Craziness, clamped between 5% and 95% |
| Spend Time / Compliment / Conversation | +5 to +12 / +3 to +8 / +1 to +5 |
| Gift | −5 to +15, scaled by price relative to the giver's wealth |
| Insult | −5 to −15, with a 30% chance they insult you back |
| Yearly decay | −2 to −8, ×1.5 when living apart. Partners lose −4 to −10 if ignored that year. |
| Repetition cap | 3 positive actions per person per year. The 4th and later give half value. |
| Breakup | Partner bar under 25: 30% chance a year. Teen relationships: 40% a year regardless. |
| Proposal | Accepted 75% of the time if the bar is 70+ and you've dated a year or more |
| Conception | 25% per year with unprotected intimacy, × Fertility ÷ 50, declining after 35. Twins 2%, triplets 0.2%. |
| Divorce | No prenup: the spouse takes 50–60% of marital assets. Prenup: pre-marriage assets stay put and only gains made during the marriage are split. |

## Net worth is the scoreboard for property, keepsakes and markets

### Property

Houses are bought through a broker under "Go Shopping". Each listing shows its monthly mortgage cost and a condition bar, and you can pay cash or take a mortgage ([GameSkinny](https://www.gameskinny.com/tips/bitlife-how-to-buy-a-house/)). Better condition costs more up front, means fewer random repair costs, and sells for more later ([Gamepur](https://gamepur.com/guides/how-to-improve-house-condition-in-bitlife)). Renovations run about **$20k–$100k**, and a house sells for more after a year or two ([Pro Game Guides](https://progameguides.com/bitlife/how-to-flip-houses-in-bitlife-and-sell-them-guide)). To sell, you set your own list price, and one of three things happens: a buyer pays it, a lower offer comes in, or nobody bites ([GameSkinny](https://www.gameskinny.com/tips/bitlife-how-to-buy-a-house/)). That three-way outcome makes a cheap, satisfying negotiation loop.

### The Landlord pack

The paid Landlord pack adds:
- Amenity slots, with contractors who carry reputation scores and a projected value increase for each amenity.
- Rental listings, with tenant background checks covering criminal record, net worth and credit score.
- Inspections, warnings, evictions and a yearly report.

([Prima Games](https://primagames.com/tips/how-to-make-money-as-a-landlord-in-bitlife)). It also brings disasters, late rent and squatters ([GameSkinny](https://www.gameskinny.com/culture/top-10-best-bitlife-expansions-and-job-packs-worth-buying/)), and you can date or marry your tenants ([Fandom: Updates](https://bitlife-life-simulator.fandom.com/wiki/Updates)).

### Investing

The free base game has only a hands-off stock market, reached through the stockbroker career. The Investor pack, launched in December 2022, makes the market interactive ([Pro Game Guides](https://progameguides.com/bitlife/what-is-the-stock-market-and-how-to-use-it-in-bitlife/)) and adds other investments and a financial advisor ([GameSkinny](https://www.gameskinny.com/culture/top-10-best-bitlife-expansions-and-job-packs-worth-buying/)).

### Heirlooms

Heirlooms are the daily return hook. You search a dark attic with a flashlight, and the search **resets at midnight**. Finds come in four rarity tiers, from a seashell worth about a dollar to relics worth hundreds of millions, across roughly 160 items as of 2023. Items lose condition and can be sold, donated (for Karma), played with (which risks damage) or refurbished. A lucky-dice item improves gambling odds, and heirlooms pass to the next generation ([Fandom: Heirlooms](https://bitlife-life-simulator.fandom.com/wiki/Heirlooms)). One guide gives the cooldown as about 17 hours rather than midnight ([Pro Game Guides](https://progameguides.com/bitlife/bitlife-heirlooms-list-guide-what-are-they-how-to-use-them)).

### Net worth as the scoreboard

Achievements treat net worth as the score, with milestones at $1M, $2M, $10M, $20M, $50M, $100M and $1B, plus car, yacht, jet and lottery feats ([Talkesport](https://www.talkesport.com/guides/bitlife-achievements-list-how-to-do-them/)). Net worth should therefore be a computed, first-class value: cash + assets + keepsakes − debts.

| Mechanic | Suggested value **(ours)** |
|---|---|
| Mortgage | 20% down, 15- or 30-year term, 4–7% APR re-rolled each year for new loans |
| House value | +3% a year on average, ±8% yearly noise, multiplied by a condition factor |
| Condition | −2 to −6 a year. Chance of a repair bill each year = (100 − condition) ÷ 200. |
| Renovation | Spend 5–25% of the home's value for +10 to +60 condition |
| Sale | Chance the asking price is accepted = clamp(0.9 − 2 × (list ÷ market − 1), 5%, 95%). Otherwise a 50/50 split between a lowball offer at 80–95% and no buyer. |
| Cars | −15% value a year, −5 to −10 condition a year. Crash risk triples below 30 condition. |
| Taxes and living costs | Flat 25% income tax (country flavors later), living costs of 15% of salary, rent of 25% of salary without a home |
| Markets | Index fund normal(7%, 18%) per year, single stocks normal(8%, 35%), crypto normal(15%, 80%) |
| Keepsakes (our heirlooms) | One free attic search per real day. Common 70%, Uncommon 22%, Rare 7%, Legendary 1%. |

## Death awards a title, and the family line is the real save file

Health at 0% kills instantly. Untreated depression and overwork-driven heart failure kill slowly ([TouchTapPlay](https://www.touchtapplay.com/how-to-live-longer-in-bitlife/)). Old-age death depends on Health and the country's life expectancy. The catalogue of other causes is long ([TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/TheManyDeathsOfYou/BitLife)):
- Illness and overdoses.
- Mob or state executions.
- Animal attacks.
- Combat and vehicle accidents.
- Absurd achievement deaths such as lightning strikes.

At death, the game awards one **ribbon** that sums up the life. There are **40, four of them secret**, ranging from net-worth bands ($2.5M–$20M for one, over $20M for the next) to behavioral counters such as 10 prison escapes or 30 cats. The wiki documents no priority order for when several qualify, only exclusions and a fallback, "Mediocre" ([Fandom: Ribbons](https://bitlife-life-simulator.fandom.com/wiki/Ribbons)).

The death screen then offers three choices ([Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-version-1-14-faq-how-to-continue-as-your-child-how-to-repeat-a-bitlife-and-how-to-become-a-model/)):
1. Continue as a living child, shown with their age, job and gender.
2. "Try again" with the same starting stats and siblings.
3. Start a new life.

Generations have deepened over time ([Fandom: Updates](https://bitlife-life-simulator.fandom.com/wiki/Updates)):
- **2019:** the Generations update added continuing as your child.
- **2021:** you could switch to a child before dying.
- **2022:** special talents carried into generational lives, and family businesses became inheritable.

A will can send everything to one child, though that upsets the rest of the family ([Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-version-1-14-faq-how-to-continue-as-your-child-how-to-repeat-a-bitlife-and-how-to-become-a-model/)). Great-grandchildren were never seen by one guide author who tried hard to get them ([Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-life-simulator-can-you-have-great-grandchildren/)), which leaves deep dynasties wide open for us.

Our death model **(ours)** uses a Gompertz hazard, the standard actuarial curve, tuned to human data. The yearly chance of dying is `p = 0.0001 × e^(0.085 × effectiveAge)`, where `effectiveAge = age − (countryLifeExpectancy − 78)`. That gives about 0.13% at 30, 9% at 80 and 49% at 100, before modifiers:
- **Health:** multiply by `1 + (50 − health) ÷ 25` when Health is below 50.
- **Karma:** multiply by `1.2 − karma ÷ 250`.
- **Cap:** for characters with Health of 90+, cap the hazard at 25% so reaching 120 stays possible but rare.

Epitaphs replace ribbons. Evaluate them in a fixed priority order: secret epitaphs first, then specific behavior counters, then wealth bands, then a fallback **(ours)**. They need original names and original thresholds. Examples:
- "Dragon Hoard" for $100M+ instead of a $20M band.
- "Escape Artist", "Repeat Offender", "Saint", "Couch Legend", "Full Passport".
- "Founder of a Line" for 15+ descendants.
- "Gone Too Soon" for early deaths, and "Unremarkable" as the fallback.

Retention runs on achievements and challenges:
- **Achievements:** grew from 63 to about 157 and include family-line milestones of 500, 1,000 and 5,000 years ([Talkesport](https://www.talkesport.com/guides/bitlife-achievements-list-how-to-do-them/)).
- **Weekly challenges:** 3–6 tasks over about five days, run as a worldwide speed race ([Gamer Journalist](https://gamerjournalist.com/bitlife-challenges-all-past-challenges-and-requirements)). Expired challenges move behind a paid **Challenge Vault** ($4.99 in 2022), and finishing more than 100 vaulted challenges unlocks a golden theme ([Pro Game Guides](https://progameguides.com/bitlife/best-bitlife-weekly-challenges-active-and-vaulted/)).

## BitLife sells regret, convenience and depth

### The ad layer

BitLife bundles **22 ad networks** mediated through Unity and AdMob ([AppGoblin](https://appgoblin.info/apps/com.candywriter.bitlife)). One analyst reports interstitial ads from the first minute on a roughly 70-second cooldown ([Gamigion](https://www.gamigion.com/?p=19525)). Rewarded ads gate small conveniences:
- Stat boosts ([Fandom: Stats](https://bitlife-life-simulator.fandom.com/wiki/Stats)).
- "Spend time with all" ([Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)).
- Extra heirlooms ([Fandom: Heirlooms](https://bitlife-life-simulator.fandom.com/wiki/Heirlooms)).
- Skipping the prison escape ([Destructoid](https://www.destructoid.com/?p=1120109)).
- Skipping the astronaut flight simulator ([Prima Games](https://primagames.com/tips/how-to-become-an-astronaut-in-bitlife)).

### The purchase ladder

Above the ads sits a ladder of purchases:
- **Time Machine:** $0.99 per use, to replay a year ([App Store US](https://apps.apple.com/US/app/id1374403536)).
- **Remove Ads:** $2.99.
- **Bitizenship:** listed at both $7.99 and $9.99. It removes ads and adds pet stores and breeders, exotic pets, boss and teacher interactions, unlimited generations, hitmen, prison gangs and dark mode ([Pro Game Guides](https://progameguides.com/bitlife/bitlife-bitizen/)), plus joining a band and appearance changes ([GameSkinny](https://www.gameskinny.com/culture/top-10-best-bitlife-expansions-and-job-packs-worth-buying/)).
- **God Mode:** $9.99. It rose from $2.99 to $4.99 to $7.99 to $9.99 over about five years ([Pro Game Guides](https://progameguides.com/bitlife/bitlife-god-mode-perks-price-is-it-worth-it/); [Gamepur](https://www.gamepur.com/guides/bitlife-god-mode-cost-abilities-is-it-worth-it)).
- **Expansions:** Landlord, Investor and C.U.L.T. at $7.99 each.
- **Boss Mode:** $20.99, unlocking every current and future job pack. It was $13.99 in 2022 ([Prima Games](https://primagames.com/tips/how-to-become-a-street-hustler-in-bitlife)).

In euros the ladder looks similar ([App Store IE](https://apps.apple.com/ie/app/bitlife/id1374403536)):
- God Mode €9.99, and the Bitizenship + God Mode bundle €14.99.
- Boss Mode €22.99.
- Pro Athlete pack €6.99.

### Live content and revenue

Live content arrives roughly every two to three weeks: seasons, a BitPass, a Marketplace, and Magic Mode with more than 30 spells, sold in the Marketplace ([App Store US](https://apps.apple.com/US/app/id1374403536)). It works commercially:
- BitLife ranked first by revenue among US simulator games in Q2 2025, with weekly US revenue peaking around **$497K** in mid-June 2025 ([Sensor Tower](https://sensortower.com/blog/2025-q2-unified-top-5-simulator%20games-revenue-us-60416e41241bc16eb8905c2f)).
- Stillfront bought Candywriter in 2020 for **$74.4M upfront, up to $195M** with earn-outs ([PocketGamer.biz](https://www.pocketgamer.biz/news/73190/stillfront-group-acquires-bitlife-developer-candywriter/)).
- Estimates of the split between purchases and ads conflict: 70/30 ([AppGoblin](https://appgoblin.info/apps/com.candywriter.bitlife)) versus 50/50 ([Gamigion](https://www.gamigion.com/?p=19525)).

### What it costs players

Players feel the cost. With the 2021 Business update, previously free special careers began to require purchases, and Bitizenship doesn't cover them ([TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/YMMV/BitLife)). One reviewer paid to remove ads and found features "became only accessible if you watched an ad" ([Google Play](https://play.google.com/store/apps/details?id=com.candywriter.bitlife&hl=en_US)). Academics quoted in 2026 call the system "predatory of people who have FOMO" and say its reward loops "start to look a lot like gambling" ([Analyst News](https://www.analystnews.org/posts/inside-bitlife-the-addictive-cartoon-app-where-kids-can-live-a-life-of-crime)).

### Every paid BitLife feature, rebuilt as free core content

The mapping below is the build contract. Every row ships free, with no ads and no lock icons. Each module's `isAvailable()` checks only in-game requirements (age, stats, money, education, talent, record), never a purchase. Phase numbers refer to the roadmap below.

| BitLife paid item (price, date) | What it unlocks in BitLife | Our free built-in feature (original name) | Phase |
|---|---|---|---|
| Remove Ads ($2.99, 2026) | No interstitials or banners | No ads anywhere, no ad-gated buttons | 0 |
| Bitizenship ($7.99/$9.99 US, €8.99/€9.99 IE) | No ads; pet store, breeders, exotic pets, horse ranch; boss and teacher interactions; unlimited generations; hitmen; prison gangs; band; appearance changes; dark mode | Each perk becomes a normal part of its home system: Menagerie shops, full School and Work menus, unlimited Lineage, hitman contracts and prison crews in Crime, bands in Stage & Studio, appearance editing at the salon, theme toggle | 1–3 |
| God Mode ($9.99; previously $2.99 to $7.99) | Choose looks and attributes, special talent and royal birth; edit NPC names, looks and attributes | **Creator Mode**: edit self and any NPC at any time, including hidden stats, sexuality, talent, royal birth and starting wealth. Any life it touches gets an "Edited" seal. | 2 |
| Bitizenship + God Mode bundle ($15.99) | Both | Not needed | — |
| Boss Mode ($20.99 / €22.99; $13.99 in 2022) | All current and future job packs | Every special career sits in the base Careers tab, gated only by in-game requirements | 3 |
| Job packs (~$1.99 each in 2024; Astronaut $6.99 in 2023; Street Hustler $3.99 in 2022; Pro Athlete €6.99 in 2026; Music Producer 2026) | Actor, Musician, Model, Pro Athlete, Politician, Astronaut, Mafia, Street Hustler, Business, Music Producer | Spotlight, Stage & Studio, Pro Sports, Public Office, Spaceflight, Syndicate, Street Hustle, Founder | 3 |
| Time Machine ($0.99 per use; $14.98 permanent per TV Tropes) | Replay an age, undo choices ([TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/BitLife)) | **Rewind**: roll back up to 5 years, unlimited, from a stored snapshot ring buffer. Adds a "Rewound" seal. | 2 |
| Challenge Vault ($4.99, 2022) | Past weekly challenges; golden theme for 100+ completed | **Challenge Archive**: every past challenge playable forever; cosmetic themes earned through play | 4 |
| Landlord Expansion ($7.99) | Amenities, contractors, tenants, inspections, evictions, disasters, squatters, dating tenants | **Property Manager** | 4 |
| Investor Expansion ($7.99; $4.99 at launch) | Interactive stocks, other investments, financial advisor | **Markets**: index funds, stocks, crypto, bonds, an advisor NPC | 4 |
| C.U.L.T. Expansion ($7.99 / €8.99) | Start a cult, doctrines, activities, commune structures, follower gifts ([GameSkinny](https://www.gameskinny.com/culture/top-10-best-bitlife-expansions-and-job-packs-worth-buying/)) | **Movement**: a satirical commune builder with original doctrines | 4 |
| Black Market Expansion | Auctions, taxidermy, your own museum; 6 new exotic pet species ([Fandom: Updates](https://bitlife-life-simulator.fandom.com/wiki/Updates)) | **Back Room**: auctions plus a private museum that earns ticket income; species folded into the Menagerie | 4 |
| Exotic pets, breeders, horse ranch (Bitizenship-gated) | More species and acquisition channels | **Menagerie**: shelter, breeder, exotic dealer, ranch, plus a private zoo. The zoo is our extension; no BitLife zoo pack was confirmed. | 2 / 4 |
| Royal birth (via God Mode) and the Royalty tab | Choose a royal start; Respect, duties, laws, executions | **Crown**: 1% chance of royal birth in monarchies, a Creator Mode toggle, the full royal menu | 3 |
| Movie Director Expansion (Sep 2026), Ultimate Fighter Mode (Jun 2026) | Only headlines are public | **Director's Chair**, **Fight Circuit** | 4 |
| Magic Mode (Marketplace, Nov 2026), Vampire Mode (Oct 2025) | Spells, potions, familiar, coven; vampire life | **Alt-life modes**: Arcana and Nightborn, selectable at New Life | 5 |
| BitPass, Seasons, Marketplace items (Aura Ring) | Seasonal live content and cosmetics | Free seasonal event packs shipped as JSON drops | 5 |
| Rewarded-ad gates (boosts, spend time with all, extra heirloom, minigame skips) | Conveniences that cost an ad view | **Second Wind** (free boost once every 5 in-game years), **Visit Everyone** bulk action, one daily keepsake search with no ad bonus, an **Auto-resolve** button on every minigame | 1–3 |

Making everything free creates one real design problem. A free, always-available editor and an unlimited rewind can trivialize challenges and leaderboards. The fix is seals, not locks:
- Any life touched by Creator Mode or Rewind carries a visible seal. It still earns achievements in a "Sandbox" column, but it cannot post to weekly leaderboards.
- A "Purist" badge goes to unsealed lives.

This keeps Creator Mode as a fully free storytelling tool without devaluing honest runs. Everything else on the list is content rather than power, because BitLife's own packs already gate themselves with in-game requirements like talents, degrees, money and age. Removing the purchase check doesn't remove the pacing.

## The interface hooks players and also tires them out

BitLife's layout is one screen built around a growing text journal grouped by age, with a single big Age button and four category tabs around it. Choice popups are red and white with an all-caps header and a cartoon avatar with "wide cartoon eyes and a fixed, empty grin" ([AppleVis](https://www.applevis.com/comment/108450); [Analyst News](https://www.analystnews.org/posts/inside-bitlife-the-addictive-cartoon-app-where-kids-can-live-a-life-of-crime)). Audio lands punchlines ([Common Sense Media](https://www.commonsensemedia.org/app-reviews/bitlife-life-simulator)).

The hooks stack up:
- A one-tap variable reward.
- Lives that are fast to restart.
- Many routes to chase: a perfect life, social media star, criminal mastermind, royalty ([Mograph](https://mograph.com/renders/living-a-thousand-lives-why-bitlife-is-so-addictive/)).
- Weekly global challenge races, the daily heirloom drop, and seasonal events every few weeks.
- Families some players have kept going for 25 generations ([Analyst News](https://www.analystnews.org/posts/inside-bitlife-the-addictive-cartoon-app-where-kids-can-live-a-life-of-crime)).

Complaints follow from the same design. unitQ's top five complaint categories in December 2026 were Too Many Ads, Can't Change Language, Difficult to Navigate UI, Subscription Too Expensive and Slow Performance ([unitQ](https://www.unitq.com/unitq-scorecards/bitlife/)). Other recurring complaints:
- The journal can't be cleared, so players lose their place ([AppleVis](https://www.applevis.com/comment/108450)).
- Long play "gets boring in the long run" ([Google Play](https://play.google.com/store/apps/details?id=com.candywriter.bitlife&hl=en_US)).
- Some ribbons are a "total crapshoot" ([TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/YMMV/BitLife)).
- A 2022 update broke VoiceOver for blind players, including one who had bought every purchase ([AppleVis](https://applevis.com/forum/ios-ipados-gaming/alert-bitlife-has-become-inaccessible)).

Our interface should keep the structure (one persistent primary action, context-aware tabs, choice cards over a log) and change the presentation for both legal and usability reasons **(ours)**:
- **Mobile:** the Age control is a large "+1 year" button in the lower right. Bottom tabs read Life, Work/School, People, Things, Do. Stats appear as four compact ring gauges in a sticky header rather than horizontal bars.
- **Desktop:** three panes. Profile and stats on the left, the journal in the center, actions on the right. Space or Enter ages up, and number keys 1–4 pick choices.
- **Choice cards:** slide-up sheets with a category chip, two to four choices, a "Let fate decide" button, and odds hints wherever the game knows them.
- **Journal:** past years collapse into one-line highlights that expand on click, with jump-to-age, category filters and search. The current year stays pinned at the bottom.
- **Progressive reveal:** borrowed from A Dark Room, which opens with a single action and unlocks systems as you go ([Wikiwand](https://www.wikiwand.com/en/articles/A_Dark_Room)). A newborn sees only Age and a profile, and locked items say "unlocks at 18" instead of hiding.
- **Accessibility:** an aria-live region announces new journal lines, focus is trapped inside open cards, and reduced motion is respected.
- **Localization:** all text lives in i18n tables from day one, shipping English first and Spanish second.

Competitors show where the openings are. AltLife wins praise for fewer ads and social media systems but loses for crashes, "seems abandoned", and for lacking BitLife's bulk actions ([AltLife reviews](https://apps.apple.com/us/app/altlife-life-simulator/id1567044511?uo=4)). The lesson: ad-free is necessary but not enough. Stability, visible updates and convenience automation decide whether a clone survives.

## Clone the genre and never the product

US courts consistently treat rules, mechanics and scoring as free to reuse:
- **Atari v. Philips** (1982) held that scoring is a mechanic, not protected expression ([FKKS](https://fkks.com/news/how-courts-view-copyright-protection-for-video-games)).
- **Lotus v. Borland** (1995) held that a menu command hierarchy is an uncopyrightable "method of operation" ([Wikipedia](https://en.wikipedia.org/wiki/Lotus_Development_Corp._v._Borland_International,_Inc.)).

The two clone cases the cloners lost were about presentation:
- **Tetris v. Xio** (2012): the court protected Tetris's specific visual expression (board dimensions, piece colors, ghost piece). It warned that if "one has to squint to find distinctions only at a granular level," the works are substantially similar ([Wikipedia](https://en.wikipedia.org/wiki/Tetris_Holding,_LLC_v._Xio_Interactive,_Inc.)).
- **Spry Fox v. Lolapps** (2012): the court let claims proceed over a near-identical hierarchy of game objects and theme despite different art, and stressed focusing "on what is similar, not what is different" ([Wikipedia](https://en.wikipedia.org/wiki/Spry_Fox,_LLC_v._Lolapps,_Inc.)).

In the EU, the SAS v. World Programming ruling held that software functionality isn't protected but copied manual prose is ([Wikipedia](https://en.wikipedia.org/wiki/SAS_Institute_Inc_v_World_Programming_Ltd)). Spain's intellectual property law (Ley de Propiedad Intelectual, Art. 96.4) expressly excludes the ideas and principles behind interfaces from protection ([SuperContable](https://www.supercontable.com/informacion/ley_gestion/Art._96._R.D.Leg._1-1996-_Ley_de_Propiedad_Intelectual.html)).

For a life sim, the protected "expression" is the written event library, the names, the art, and the overall look. BITLIFE is a registered US word mark for game software (Reg. No. 5757006) with an international registration ([Justia](https://trademarks.justia.com/881/47/bitlife-88147724.html)). Candywriter's agents once sent a DMCA notice with a 24-hour deadline that named the target's hosting company, and later admitted it was a mistaken flag ([AppleVis](https://applevis.com/comment/144269)). That episode suggests automated brand scanning that would catch "BitLife" in a URL or page metadata.

| Reuse freely (mechanics) | Make 100% original (expression) | Never use (brand) |
|---|---|---|
| Age-up loop, four core stats, hidden traits, yearly events with choices, careers, crime, prison, mob hierarchy, death, inheritance, play-as-child, maze minigame concepts, net-worth scoring, weekly challenges | Every line of event text and every joke; item, heirloom, ribbon, achievement, clique and crime-family names; icons, avatar and art style; the combination of palette, typography and stat styling; career-pack groupings and names | "BitLife", any Bit-something-Life name, "Bitizen" and "Bitizenship", the BitLife logo and screenshots, the BitLife name in titles, URLs, Open Graph images, meta tags or SEO ("BitLife unblocked/online"), any claim of affiliation. Also rename "God Mode", "Time Machine" and "Boss Mode" so no BitLife product names appear. |

Real countries and generic professions carry little risk. Real living celebrities and brands do. Courts sided with game makers in the Lindsay Lohan claim against GTA V and the Humvee trademark case against Call of Duty, but only after full court fights that a student developer shouldn't plan to rely on ([Debevoise](https://debevoise.com/insights/publications/2018/04/game-over-new-yorks-highest-court); [AIPLA](https://www.aipla.org/detail/news/2020/04/08/activision-beats-humvee-trademark-claims-over-call-of-duty)). Realistic likenesses have lost, as in Hart v. EA ([Game Developer](https://gamedeveloper.com/business/right-of-publicity-in-video-games---how-you-can-legally-include-a-celebrity-in-your-game)). Use fictional parody celebrities, companies and products.

Before launch:
- Run a USPTO and EUIPO search on the chosen title.
- Keep design docs and commit history as evidence of independent creation.
- Publish a contact address so any notice can be answered fast.

This is general information, not legal advice. The developer is in Spain, where image rights fall under separate Spanish law. A lawyer is worth consulting before any monetization or if a notice ever arrives.

## Six upgrades BitLife never shipped

**1. Consequence memory.** Flags set by old choices raise the weight of follow-up cards years later: the school bully becomes your boss, the affair resurfaces at the divorce hearing, the person you saved from drowning turns up at your trial. This directly answers the "no consequences" criticism. In the Reigns-style deck it costs only a `setFlags` field and a `when` condition ([Game Developer](https://gamedeveloper.com/design/game-design-deep-dive-creating-an-adaptive-narrative-in-i-reigns-i-)).

**2. Transparent odds and real recovery.** Show the odds on career gates and risky actions. Add expungement, rehab that sticks, and comeback arcs, so one bad roll doesn't permanently kill a run. This fixes the "RNG careers" and "permanent record" complaints at the same time.

**3. A true dynasty layer.** Unlimited generations, a visual family tree with grandparents and cousins, inherited traits and talents, family reputation and feuds, and legacy goals that span generations. BitLife documents little here, and great-grandchildren may not even appear ([Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-life-simulator-can-you-have-great-grandchildren/)).

**4. A shared world with a Legends archive.** In Dwarf Fortress, every simulated figure can be browsed in a Legends archive as sentences of history ([Wikipedia](https://en.wikipedia.org/wiki/Dwarf_Fortress)). Every finished life in our game could write a compact summary to Supabase, so new lives are born into a world where earlier players' characters are historical figures, ex-presidents, landlords or notorious criminals. This is the single biggest differentiator from BitLife's disconnected single-player lives.

**5. Seeded friend challenges and a shareable life recap.** Weekly challenges share one RNG seed so friends race the same starting life, and a Wrapped-style end-of-life card can be exported as an image or link. This turns BitLife's best retention system into a social one with no paid vault.

**6. Moddable event packs.** Events are already JSON, so players can import and share packs. That revives the spirit of BitLife's old Scenario Creator ([Gamezebo](https://www.gamezebo.com/walkthroughs/bitlife-how-to-create-your-own-custom-scenarios-and-how-to-share-them-with-friends/)) and scales content beyond what one developer can write.

Content generation should be a hybrid. Runtime LLM calls are cheap but add latency to every tap and carry real safety risk with teenage players; AI Dungeon's 2021 failure came from open-ended generation combined with free-text player input ([TechSpot](https://www.techspot.com/news/89571-machine-learning-text-adventure-ai-dungeon-now-censored.html)). The safer split:
- **Offline drafting:** draft the event library offline with a model constrained to a JSON schema, then human-edit every card. At Gemini 2.5 Flash-Lite's listed $0.10/$0.40 per million input/output tokens, a 5,000-event draft costs roughly a dollar ([Google AI pricing](https://ai.google.dev/pricing)).
- **Runtime variety:** use Tracery-style grammars for names and small variations, free and instant ([TU Delft](https://publications.graphics.tudelft.nl/papers/272)).
- **Optional live AI:** reserve live calls for one cached, rate-limited moment, such as the obituary, and never take free-text prompts from players.
- **Source discipline:** never feed BitLife text into the prompts.

Scope discipline matters more than any feature. Paradox cancelled its funded life sim Life by You weeks before Early Access because the road to release was "far too long and uncertain" ([PC Gamer](https://www.pcgamer.com/games/life-sim/paradox-cancels-life-sim-life-by-you-ceo-says-they-gave-the-studio-a-fair-shot-but-now-believe-it-is-better-to-stop)).

## A five-phase roadmap from first life to dynasty

### Architecture

The architecture keeps the engine pure, the content in data files and every expansion in its own plugin, so features can be added without rewiring the core **(ours)**:
- **Engine:** Next.js App Router with TypeScript and Tailwind. The game shell is a client component. The engine is plain TypeScript with no React imports, so it can be tested and simulated without a browser.
- **State:** Zustand holds UI state. The engine uses Immer for immutable state updates.
- **Randomness:** a seeded generator (for example mulberry32) whose seed is stored in the save. "Try Again" reuses the birth seed, matching BitLife's same-stats replay, and challenges share a seed.
- **Saves:** stored in IndexedDB (via idb-keyval) with a versioned schema, migrations and JSON export/import. Dead ancestors' journals are compressed into summaries to keep saves small.
- **Hosting:** Vercel serves the game as a static or client-side app with no backend until Phase 5, when Supabase adds leaderboards and the Legends archive.

```text
src/
  engine/      state.ts  rng.ts  ageUp.ts  conditions.ts  effects.ts  death.ts  systems/{stats,money,health,school,work,relationships,crime,prison,assets,lineage}.ts
  modules/     spotlight/ stage-studio/ pro-sports/ public-office/ spaceflight/ crown/ syndicate/ street-hustle/ founder/ service/
               property-manager/ markets/ movement/ back-room/ menagerie/ directors-chair/ fight-circuit/ arcana/ nightborn/
  content/     events/*.json  jobs.json  majors.json  activities.json  diseases.json  crimes.json  keepsakes.json  epitaphs.ts  achievements.ts  countries.json  names/*
  minigames/   grid-engine.ts  escape.tsx  burglary.tsx  riot.tsx  sequence.tsx  quiz.tsx  blackjack.tsx
  app/         page.tsx (game)  legends/  challenges/  settings/
  i18n/        en.json  es.json
  sim/         headless 10,000-life balance runner (Vitest)
```

Every module implements one interface: `{ id, isAvailable(state), onAgeUp?(state, rng), actions(state), events?, uiTab? }`. A purchase check never appears in it.

### Phases

The schedule assumes about 8–10 hours a week of solo work and should be read as an estimate **(ours)**.

| Phase | Weeks | Scope | Done when |
|---|---|---|---|
| 0: Foundations | 1 | Repo, Next.js + TS + Tailwind, seeded RNG, state shape, IndexedDB save with versioning, i18n scaffolding, original title and palette chosen, Vercel deploy, Vitest | `ageUp()` has unit tests and an empty life ages from 0 to death on the live URL |
| 1: MVP, a whole life | 4 | Random and custom creation; 4 core stats and 6 hidden traits; journal with collapsible years; event deck with ~150–200 cards and choice sheets; life stages; school (Grades, Popularity, Study Harder, teachers, principal); part-time and ~25 full-time jobs with a performance bar; family, friends and one partner with 5 interactions and decay; salary and living costs; core Activities (gym, library, doctor, movie, vacation, casino); Gompertz death; ~12 epitaphs; New Life and Try Again; Visit Everyone and Second Wind | A full life plays in under 10 minutes with no dead ends, and three testers ask for another life |
| 2: Depth of an ordinary life | 5 | University, majors, grad schools, scholarships, loans; ~60 jobs with ladders and pensions; marriage, prenup, divorce, pregnancy, adoption, step-family, orphanage; diseases and 6 providers; houses, mortgages, cars; crime list, trial, prison with the shared grid engine (escape, burglary, riot) and Auto-resolve; generations with will, inheritance and continue-as-child; **Creator Mode** and **Rewind** with seals; Menagerie basics; dark mode; save slots; ~400 events | A 3-generation family can be played end to end, and every Bitizenship-equivalent perk works without menus that are missing or greyed out |
| 3: Every career pack, free | 6 | Spotlight (followers, fame, actor, model, influencer), Stage & Studio, Pro Sports, Public Office, Spaceflight, Crown, Syndicate, Street Hustle, Founder, Service; quiz and sequence minigames; ~200 career-specific events; odds hints on every gate | The headless sim shows each special career reached in at least 0.5% of fresh random lives played with a simple goal-seeking bot, and none requires Creator Mode |
| 4: Expansions and meta | 6 | Property Manager, Markets, Movement, Back Room and museum, full Menagerie with zoo, Director's Chair, Fight Circuit; daily keepsake attic; ~100 achievements; ~40 epitaphs; seeded weekly challenges plus Challenge Archive; cosmetic themes | Every row of the paid-feature mapping table is playable in the base game |
| 5: Bolder than the original | Ongoing | Supabase leaderboards (sealed lives excluded), shared-world Legends archive, family-tree viewer, shareable life recap, consequence-memory arcs, JSON mod-pack import, Arcana and Nightborn modes, seasonal event drops, Spanish launch, installable offline app (PWA), accessibility audit | Friends can race the same weekly seed and browse each other's ancestors in Legends |

### Balancing and content

Balancing should be automated from Phase 1 **(ours)**. A headless runner simulates 10,000 lives in Node with a few scripted bot personalities (cautious, reckless, careerist, criminal) and fails the build if targets drift:
- Median natural lifespan for cautious play of 72–82.
- 1–3% of lives ending above $20M.
- No single event card in more than 30% of lives.
- Average active play time of 6–12 minutes per life.

That harness replaces BitLife's unpublished numbers with measured ones and makes every suggested value in this report safe to change.

Content volume is the real bottleneck, so budget writing time from the start. Plan for roughly 200 cards at MVP, 600 by Phase 3 and 1,000+ by Phase 5, using offline AI drafting plus human editing, as a long-term content budget **(ours)**. For comparison, BitLife shipped 144 careers by 2019 ([LevelWinner v1.22](https://www.levelwinner.com/bitlife-back-to-school-update-guide-version-1-22-intelligence-test-mini-game-retirement-plans-career-collecting-work-hours-and-stress-levels-explained/)) and ships content every two to three weeks ([App Store US](https://apps.apple.com/US/app/id1374403536)).

## Conclusion

BitLife's advantage over clones is not its engine. Its engine is a yearly tick, a stat block and a weighted card deck that a student can build in a month. The advantage is content volume and a release cadence funded by monetization players resent. That flips the economics for a free recreation. Dropping the paywalls removes BitLife's most-cited weaknesses at no design cost, because every paid pack was already gated by in-game requirements (talents, degrees, money, age), so pacing survives the removal of the purchase check. The only feature that genuinely threatens balance is the editor. Sealing edited and rewound lives, rather than locking the editor, keeps both the sandbox and the competitive layer intact.

The recreation won't win by matching BitLife's catalog, which took a funded studio eight years. It can win on three things BitLife structurally can't offer: consequences that echo across decades, a dynasty and shared-world layer where lives outlast their players, and seeded challenges built for a friend group instead of a paid vault. Ship the MVP life first, keep every number in data files and under the automated balance runner, and treat the original voice, names and look as seriously as the code. They are both the legal shield and the reason anyone will play.
