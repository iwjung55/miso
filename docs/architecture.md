# Architecture

Demi uses a React and TypeScript app built with Vite. In browsers, Today, Science, Patterns and Settings share a snapshot backed by IndexedDB. Hash routes work offline. The diary has no remote sync, account requirement or analytics client. The optional Node server handles persistent friend profiles in SQLite and temporary rooms in memory. A separately configured WHOOP service handles OAuth and fetches private sleep summaries.

## The bundled iPhone target

The sections on IndexedDB, service workers, servers and Circle describe the browser. In iOS builds, `scripts/ios.mjs` compiles the app as one offline document with embedded fonts, ink prints and scripts. The content security policy pins the script hash and disallows network connections. Navigation is restricted to the bundled page. Selected external references open separately. The native bridge is limited to the main frame.

The [native diary adapter](../src/data/iosStorage.ts) serializes changes into an atomically replaced, protected file. Consent requires matching native and diary identifiers. An interrupted write leaves the sleep observer off. Apple Sleep summaries stay in memory. The [iPhone guide](healthkit.md) covers device tests, including lock, revoke and erase.

`src/lib/visit.ts` encodes a palette index, gift and local nickname choice in six digits with a check digit. The check detects entry mistakes and cannot authenticate the sender. Recipients can replay a card and delete it from their recent guests. A reply depicts both cats with fixed poses, but still encodes only the sender. A game of yarn uses the same local once-per-day play action as Today. There is no lookup, friend graph or message channel on iOS.

## How a screen is computed

1. `src/data/db.ts` owns IndexedDB. `src/data/store.ts` exposes a React subscription and actions. Writes prompt other windows on the same origin to refresh via BroadcastChannel when available.
2. `src/lib/time.ts` converts clock times and calendar dates into local tracking days. The default reset is 04:00. Shift by calendar date across daylight saving boundaries. The device's local timezone determines the displayed day. Updates align to the wall clock every 30 seconds and resynchronize on focus, visibility and page restoration. Foreground tabs can roll over without navigation. Browsers may defer timers in the background.
3. `src/metrics/caffeine/derive.ts` collects the day's drinks and up to three days of carryover. `model.ts` estimates active milligrams using absorption and elimination, and computes the latest time for a reference serving against bedtime.
4. `src/advice/profile.ts` determines hours, assumed or configured weight and limits. `focus.ts` samples the curve every five minutes, keeps runs of at least 15 minutes, and computes historical windows. The range is a heuristic.
5. `src/App.tsx` applies the current goal's optional hours to the plan. `src/advice/engine.ts` compares potential servings against having nothing more during the remaining hours before bedtime. This runs when the user opens Explore timing. A close tie favors the smaller drink, then earlier timing. Logging remains available even if a candidate fails a guard.
6. `src/lib/compare.ts` evaluates an extra serving on a fresh dose array. It never writes a drink. `src/components/RecorderChart.tsx` plots the result. History recomputes estimates when model settings change.
7. `src/lib/servings.ts` restricts automatic timing examples to recognizable beverages. All logged sources contribute to totals and residual estimates, including older tablet entries. `src/lib/replay.ts` changes exactly one serving in a simulation of the last logged beverage. The original arrays stay untouched.
8. `src/lib/picks.ts` replays prior choices to decide whether to promote one time-specific pick. Only exact menu choices from earlier tracking days enter the training set. Each drink must beat frequency on distinct days in a chronological replay. See `scripts/evaluate-picks.mjs` for the synthetic evaluation. The classifier is computed in memory from the log. The picker freezes its reference time on opening.
9. `src/rest.ts` links an optional morning answer to the previous tracking date. A timing median needs at least three distinct nights with both logs and that answer. Unlogged days stay unknown unless the user confirms zero intake.
10. `src/freeDays.ts` represents a finished caffeine-free day as a date and its original time interval. The daily average and limit count accept the confirmation only while both local boundaries match. Changing the time zone or reset can exclude a confirmation until reviewed. It never enters the dose model, personalized ranking or last-drink median.
11. `src/lib/horizon.ts` calculates the forward curve with and without a draft serving. `projectedPeak` in the caffeine model finds the upcoming maximum independently of the plotting interval. The full-day Science chart also includes this point, and can show an earlier peak if it was higher.
12. `src/advice/nextCup.ts` uses the reference serving or active preview to evaluate the cutoff. The recheck time respects the spacing rule and rising levels. These messages and the unsaved curve are separate from the three Today readings.

