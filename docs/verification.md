# Demi 1.0 · Private verification record

December 28, 2026. US English iPhone candidate, with a separate web preview. No distribution, submission or operator approval.

| Check | Result | Scope |
| --- | --- | --- |
| TypeScript and production build | Passed | Vite web build |
| Automated unit and integration tests | 303 passed in 45 files | Includes estimates, drink search, serving calculations, history, privacy, visits and consent handling |
| Chrome browser suite | 172 passed, 6 skipped | Desktop and small touch layouts. The six checks require the disabled WHOOP feature. |
| iPhone web content | Passed | WebKit and Chrome at 320, 390 and 440 CSS pixels with simulated bridges. No outbound HTTP or HTTPS request in the exercised flow. Automated axe scans ran in Chrome. |
| Private Safari preview | Passed with WebKit | Eight import, offline and diary checks plus four visit and keyboard checks at 320 and 390 pixels. The compiled server ran on loopback. The operating system, TLS setup and physical iPhone were outside this check. |
| Sleep comparisons | Passed | Eligibility and local time tests in seven time zones. The archive distinguishes missing days, confirmed caffeine-free days, late peaks, conflicting bedtimes and clock changes. |
| Clean rebuild | Passed | A fresh install from the lockfile with install scripts disabled reproduced the web build and iPhone web document byte for byte. All 303 tests passed again. A second install succeeded offline with the refreshed npm cache. |
| Local review integrity | Passed in scratch | Changing a generated page, listing, draft, thumbnail or icon blocked the revised checkpoint. The check covers 18 generated files and 12 image hashes. |
| Native logic | Passed on Mac | Swift checks and type checking via the Mac Catalyst SDK, including interrupted opt-in, local storage and erase |
| Bundled document in WKWebView | Passed on repeat, unresolved intermittent failure | Production message bridge with a temporary diary, synthetic sleep, simulated consent and share sheets. One intermittent failure is described below. |
| Support site and review folder | Passed | Local links, images and layout with WebKit and Chrome at 320 and 1200 pixels. Automated accessibility checks in Chrome. |
| December 27 contact rehearsal | Passed in a disposable copy | A reserved example domain failed the release check. A changed frontend input invalidated the earlier bundle. No real address or inbox was used. |
| December 27 runtime package audit | No known advisories reported | npm audit --omit=dev at test time. This is a dependency check, not a security certification. |
| Release review | 19 checks passed, 15 open | Several open checks refer to the same missing operator, inbox and URLs. See Readiness.txt in the kit. |

The six 1320 × 2868 WebKit captures use fictional records. The Apple Health example uses a simulated night. Compare them to a signed build on an iPhone before treating them as store assets.

## Intermittent failures to watch

One packaged WebKit run reported a non-finite value without a stack trace. Another run stayed at the invitation form after entering a code. We reproduced a separate focus problem when returning to that form and removed the delayed focus change. The regression test now retains the cursor and submits the new code. Three additional 390-pixel runs passed after the fix. These results do not establish the cause of either original error. The harness now checks the field value before submitting and records the screen and error location when available.

One macOS WKWebView run showed the unlock-and-retry message after a simulated cancellation followed by approval. The expected empty-sleep state did not appear. The same bundle then passed 30 consecutive runs of the standard harness. The cause is unknown. Check cancellation, retry, app switching, protected storage, permission changes and a fresh install on a signed iPhone before release. The offline browser checks separately verified recovery after a synthetic pairing was interrupted.

The revised build distinguishes failed connection checks, authorization requests, local saves, sleep reads, stop requests and outstanding disconnects. The packaged browser harness injects each failure at 390 pixels, then checks recovery. No real sleep samples, accounts or permissions are involved. A failed query clears the previous reading and no longer suggests that the person recorded no sleep. A failed attempt to stop sync warns that sync may still be on. The signed iPhone checks above remain open.

## Still unverified

- Full Xcode compilation with the iPhoneOS SDK, team, identifier, entitlements and signed archive validation.
- Consent prompts, real HealthKit observations, lock and unlock, restoration, accessibility with VoiceOver, system sharing and backup behavior on an iPhone.
- Seller and rights, support operations, public URLs, privacy and age declarations, legal review, final App Store Connect information and review acceptance.

## Repeating the checks

Use README.md, docs/healthkit.md and docs/app-store.md in the source project. Run the local release check again after any change. Never send this entire review folder to a public host.
