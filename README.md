# Demi

Look after Miso, grow a garden together and send him to visit friends. Your private caffeine and sleep diary influences his mood. Existing diaries use the same local database.

**[Test on your iPhone](docs/ios-preview.md)** · [Apple Health file import](docs/health-files.md) · [Friends and safety](docs/circle.md) · [App Store release plan](docs/app-store.md)

## Choose a build

The iPhone candidate and the browser preview share the diary, the wave prints and Miso. They have different storage and permission boundaries.

| | Private iPhone candidate | Browser preview |
|---|---|---|
| Sleep | Optional read-only Apple Health on a signed iPhone | Optional local Apple Health export |
| Friends | Offline visiting cards and up to six recent guests | Visiting cards plus the separate Circle and tea service |
| Storage | File protected by iOS, excluded from automatic backup | IndexedDB for this site and browser |
| Launch | `npm run ios:prepare` then [open in Xcode](docs/healthkit.md) | `npm run dev` or `npm run phone` |

In **Friends**, send a card with a scarf, a visiting name and a gift. Your name choice stays on the device. In the browser, choose **Have a six-digit visit code?** in Circle. Try `210003` for a cookie from Sora. Drag the yarn or tap **Yarn** for a round of catch. It counts toward the same daily play heart as Today. **Send Miso back** makes a two-cat portrait. The picture shows both visiting names, and the six digits invite only the sender’s cat. A code only describes an illustration. Anyone can replay it, and it grants no access to a friend or their data. Keep the online Circle server separate from the iPhone release.

## Try it locally