The trend and sleep-duration comparisons use full precision and skip days when a serving would peak after the planned bedtime. Display rounding and the choice to exclude these days never change the underlying log. Clock labels refresh when the app resumes in a new time zone.

## Drink search and serving sizes

The shelf combines up to six ordered favorites with automatic suggestions and menu defaults. Pins never change the comparison scenarios. An IndexedDB transaction checks that the previous order still matches and every new ID is in the current menu. It changes only the pinned IDs. Undo uses the same check. The optional settings field `pinnedDrinks` travels with a settings restore. A records-only import leaves the current selection alone.

`src/lib/drinkSearch.ts` indexes the preset menu locally. Complete sizes and units such as 12 oz filter the list. They never set milligrams. A portion prefix scales the existing serving once, then rounds to a whole milligram. An explicit total parsed by `src/lib/drinkText.ts` opens a custom draft. Exact custom names take precedence over prefix parsing. Multiple matches require a choice. The picker and correction form use the same relative size controls, based on the menu amount or the original log respectively. A validated custom order and its optional shortcut share a single write transaction. The app checks the latest menu by trimmed, case-insensitive name and exact milligrams. Concurrent matching orders share one shortcut. A one-off stays in the log without a menu ID, so the ranking algorithm ignores it.

`src/lib/servings.ts` resolves one optional repeat button from the last 14 days of logs. It uses the latest record per drink ID, skips removed or renamed items and shows the most recent adjustment that still applies. This button uses the selected time. Repeating it keeps the original menu ID and the exact logged amount. No new database records are needed to track preferences.

## Goal times and calendars

`src/lib/goalTime.ts` resolves optional hours against the goal’s local tracking date. The editor, countdown, chart and calendar preview share that interval. A missing spring hour requires a new selection. A repeated autumn hour uses the first occurrence. The editor reports elapsed time across a change of UTC offset. If a change to the schedule makes saved hours invalid, the app offers a review and suppresses timing suggestions for that goal.

`src/lib/calendar.ts` takes only two UTC instants and the previewed title. It escapes calendar text and folds lines by UTF-8 byte length. Each download creates a new, independent event without alarms or recipients. `GoalCalendar.tsx` creates a local blob URL for the file and revokes it after download starts. A change to the saved goal in another window dismisses the old preview. There is no calendar permission, automatic import or sync.

## Persistent records

The existing v1 database remains compatible. The entries store holds a UUID, metric, UTC start time, optional end time, timezone, canonical value, versioned payload and timestamps. The compound index is `[metric, startAt]`. A drink owns its label and amount, so changing a preset leaves old logs intact.

The key-value store holds settings, custom drinks and goals keyed by local tracking date. A goal can include private text, hours, an outcome, reflection and a next step. Morning ratings are also keyed by date and kept separately. Editing or clearing a rating checks its original value and edit timestamp inside the transaction to catch stale tabs even if cross-tab notifications fail. Read-modify-write operations on these collections run within a transaction. Clearing personal records invalidates pending UI state, including undo. Goal editors pin a calendar key on opening. Changing the reset time or crossing into the next day leaves the draft on its selected date. The write transaction checks the expected snapshot, including new days and same-timestamp edits. A conflict preserves the draft for review. Deleting the goal in another window blocks a stale save. Hard deletes have no tombstone.

