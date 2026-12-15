// Achievements. Checked after every action and birthday. Unlocks persist across generations.
import { counter, netWorth, peopleByRole } from "@/engine/core";
import { registerAchievements } from "@/engine/registry";

registerAchievements([
  // life milestones
  { id: "first-birthday", name: "Hello, World", emoji: "🎂", description: "Survive your first year.", check: (s) => s.player.age >= 1 },
  { id: "adult", name: "Technically an Adult", emoji: "🔞", description: "Turn 18.", check: (s) => s.player.age >= 18 },
  { id: "over-the-hill", name: "Over the Hill", emoji: "⛰️", description: "Turn 50.", check: (s) => s.player.age >= 50 },
  { id: "nonagenarian", name: "Still Kicking", emoji: "🦵", description: "Reach age 90.", check: (s) => s.player.age >= 90 },
  { id: "centenarian", name: "Triple Digits", emoji: "💯", description: "Reach age 100.", check: (s) => s.player.age >= 100 },
  { id: "ancient", name: "Fossil", emoji: "🦕", description: "Reach age 115.", check: (s) => s.player.age >= 115 },
  // stats
  { id: "perfect-health", name: "Peak Human", emoji: "💪", description: "Hit 100% health as an adult.", check: (s) => s.player.age >= 18 && s.player.stats.health >= 100 },
  { id: "genius", name: "Big Brain", emoji: "🧠", description: "Hit 100% smarts.", check: (s) => s.player.stats.smarts >= 100 },
  { id: "gorgeous", name: "Heartbreaker Face", emoji: "😍", description: "Hit 100% looks.", check: (s) => s.player.stats.looks >= 100 },
  { id: "bliss", name: "Pure Bliss", emoji: "😇", description: "Hit 100% happiness as an adult.", check: (s) => s.player.age >= 18 && s.player.stats.happiness >= 100 },
  { id: "rock-bottom", name: "Rock Bottom", emoji: "🕳️", description: "Have every stat below 20% at once.", check: (s) => Object.values(s.player.stats).every((v) => v < 20) },
  // money
  { id: "first-k", name: "Pocket Money", emoji: "🪙", description: "Have $1,000 in the bank.", check: (s) => s.player.money >= 1_000 },
  { id: "six-figures", name: "Six Figures", emoji: "💵", description: "Have $100,000 in the bank.", check: (s) => s.player.money >= 100_000 },
  { id: "millionaire", name: "Millionaire", emoji: "💰", description: "Reach a $1M net worth.", check: (s) => netWorth(s) >= 1_000_000 },
  { id: "deca", name: "Deca-Millionaire", emoji: "🤑", description: "Reach a $10M net worth.", check: (s) => netWorth(s) >= 10_000_000 },
  { id: "billionaire", name: "Billionaire", emoji: "🛥️", description: "Reach a $1B net worth.", check: (s) => netWorth(s) >= 1_000_000_000 },
  { id: "in-debt", name: "Living on Credit", emoji: "💳", description: "Owe $50,000 or more.", check: (s) => s.player.money <= -50_000 },
  { id: "homeowner", name: "Homeowner", emoji: "🏡", description: "Own a home.", check: (s) => s.assets.some((a) => a.kind === "house") },
  { id: "landlord", name: "Landlord", emoji: "🔑", description: "Own 3 or more houses.", check: (s) => s.assets.filter((a) => a.kind === "house").length >= 3 },
  { id: "garage", name: "Car Collector", emoji: "🏎️", description: "Own 5 or more vehicles.", check: (s) => s.assets.filter((a) => ["car", "boat", "aircraft"].includes(a.kind)).length >= 5 },
  { id: "investor", name: "Stonks", emoji: "📈", description: "Own stocks.", check: (s) => s.holdings.some((h) => h.shares > 0) },
  { id: "philanthropist", name: "Big Heart", emoji: "🤝", description: "Donate $100,000 total.", check: (s) => counter(s, "donated") >= 100_000 },
  { id: "jackpot", name: "Jackpot!", emoji: "🎰", description: "Win a lottery prize.", check: (s) => counter(s, "lotteryWins") >= 1 },
  // school & work
  { id: "graduate", name: "Diploma", emoji: "🎓", description: "Graduate high school.", check: (s) => s.player.education.highSchoolGrad },
  { id: "degree", name: "Degree Holder", emoji: "📜", description: "Earn a university degree.", check: (s) => s.player.education.degrees.length >= 1 },
  { id: "doctorate", name: "Call Me Doctor", emoji: "🥼", description: "Earn an MD or PhD.", check: (s) => s.player.education.degrees.some((d) => /MD|PhD/.test(d)) },
  { id: "dropout", name: "Who Needs School", emoji: "🎒", description: "Drop out.", check: (s) => s.player.education.dropout },
  { id: "first-job", name: "Employed", emoji: "💼", description: "Get a job.", check: (s) => !!s.player.career },
  { id: "promoted", name: "Moving Up", emoji: "📶", description: "Get promoted 3 times.", check: (s) => counter(s, "promotions") >= 3 },
  { id: "fired", name: "You're Fired", emoji: "🔥", description: "Get fired.", check: (s) => counter(s, "fired") >= 1 },
  { id: "lifer", name: "Lifer", emoji: "🛠️", description: "Work for 30 years.", check: (s) => counter(s, "yearsWorked") >= 30 },
  { id: "retired", name: "Gone Fishing", emoji: "🎣", description: "Retire.", check: (s) => s.player.retired },
  // fame & power
  { id: "famous", name: "Famous", emoji: "🌟", description: "Reach 50% fame.", check: (s) => s.player.fame.fame >= 50 },
  { id: "superstar", name: "Superstar", emoji: "🌠", description: "Reach 100% fame.", check: (s) => s.player.fame.fame >= 100 },
  { id: "million-followers", name: "Influencer", emoji: "📱", description: "Get 1,000,000 followers.", check: (s) => s.player.fame.followers >= 1_000_000 },
  { id: "verified", name: "Blue Check", emoji: "✔️", description: "Get verified.", check: (s) => s.player.fame.verified },
  { id: "royal", name: "Blue Blood", emoji: "👑", description: "Be born royal.", check: (s) => !!s.player.royalty },
  { id: "monarch", name: "Long May I Reign", emoji: "🏰", description: "Take the throne.", check: (s) => !!s.player.royalty?.onThrone },
  // crime
  { id: "first-crime", name: "Gateway Crime", emoji: "🦹", description: "Commit a crime.", check: (s) => counter(s, "crimes") >= 1 },
  { id: "career-criminal", name: "Career Criminal", emoji: "🕵️", description: "Commit 15 crimes.", check: (s) => counter(s, "crimes") >= 15 },
  { id: "jailbird", name: "Inmate", emoji: "⛓️", description: "Go to prison.", check: (s) => !!s.player.prison || counter(s, "prisonYears") >= 1 },
  { id: "escape", name: "Great Escape", emoji: "🏃", description: "Escape from prison.", check: (s) => counter(s, "escapes") >= 1 },
  { id: "kingpin", name: "Kingpin", emoji: "🕴️", description: "Lead a crime family.", check: (s) => !!s.player.flags.crimeBoss },
  { id: "heist", name: "The Big Score", emoji: "🏦", description: "Pull off a heist.", check: (s) => counter(s, "heists") >= 1 },
  // love & family
  { id: "married", name: "Hitched", emoji: "💍", description: "Get married.", check: (s) => counter(s, "marriages") >= 1 || peopleByRole(s, "spouse").length > 0 },
  { id: "divorced", name: "Splitsville", emoji: "💔", description: "Get divorced.", check: (s) => counter(s, "divorces") >= 1 },
  { id: "serial-spouse", name: "Serial Spouse", emoji: "🔁", description: "Marry 4 times.", check: (s) => counter(s, "marriages") >= 4 },
  { id: "parent", name: "Parent", emoji: "🍼", description: "Have a child.", check: (s) => peopleByRole(s, ["son", "daughter"], false).length >= 1 },
  { id: "big-family", name: "Full House", emoji: "🏠", description: "Have 6 children.", check: (s) => peopleByRole(s, ["son", "daughter"], false).length >= 6 },
  { id: "grandparent", name: "Grand", emoji: "👵", description: "Have a grandchild.", check: (s) => peopleByRole(s, ["grandson", "granddaughter"], false).length >= 1 },
  { id: "adopted", name: "Chosen Family", emoji: "🤲", description: "Adopt a child.", check: (s) => counter(s, "kidsAdopted") >= 1 },
  { id: "zoo", name: "Menagerie", emoji: "🦁", description: "Own 5 pets at once.", check: (s) => peopleByRole(s, "pet").length >= 5 },
  // lifestyle
  { id: "gym-rat", name: "Gym Rat", emoji: "🏋️", description: "Hit the gym 25 times.", check: (s) => counter(s, "gymVisits") >= 25 },
  { id: "traveler", name: "Jet Setter", emoji: "✈️", description: "Take 5 vacations.", check: (s) => counter(s, "vacations") >= 5 },
  { id: "expat", name: "Expat", emoji: "🧳", description: "Move to another country.", check: (s) => counter(s, "emigrations") >= 1 },
  { id: "party", name: "Night Owl", emoji: "🦉", description: "Go out 15 nights.", check: (s) => counter(s, "nightsOut") >= 15 },
  { id: "gambler", name: "House Always Wins", emoji: "🎲", description: "Gamble 20 times.", check: (s) => counter(s, "gambles") >= 20 },
  { id: "new-face", name: "New Face", emoji: "💉", description: "Get plastic surgery.", check: (s) => counter(s, "surgeries") >= 1 },
  // dynasty
  { id: "gen2", name: "Legacy", emoji: "🌱", description: "Play as your child.", check: (s) => s.legacy.generation >= 2 },
  { id: "gen5", name: "Dynasty", emoji: "🌳", description: "Reach generation 5.", check: (s) => s.legacy.generation >= 5 },
  { id: "gen10", name: "Ancient Bloodline", emoji: "🏛️", description: "Reach generation 10.", check: (s) => s.legacy.generation >= 10 },
  { id: "echo", name: "What Goes Around", emoji: "🔁", description: "Have a past choice come back to you.", check: (s) => !!s.player.flags.echoSeen },
]);
