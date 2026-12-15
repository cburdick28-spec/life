# BitLife: Relationships, Death, Generations & Legacy Systems (build-ready notes)

Scope note: These notes cover BitLife's (Candywriter LLC) relationship, romance, family, pet, death, and generations/legacy systems. Freshness caveat: most retrievable sources describe the game as of 2019 to 2023. The fan wiki's Updates page lists no 2024 to 2026 entries ([Fandom Updates](https://bitlife-life-simulator.fandom.com/wiki/Updates)). Treat menu names and details as "core loop that has been stable for years", not a verified late-2026 snapshot. Fandom pages for Death, Inheritance, Pets, Children, and Activities could not be fetched (site errors), so some areas rely on guide sites.

## 1. Relationship types and what each relationship card shows

### Takeaway
The Relationships tab is a grouped list of NPCs (parents, step-family, siblings, children, grandchildren, nieces/nephews, one current lover, exes, friends, pets, plus "Late Relatives" and "Late Pets" memorial lists). Each entry is name + role in parentheses + a single relationship bar. Exact numbers are not exposed. Tapping an entry opens an action menu whose options depend on role, age, and location.

### Cited Findings
- Relationship categories documented: Parents (mother, father; the father may be unknown), Step parents (from adoption or a parent's remarriage), Siblings including half siblings (the profile names the other parent), Step siblings, Children (including adopted "Step Children" and abandoned children), Grandchildren, Nieces and nephews, Lovers (dating, engaged, or married; **only one at a time**), Exes (ex-lovers, deceased spouses, flings), Friends (including best friends and enemies), Pets (including "family pets"), Late Relatives, Late Pets — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)
- Card layout: each character is listed by name with their role in parentheses, with a bar under the name showing relationship strength. Parents' ages and how you were conceived are noted at the start of life. Older siblings' names and ages are listed at the start of life — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)
- Memorial lists: Late Relatives shows name, relationship, age at death, and cause of death. Late Pets shows name, species, age at death, and cause. Abandoned relatives who die still show up (you aren't notified). Kidnapped spouses and pets are presumed dead — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)
- The wiki gives no numeric bar values. Effects are described only qualitatively ("slightly", "by a little", "significantly") — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)
- Coworkers and supervisors live in a separate Co-Workers tab under the job, not under Relationships — [ProGameGuides](https://progameguides.com/bitlife/how-to-have-perfect-relationships-in-bitlife/). An "Office update" added managing relationships with coworkers and supervisors and reporting colleagues to HR (per article title) — [Gamezebo Office update](https://www.gamezebo.com/walkthroughs/bitlife-office-update-manage-relationships-with-co-workers-and-supervisors-report-colleagues-to-hr-and-more-new-features-detailed/)
- Family structure expansions over time: siblings, nieces, nephews (iOS 1.8, Dec 20 2018); Exes update (iOS 1.19, Jun 24 2019); Stepfamily update (iOS 1.24, Oct 14 2019; Android 1.25, Apr 8 2020); Android 2.2.1 (May 7 2021) lets you import address-book contacts so real friends and family appear as characters — [Fandom Updates](https://bitlife-life-simulator.fandom.com/wiki/Updates)
- Stepfamily update details: a divorced parent may remarry, giving you a stepparent (possibly the same sex as your parent) and possibly stepsiblings. Adults who remarry may get stepchildren. You can be a first-generation immigrant (parents from another country, joint nationality). You can be adopted at birth. Free healthcare depends on the birth country — [Gamezebo Stepfamily update](https://www.gamezebo.com/walkthroughs/bitlife-stepfamily-update-stepparents-stepsiblings-stepchildren-arranged-marriage-free-healthcare-and-more/)
- If both parents die, you go to an orphanage (v1.31, Feb 2020) — [Gamezebo 1.31](https://www.gamezebo.com/walkthroughs/bitlife-version-1-31-update-guide-weekly-challenges-relationship-counselling-embezzlement-and-more/)
- NPCs have a hidden "Craziness" trait. Higher craziness raises the chance of becoming an enemy, of pets attacking, and of exes accepting booty calls. Low-craziness exes are more likely to file restraining orders — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships); [LevelWinner](https://www.levelwinner.com/bitlife-relationships-guide-a-complete-guide-to-exes-and-flings/)

### Inferences
- Minimal data model (my design inference): `Person {id, name, gender, age, alive, role, relationship (0-100), craziness (0-100), country, job, netWorth, looks/smarts/health, parentIds[], spouseId}` plus a `RelationshipEdge {fromId, toId, role, bar}`. Late Relatives is just a filtered view of `alive=false` with `causeOfDeath` and `ageAtDeath`.
- The bar is the only visible number per NPC. Keeping NPC stats hidden is part of the feel: you read people through events and responses, not stat sheets.
- Roles to support at minimum: mother, father, stepparent, sibling, half-sibling, stepsibling, child, stepchild, adopted child, grandchild, niece/nephew, lover (partner/fiance/spouse), ex, fling, friend, best friend, enemy, coworker, supervisor, pet.

### Gaps
- Exact card UI for 2026 (whether NPC age, job, or stats appear on the card) could not be confirmed. Unverified recollection: tapping a person opens a header showing name, age, role, and sometimes job/education and stat bars (e.g. looks/smarts for partners), above the action list. Verify in-game.
- No source found for whether grandparents appear as interactable relationships in the current game. The wiki's list does not include grandparents.

## 2. Interactions per relationship and effects on the bar; decay

### Takeaway
There is a shared core menu (Compliment, Conversation, Gift, Spend Time, Insult, plus negative branches into Argue/Assault) and role-specific extras (siblings: Rumble/Squabble; lovers: Make Love/Propose/Wedding; friends: Party/Concert/Prank/Rumor/Ask Out; children: discipline; pets: Walk/Vet). Outcomes are probabilistic and gated by the current bar: low bars make positive actions fail or backfire. Bars passively drift down as years pass, so you have to keep "keeping in touch".

### Cited Findings
- General options (everyone except pets) — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships):
  - **Compliment**: raises the bar. A return compliment ("It's mutual") boosts it more. Low-bar targets may ignore or insult you.
  - **Conversation** (text variants like "Discussing…", "Having a chat about…", "Talking about…"): raises the bar slightly. Long-distance variants (phone, video, Skype, FaceTime) apply when you live apart. Low-bar targets may walk away. A bad conversation can turn into an **Argue** event.
  - **Gift**: appreciation is random most of the time. Lewd or cheap gifts are usually disliked. Low-bar targets may reject them. A failed gift to a coworker can prompt an HR complaint.
  - **Spend Time** (one person, or "Spend time with all"): the most common boost. "Spend time with all" requires age 12+, and non-Bitizens (non-premium players) must watch an ad. Low-bar targets may refuse. High-bar targets may ask you out. Not available across countries.
  - **Insult**: lowers the bar and may trigger an insult back. Your responses: insult back, forgive, or lunge.
  - **Argue** branch options: apologize, agree to disagree, complain to mother (siblings), insult, or assault (same country only). Assaulting family or a lover can lead to a lawsuit.
  - **Assault**: lowers the bar. It kills the target if Damage reaches 100%.
  - Complimenting or spending time with a supervisor lowers your bar with other coworkers.
- Bar-level gating: when the bar is low, characters are less likely to respond well to compliments, conversations, or gifts, and more likely to insult, argue, or assault — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)
- **Decay**: "The bar drops as characters age up," so the wiki recommends keeping in touch — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships). Teen relationships may end after about a year even if you treat the partner well. Adults can be dumped for too little positive interaction — [LevelWinner](https://www.levelwinner.com/bitlife-relationships-guide-a-complete-guide-to-exes-and-flings/)
- Siblings: **Rumble** (physical fight; not allowed when one sibling is under 18 and the other is 18+), **Squabble** (argument; allowed across the 18 line). Unprompted sibling fights also happen ("Fighting over things") — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)
- Friends: **Ask out** (becomes your lover if accepted; age-gap rules apply), **Concert**, **Party** (several party types), **Hook Up** (16+, not across the 18 line), **Visit** (friend abroad), **Watch YouTube** (named creators; plays a sound effect), **Rumor** (lowers the bar; 12+; the friend may retaliate), **Prank** (raises or lowers depending on the reaction; 14+; friends can prank you back and you can laugh, insult, or assault), **Unfriend** (the only option for characters under 3). Best friend: only one at a time. Naming a new one demotes the old one and lowers their bar. A rejected best-friend request lowers the bar a little. Enemies are rare and random, can replace an unfriend, are more likely with high craziness, and can't be unfriended. You can't give friends money — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)
- Guide-recommended positive actions: Gift, Movie Theater, Spend Time, Compliment, Concert, Conversation, Party, Watch YouTube. Some, like Spend Time, require the NPC to already be a friend. Jobs give the most coworkers to build relationships with — [ProGameGuides](https://progameguides.com/bitlife/how-to-have-perfect-relationships-in-bitlife/)
- Money: the **Mooch** ribbon is for asking relationships for money at least 10 times and never giving any back. This confirms "Ask for money" and "Give money" exist for family and lovers, though not for friends — [Fandom: Ribbons](https://bitlife-life-simulator.fandom.com/wiki/Ribbons); [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)
- Big gifts: once rich, you can gift cars and houses to friends and family (v1.31) — [Gamezebo 1.31](https://www.gamezebo.com/walkthroughs/bitlife-version-1-31-update-guide-weekly-challenges-relationship-counselling-embezzlement-and-more/)
- **Generous** ribbon: give at least 30 gifts every year. **Model Bitizen** (secret): 10+ compliments, 10+ child-time events, 10+ gifts, net worth of at least 50k, karma of at least 50%, and no negative events — [Fandom: Ribbons](https://bitlife-life-simulator.fandom.com/wiki/Ribbons)
- Children: misbehaving-child events offer yell, ground, talk, or do nothing — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)
- Exes: call or text (including compliments), "txxxt" (sexual messages, 16+), gifts, and **Stalk** (shows a warning). Exes can file restraining orders. Getting too romantic with an ex can anger your current partner — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships). At roughly 70 to 80% bar you can try to rekindle with an ex by calling. A restraining order bars contact for 3 years. A violation brings 1 year in prison, and a second violation adds another year (prison gets you fired) — [LevelWinner](https://www.levelwinner.com/bitlife-relationships-guide-a-complete-guide-to-exes-and-flings/)

### Inferences
- Suggested implementation (design inference, not BitLife's actual numbers): each action rolls `successChance = base + k*(bar-50)` (± craziness). On success the bar gains a delta (Spend Time ~+5 to +12, Compliment ~+3 to +8, Conversation ~+1 to +5, Gift random −5 to +15 scaled by price). On failure, apply a small loss or branch into a mini-event (Argue → [Apologize / Agree to disagree / Insult / Assault]).
- Yearly decay: subtract ~2 to 8 per "Age Up" from everyone, more for people living apart. Cap uses per NPC per year (or reduce returns after repeated uses) so players can't spam to 100%.
- The fun comes from the branching mini-events and flavor text ("It's mutual!", "walked away", "lunge at them"), not the math. Budget writing time for many text variants per action.
- Role-specific menus should be data-driven: `actions: [{id, label, roles[], minAge, maxAge, requiresSameCountry, requiresPremium, outcomes[]}]`.

### Gaps
- No source found giving numeric bar deltas, decay rates, or per-year action limits.
- Unverified recollection: the parent menu includes "Ask for Money" (success scales with the parent's wealth and the bar) and child/teen-era events where parents give you money or a car. Verify in-game.
- Relationship counselling exists for struggling relationships as a "last-ditch effort" (v1.31), but its cost and effect weren't documented — [Gamezebo 1.31](https://www.gamezebo.com/walkthroughs/bitlife-version-1-31-update-guide-weekly-challenges-relationship-counselling-embezzlement-and-more/)

## 3. Dating & romance: finding partners, marriage, prenups, divorce, affairs, kids, custody

### Takeaway
You can hold one lover at a time. The progression is Dating → Propose (optionally with a ring) → Engaged → Wedding (18+, with an optional prenup). Divorce splits assets unless a prenup protects pre-marriage assets. Partners come from friends ("Ask out"), the Activities > Love menu (dates, dating app, hookups), nightclubs, tenants, and arranged marriages. Kids come from "Make Love" (16+, birth control matters), the fertility menu (IVF, etc.), or adoption.

### Cited Findings
- Dating starts at age 14 — [LevelWinner](https://www.levelwinner.com/bitlife-relationships-guide-a-complete-guide-to-exes-and-flings/)
- Ways to find partners: "Ask out" a friend (age-gap rules apply). A high-bar NPC may ask you out during Spend Time — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships). Hookups come through the Love menu or nightclub hookup offers — [LevelWinner](https://www.levelwinner.com/bitlife-relationships-guide-a-complete-guide-to-exes-and-flings/). The dating app's matching algorithm was improved in the Stepfamily update. Parents may push an **arranged marriage**, which is more common among immigrants — [Gamezebo Stepfamily update](https://www.gamezebo.com/walkthroughs/bitlife-stepfamily-update-stepparents-stepsiblings-stepchildren-arranged-marriage-free-healthcare-and-more/). Landlord expansion (iOS 3.8, Mar 8 2023): "Date or marry your tenants!" — [Fandom Updates](https://bitlife-life-simulator.fandom.com/wiki/Updates)
- Lover menu — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships):
  - **Make Love**: both must be 16+. Can cause pregnancy unless birth control is used.
  - **Birth Control**: ask your partner (female only) to start or stop. 14+.
  - **Propose**: the partner accepts or rejects. Rejection lowers the bar. Rings were added in March 2020.
  - **Cancel Engagement**.
  - **Wedding**: requires an engagement and age 18+. Prenup option, and the partner refusing lowers the bar.
  - **Renew Vows** (married only).
  - **Break Up / Divorce**: divorce includes a money settlement, which a prenup can waive.
  - Lovers argue over triggers like cheating, pregnancy, birth control, STDs, and gifts.
  - Respecting a partner's wish to stay a virgin boosts the bar "significantly".
- Breakup causes: being caught two-timing, too little positive interaction, large gambling losses, or a partner not accepting your sexual orientation. A fiance(e) may leave if you keep pushing a prenup. Booty calls while in a relationship risk getting caught — [LevelWinner](https://www.levelwinner.com/bitlife-relationships-guide-a-complete-guide-to-exes-and-flings/)
- Prenup: each partner lists their assets before marriage so they keep what was theirs after a divorce. The option appears when you try to marry — [Gamezebo Jan 2019](https://www.gamezebo.com/2019/01/21/bitlife-life-simulator-january-update-whats-a-prenup-what-is-tubal-ligation-and-what-is-in-vitro-fertilisation/). The prenup prompt appears when either partner has substantial wealth and shows both partners' net worth. Assets earned during the marriage are still split in a divorce even with a prenup. Without one, a spouse may get more than half. Don't let an engagement drag past ~3 in-game years — [Gfinity](https://www.gfinityesports.com/guides/bitlife-prenup-explained/) (exact percentages not given)
- Divorce flow: open the spouse's profile → Divorce → confirm → a popup reports the divorce and the settlement — [ProGameGuides divorce](https://progameguides.com/bitlife/how-to-get-a-divorce-in-bitlife/)
- Name change after marriage and prenups arrived on Android in 1.10.1. Android 2.1.2 (Apr 24 2021) added **shared finances with spouses** — [Fandom Updates](https://bitlife-life-simulator.fandom.com/wiki/Updates)
- **Gold Digger** ribbon: never have a job, marry a wealthy partner, and receive at least $1.5M through divorce or widowhood. This confirms divorce settlements and spousal inheritance pay real money — [Fandom: Ribbons](https://bitlife-life-simulator.fandom.com/wiki/Ribbons)
- Fertility: tubal ligation (permanent, female only, about "a couple thousand dollars") and IVF (about $10,000, for characters who can't conceive) are in Activities > Fertility — [Gamezebo Jan 2019](https://www.gamezebo.com/2019/01/21/bitlife-life-simulator-january-update-whats-a-prenup-what-is-tubal-ligation-and-what-is-in-vitro-fertilisation/). Android 1.9.1 (May 29 2019) added sperm donation, vasectomy, and IVF — [Fandom Updates](https://bitlife-life-simulator.fandom.com/wiki/Updates)
- At birth you choose the baby's name and last name (yours, your partner's, or a new one). Vaccination is chosen for the first child and circumcision for sons — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships); [Gamezebo Stepfamily update](https://www.gamezebo.com/walkthroughs/bitlife-stepfamily-update-stepparents-stepsiblings-stepchildren-arranged-marriage-free-healthcare-and-more/)
- Children are ordered oldest to youngest, and adopted kids by adoption date. **Abandon** removes the relationship and your ties to their kids. Reconnecting requires the child to be at least 6 and to agree — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)
- Ribbons tied to romance and family: **Lustful** (20+ sexual partners), **Wicked** (5+ of spreading STDs, abandoning a child or pet, many hookups), **Family Guy** (male; wife plus 2+ kids; one marriage; 30+ years of spending time with kids; no prison; no abandonment), **Fertile** (children × 2 + grandchildren ≥ 15; 8 children guarantees it) — [Fandom: Ribbons](https://bitlife-life-simulator.fandom.com/wiki/Ribbons)

### Inferences
- State machine for a lover: `dating → engaged → married → (divorced | widowed)`, with `fling` as a side state. Only one active lover slot. A hookup while one is active sets an `affair` flag with a yearly discovery chance that triggers an argue/breakup event.
- Divorce settlement (design inference): without a prenup, the spouse gets ~50% of combined marital assets (sometimes more, per Gfinity). With a prenup, each keeps pre-marriage assets and only the gains during the marriage are split.
- Pregnancy: each "Make Love" without birth control has a conception chance, then a 9-month (next-year) birth event with a naming modal.

### Gaps
- Activities > Love menu specifics (Date, Dating App, Hookup), dating-app filters, and costs could not be retrieved. Unverified recollection: Love includes "Date" (pick preferred gender, get a random match to accept or reject), "Dating App" (swipe-style matching, some apps premium), and "Hookup". Verify.
- Adoption (agencies, countries, costs), surrogacy, and egg donation were not documented in fetched sources.
- **Custody, child support, and alimony**: no source found describing these mechanics.
- Affair discovery probabilities weren't found.

## 4. Family dynamics: inheritance, parents' wealth, siblings, family events, family deaths

### Takeaway
Family members age and die on their own (they move to Late Relatives with cause and age). When a parent or spouse dies you can inherit money, property, and (since iOS 3.4, Sept 2022) the family business. You can edit your will to send everything to one child. Big events include parental remarriage (step-family), arranged marriages, sibling fights, and orphanage placement if both parents die.

### Cited Findings
- Children inherit money, property, and "problems" when a character dies. As of Sept 2022, the article says children did not inherit businesses — [TouchTapPlay](https://www.touchtapplay.com/do-children-inherit-your-business-in-bitlife-answered/). **Conflict**: iOS 3.4 "Business Update Part 2" (Sept 18 2022) added "Inheritance: keep the family business going for generations!" — [Fandom Updates](https://bitlife-life-simulator.fandom.com/wiki/Updates). The TouchTapPlay article likely predates or ignores that patch. Treat business inheritance as current.
- **Will**: you can change your will so the inheritance goes to one person. This may upset the rest of the family, so do it near the end of life — [Gamezebo 1.14 FAQ](https://www.gamezebo.com/walkthroughs/bitlife-version-1-14-faq-how-to-continue-as-your-child-how-to-repeat-a-bitlife-and-how-to-become-a-model/). The next-generation heir receives all heirlooms unless the will assigns all assets to a chosen child — [Fandom: Heirlooms](https://bitlife-life-simulator.fandom.com/wiki/Heirlooms)
- Widowhood and divorce pay real money (Gold Digger ribbon requires ≥ $1.5M via divorce or widowhood) — [Fandom: Ribbons](https://bitlife-life-simulator.fandom.com/wiki/Ribbons)
- Both parents dead → orphanage (v1.31) — [Gamezebo 1.31](https://www.gamezebo.com/walkthroughs/bitlife-version-1-31-update-guide-weekly-challenges-relationship-counselling-embezzlement-and-more/)
- Divorced parents may remarry (stepparent and stepsiblings). Parents may arrange your marriage. You may be adopted at birth — [Gamezebo Stepfamily update](https://www.gamezebo.com/walkthroughs/bitlife-stepfamily-update-stepparents-stepsiblings-stepchildren-arranged-marriage-free-healthcare-and-more/)
- Sibling conflict: Rumble, Squabble, unprompted fights, and "complain to mother" during arguments — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)
- Assaulting family can lead to a lawsuit — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)

### Inferences
- Inheritance flow (design inference): on an NPC parent's death, compute the estate (cash + assets), apply an optional estate tax, and split among surviving spouse and children by the will (default even split; "all to one child" override). Show an event card: "Your father died of X at 78. You inherited $Y." Losing a parent should also hit Happiness.
- Parents' wealth should be a starting-condition variable (poor/middle/rich) that drives allowance and "Ask for money" success, and is the main source of early-life inheritance.

### Gaps
- No source on estate tax, how the split works between spouse and multiple children, or whether NPC siblings get a share when you inherit.
- No reliable numbers on parents' starting wealth distribution.

## 5. Pets

### Takeaway
Pets are a separate relationship category with their own menu (Walk, Bathe, Treat, Vet, Ride, Sell, Release), their own lifespan and death, and a Late Pets memorial. You can inherit "family pets" from your parents. Pets can attack owners they dislike or that are "crazy". Exotic and black-market species exist.

### Cited Findings
- Pet actions: **Bathe**, **Release**, **Ride** (horses and llamas), **Sell** (not family pets), **Treat**, **Veterinarian** (12+), **Walk** (8+). Pets can attack you if their appreciation is low or they're very crazy. Family pets belong to the household you're born into — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)
- Late Pets lists name, species, age at death, and cause. Kidnapped pets are presumed dead — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)
- Pets were added in iOS 1.13 (Mar 17 2019). Black Market Expansion (iOS 3.10, Jul 28 2023) added "6 new unique species of pets" — [Fandom Updates](https://bitlife-life-simulator.fandom.com/wiki/Updates)
- Ribbon hooks: **Cat Lady** (female; 30+ cats over a lifetime; fewer than 5 other pets), **Tarzan** (male; 20+ exotic pets; net worth under millions with no debt). Abandoning a pet counts toward **Wicked** and disqualifies **Family Guy** — [Fandom: Ribbons](https://bitlife-life-simulator.fandom.com/wiki/Ribbons)
- Pets are cited as helping mood and happiness — [TouchTapPlay](https://www.touchtapplay.com/how-to-live-longer-in-bitlife/)

### Inferences
- Implement pets as `Person`-like entities with species, age, lifespan, a bar, and craziness, so the same relationship UI and death pipeline handle them.

### Gaps
- The Fandom Pets page failed to load. Acquisition channels, prices, species list, and lifespans are unverified. Unverified recollection: Activities > Pets offers an animal shelter, a breeder, and an exotic pet dealer, plus random stray-animal events. Verify.

## 6. Death: causes, old age, the death screen, how death is decided

### Takeaway
Death happens instantly when Health hits 0%, or through scripted or random events (disease, accidents, crime, animals, execution, combat, lightning, etc.). Old-age death timing depends on Health and the country's life expectancy. At death the game awards one "ribbon" summarizing the life (e.g. Rich, Loaded, Geriatric, Hero, Mediocre) and offers to continue as a child, repeat the life, or start a new life.

### Cited Findings
- Health at 0% kills the character immediately. Untreated low happiness leads to depression and can eventually be fatal. High job stress can cause high blood pressure and eventually heart failure. When health is critically low, the ER gives a small health boost for a fee. Cheap doctors can make conditions worse. Gym, martial arts, and walks help; pets, a partner, friends, and hobbies help mood — [TouchTapPlay, Jun 2022](https://www.touchtapplay.com/how-to-live-longer-in-bitlife/)
- Old-age death age depends on health and the country's average life expectancy — [TV Tropes: Many Deaths of You/BitLife](https://tvtropes.org/pmwiki/pmwiki.php/TheManyDeathsOfYou/BitLife)
- Causes of death catalogue: old age; illness (cancer, whooping cough, plague, sickle cell, asthma); murder (fights with low health or armed opponents, botched murder attempts, witch doctors); mob execution; state execution in death-penalty countries; drug overdose; animal attacks (pets or wild); heart attack or stroke (overwork, hauntings); suicide bombings or street conflict in poor countries; failed rescue attempts; military combat; vehicle accidents; achievement deaths (decapitated by a gorilla, killed by a hippo, struck by lightning); suicide — [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/TheManyDeathsOfYou/BitLife)
- Death-screen **ribbons**: 40 total (36 regular, 4 secret). Key net-worth and age thresholds — **Rich**: net worth $2.5M to under $20M. **Loaded**: over $20M. **Geriatric**: live to 120+. **Successful**: net worth of at least ~250k, no prison, live to 65, no addictions, high karma. **Unlucky**: die before 30 from disease or an unavoidable event (lightning counts at any age). **Hero**: save a life or die trying. **Mediocre**: be ordinary. **Lazy**: live to 50+ without a job, with smarts above 10%. **Wasteful**: surrender in Activities or other passive paths. **Stupid**, **Addict**, **Jailbird** (2+ sentences), **Scandalous** (5+ years in prison), **Deadly** (5+ deaths caused), **Famous**, **Influencer**, **Globetrotter** (20 countries), **Academic**, **Monopoly**, **Highroller**, **Houdini**, **Thief**, **Veteran**, **Rowdy**, **Movie Buff**, **Generous**, **Mooch**, **Lustful**, **Wicked**, **Fertile**, **Family Guy**, **Cat Lady**, **Tarzan**, **Barbie Girl**, **Cunning**, **Gold Digger**. Secret: **Model Bitizen**, **Teammate**, **Bandit**, **Big Boss**. Many factors affect which ribbon you get — [Fandom: Ribbons](https://bitlife-life-simulator.fandom.com/wiki/Ribbons)
- Heirloom value counts toward net worth at death even if never sold, so it can help earn Rich or Loaded — [Fandom: Heirlooms](https://bitlife-life-simulator.fandom.com/wiki/Heirlooms)
- At death, three options: continue as a living child (shows each eligible child's age, job, and gender), "try again" (same starting stats and siblings), or a new random life — [Gamezebo 1.14 FAQ](https://www.gamezebo.com/walkthroughs/bitlife-version-1-14-faq-how-to-continue-as-your-child-how-to-repeat-a-bitlife-and-how-to-become-a-model/)
- Death-related premium and meta features exist: v1.16 covered time travel, cemeteries, and boosts, and v1.20 covered a "Power User" and "Time Machine" (both per article titles only, not fetched) — [Gamezebo 1.16](https://www.gamezebo.com/walkthroughs/bitlife-version-1-16-guide-how-to-time-travel-and-lawsuits-pop-stars-cemeteries-boosts-and-more-explained/); [Gamezebo 1.20](https://www.gamezebo.com/walkthroughs/bitlife-version-1-20-guide-military-deployments-dark-mode-power-user-time-machine-and-more-explained/)

### Inferences
- Death model (design inference): each Age Up, roll `pDeath = f(age, health, countryLifeExpectancy)`, e.g. a Gompertz-style hazard that starts tiny and grows steeply past life expectancy, multiplied up when health is low. Health itself should decline with age (accelerating after ~60) and with illnesses, addictions, and stress. Health = 0 is a guaranteed death. Layer action-specific death rolls on top (risky crimes, fights, extreme activities, animal encounters).
- Ribbon selection (design inference): evaluate all ribbon predicates at death and pick the highest-priority match (rare/secret > achievement-style > wealth tiers > Mediocre fallback). Show one big ribbon card plus a life summary (name, years lived, cause of death, net worth, job, spouse, number of kids).

### Gaps
- Exact death-screen layout (obituary text, stat recap) and ribbon priority order were not documented in fetched sources. Unverified recollection: the death popup shows the avatar, "You died at age X" with cause, then a summary listing ribbon, net worth, and family, followed by the continue options. Verify.
- No numeric old-age hazard or lifespan distribution found.
- Time Machine and cemetery mechanics (e.g. paying to rewind before death) not verified in this session.

## 7. Generations / legacy

### Takeaway
"Generations" (iOS 1.14, Apr 2019; Android 1.18, Dec 2019) lets you keep playing the same family by switching into a living child at death. The heir inherits money and property (and, since 2022, the family business), gets all heirlooms unless the will says otherwise, and keeps the family tree (the dead parent becomes a Late Relative). Heirlooms are the main cross-generation collectible. No formal "legacy score" or great-grandchild depth is documented.

### Cited Findings
- Generations Update: iOS 1.14 (Apr 10 2019), "living on as your children after you die". Android 1.18 (Dec 21 2019). Android 2.1.2 (Apr 24 2021) added switching to your kids' lives **before** you die. iOS 3.1.8 (Apr 23 2022) added "support for special talents on generational lives". iOS 3.4 (Sept 18 2022) added "Inheritance: keep the family business going for generations!" — [Fandom Updates](https://bitlife-life-simulator.fandom.com/wiki/Updates)
- Requirements: at least one child (biological or adopted) who is eligible when you die. Death or prison can make a child unsuitable, so having several kids is recommended. You choose which child, seeing their age, job, and gender. You can rewrite your will to give everything to one person, which may upset the family — [Gamezebo 1.14 FAQ](https://www.gamezebo.com/walkthroughs/bitlife-version-1-14-faq-how-to-continue-as-your-child-how-to-repeat-a-bitlife-and-how-to-become-a-model/)
- Pre-launch framing: "it will no longer be game over when your character dies"; you "can live as the same family for generations to come". Players wanted a family tree that persists after death — [Gamezebo preview, Mar 2019](https://www.gamezebo.com/walkthroughs/bitlife-update-fame-live-on-as-your-child-and-everything-else-to-expect-from-the-next-update-on-ios-and-android/)
- **Heirlooms** — [Fandom: Heirlooms](https://bitlife-life-simulator.fandom.com/wiki/Heirlooms):
  - Acquisition: an "attic search" minigame with a flashlight. Found items go into Assets with a description and estimated value. Watching an ad occasionally grants an extra one. The minigame now sits in a yellow tab at the bottom left and **resets at midnight** (a daily-return hook). Clock-change cheating yields only common items.
  - Item options: discard, donate, play, refurbish, or sell.
  - Rarity tiers: Common, Rare, Very Rare, Super Rare. About 160 items as of Apr 2023. Value depends on country, how long the family has owned it, and condition. Examples: Ark of the Covenant (~$130M), Rosetta Stone (~$607.5M), Hammer of Thor (~$35.8M), Crown of Charlemagne (~$30M), Faberge Egg (~$20.2M), Violin (~$9.8M), down to a CD or Seashell (~$1 to 2). The Lucky Dice improves lottery and casino odds. Playing with the Holy Grail maxes all stats and grants the "Sacrilege" achievement.
  - Generational rules: heirlooms exist only within a family line. A new unrelated life can't keep them (they stay viewable under Main Menu > Heirlooms). The heir receives all heirlooms unless the will assigns all assets to a chosen child. No limit on how many you can hold. Not accessible until age 11.
  - Value and decay: counts toward net worth. Condition declines over the years or suddenly when damaged in play. Refurbishing can restore it (not for all items). Lending to a friend can damage or lose the item. Donating raises Karma.
- Great-grandchildren are unconfirmed. A guide author never saw them appear despite trying (early kids plus living to ~120) — [Gamezebo great-grandchildren](https://www.gamezebo.com/walkthroughs/bitlife-life-simulator-can-you-have-great-grandchildren/)
- "Try again" repeats the same starting stats and siblings (used for ribbon and achievement hunting) — [Gamezebo 1.14 FAQ](https://www.gamezebo.com/walkthroughs/bitlife-version-1-14-faq-how-to-continue-as-your-child-how-to-repeat-a-bitlife-and-how-to-become-a-model/)
- Multiple save slots arrived with Android 1.25 (Apr 2020) — [Fandom Updates](https://bitlife-life-simulator.fandom.com/wiki/Updates)

### Inferences
- Generation loop (design inference): `onDeath → buildEstate → applyWill → show ribbon and summary → choose heir (living children; show age/job/gender) → heir becomes player; prior player becomes Late Relative; spouse/siblings/kids are re-mapped relative to the heir (old spouse = heir's mother/father, old kids = heir's siblings, grandkids = heir's children) → heir receives cash, properties, cars, business, heirlooms → continue at the heir's current age`.
- Keep a persistent `family` record (surname, generation number, cumulative wealth, list of ribbons per ancestor) to power a family tree view and "Generation N" badge. This is the bold upgrade opportunity, since BitLife itself documents little in the way of a family-tree UI or legacy scoring.
- The daily attic search is a cheap retention loop worth copying (a daily collectible with rarity tiers that also feeds net worth and the generational fantasy).

### Gaps
- No source found for a dedicated family-tree screen, a generation counter display, or a family "legacy" achievement system in the current game.
- Exactly which assets transfer (cash vs. houses vs. cars vs. debts), and what happens to the surviving spouse's share, were not documented.
- What "special talents on generational lives" means mechanically (e.g. whether talents or stats are inherited) was not documented.

## 8. Social media / fame relationship features (brief)

### Takeaway
Fame touches relationships mainly through ribbons and friend activities. Details are covered by another researcher.

### Cited Findings
- **Influencer** ribbon: 1M+ followers and verified. **Famous** ribbon for achieving fame — [Fandom: Ribbons](https://bitlife-life-simulator.fandom.com/wiki/Ribbons)
- Friends can "Watch YouTube" together with named creators — [Fandom: Relationships](https://bitlife-life-simulator.fandom.com/wiki/Relationships)

### Inferences
- Fame can multiply the dating pool and gift/money requests from relatives. That's a natural hook, but unverified for BitLife.

### Gaps
- Fan interactions, celebrity dating, and paparazzi effects on relationships were not researched (out of scope).
