# Demi 1.0 · iPhone release review

**Private candidate. Submission blocked.** The proposed storefront is US English, Health & Fitness, for adults 18+. The seller, name, identifier registration, price and storefront still need owner confirmation. No public release, deployment, upload or approval is implied by this review.

## Executive summary

- Log a drink, explore the caffeine curve and compare the estimate with morning check-ins or optional Apple Health sleep. Care for Miso and host a cat for tea between entries.
- The iPhone app packages its own interface. It has no app networking, online profiles, live rooms, messaging, WHOOP or Health ZIP importer. The web app and private Circle server are separate products for review purposes. Opening references, email and share destinations hands control to other apps.
- **Blocker** — This Mac has Command Line Tools only. A signed iPhone build and validation remain outstanding.
- **Blocker** — The verified operator, public notices and a reachable support contact are missing.
- **High risk** — A native device run must confirm sleep permissions, backup exclusions, file sharing and the bundled WebKit experience.
- **Fast wins** — Configure the public contact once, rebuild the iPhone bundle and support site together, then rehearse the single-device review path with code `000000`.

## Risk register

| Priority | Area | Finding | Why review might fail | Evidence | Action | Effort | Confidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P0 blocker | Technical | Signing and archive unverified | No installable release candidate | `ios/Daymark.xcodeproj`, missing team and iPhoneOS SDK | Confirm registered ID, enable HealthKit, sign and validate Release | M | High |
| P0 blocker | Privacy | Operator, live pages and inbox unverified | Missing policies or contact information | `VITE_OPERATOR_NAME`, `VITE_SUPPORT_EMAIL`, `VITE_SUPPORT_URL` | Configure, rebuild and independently verify public pages and contact | M | High |
| P1 high | Privacy | Device storage and disclosure audit pending | Health data in a backup, export or log could contradict the policy | `DiaryFile.write`, `SharedFile.stage`, `PrivacyInfo.xcprivacy` | Inspect archive, device backups, temporary files and privacy report | M | High |
| P1 high | UX | Native behavior unverified | A broken first run or thin web wrapper risks rejection | `DaymarkBrowser.loadHome`, `HealthBridge`, `src/data/iosStorage.ts` | Rehearse cold launch, persistence, denied permissions and native sharing offline | M | High |
| P2 medium | Content | Claims and captures need final comparison | Screenshots or scoring language may suggest live visits or clinical measurements | `store/metadata.json`, `DayCurve.tsx`, `SleepComparison.tsx` | Match final screens and methodology, remove pricing or unsupported claims | S | High |

## Detailed findings

### Privacy and data handling

