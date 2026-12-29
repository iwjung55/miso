# What a caffeine estimate can tell you

This tracker helps **healthy adults aged 18 and over** compare a log with a hypothetical change. A useful question is “How much caffeine might be left at bedtime if I move my afternoon coffee earlier?” The app cannot tell you how much caffeine you need, whether another drink is safe for you, how focused you will feel or how well you will sleep.

This is a targeted review of published human studies, reviews and agency guidance. It explains the current model and supersedes the interpretation of the bedtime cutoff in the original [research notes](research.md). Estimates assume the log captures all relevant caffeine. Drink recipes and serving sizes can vary widely, even for the same name on a menu. The [FDA's caffeine guidance](https://www.fda.gov/consumers/consumer-updates/spilling-beans-how-much-caffeine-too-much) covers variability and special circumstances. Seek individual clinical advice about pregnancy, breastfeeding, medications or health conditions.

## From a drink to an estimate

1. **Intake** is the number of milligrams entered with a drink. Totals add up the amounts logged during the selected local tracking day.
2. **Remaining caffeine** is an estimate of absorbed caffeine in the body at one moment. It can keep rising just after logging a drink. It counts contributions from earlier days, even when the daily total has reset.
3. **Response** depends on more than the amount present. The tracker has no measurement of blood concentration, receptor sensitivity, attention or sleep physiology.

[Blanchard and Sawers](https://pubmed.ncbi.nlm.nih.gov/6832208/) compared oral and intravenous caffeine in 10 men. An oral solution was almost completely absorbed and the mean time to maximum plasma concentration was about 30 minutes. [Seng and colleagues](https://pubmed.ncbi.nlm.nih.gov/19125908/) found that a one-compartment model with first-order absorption and elimination fit capsule data from 59 men. These studies support the shape of a simplified curve. Their small, male samples and controlled doses limit generalization to real drinks and other populations.

For a drink containing D mg, the [model](../src/metrics/caffeine/model.ts) uses elapsed hours t since the logged time. It sets the contribution to zero before intake, then calculates

```
ke = ln(2) / halfLifeHours
A(t) = D × ka / (ka − ke) × (exp(−ke × t) − exp(−ka × t))
```

The app sums A(t) over drinks since 72 hours before the start of the tracking day. This truncates a small tail under typical assumptions. A single timestamp stands in for a drink that could take an hour to finish. Absorption and elimination rates stay constant across drinks. The model omits metabolites.

- **5 hours** is a starting elimination half-life. A [review by Guest and colleagues](https://doi.org/10.1186/s12970-020-00383-4) reports typical averages of 4–6 hours and substantially wider variation. The slider spans 2–10 hours. Smoking, medications and disease can affect clearance, as documented in a [systematic analysis of pharmacokinetic studies](https://pmc.ncbi.nlm.nih.gov/articles/PMC8914174/). The app cannot infer a personal half-life from drink logs or how someone feels in the morning.
- **4.9 per hour** is the chosen absorption rate ka. With the default half-life, a single serving peaks after about 45 minutes. Timing varies with the drink and the person.
- **0.6× and 1.4×** illustrate alternative half-lives. They produce 3-hour and 7-hour curves at the default. The shaded area has no statistical coverage guarantee. It excludes errors in caffeine content, timing and absorption.
- **95 mg** is an example coffee when a comparison has no recent history. The model gives about 32 mg remaining eight hours later at the default half-life. The main dials and graphs round to whole milligrams. Some menu estimates round to the nearest 5 mg. Displayed zero can include a small residual.

## Is peak caffeine the best time to work?

A [meta-analysis of 31 trials](https://pubmed.ncbi.nlm.nih.gov/40335666/) found small average improvements in reaction time and accuracy on attention tests. At higher doses accuracy declined after an initial improvement. The peak button locates the high point of a modeled amount. It cannot identify a person’s best work time. A check-in records their own judgment about the goal.

## What body weight changes

A 100 mg serving works out to 2 mg/kg at 50 kg and 1 mg/kg at 100 kg. This is an intake comparison. Equating the same mg/kg with the same effect would require information the tracker cannot collect from a scale.

A [study of 39 adults](https://pubmed.ncbi.nlm.nih.gov/4027137/) found a difference in apparent volume of distribution between weight groups after the same oral dose, without a statistically significant difference in clearance. A [second study including weight reduction](https://pubmed.ncbi.nlm.nih.gov/7627246/) also found similar elimination half-lives and clearance across groups, and differences in distribution volume per kilogram. Such studies cannot establish equivalence for every person. Weight alone is a poor basis for estimating a clearance rate or increasing an intake allowance.

Weight is optional. The app rounds the entry to a tenth in the chosen unit and stores its kilogram equivalent. Changing units only converts the display. Leaving the field blank uses 70 kg for comparisons. The 30–250 kg input bounds are software validation limits. The displayed pound endpoints round to 66.1 and 551.2 lb. Weight changes the modeled range and can lower the intake limits for timing scenarios. At a given half-life and intake, changing weight leaves the remaining mg and bedtime estimate unchanged.

### Where the limits come from

[EFSA](https://www.efsa.europa.eu/en/topics/topic/caffeine) describes 200 mg at once and 400 mg spread through a day from **all sources** as population references for healthy, nonpregnant adults. The approximate per-kilogram equivalents are 3 and 5.7 mg/kg. The [FDA](https://www.fda.gov/consumers/consumer-updates/spilling-beans-how-much-caffeine-too-much) also cites 400 mg per day for most adults and stresses differences in individual sensitivity. These amounts are ceilings for comparisons. There is no need to reach them.

The [scenario checks](../src/advice/profile.ts) apply the following product rules. Neither agency validates these formulas as personalized thresholds.

| Check | Rule for a hypothetical drink |
| --- | --- |
| Serving | At most the smaller of 200 mg and 3 × kg rounded down to whole mg |
| Tracking day | At most the smallest of the user setting, 400 mg and 400 × kg / 70 rounded down to whole mg |
| Spacing | At least 45 minutes after any logged drink. This avoids modeling another serving immediately during absorption. Waiting 45 minutes does not establish safety. |
| Estimated amount | Stay within the upper edge of the illustrative range after intake. Peak by bedtime and meet the user's bedtime comparison point. |

A larger body weight never raises either absolute cap. Setting the daily reference to zero turns off extra servings in the timing tool. These checks use a local day boundary, so close drinks across two dates may have separate daily totals. The app keeps residual caffeine and spacing across the boundary. Recording what happened is always available.

## Bedtime and sleep

[Gardiner and colleagues' 2023 meta-analysis](https://pubmed.ncbi.nlm.nih.gov/36870101/) connects caffeine consumption to shorter sleep and differences in sleep architecture. A [2025 meta-analysis by Chang and colleagues](https://pubmed.ncbi.nlm.nih.gov/41124973/) combined 22 crossover trials with 956 participants and found about 35 minutes less sleep on average after caffeine than after placebo. A pooled difference cannot predict an individual night's sleep.

In a [randomized crossover trial](https://pubmed.ncbi.nlm.nih.gov/39377163/), 23 young men with moderate habitual intake received 100 mg, 400 mg or placebo. At the tested times of 4, 8 and 12 hours before bed, the investigators detected no significant sleep effect of 100 mg. Some effects of 400 mg appeared even 12 hours before bed. A small trial cannot rule out other responses. EFSA also notes that 100 mg near bedtime can affect some people.

**30 mg remaining at bedtime** is an editable planning assumption. None of these studies established a universal residual threshold. A cutoff asks when a hypothetical serving would fit the remaining budget at the selected bedtime. It requires the serving to peak by then. Otherwise a drink just before bed could look misleadingly small during absorption. A drink already logged near bedtime can still peak during the night. The bedtime-only calculation does not check all the timing tool's intake limits.

Sleep check-ins describe the person's own experience. A difference between rested and tired mornings could also reflect stress, schedule, alcohol, illness, incomplete logging or other factors. A rough night might itself influence the next day's caffeine use. A pattern in these observations cannot establish cause or diagnose a sleep problem.

## Optional timing scenarios

[Research on habitual use and alertness](https://pubmed.ncbi.nlm.nih.gov/20520601/) and [experiments on withdrawal and performance](https://pubmed.ncbi.nlm.nih.gov/23108937/) show that response can depend on prior use, abstinence and the task. They provide no conversion from one week's intake into a personal focus threshold. The old seven-day intake adjustment has been removed. The legacy profile field named `tolerance` holds a descriptive mean only. It never changes the modeled range, serving size or half-life.

The [timing tool](../src/advice/engine.ts) is off by default. These rules make two hypothetical schedules comparable. They do not specify biological targets.

- The **modeled range** runs from 1 to 3 mg of remaining caffeine per kg, rounded to whole mg. This illustrative band is separate from the single-serving intake reference above. Five-minute samples form windows of at least 15 minutes. Crossing an edge cannot establish a crash, productivity change or need for caffeine.
- With no chosen start time, the schedule uses the median first drink time if at least three of the prior 14 tracking days have logs. It rounds to the nearest quarter-hour and falls back to 9 am if the history is insufficient or the result falls after the schedule. A record of first drinks says nothing about actual waking time.
- Before the schedule and before the first logged drink of the day, the tool tests the most common first drink from those days. It looks back up to three hours from the start, never before now. It tries the latest eligible time that reaches the range by the start, otherwise the time with the greatest modeled overlap in the first three hours. Some drinks never reach the illustrative range.
- During the schedule, a requested comparison checks eligible options from 10 mg through the most frequent serving size in the last two weeks. It tests now and half-hour steps up to two hours ahead, leaving at least 30 minutes before the earlier of the schedule end and bedtime. It picks the smallest serving that adds at least 15 modeled minutes, then favors longer overlap and earlier timing. No option is shown if none qualifies.

Changing the assumptions changes these results. The most useful outcome may be deciding to leave the log as it is.

## What belongs in the log

Use the label for the actual product when it is available. For example, 32 mg per 100 mL in a 250 mL can gives 80 mg for the full can. At 80 mg per serving, one and a half servings gives 120 mg. Daymark rounds once at the end and asks for review. The input range of 1–1,000 mg per entry is a software constraint, never a serving recommendation.

| Source | What to check |
| --- | --- |
| Espresso and milk drinks | [UC Davis](https://nutrition.ucdavis.edu/outreach/nutr-health-info-sheets/pro-caffeine) lists a range for one ounce of espresso. Daymark uses 64 mg as a starting value. A cappuccino or macchiato in the menu assumes one shot, a cortado or flat white two. Check the café’s recipe. [Extraction research](https://pubmed.ncbi.nlm.nih.gov/26399679/) shows how grind and preparation change the result. |
| Coffee, decaf, tea and cocoa | [Health Canada](https://www.canada.ca/en/health-canada/services/food-nutrition/food-safety/food-additives/caffeine-foods.html) gives average values for specific servings. Examples include 118 mg for 237 mL of percolated coffee and 5 mg for the same volume of instant decaf. Milk chocolate, chocolate milk, hot cocoa mix and instant tea in the menu use the same table. |
| Tea | A [systematic review of tea, L-theanine and caffeine](https://pubmed.ncbi.nlm.nih.gov/40314930/) found possible short-term improvements on some attention tasks. Outcomes varied. It does not provide a way to predict how a particular cup will affect somebody’s work. |
| Energy drinks | [NCCIH](https://www.nccih.nih.gov/health/energy-drinks) describes caffeine from guarana and ingredients such as taurine, sugar and B vitamins. Use total caffeine from all sources when available. Adding guarana separately to an all-source amount would count it twice. |
| Chocolate | [Measurements of cocoa products](https://pubmed.ncbi.nlm.nih.gov/6396642/) distinguish caffeine from the related compound theobromine. The app counts caffeine alone. It makes no conversion from milligrams of theobromine into caffeine. |
| Soda and supplements | Look at the formulation, country, package and serving size. Diet, zero and regular varieties can differ. For a powder, check how many scoops correspond to the labeled serving. Skip guessing from a proprietary blend's total weight. |

The menu contains examples. Brand recipes can change, and individual products have not all been reverified. A missing dose, an inaccurate label or an unusually long drinking time can change the bedtime estimate. The same absorption curve is used for all sources. Other ingredients are explained in the interface and excluded from the amount.

## Why machine learning only orders shortcuts

A drink name at a recorded time provides a label for a prediction about the next menu choice. It provides no evidence about a safe dose or how much attention a person has. Even controlled [attention studies](https://pubmed.ncbi.nlm.nih.gov/40335666/) measure specific tasks under defined conditions. Daymark keeps ranking separate from the body's modeled response. Morning ratings and goal reflections are excluded from the classifier. It never changes the size of a serving.

## Morning reflections and Miso

The app averages seven mornings with Rested = 100, So-so = 50 and Tired = 0, excluding missing ratings and showing the sample size. These weights and the animation boundaries of 40 and 75 are design choices. The result has no clinical validation. It never infers sleep stages or treats a drink as proof of a poor night. Intake and estimated bedtime amounts trigger separate cues against configured targets.

A [24-study review](https://pubmed.ncbi.nlm.nih.gov/36870101/) found an average reduction in sleep duration of 45 minutes, with different protocols and participants. A [crossover trial in 23 men](https://pubmed.ncbi.nlm.nih.gov/39377163/) illustrates that subjective and objective effects can diverge. Neither gives an individual prediction. The [FDA](https://www.fda.gov/consumers/consumer-updates/spilling-beans-how-much-caffeine-too-much) describes variable sensitivity and possible sleep problems and jitters.

The recipe menu groups estimates by ingredient and portion. For example, [Mayo Clinic](https://www.mayoclinic.org/healthy-lifestyle/nutrition-and-healthy-eating/in-depth/caffeine/art-20049372) lists decaf espresso at 1 mg per shot, decaf black tea at 2 mg and bottled black tea at 26 mg per 8 fl oz. See [Dunkin’s coffee guide](https://news.dunkindonuts.com/blog/top-coffee-questions-national-coffee-day) for branded examples. Check the current label and adjust for the actual preparation.