Use Node 24 and npm. From the project directory, run

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. For an eight-hour private iPhone test, run `npm run phone` on your Mac and open [the pairing panel](http://127.0.0.1:5188/) there. Use a consistent browser profile and address. Browser storage is separate for different hostnames and ports.

## A first morning

The first visit opens with a 14-second illustrated introduction. Tap **Skip intro** to choose a scarf or press **Start my day** at any time. With reduced motion enabled, use the three illustrated pages or play the film manually. Use **Settings → Watch intro** to replay it. On the third illustrated page, **Start with a friend** opens Friends without sending anything.

Fill the bowl, tap Miso and drag the yarn to his paw. Each action can restore one heart per day, up to three. A heart fades at the start of each tracking day. At zero he sleeps until you care for him again. His garden stays. A sleep check-in can also earn a heart, even after a rough night.

## Sleep and Miso

In Safari choose **Import** beside Sleep and select a ZIP or export.xml in **Sleep & recovery**. The local reader keeps up to 14 days of summaries in memory only. A reload discards the summaries. Keep the full file private. [Automatic HealthKit access](docs/healthkit.md) requires the signed iPhone target and permission to read Sleep. There is no background sync while closed. The WHOOP integration is disabled for this build.

Apple sleep is compared with your own goal, initially eight hours. The score is the percentage of the goal reached, rounded and capped at 100. It describes sleep duration alone. No sleep sample means no device score. Manual ratings stay separate.

Sleep changes Miso’s mood. With a sleep file he naps below 55 points or 70% sleep, plays from 80 points and otherwise stays calm. Your caffeine log can make him restless. The care streak includes days with a feeding, scratch, play session or sleep check-in. File-based sleep credits last only for the session. Without imported sleep the rest score averages rated mornings over the past week, excluding gaps. Rested counts as 100, So-so as 50 and Tired as 0.

Tap the estimate on Today to open the forecast. Drag the curve or use the arrow keys to inspect a time. The dotted comparison shows what would happen without the previewed cup. The time below target refers to the decline after absorption. On an empty day, Science labels the preview as an example.

When you have both sleep and caffeine records, **Patterns → Sleep** pairs your time asleep with the amount estimated at your planned bedtime. It compares the median duration on nights at or under your target with nights over it. Each group needs three logged nights from the same device. Missing logs and days with an estimated caffeine peak after scheduled bedtime stay out of the groups. The chart still shows your logs. A difference cannot identify a cause. There’s no reason to go above your target to complete a comparison.

## Daily tools

1. Optionally, under **Today**, set a goal and write why it matters if you like. Pick hours just for this goal, or keep your usual hours. **Tomorrow** lets you prepare the next day.
   - Set hours to see a countdown and a shaded interval on today’s caffeine chart. With the chart focused, use **Page Down** for the start and **Page Up** for the end.
   - The calendar button beside an upcoming or active goal previews a single event. Download the file and open it in your calendar. It uses **Focus time** unless you choose to include the goal title. People with access to that calendar may see the event. Later changes here won’t update it.
2. **Log drink** opens the picker. Tap a drink to record it, **Suggested** to browse categories or **Now** to change the date and time. Choose **Favorites** to pin up to six drinks in order. You can undo a change in the picker. On Today, **Preview** lets you compare full and half servings. Choose **Espresso → Half** and check the bedtime forecast. Only **Log 32 mg now** records it.
   - Press **A** from the page to open the picker. A recent log, correction or deletion can be undone with **⌘Z** or **Ctrl+Z**. Open **Edit** on a logged drink to correct its time, amount or name. **Half** and **Double** use the amount you started editing. **As logged** brings that amount back.
   - Try `half a latte`, `3/4 matcha` or `red bull 12 oz`. Tap a result to log the amount shown. If several match, use the arrow keys and Enter to choose. **Adjust serving** offers quarter, half, three-quarter, regular and double amounts. **Last serving** repeats a recent adjustment in one tap.
   - Typing `Station chai 42mg` in search opens an editable draft when you press Enter. Uncheck **Keep in my menu for next time** to log a one-off without adding a shortcut. **Calculate from label** handles per-serving and per-100 mL amounts.
   - Shortcuts use your previous choices at similar times if they have been more reliable than your usual favorites. Turn this off in Settings.
3. In **Science**, **Replay last drink** shows what could have changed with a half serving, an earlier serving or skipping it. **Compare a drink** previews the difference between having a serving and having nothing more. You can change size and timing without saving a drink.
4. **Check in** with your own assessment. Leave a next step to reopen as tomorrow’s draft. The share button opens a preview. Only the text you approve goes to the clipboard or system share sheet.
5. **Patterns** shows past goals and logged days in two-week groups. Complete an overdue check-in directly from the goal summary. Choose a night to add or remove an optional morning rating. Check **No caffeine that day** to confirm zero intake on a finished day. Gaps stay unknown. Adding a missed drink clears a conflicting confirmation. **Settings** links to schedule, weight, backups and the reasoning behind estimates.

## Explore a day

On an empty day, **Science** lets you choose an example from your six shortcuts and move its time. Tap **Timing** to see three cups that compare the caffeine in the serving with the estimated peak in your body and the amount at bedtime. The slider stops one hour before bedtime to keep the absorption phase visible. A recent drink from the previous day or a measurable carryover replaces the example with your own estimate.

Once you log a drink, **By drink** lets you move through the day and check which drinks contribute to the estimate. **Curve** shows the full tracking day. Drag along the line, use the arrow keys, or choose **Peak**. Open **5 h half-life** to try different rates and read about attention and sleep. The preview leaves your saved settings and intake alone.

## Meet Miso

Tap **New kitten** or the streak beneath Miso’s name to open his notebook, choose a scarf and revisit your days. Care actions, goals, sleep ratings and imported nights share one page per date. Only hands-on care grows the garden. Look for a sprout on day 1, flowers on day 3, a butterfly on day 7, a star on day 14 and a bird on day 30. Feeding, petting and play stay in this browser, are excluded from backups and disappear with **Erase personal data**.

Tap the sun or moon above the waves to change the light for this visit. It leaves the time, sleep data and Miso’s mood alone.

**Share Miso** uses that light for an illustrated postcard with your current garden, bowl and scarf. Pick a pose and write a note, then use **Save picture** or the phone’s share sheet. Your drinks, sleep, heart count and diary text stay private. You can also open **Send a visit** for your circle or start a tea break.

Turn on **Notebook → Let Miso roam** to let your cat wander inside the app. He walks past controls without blocking taps and respects reduced motion.

## Choosing a cup

Today shows an estimated amount at your next bedtime when your log contains a drink or earlier caffeine carries over. Tap the estimate for the forecast and cup timing. A limit warning stays visible even with the forecast closed. A draft uses the selected serving and leaves your diary unchanged. Demi also checks the serving size, time since the last drink, projected peak and daily limit. Tap the reading or open **Science** for the calculations.

## Friends in the browser

Open **Friends**, choose a nickname and scarf and save the recovery key in a password manager. Send a private, single-use link. Creating a new link replaces the previous one. Links last 24 hours and requests last seven days. Compare the six characters in a trusted conversation before accepting. Nicknames are unverified. Up to 12 friends and pending requests can share a circle. Each friendship stays until either person removes it or deletes their profile.

Send Miso over or take turns passing yarn. Each successful pass counts as playtime for your own Miso, limited to the same daily heart as playing at home. A visit waits until welcomed and appears when your friend opens the app online. Each direction allows one outstanding visit and at least a minute between sends. There are no push notifications. Check-ins let you say hello, call a tea break or wish someone good night. Choose one friend or all current friends. Presets and reactions expire in 24 hours. Circle never sends your rest score or care log.

Use your recovery key to move your circle to another phone. This signs out the previous browser and issues a replacement key. There is no help desk recovery. While signed in you can replace a lost key, sign out or delete your profile and its connections. Your local diary stays separate. Erasing the diary signs you out and leaves the server profile in place.

The Node server stores circle data in SQLite at `.daymark/circle.db` by default. Set `CIRCLE_DB` to a private, persistent path outside the web root. Restrict file access and encrypt the volume and backups. Never publish these files. The server can read social data. Temporary day rooms and tea breaks are independent and disappear on restart.

## Live tea for two in the browser

Run `npm run build` and `npm start` to use the built app at http://127.0.0.1:5190/. Development and preview servers also support the tea room. Rebuild after edits before inviting a second device.

1. On Today, choose **Share Miso → Start a tea break**. Choose an optional nickname and a scarf.
2. A localhost invitation works on this computer. For two devices, both people must open the same configured HTTPS deployment. The app never opens an extra listener on the local network.
3. Choose **Create invite**, copy the link and send it privately. Anyone with the link can claim the second seat for 15 minutes. Keep this tab open. The ten-minute break starts when the guest joins. Toast, send a heart or pass a cookie. Either person can end the break.

The tea break relay holds nicknames, scarves, presence, the latest gesture and room credentials in memory. It receives no logs, schedules, goals, weight or sleep ratings. A tab keeps its seat in session storage to survive a reload. Closing the tab can leave the seat occupied until expiry. Use **End break for both** to close it immediately while connected.

For remote visitors, set PUBLIC_ORIGIN to the exact HTTPS origin (e.g. https://rest.example.org with no trailing slash). Run npm start on loopback behind a trusted TLS proxy that accepts only the configured hostname, preserves Host and Origin, and blocks external access to the Node port. Serve the app, api/circle and api/tea under the same BASE_PATH. Terminate HTTP at the proxy, limit request rates by client, and exclude cookies and bodies from logs. The in-process limit counts one proxy as one client. Do not expose Vite. Static hosting supports the tracker and postcards only.

## Personal settings

Choose **Settings → Weight** to enter an optional body weight. Pick the unit first or paste a value such as `165 lbs` or `64,5 kg`. Switching units converts the display. **Clear** removes the saved value. The example uses your last drink today when available. **Reset to defaults** resets diary preferences. Manage sleep connections and your sleep goal separately under Sleep & recovery. Undo will keep any later edits if settings have changed in the meantime.

## Storage and privacy

Apple sleep stays on the device. File summaries go away on reload. Preferences and native sync authorization markers persist until cleared. Revoke OS access in Health. Circle posts are separate from the diary. A legacy temporary game permits opt-in sharing of a manual rating average only.

In a browser the diary uses IndexedDB on this device without analytics. The iPhone diary is stored in Application Support. Optional circle data is separate from backups. Existing Caffeine Recorder v1 exports remain readable. Export a JSON backup before clearing browser storage or moving devices. The file contains personal text, caffeine-free days, morning ratings, settings including optional body weight, visiting names and guest codes, and drink history in plain text. Store it privately.

In **Settings → Backups**, choose **Import backup** to review the saved date and counts before anything changes. **Import records** merges newer edits and missing records, including menu shortcuts. Previously deleted records can return. To move your schedule, favorites, weight and other preferences too, check **Use settings from the file**. Review the effect on weight and personalized picks before confirming. A file with only settings has its own **Restore settings** action. If another window changes preferences during that review, choose the file again.

Erasing the local data clears pending edits and undo actions in other windows of this app as they reconnect. Downloaded files and shared messages remain outside the app.

The model is intended as a planning aid for healthy adults. Caffeine content and individual responses vary. Its ranges cannot measure attention, predict sleep quality or provide medical advice. See **Settings → How estimates work** for assumptions.

## Verify changes

```sh
npm run typecheck
npm test
# For the native iPhone integration on a Mac
npm run ios:prepare
sh ios/test.sh --typecheck
sh ios/test.sh --webkit
npx playwright install webkit
npm run ios:smoke -- --capture
npm run store:kit
npm run store:smoke
# Browser checks
node scripts/evaluate-picks.mjs
npx playwright install chromium
npm run test:browser
```

The optional picker evaluation uses simulated histories and compares exact first-choice matches against frequency alone. With Chrome already installed, use `CHROME_CHANNEL=chrome npm run test:browser` in place of the last two commands. The browser suite builds the app, starts a temporary preview on port 4297 and runs against desktop and small touch layouts. It includes automated accessibility checks.

### Save a private review checkpoint

After the checks, refresh the test record in `docs/verification.md` with the actual results. Regenerate the review kit. The release check returns a nonzero exit code for open items, so inspect the report before proceeding.

```sh
npm run store:kit
node scripts/review.mjs > store-kit/Readiness.txt
cat store-kit/Readiness.txt
npm run store:kit
node scripts/store.mjs --check
python3 scripts/checkpoint.py Demi-private-01
```

Use a new name for each checkpoint. The second kit build adds the link to the new release report on a clean checkout. The checker verifies the current frontend, draft captures and thumbnails, generated support pages, listing and release report. It saves verified source and review archives, the expanded review kit and SHA-256 checksums under `../outputs/`. It skips the local diary, development environment, installed dependencies, signatures and browser test output. Keep this material private. The source includes the local iPhone HTML document and its configured public contact details, if any.

## Preview offline support

```sh
npm run build
npm run preview
```

Open the preview online once. Under **Settings → Backups**, look for **Ready offline in this browser**. Disconnect, reload and try logging a drink. If the browser lost some files, reconnect and choose **Retry offline setup**. Updates take effect the next time you open or reload the app. You can finish writing before you reload. Browser storage can still be cleared, so keep a personal backup.

The service worker runs in production builds on localhost or HTTPS. For a subdirectory, set the same trailing-slash base on both commands, for example `BASE_PATH=/caftracker/ npm run build` and `BASE_PATH=/caftracker/ npm run preview`. Keep this preview local until the release review is complete.

## Further reading

- [Design guide](DESIGN.md)
- [Product direction and sharing roadmap](docs/daymark.md)
- [Architecture and storage](docs/architecture.md)
- [Evidence and model limits](docs/evidence.md)
- [Original research notes](docs/research.md)
- [Focus timing brief](docs/superpowers/specs/2026-10-05-focus-timing-design.md)

## Before public release

Use `npm run store:kit` to produce the listing and support site in `store-kit/`. Open `store-kit/Start-here.html` locally to review the materials. Only the `site/` subdirectory is intended for eventual public hosting. The private preview leaves operator contact fields empty. Replace or verify the six WebKit draft screenshots on a signed build. No command here publishes the app.

Start with `npm run review` and the [App Store preparation guide](docs/app-store.md). Review the [six-part launch checklist](docs/launch-review.md) for social age screening, privacy, marketing, recurring payments and copyright.
