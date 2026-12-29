import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"*(This lesson covers the probability paradox, not the city, though the city does come into it.)*"},
    ],
  },
  {
    heading: "The Game",
    blocks: [
      {"kind":"p","text":"A casino offers a game. A fair coin is flipped repeatedly until it lands heads. If heads appears on the first flip, the payout is $2. If it first appears on the second flip, the payout is $4. On the third, $8. Each additional tails doubles the pot, so if heads first appears on flip *k*, the payout is 2^*k* dollars."},
      {"kind":"p","text":"The question is how much a player should be willing to pay to play."},
      {"kind":"p","text":"Most people, asked cold, name a figure between $5 and $25. That seems reasonable. The game usually pays $2 or $4, and landing ten tails in a row happens only about once in a thousand tries."},
    ],
  },
  {
    heading: "The Calculation That Breaks Everything",
    blocks: [
      {"kind":"p","text":"Classical probability says a gamble is worth its **expected value**: the sum of each outcome's payoff multiplied by its probability. So we compute:"},
      {"kind":"list","items":["Heads on flip 1: probability 1/2, payoff $2, contribution **$1**","Heads on flip 2: probability 1/4, payoff $4, contribution **$1**","Heads on flip 3: probability 1/8, payoff $8, contribution **$1**","...and so on forever."]},
      {"kind":"p","text":"Each term contributes exactly one dollar, because the halving probability cancels the doubling payoff. The sum is"},
      {"kind":"p","text":"$$E = \\sum_{k=1}^{\\infty} \\frac{1}{2^k} \\cdot 2^k = 1 + 1 + 1 + \\cdots = \\infty$$"},
      {"kind":"p","text":"The expected value is **infinite**. If expected value is the correct guide to rational choice, any finite price is justified: life savings, a house, a billion dollars. Nobody sane would do this, and it isn't clear the refusers are the ones making a mistake."},
      {"kind":"p","text":"That is the paradox. It is not a contradiction in the mathematics, which is airtight. It is a collision between a formal theory of rational choice and deep, robust intuition. Something has to give, and the interesting question is what."},
    ],
  },
  {
    heading: "A Little History",
    blocks: [
      {"kind":"p","text":"Nicolaus Bernoulli posed the problem in a 1713 letter to the French mathematician Pierre Rémond de Montmort. The name comes from Nicolaus's cousin **Daniel Bernoulli**, who published the most famous analysis in 1738 in the *Commentaries of the Imperial Academy of Sciences of Saint Petersburg*. The city appears only because of where the paper was printed."},
      {"kind":"p","text":"The Swiss mathematician Gabriel Cramer had independently reached nearly the same solution a decade earlier. Daniel Bernoulli graciously credited him."},
    ],
  },
  {
    heading: "Resolution 1: Diminishing Marginal Utility",
    blocks: [
      {"kind":"p","text":"Daniel Bernoulli's key insight founded modern economics. **Money is not the same as value.** Winning $1,000 means a great deal to someone with nothing and almost nothing to a billionaire. Each additional dollar is worth a little less than the one before."},
      {"kind":"p","text":"He proposed that people maximize expected **utility**, not expected money, and suggested utility grows roughly with the *logarithm* of wealth. Doubling a sum of money always adds the same fixed amount of happiness, whether it goes from $10 to $20 or from $10 million to $20 million."},
      {"kind":"p","text":"Apply this to the game. With log base 2 utility and ignoring existing wealth, the expected utility is"},
      {"kind":"p","text":"$$E[U] = \\sum_{k=1}^{\\infty} \\frac{1}{2^k} \\cdot \\log_2(2^k) = \\sum_{k=1}^{\\infty} \\frac{k}{2^k} = 2$$"},
      {"kind":"p","text":"That series converges. A utility of 2 corresponds to a sure payment of 2² = **$4**, so the game is worth about the same as four guaranteed dollars."},
      {"kind":"p","text":"A proper treatment accounts for existing wealth *w*: the relevant price *c* is the one at which expected log wealth is unchanged. Under that model, someone with $1,000 should pay about $11, and a millionaire about $21. Richer people rationally pay more, because losing the entry fee hurts them less. This matches intuition well."},
      {"kind":"p","text":"**The concept to take away:** expected utility theory, which later became the axiomatic foundation of decision theory through von Neumann and Morgenstern (1944), was born from this paradox."},
    ],
  },
  {
    heading: "The Counterattack: Super-St. Petersburg",
    blocks: [
      {"kind":"p","text":"In 1934 Karl Menger (son of the economist Carl Menger) pointed out that the log fix is a patch, not a cure. If utility is logarithmic, the casino simply changes the payoffs to 2^(2^*k*) dollars. The utility of each outcome becomes 2^*k*, and the expected utility diverges again."},
      {"kind":"p","text":"The general lesson is sharp. **For any unbounded utility function, a St. Petersburg–style game with infinite expected utility can be constructed.** Only two options remain:"},
      {"kind":"list","ordered":true,"items":["Accept that utility is **bounded**. There is some maximum level of goodness, so beyond a point more money adds almost nothing. Kenneth Arrow and others defended this view.","Accept that some rational agents will pay absurd sums for certain gambles."]},
      {"kind":"p","text":"Most economists quietly choose option 1, but it has costs. Bounded utility produces its own odd behavior near the ceiling, and it sits uneasily with ethical views on which, say, saving more lives is always better."},
    ],
  },
  {
    heading: "Resolution 2: The Casino Isn't Infinite",
    blocks: [
      {"kind":"p","text":"A more practical objection is that no casino can actually pay out 2^100 dollars, a figure that dwarfs the number of atoms in the observable universe. Georges-Louis Leclerc, Comte de Buffon, raised this point in the 18th century."},
      {"kind":"p","text":"If the bank holds at most *W* dollars, then any run longer than about log₂(*W*) flips pays only *W*. The infinite series is cut off after roughly *L* = log₂(*W*) terms, each contributing $1, plus a small remainder. The expected value becomes approximately **L + 1** dollars."},
      {"kind":"p","text":"The logarithm is merciless:"},
      {"kind":"list","items":["A casino with $1 million: about **$21**","A casino with $1 trillion (around 2^40): about **$41**","A casino holding all the wealth on Earth: still under **$50**"]},
      {"kind":"p","text":"The infinity was hiding entirely in outcomes that can never happen. This resolution is satisfying for real-world gambling but philosophically incomplete, since the idealized puzzle still asks what a rational agent *should* do in the infinite case."},
    ],
  },
  {
    heading: "Resolution 3: Repeated Play and the Law of Large Numbers",
    blocks: [
      {"kind":"p","text":"Expected value is usually justified by the **law of large numbers**: play a game many times and the average winnings converge to its expected value. But this law requires a *finite* expectation. The St. Petersburg game is a textbook **heavy-tailed distribution**, and the usual guarantees collapse."},
      {"kind":"p","text":"William Feller showed in the 1940s what actually happens. If *n* games are played, total winnings grow like *n* log₂ *n*. The **average per game creeps upward like log₂ *n***. It grows without bound, but agonizingly slowly. A fair per-game price therefore depends on the number of games: around $10 for a thousand games and $20 for a million."},
      {"kind":"p","text":"A direct simulation shows this:"},
      {"kind":"p","text":"Run it several times. The averages lurch around and are dominated by the occasional monster payout, but they track log₂(*n*), not infinity. This is what life under a heavy tail feels like: long stretches of modest results punctuated by rare events that dominate the total."},
    ],
    examples: [
      {"title":"Simulation: repeated play of the St. Petersburg game","code":"import random, math\n\ndef play():\n    k = 1\n    while random.random() < 0.5:\n        k += 1\n    return 2 ** k\n\nfor n in [10**3, 10**4, 10**5, 10**6]:\n    avg = sum(play() for _ in range(n)) / n\n    print(f\"n={n:>8}  average={avg:8.2f}  log2(n)={math.log2(n):.2f}\")","explanation":"The script samples runs and averages payouts over time — watch the time-average settle while the ensemble mean stays infinite."},
    ],
  },
  {
    heading: "Resolution 4: Time Averages vs. Ensemble Averages",
    blocks: [
      {"kind":"p","text":"A modern twist from physicist Ole Peters (2011) and the \"ergodicity economics\" movement reframes the problem. Expected value is an **ensemble average**: the mean outcome across infinitely many parallel versions of the same individual. But an individual lives one life, sequentially, and wealth compounds. What matters for a single individual over time is the **time-average growth rate** of wealth. For multiplicative processes, that is the expected change in the *logarithm* of wealth."},
      {"kind":"p","text":"On this view, Bernoulli's logarithm is not a psychological assumption about happiness. It falls out of the mathematics of compounding. It is closely related to the **Kelly criterion** used by professional gamblers and some investors. The claim remains debated, but it offers a physically grounded rationale for log utility."},
    ],
  },
  {
    heading: "Resolution 5: Ignore Tiny Probabilities",
    blocks: [
      {"kind":"p","text":"Buffon and d'Alembert also suggested that rational agents should treat sufficiently small probabilities, say below one in ten thousand, as effectively zero. That truncates the series."},
      {"kind":"p","text":"Behavioral economics complicates this. Prospect theory (Kahneman and Tversky) shows that people actually *overweight* small probabilities in many contexts, which is why lotteries exist. A cutoff also seems arbitrary: why one in ten thousand and not one in a million? Still, the idea survives in modern debates."},
    ],
  },
  {
    heading: "Why This Still Matters",
    blocks: [
      {"kind":"p","text":"The paradox is not a dusty curiosity. Versions of it appear across modern thinking:"},
      {"kind":"list","items":["**Finance.** David Durand (1957) noticed that valuing growth stocks whose earnings grow faster than the discount rate produces St. Petersburg–style infinite valuations. Analysts must impose growth caps or finite horizons, just as Buffon capped the casino.","**Heavy tails everywhere.** Venture capital returns, city sizes, earthquake energies, and viral content all follow power laws in which averages are dominated by rare extremes. Nassim Taleb's \"Black Swan\" writing is essentially about living in St. Petersburg–type distributions.","**Pascal's Mugging and AI.** Philosophers and AI-alignment researchers worry about agents that maximize expected value and can be manipulated by tiny-probability, astronomically large payoffs (\"give me $5 or I'll use magic to harm 3↑↑↑3 people\"). Designing decision procedures that resist this \"fanaticism\" is an open problem.","**Ill-defined expectations.** The **Pasadena game** (Nover and Hájek, 2004) goes further. Its payoffs alternate in sign so that the expected value is not infinite but *undefined*: a conditionally convergent series whose sum depends on the order in which the terms are added. Decision theory currently has no consensus way to value it."]},
    ],
  },
  {
    heading: "The Big Picture",
    blocks: [
      {"kind":"p","text":"The St. Petersburg paradox teaches that **expected value is a tool, not a law of nature**. It works well when distributions have thin tails, finite means, and outcomes that can actually be realized. Push it into infinity and it produces nonsense, forcing us to decide what rationality really means."},
      {"kind":"p","text":"Each resolution captures a real truth, and none is universally accepted:"},
      {"kind":"list","items":["**Utility:** money isn't value.","**Bounded resources:** infinity isn't physical.","**Feller:** averages behave strangely under heavy tails.","**Ergodicity:** an individual lives one timeline, not all of them.","**Probability thresholds:** there may be a sane limit to how much the extremely unlikely should matter."]},
      {"kind":"p","text":"Three centuries after a letter between two mathematicians, it remains one of the best puzzles for exposing the hidden assumptions in how we reason about risk."},
    ],
  },
];;