Time fields and sliders show pending input immediately and retire each patch when its IndexedDB write finishes. Discrete choices such as opting out of personalization and the chart use committed settings. A reset and its undo compare the full set of preferences against what was shown, under the same write lock. An intervening change prevents replacement. Neither operation replaces the browser’s notice and backup timestamps. A weight entry rounds to the nearest tenth of the entered unit. Pounds convert to kilograms with four decimal places to preserve the displayed number across unit changes and backup restores. No extra weight field is stored.

A full erase clears both stores and writes a fresh random reset token in that transaction. The token contains no personal data and stays out of backups. Legacy stores start without a token. Store operations compare the token under the write lock, including imports that capture it before reading a file. A mismatch cancels the operation and refreshes the window. Refreshes on broadcast, restored pages and visibility changes read entries and preferences together. A different token also closes drafts and drops undo state. This covers windows running this version of the app even if the broadcast never arrived.

Corrections, removals and Undo compare the saved drink with the version the person saw in one IndexedDB transaction. Corrections and restores advance the edit timestamp, so an old Undo cannot remove a newer version. A rename drops the link to the original preset for shortcut ranking. Only the latest explicit drink deletion across windows is undoable. The deleted drink stays in memory in the originating window. A random, single-use value in the key-value store contains no drink details or record ID. Erasing data clears it, so a suspended window cannot restore a deletion even before it receives the broadcast.

`src/data/backup.ts` validates JSON and reconstructs known fields. The optional `freeDays` collection merges by date. Backfills, edits, undo and import invalidate conflicting confirmations inside the transaction. Deleting a drink cannot manufacture a confirmed zero. A backup without goals, confirmations or morning answers is valid. Export reads one transaction. Import merges entries by id and goals and ratings by date, preferring newer edit timestamps. Existing custom drinks win by id. Repeated IDs and dates in a file count once for each collection. The newest valid version of a log, goal, morning answer or zero-day confirmation wins. New menu shortcuts count toward the import receipt.

`prepareImport` reads the file once. It returns summary counts and an apply function that retains the validated records and the original reset guard. The review does not render private notes, goal text or the actual weight. Importing records keeps this browser’s settings unless the person explicitly chooses to replace them. A settings-only backup requires a separate confirmation. Before the first write, a settings restore compares the preferences from the start of review to those in the transaction. A mismatch cancels the whole merge. Local notice and export timestamps stay on this device. A restore can recreate deleted records. Backups are plain text.

## Private sleep sync

The [iPhone shell](healthkit.md) exposes a read-only Sleep bridge to a trusted main frame. It groups overlapping sleep intervals before returning minutes and wake time. [Safari import](health-files.md) extracts sleep in a dedicated worker without posting the file. The deferred [WHOOP service](whoop.md) is disabled in this build. Its implementation uses a short-lived OAuth state, an HttpOnly session cookie and a separate encrypted token store. It links Recovery to the main sleep by its provider ID. Requests bypass the offline cache.

`src/health/useHealth.ts` requires a local opt-in in addition to provider authorization. It refreshes on open, foreground return, reconnection, a 15-minute visible interval and native sleep changes. An opt-in identifier guards against a late response after erase or disconnect. A pending unlink survives offline erasure. The next online session retries it.

`src/health/model.ts` whitelists summary fields and picks one source per local wake date for up to 14 mornings. Live Apple readings take priority over Apple file summaries on matching dates. Calendar dates pair with the preceding evening independently of the caffeine reset. The latest reading drives Today and Miso. Patterns averages available synced nights separately from diary ratings. Only manual diary data enters the social or backup paths.

## Miso’s notebook

The local IndexedDB key `miso-care` contains only dates and true flags for feed, pet and play. Writes use the same transactional erase guard as diary updates. `src/lib/care.ts` derives hearts and streaks across local day boundaries, treating a recorded night as a bonus the next morning. The circle’s successful yarn turn calls the same local play action. Neither friend IDs nor health values enter this record. It is excluded from backups and cleared by erasure.

`src/lib/miso.ts` derives one page per date from care, goals and sleep. Imported sleep is transient. Only hands-on care advances the garden. `Postcard.tsx` receives the scarf, garden age and bowl state. It uses a chosen pose and note to paint a local PNG. Save and native sharing use the preview file. A pending redraw disables export of the previous draft. Closing the composer discards the draft and releases the preview URL.