The native view uses a nonpersistent WebKit store. The app writes one protected diary file under Application Support and marks its parent directory for backup exclusion. Confirm those attributes after repeated edits and a relaunch. Health information in iCloud or a mismatch with the listing would be material. Review the final build under [Apple’s health data rules](https://developer.apple.com/app-store/review/guidelines/#health-and-health-research).

| Path | Expected behavior | Verify on the candidate |
| --- | --- | --- |
| Drinks, custom entries, goals, notes, optional weight, ratings, preferences and recent guest codes | Local diary | Lock the phone, check the app switcher, restart, erase, restart again. Inspect backup contents and diagnostic logs. |
| HealthKit Sleep | Up to 14 wake dates of summaries in memory. Connection preference in UserDefaults | Compare with test records, disconnect, revoke in Health and reopen. Check for stale readings, raw samples and exported summaries. |
| JSON backup | User-directed, unencrypted copy can include private notes, weight, manual ratings and saved visits | Inspect the actual file, restore a synthetic diary and test a damaged file. Check that no HealthKit samples or summaries appear. |
| Goal check-in | Text preview with optional goal title | Check the title starts unchecked. Inspect copied or shared text for private notes, times and diary entries. |
| Calendar, postcard and visiting card | Reviewed title and times, illustrated note, or scarf, gift, chosen visiting name and digits respectively | Inspect each file, cancel and complete shares. Check temporary files after force quit and restart. Delete exported copies separately. |
| Support and reference links | User-initiated external handoff | Confirm destination and absence of automatic attachments or diary parameters. Audit the operator’s support and hosting practices. |

**Privacy label draft** — Local processing alone falls outside Apple’s definition of collection. Consider *Data Not Collected* only after checking the shipped app, every dependency and any information the operator or partners receive, including support submissions. Assess optional disclosure exceptions individually. The manifest declares no tracking, no collected data types and an app-specific UserDefaults reason. Reconcile it with Xcode’s privacy report and the [App Privacy definitions](https://developer.apple.com/app-store/app-privacy-details/) and [required-reason API guidance](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api).

### Permissions and entitlements

`SleepConnection.connect` requests Sleep Analysis reads and no writes. `Info.plist` explains sleep duration and wake time. Confirm no launch prompt, test cancellation, denial, no recordings and successful reads, then disconnect. An empty result alone cannot establish whether a person denied access. Test the add-only Photos purpose string when choosing Save Image. Verify the app never requests broad Photos, Calendar, local network or contacts access.

### Monetization and accounts

No account, sign-in wall, subscription, payment or restore flow is intended in the native target. Verify all features from a clean installation without credentials. Leave App Review sign-in unchecked if confirmed. Erasing local data must remove saved visits and disconnect sleep. It cannot remove files already shared or the original Health records.

### Content and external links

Friends decodes six digits locally. There is no hosted feed, user search or live session. Postcards can contain user-entered text that leaves through the chosen share destination. Verify the app cannot exchange arbitrary messages through the code. Reassess [user-generated content rules](https://developer.apple.com/app-store/review/guidelines/#user-generated-content) before adding hosted interactions. Test support with and without a mail app. Open citations in the external browser and check licenses offline.

### Technical stability and reviewability

`DaymarkSite.contains` restricts navigation to the bundled document. A stale bundle or missing native handler could still break logging. Check airplane-mode launch, updates, saved data after WebKit restarts, low storage and foregrounding. Monitor the app for unexpected network traffic. Demonstrate the native diary, HealthKit and share sheet alongside interactive previews and Miso. Apple assesses [minimum functionality](https://developer.apple.com/app-store/review/guidelines/#minimum-functionality) in the shipped experience.

The bedtime curve is a model. The sleep score compares duration with a goal. Verify the in-app sources, disclaimers, optional weight input and serving-size examples. Avoid clinical or safe-dose claims. Check that the comparison waits for three qualifying nights on each side of the target within the two-week window, as implemented in `src/health/comparison.ts`. See [physical harm and medical claims](https://developer.apple.com/app-store/review/guidelines/#physical-harm).

### Drink and sleep claims

The preset menu omits caffeine tablets. Retained entries still count toward the diary and estimates. Automated examples use recognized drinks. Verify that restoring historical logs cannot turn a tablet or supplement into a suggested dose. Review [Apple’s physical harm guidance](https://developer.apple.com/app-store/review/guidelines/#physical-harm) and the [DailyMed caffeine tablet label](https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=4bd13171-78a7-44bb-a6d6-94c6de1f945d) before expanding scope.

Review serving warnings against [EFSA’s caffeine assessment](https://www.efsa.europa.eu/en/topics/topic/caffeine). These planning limits cannot establish a safe personal amount. A drink may peak after bed. Those days stay visible and are omitted from the comparison groups. Check that the Apple sleep score describes duration against a chosen goal and that Miso’s mood is clearly a game mechanic.

## Reviewer experience checklist

All device checks below remain unverified until repeated on a signed build. Record model, OS, build number, date and result.

- [ ] Install on a clean iPhone. Launch in airplane mode, skip the intro and reach Today without credentials, payment or permission prompts.
- [ ] Preview a drink in Science with an empty diary. Log Espresso, relaunch, replay a pre-bedtime entry at half size and confirm the original is unchanged.
- [ ] Enter `000000` in Friends, tap Invite in, offer Sora a cookie and roll the yarn. Tap Send Miso back, confirm both cats are pictured, then return to All visits and remove Sora from Recent guests. Test incomplete digits and share cancellation.
- [ ] Verify manual check-ins, Sleep access cases above, time-zone changes, a daylight-saving transition and an overnight bedtime.
- [ ] Test VoiceOver, larger text, Reduce Motion, keyboard dismissal, rotation and a small display. Fix any clipped or inaccessible controls.
- [ ] Open every policy, Help, licenses and a research link. Test all four exports, backup import and erasure. Purchase and restore are inapplicable.

## Draft App Review Notes

Use the `reviewNotes` field in `store/metadata.json` after checking labels against the signed build. The local kit includes the same text in `Listing.txt`. A short version follows.

> Demi works offline on one iPhone. No account, purchase or Health access is required. Tap Start my day, fill Miso’s bowl and open Science for an example. Tap + and log Espresso. In Science, Replay lets you try Half for a drink logged before bedtime.
>
> Open Friends, enter 000000 and tap Invite in for a local tea visit. There is no live connection. Settings → Sleep & recovery → Connect optionally reads Sleep from Apple Health for duration comparisons and Miso’s mood. Disconnect on the same screen. Settings contains privacy and help links. Under Backups you can export the diary or erase it locally.

## Next pass and release checklist

1. **Prepare locally.** Set `VITE_OPERATOR_NAME`, `VITE_SUPPORT_EMAIL` and `VITE_SUPPORT_URL` in the release environment. These are public values. The last is the HTTPS base of the support site. Keep credentials and review evidence outside client variables. Run the following from the project root with dependencies installed.

   ```sh
   npm run typecheck
   npm test
   npm run ios:prepare
   ios/test.sh --typecheck
   ios/test.sh --webkit
   npx playwright install webkit
   npm run ios:smoke -- --capture
   npm run store:kit
   npm run store:smoke
   npm run review
   ```

   The review checks that the packaged frontend matches the source, artwork, public contact settings and dependency lockfile. It checks the size and recorded file hash of each WebKit screenshot draft and thumbnail against `store-kit/Captures.json`, along with the bundled document hash. Before packaging a private checkpoint, `node scripts/store.mjs --check` verifies all 18 generated pages, assets and review files against the current inputs. Keep final signed-device screenshots separate from these drafts. The four in-app notices and generated pages share `src/release/notices.json`. Rebuild both after editing that file. The Swift check uses Mac Catalyst for type checking. The macOS WebKit smoke test simulates Health access. The device SDK, iPhone testing and a signed archive are separate checks. `npm run review` reads local inputs and returns nonzero for open items. It cannot prove ownership, publication, network isolation, archival success or Apple approval.

2. **Record evidence.** For this candidate only, set each corresponding environment variable to `approved` after completing the work. Remove stale approvals when the candidate changes. These five checks are local project controls.

| Variable | Evidence to retain privately |
| --- | --- |
| `REVIEW_RIGHTS` | Verify enrollment and whether [the legal entity guidance](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage) applies. Confirm rights to the title, artwork, fonts, drink references and dependencies. Check agreements, seller, copyright, SKU, registered identifier and HealthKit capability. The project ID is provisional. |
| `REVIEW_PRIVACY` | Complete the data audit above and review consent, retention, rights requests, age, geography and incident handling with the operator. On authorization publish only `store-kit/site/`. Verify the support base and its `privacy/`, `consumer-health/` and `terms/` pages from an outside connection without sign-in. Confirm current contact details and an operational inbox. Enter the base as Support URL and its `privacy/` page as [Privacy Policy URL](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information/). |
| `REVIEW_DEVICE` | Complete the reviewer checklist on physical iPhones covering iOS 16 and the current iOS version. Save evidence with synthetic data only. |
| `REVIEW_ARCHIVE` | Set the signing team and registered ID in both target configurations. In `ios/Daymark.xcodeproj`, select Demi and a generic iOS device, archive Release and inspect entitlements, privacy report, icon, Web resources and licenses. Validate the signed archive in Organizer. Recheck [Apple’s current SDK floor](https://developer.apple.com/support/upcoming-requirements/) and [export compliance](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance/) for the actual dependencies and system encryption. |
| `REVIEW_REVIEWER` | Check [listing fields and review contact](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/), price, territories and [age questionnaire](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/). Disclose wellness content and use the higher age override if required for the adult audience. Check screenshot guidance below. Rehearse the notes and confirm a reachable private review contact with name, email and phone. |

3. **Replace or verify draft captures.** Show Today with Miso, a logged caffeine curve, a half-serving replay, the sleep goal and an offline visit. Match the final build using synthetic examples. Check every visible label for pricing, real personal information, placeholder text and misleading claims. Use [accepted iPhone dimensions](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) such as 1320 × 2868 portrait. Follow [accurate metadata guidance](https://developer.apple.com/app-store/review/guidelines/#accurate-metadata).
4. **Recheck the exact candidate.** Run `npm run review` again. Retain the matching build number, archive and screenshots. Keep the app private until the owner authorizes any external action. The local commands do not upload or submit.
