# Demi · iPhone release plan

**Status — private preview.** This is a working product name, proposed US adult audience and draft listing. No filing, trademark clearance, public site, enrollment, submission or approval has happened. The private test does not need an App Store listing. Keep the build private until the release owner has evidence for the checks below. Legal review should reflect the actual operator, geography, infrastructure and final binary.

## Proposed App Store Connect copy

| Field | Draft |
| --- | --- |
| Name | Demi: Caffeine & Sleep |
| Subtitle | Care for Miso with friends |
| Category | Health & Fitness |
| Keywords | coffee,espresso,tea,tracker,half life,rest,habit,log,bedtime,forecast,diary,sleep goal |
| Initial storefront | United States, English |
| Audience | Adults 18+. Complete the current rating questionnaire independently. Disclose social features, wellness topics and user content accurately. |
| Price | Free for this initial release. No subscription or ads. |

**Promotional text**

Feed Miso, grow his garden and send him to visit friends. See how your drinks and sleep shape his day, and share a picture without your health log.

**Description**

Care for Miso by filling his bowl, scratching his ears or playing with yarn. His garden grows each day you look after him. Send a postcard or take turns playing catch with a friend.

Log an espresso, enter a label amount or save a favorite drink. Follow the estimated caffeine left through the day. Compare different servings and times before deciding what to have.

Use a morning rating or choose to bring in Apple Health sleep. See the time you slept against your own goal. Once you have enough nights, compare sleep duration across different bedtime caffeine estimates. Miso, your cat, reacts as the day changes.

Keep your diary private. If you want company, invite a friend to a small circle. Send a visit, pass yarn or share a brief check-in that disappears after a day. Your Apple Health readings stay on your device.

Designed for adults. Estimates vary by person and serving. Sleep scores describe time asleep relative to your goal. Use these tools for personal reflection. They cannot measure clinical recovery, diagnose a condition or tell you how much caffeine is safe.

**Screenshot plan** — capture the actual signed app in each required device size, using only a fabricated diary. Show the Today forecast after logging, preview a half serving, show a sleep goal with its explanation, compare nights and send a cat visit. Exclude QR codes, credentials, real names and real health files. Use the private walkthrough only as a storyboard. Verify the released app still matches each claim.

## Operator and signing