## Persistent friends

`server/circle.mjs` uses [Node SQLite](https://nodejs.org/api/sqlite.html) for optional profiles, pending requests, mutual connections and interactions. The inviter confirms a request after comparing the last six characters of the shared pairing ID with the intended friend. Each operation checks session and membership. Profile deletion cascades to connections and moves. Preset check-ins and reactions expire after 24 hours. The Circle service refuses score snapshots. See [Circle operations](circle.md). The operator sees social data.

The server stores SHA-256 digests of random session, invite and recovery secrets. A one-year HttpOnly SameSite=Strict session cookie uses Secure and the __Host- prefix on HTTPS. The local profile ID alone grants no access. Recovery rotates both keys and invalidates outstanding invitation links. Each profile has one active browser session. See [OWASP session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) and the README for hosting precautions.

## Optional live visits

`src/components/TeaBreak.tsx` keeps the invitation in the hash fragment and a separate seat credential in session storage. A guest explicitly joins before any nickname or scarf is sent. The same-origin endpoint handles JSON POST requests. Polling pauses when the room ends. The service worker leaves POST requests alone.

`server/tea.mjs` uses an in-memory map and a fixed set of scarf and gesture names. The first guest claims the only free seat. An unused invitation lasts 15 minutes. The room ends ten minutes after joining or when either seat leaves. A gesture is visible for 4.5 seconds and a seat appears away after 20 seconds of silence. Restarting the server clears temporary rooms.

The built-in relay requires an exact browser origin and Host on loopback or a matching PUBLIC_ORIGIN with HTTPS. It rejects cross-site requests, old LAN sharing flags and oversized JSON. One Node process stores room state and bounds request rates per socket address. The trusted reverse proxy must handle TLS, per-client throttling and log redaction. See the [OWASP header guidance](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html) and [origin checks](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).

Temporary day-room invitations last 24 hours from creation. The first person with the link may take the guest seat. A nickname does not verify identity. A shared snapshot contains the score and count and may reveal a rating, especially when based on one morning. Hiding it cannot undo prior viewing. The app has no end-to-end encryption. The server sees room content. Browser data and exported backups require a trusted browser profile and device.

## Privacy and offline use

The production CSP restricts network connections to the app origin. Fonts and artwork are bundled. `src/components/Goals.tsx` constructs an explicit text preview for clipboard or native sharing. No backup or personal record is passed to either API.

`vite.config.ts` generates a scoped service worker from `sw/sw.template.js`. Each release includes SHA-256 integrity metadata for its HTML, JavaScript, CSS, bundled fonts and their licenses, illustrations, icons and web manifest. Installation verifies the files in one cache batch. A missing script served as fallback HTML fails the batch even with a 200 response. Serve the build without rewriting the HTML or assets. The development server does not install a worker.

Once installed, navigations to the app root and `index.html` prefer the cached shell. No launch parameters are saved. Updates claim open clients without forcing a reload. The previous release remains available for outstanding asset requests. Cleanup only targets Demi versions under this scope. Erasing personal data keeps these static files.

**Settings → Backups** asks the active worker to check its list of cached URLs. A retry can reinstall missing files while online. Readiness describes the current browser cache at the time of the check. The browser can still evict data. A JSON backup is separate. The release tests simulate a Wi-Fi sign-in page, an incomplete deployment, a successful update with a live goal draft, offline reload, cache loss and blocked worker access.

The browser may evict site data even if the app requested persistence. Use exports to move data or recover it. Separate origins and browser profiles have independent storage.

## Extending the model

`src/metrics/registry.ts` defines validation and aggregation. Its tests exercise quantity, interval and scale metrics. A new metric needs a definition, payload validator, storage and backup handling, UI and tests. Keep user-reported outcomes separate from inferred states. See [product direction](daymark.md) before adding any data collection or network feature.
