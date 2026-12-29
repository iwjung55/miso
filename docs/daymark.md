# Demi · Product direction

Care for Miso at home and let him visit people you know. One small interaction a day can keep him going. Feed him, tap him or drag the yarn. His hearts and garden show what changes between visits.

Today uses the latest available night from an [Apple Health file](health-files.md) or a [signed iPhone build](healthkit.md). A private score and Miso’s response arrive without a morning question. Without a device connection, a seven-morning diary gives Miso a mood. Any rating or synced morning counts toward care. A high intake or bedtime estimate changes the animation independently of sleep.

The shared challenge takes inspiration from [Strava group challenges](https://support.strava.com/en-us/articles/15401736-how-do-group-challenges-work-on-strava). Friends can stay connected in a private circle, play catch or send a cat to visit. There is no public ranking. The optional planning flow follows.

## One complete day

| Moment | Decision | What the interface does |
| --- | --- | --- |
| Last night | What would make tomorrow worthwhile? | Save a single goal, a private reason and optional hours for that date. |
| Before starting | When do I need to concentrate? | Show the day's schedule and the assumptions behind the estimate. A one-day exception leaves the usual schedule intact. |
| During work | Would another drink change anything? | Compare the remaining time in range and the bedtime estimate with and without a serving. Keep logging separate from simulation. |
| After work | Did I get there? | Let the person report an outcome, including partial progress, and write a private note. Stop prompting for drinks when the goal is finished or set aside. |
| Later | What worked for me? | Revisit dated goals and notes alongside drink history. Missing logs stay unknown. Avoid causal claims. |

Success should be evaluated through voluntary check-ins and whether people find a plan worth returning to. Drink count, total caffeine, time spent scrolling and unbroken streaks would reward the wrong behavior. There is no usage tracking in this build.

## A little less work every day

1. **Keep the picker close.** Open **Log a drink** to see your usual servings. Pin favorites in the order you choose. Preview estimates stay separate from logged drinks.
2. **Read the label once.** For example, type `Studio tea 45mg` into search and press Enter to review a custom drink. Keep it on the menu for next time or uncheck the box and choose **Log once**. A one-off still counts in history and estimates. It adds no shortcut and casts no vote for personalized picks. A label calculator accepts per-serving or per-100 mL values. The menu includes 147 presets, including café drinks with explicit shot counts, decaf and cocoa. Brand formulas change. Use the actual label when possible.
3. **See what a choice costs.** The curve distinguishes absorption from elimination. Replay the last drink at half size, two hours earlier or skipped. A second line shows the effect against the original day. Moving a drink earlier is available when it would stay within the day. Compare a drink instead to try a future serving. Neither action saves a log.
4. **Leave a next step.** On checking in, write one small thing to come back to. Tomorrow offers that line as an editable draft. It never replaces a plan or travels with a shared check-in.
5. **Notice a pattern.** An optional morning answer pairs with the previous evening. Patterns shows typical last-drink times after at least three paired nights in each category. A difference does not prove that a drink caused a rough night.

**Goals completed** counts the goals you marked done in those two weeks. Partial progress, goals set aside and unanswered check-ins stay separate. You can finish a missed check-in here. Its next step belongs to the day after the original goal, so catching up on an older goal won’t change today’s plan.

In **Patterns**, choose a night and check **No caffeine that day** if you skipped caffeine. This counts as zero in the average and daily limit recap. It has no last-drink time and never trains the picker. A missing log stays unknown. A backfilled drink clears the confirmation. Each page compares the same 14 finished days and keeps the morning answer separate, so you can change either one independently.

### Protect time for the goal

Set hours on a goal to see how long you have before it starts or how much time is left. Tap the hours to adjust them. Once a drink appears on the chart, the bracket marks the time you set aside. It stays in place when you replay a different serving. Your check-in is still how you record what you accomplished.

The calendar button beside an upcoming or active goal lets you preview a single event for today or tomorrow. The title starts as **Focus time** every time. Including your goal title is optional. Your reason, notes, check-in and caffeine history stay out of the file. The download works offline and you decide where to import it. Anyone with access to that calendar may see the event. If your plan changes, edit the calendar separately.

### When a day changes

The default tracking day starts at 4 AM. After midnight, the planner labels both dates explicitly until that reset. Remaining caffeine carries across the boundary while the daily count resets. A goal draft stays on its original calendar date, even when a second window changes the reset time. If two windows edit the same day, the person can inspect the saved version and choose which draft to continue with before saving. An old editor cannot silently bring a deleted goal back. Erasing personal data also invalidates unfinished saves, including an import that was still reading its file in another window.

For a half-finished drink, open **Edit**, tap **Half** and save. Repeated taps keep the same amount. Changing the time across the daily reset shows where the drink will move. Undo restores the previous record. If a second window has already changed it, the editor shows the saved drink alongside the unsaved draft.

## What learns, and what stays fixed

A small nearest-neighbor classifier runs on the device. It orders the automatic suggestions. Favorites always take the first spots and do not train the model. The serving size stays visible and unchanged. The reference time freezes when the picker opens. Only entries matching the current menu ID, name and amount can vote for a shortcut. A half cup can be repeated separately. Settings can switch back to frequency alone.

- Compare the current clock time with up to 30 days of earlier logs, wrapping across midnight. Use only the closest choice from each tracking day. Within 150 minutes, keep the seven highest weights after accounting for both clock time and recency.
- Give more weight to nearby times and recent days. Require three days of history, two matching neighbors and at least 60% of the vote weight. This is a decision rule, not a calibrated probability.
- Replay up to 32 earlier events from the prior 14 days. At each event, use only earlier tracking days for both the prediction and the frequency baseline. For the proposed drink, score the days when the two methods disagreed. Promote it only after it won on two or more distinct days and had more wins than misses. A mixed day or a day when neither method guessed right counts as a miss. The available custom menu is the one on this device today.
- Keep the frequency list separate for optional timing scenarios. Weight, morning answers, goals and check-in text never train the picker. Deleting logs removes their influence. There is no remote training or saved model file.

### Does time of day help?

Run `node scripts/evaluate-picks.mjs` from the project directory to reproduce these synthetic results. Each scenario simulates ten 45-day histories, scores the final 30 days and shifts each drink up to half an hour from its usual time. The test checks both the drink and the exact amount in the first shortcut. It excludes the separate **Last serving** button.

| Simulated routine | Time-aware first choice | Frequency alone |
| --- | ---: | ---: |
| Espresso twice, then afternoon tea | 900 of 900 | 600 of 900 |
| Afternoon tea changes to matcha on day 29 | 834 of 900 | 600 of 900 |
| Random choices with espresso more common | 373 of 900 | 373 of 900 |
| Half a serving of afternoon tea | 600 of 900 | 600 of 900 |

The first two scenarios reward a stable schedule. The other two show why the picker should sometimes leave the list alone. In another random run with seed 17, time-aware ordering missed three more choices than frequency alone. These checks cannot establish real-world accuracy or predict how much caffeine someone should have. A useful future evaluation would measure first-choice accuracy, wrong taps and time to correct on varied consenting users’ routines. This build collects no behavioral telemetry.

## Design decisions

- The rest score appears once there is data. Open a night in Patterns to make a correction. Three ratings in each week unlock a comparison.
- On an empty day, choosing a drink to preview reveals the forecast. A solid curve includes the proposed amount. The dotted line follows the original log. Today and Science share the same calculation for the upcoming peak.

- Today opens with Miso, his hearts and one way to help. A successful turn with a friend counts toward the same daily play heart as using the yarn on Today. Only the turn travels to your friend. At zero hearts Miso sleeps. Any care can wake him.
- **Notebook** opens scarf choices and private memories. Care days, goals and sleep share a page per date. Only days spent feeding, petting or playing grow the garden. Days 1, 3, 7, 14 and 30 bring a sprout, flowers, a butterfly, a scarf star and a visiting bird. Breaks leave the garden intact. Drinking more never speeds up growth.
- A settings backup includes the scarf. Care stays on the current device and is excluded from backups. Apple file summaries stay in memory only for the session.
- The drink picker pairs illustrations with names and amounts. The [visual system](../DESIGN.md) uses indigo lettering and cherry marks on ivory paper. Labels, keyboard focus and reduced-motion support keep the information accessible.
- Tap the bedtime estimate to see the forecast in place. Tap the logged amount or choose Science for the interactive curve. Patterns separates Sleep, Trends, Recap and History. Show assumptions, timing scenarios and ingredient references on request. Avoid advice to consume more caffeine. Weight is optional. A person can paste `155 lb` or `64,5 kg`, see the conversion and check the most recent serving today in mg/kg. Clear removes the saved weight. Weight changes comparison assumptions and leaves the elimination half-life alone.

## Leaving Wi-Fi

Before heading out, check **Settings → Backups** in the production app. **Ready offline in this browser** means the app files are available for the next launch. If files are missing, reconnect and choose **Retry offline setup**. An update can finish while you write a goal. Save the draft before reloading. Export a private JSON backup for your records, especially before changing phones or clearing the browser.

## Changing phones

On the old device, go to **Settings → Backups** and export a private JSON file. Transfer it securely. On the new device, choose **Import backup**. The preview shows the saved date when available and counts by category. It leaves goal text, notes, and the weight value off the screen. Check **Use settings from the file** to move your schedule, pinned favorites and preferences too. Otherwise the new device keeps its own settings. Deleted items may return when you merge an older backup. Check the restored log before clearing the old device. Backups are plain text and can include private details.

## A quiet way to keep in touch

**For a friend.** Choose **Share Miso**. Pick a tea invitation, a cheer or a hello and optionally write a short note. The preview is the actual PNG you can save or share. It includes the selected pose, your garden, bowl and scarf, and the note. Your friend needs no account. Decide who gets it in your existing chat app.

**For a goal.** The separate goal share button opens a text preview. By default the title stays out. The outcome and an invitation can be included. Demi leaves out the reason, reflection, next step, sleep ratings, schedule, weight and caffeine log. You can still type personal details into a postcard yourself. Erasing Demi cannot recall a file or message someone already has.

**For a live break.** Open Miso’s notebook and choose Tea for two. The host can send a private link that expires after 15 minutes. The first guest to join takes the second seat. Each visitor chooses a scarf and can use a nickname. The two cats sit together for ten minutes. They can toast, share a cookie and exchange hearts. Either visitor can end the break. There is no public profile, follower count, contact import or conversation archive.

Friends uses a persistent SQLite profile with a one-time recovery key. Each friendship requires approval. Visits can wait for a friend to come online. For temporary rooms the app keeps seat credentials in tab storage and room state in server memory. A ten-minute break and a 24-hour friends room are distinct. The latter supports a joint check-in and optional score sharing. A one-morning score can reveal that morning’s rating. Links work locally on one computer or on a configured HTTPS server.

## Design references

[Waterllama](https://waterllama.com/) inspired the illustrated drink shortcuts. [Locket](https://apps.apple.com/us/app/locket-widget/id1600525061) inspired a small, personal exchange without reaction counts. Demi uses original illustrations and sends a single picture through an existing chat.

[HiCoffee](https://apps.apple.com/us/app/hicoffee-caffeine-tracker/id1507361706) prompted a closer look at the time between a drink and bedtime. [Gentler Streak](https://gentlerstories.com/gentlerstreak) inspired a quieter daily view. Demi pairs a movable drink time with three illustrated cups so the difference is visible before any log exists.

The frontend review used [Anthropic frontend-design](https://skills.sh/anthropics/skills/frontend-design) and [Vercel web-design-guidelines](https://skills.sh/vercel-labs/agent-skills/web-design-guidelines) as references. Neither is a runtime dependency. The original brief and visual system are preserved in [PRODUCT.md](../PRODUCT.md) and [the recorder archive](recorder-design.md). See [DESIGN.md](../DESIGN.md) for the current interface.

The second design pass used these references found through find-skills. The installation commands below are optional for developers who want to repeat the review. The app runs without them.

| Reference | Used for | Optional command |
| --- | --- | --- |
| [Mobile iOS Design](https://skills.sh/wshobson/agents/mobile-ios-design) | Touch targets, compact navigation and system sharing | `npx skills add wshobson/agents@mobile-ios-design` |
| [Color Palette](https://skills.sh/jezweb/claude-skills/color-palette) | Light and dark color roles, contrast | `npx skills add jezweb/claude-skills@color-palette` |
| [Impeccable](https://skills.sh/pbakaus/impeccable/impeccable) | Visual critique and hierarchy | `npx skills add pbakaus/impeccable@impeccable` |
| [Emil Design Engineering](https://skills.sh/emilkowalski/skills/emil-design-eng) | Button feedback, motion and easing | `npx skills add emilkowalski/skills@emil-design-eng` |
| [Literature review](https://skills.sh/k-dense-ai/scientific-agent-skills/literature-review) | Evidence selection and limitations | `npx skills add K-Dense-AI/scientific-agent-skills@literature-review` |
| [Scikit-learn](https://skills.sh/k-dense-ai/scientific-agent-skills/scikit-learn) | Validation order and data leakage | `npx skills add K-Dense-AI/scientific-agent-skills@scikit-learn` |

The classifier is written in TypeScript. See the companion evidence notes for the public health references and assumptions behind the estimates.

## First visit

[Frenzy’s launch](https://finance.yahoo.com/media-advertising/articles/social-media-platform-frenzy-promises-165000003.html) put invitations at the entrance to its social experience. Demi previews the experience first. Tap **Choose scarf** to try a color. On the last illustrated page, **Start with a friend** opens Friends. The scarf follows Miso into circle setup. The user decides whether to create a link. Solo use needs no invitation. A returning user can replay the welcome from Settings without resetting their diary.