- Reserve an available name and bundle ID, verify trademark and asset rights and enroll under the actual rights holder. Review whether this use of sensitive information calls for organizational submission with Apple before choosing a seller. See [guideline 5.1.1(ix)](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage) and [developer enrollment](https://developer.apple.com/help/account/membership/program-enrollment/).
- Complete agreements and configure a team, signing, a real identifier in both target configurations and read-only HealthKit capability. Use full Xcode with a supported iOS SDK. Check [current upload requirements](https://developer.apple.com/support/upcoming-requirements/) at archive time. The Mac Catalyst type check does not produce a signed iPhone archive.
- Set a stable, dedicated HTTPS origin you control in the internal DaymarkURL key. A QR, private IP, Vite server or temporary trust profile cannot be part of the release. Restrict the authorized origin to trusted first-party code. Keep the health bridge isolated. Test failure, update and offline behavior. Independently assess the web view against [minimum functionality and software rules](https://developer.apple.com/app-store/review/guidelines/#minimum-functionality). Prefer shipping versioned UI resources with the app and meaningful native functionality before review. A wrapper with a remote page carries review risk.
- Use the verified operator in VITE_OPERATOR_NAME. Use one working monitored inbox in VITE_SUPPORT_EMAIL, CIRCLE_SUPPORT_EMAIL and Info.plist SupportEmail. Keep secrets out of client variables. Replace private-test wording for the final audience. Publish readable, sign-in-free privacy, consumer health privacy, terms and support pages after authorization, and link them from the store and app. The current hash routes are private drafts. Test all pages and the email address from outside the network.
- Validate the archive, required-reason APIs, bundled dependencies, privacy report, tracking declaration and any export compliance answers for the final encryption implementation. Confirm data protection, backup exclusions, entitlement scope and network usage descriptions on real devices. Review [Apple’s health data rules](https://developer.apple.com/app-store/review/guidelines/#health-and-health-research), including the restriction on storing personal health information in iCloud. Check the diary database, browser caches, backups and export destinations specifically.

## Privacy worksheet for the released build

Treat this as a data inventory to reconcile with [App Store Connect privacy definitions](https://developer.apple.com/app-store/app-privacy-details/). Do not select “Data Not Collected” across the app. Audit actual hosting, logs, support providers and retention. A pseudonymous profile can still link records.

| Path | Where it goes | Proposed review |
| --- | --- | --- |
| Drinks, optional weight, goals, manual ratings, serving predictions | Browser database, user-directed exports or sharing | Local processing alone generally falls outside Apple’s collection definition. Verify backups, sharing options and the release binary. |
| Exported sleep and native Sleep | Local processing, up to 14 days of summaries in memory | No app upload, ads or Circle delivery. Check the HealthKit usage string, no write access and permission revocation. |
| Circle | Server stores nickname, scarf, profile ID, session and recovery verifiers, friends, visits and game state | Evaluate user IDs, name, contacts/social graph, user content and product interaction linked to a profile for app functionality. |
| Check-ins and reports | Chosen friends receive presets for up to 24 hours. Reports go to the operator for up to 30 days. | Evaluate content, interactions and support or safety records. Document the actual backups and deletion policy. |
| Tea and legacy yarn rooms | In-memory server rooms. A legacy yarn game permits an explicitly shared manual rating average and count. | Review optional health and interaction data even though rooms expire. Remove the legacy health-sharing path from a public build unless expressly cleared and covered by consent. |
| Network, safety and help | IP handling, adult eligibility, cookies, email and operational logs | Audit what leaves the device and persists, including third parties. Evaluate identifiers, support records and contact details. No tracking is intended. |

## Record the release decisions

Run `npm run review` with the intended configuration. This read-only check reports missing local inputs and exits nonzero while open. It cannot verify ownership, legal clearance, live URLs, human staffing or a working signed build. A release owner should keep evidence outside the repository. Supply PRIVACY_URL, HEALTH_PRIVACY_URL, TERMS_URL and SUPPORT_URL for published HTTPS pages. Set each review variable to `approved` only after its owner has verified the work.

- **REVIEW_RIGHTS** — verify seller status, naming, original artwork, font and dependency licenses, drink names, screenshots, accurate health claims, geography and age rating. Avoid implying endorsement by Apple or a drink manufacturer.
- **REVIEW_PRIVACY** — have counsel check coverage in each jurisdiction, consent, retention, rights and appeals, data processor contracts, backup deletion, child audience and incident duties. Review [Washington’s consumer health notice](https://app.leg.wa.gov/rcw/default.aspx?cite=19.373.020), [the FTC rule for covered health data breaches](https://www.ftc.gov/news-events/news/press-releases/2024/04/ftc-finalizes-changes-health-breach-notification-rule) and the [US review notes](launch-review.md). Do not assume HIPAA status. Designate an incident owner to contain exposure, preserve minimal evidence, review notification duties immediately and document remediation. Test deletion end to end, including backups and disconnected clients, against [Apple’s account deletion guidance](https://developer.apple.com/support/offering-account-deletion-in-your-app/).
- **REVIEW_MODERATION** — assign a monitored queue and backup reviewer, test reports, blocks, recovery, appeals, repeat abuse and escalation. Review urgent safety reports promptly and target initial triage within a day. See [Circle operations](circle.md) and [guideline 1.2](https://developer.apple.com/app-store/review/guidelines/#user-generated-content). Circle blocks do not protect temporary rooms. Cover every room with effective reporting and blocking or omit those rooms from the public release. Expand nickname filtering for launch languages. A client-side age answer can be bypassed.
- **REVIEW_DEVICE** — use two physical iPhones with a signed release candidate. Verify opt-in, denial, empty data, real sleep, disconnect and revoke, daylight saving, offline storage, export, erase, VoiceOver, Dynamic Type, Reduce Motion, URL handling, friend invites, recovery and deletion. Run `npm test`, `npm run test:browser`, `ios/test.sh --typecheck`, then full Xcode device and archive validation.
- **REVIEW_REVIEWER** — test the following reviewer workflow from a fresh install on an outside network, provide working access and public contact information, supply a review contact, validate metadata and submit only with explicit approval. Check [App Review completeness](https://developer.apple.com/app-store/review/guidelines/#app-completeness).

## Draft reviewer notes

The diary opens without registration. Choose a scarf, Start my day, press + and log an espresso. In Science use Replay and compare a half serving. In Sleep & recovery, read the calculation and choose whether to grant Sleep read access. Denial leaves manual logging available. The app reads sleep only to show duration, a goal percentage and local comparisons. There are no writes to Health.

For Friends, use two provided isolated adult review profiles on two devices or an approved demo mode. Send a visit and respond on the other phone. Verify a preset check-in, reaction, withdrawal and Block or report. Use Friends → Profile → Delete circle profile to delete the remote profile. Settings → Backups → Erase personal data clears the local diary separately. Explain any other enabled rooms and their moderation paths.

**Before submission** supply tested review access securely in App Store Connect, including a populated synthetic example for reviewers without sleep history. Do not rely on an expiring private invite or ask reviewers for their health export. The review environment and credentials have not been provisioned.
