# Apple Health on iPhone

The signed Demi app runs offline and can read Sleep after you opt in. Its diary is separate from the [Safari preview](ios-preview.md). Safari supports a [manual file import](health-files.md). The iPhone app uses HealthKit directly. No network, pairing code or account is needed.

## Build and connect

1. From the project root, run `npm ci` and `npm run ios:prepare`. The second command builds `ios/Daymark/Web/index.html`. Repeat it after changing frontend code, artwork or the public contact settings in the [release guide](app-store.md).
2. Open [Daymark.xcodeproj](../ios/Daymark.xcodeproj) in full Xcode. Choose the **Demi** target and scheme. Confirm the registered App ID for both configurations. The proposed identifier is `com.isaacjung.demi`. Choose your signing team and enable **HealthKit** for the App ID. Leave clinical records and background delivery off. [Apple’s HealthKit setup guide](https://developer.apple.com/documentation/healthkit/setting-up-healthkit)
3. Run on a signed iPhone with iOS 16 or later. Check that the app works in airplane mode from first launch. Complete the introduction, preview a drink and log it. Relaunch to verify the diary persists.
4. In **Sleep & recovery**, tap **Connect** next to Apple Health, confirm in Demi and allow Sleep when iOS asks. An iPhone, watch or other source must already have recorded sleep in Apple Health. Demi requests no write access.
5. Compare the summary with recorded sleep. Try **Disconnect** and relaunch to confirm the reading disappears. Disconnect stops Demi’s observer and clears its opt-in. You can revoke system permission separately in Health. Your original records stay in Health.

An empty result can mean there are no qualifying nights, that access was declined or that only part of the history is available. Apple keeps the read permission decision private. A completed authorization request cannot confirm read access. [HealthKit authorization](https://developer.apple.com/documentation/healthkit/authorizing-access-to-health-data)

## What the app reads and stores

- The query covers 14 local wake dates and includes the preceding day to catch overnight sleep. It selects [asleep stages](https://developer.apple.com/documentation/healthkit/hkcategoryvaluesleepanalysis) and merges overlaps across devices. Gaps of up to 90 minutes join stages without adding sleep time. Demi keeps the longest session of at least three hours per wake date. This can miss short or split nights and count a long nap. Wake time is the end of the final included stage.
- The app refreshes when brought to the foreground and when a visible HealthKit observer reports changes. Demi stops the observer when inactive and discards any sleep query that crossed a lock or app switch. The app switcher gets a privacy cover. If iOS reclaims the web process while the app is inactive, Demi waits for the next foreground session to reopen the protected diary.
- The [native message handler](../ios/Daymark/HealthBridge.swift) accepts calls from the bundled document’s main frame. It passes only local date IDs, wake time in epoch milliseconds and rounded minutes asleep to the interface. Sleep readings stay in memory. Native confirmation stays pending in memory until the diary saves a fresh connection ID. Only a matching ID in the diary and in private app preferences enables the observer and sleep queries. A failed save or an interrupted opt-in leaves sync off. If the IDs differ or an older build saved only a flag, reconnect in Sleep & recovery. Erasing the diary clears the pairing even if a disconnect was interrupted.
- The interface uses a nonpersistent WebKit store. [DiaryFile.swift](../ios/Daymark/DiaryFile.swift) saves the diary atomically under Application Support with complete file protection and marks its directory for backup exclusion. The web view can read only its packaged HTML file. Research links and the configured support email open externally. WebKit link previews are disabled. A failed load or an empty app screen after startup offers a native retry without deleting the diary.
- Exported JSON may contain weight, manual ratings, notes and saved visit codes. It excludes HealthKit readings and connection state. Anyone with the exported file can read it. Save it somewhere private and delete copies separately. Native validation rejects backups containing sleep duration, wake time or a connection object. Share sheets use protected temporary files. Demi cleans up after completion or cancellation and on the next launch after a forced quit.

## Local checks

From the repository root on a Mac, build the frontend before running the WebKit check.

```sh
npm run ios:prepare
sh ios/test.sh --typecheck
sh ios/test.sh --webkit
npm test -- src/data
```

The Swift tests cover interval merging, daylight saving time, navigation restrictions, repeated writes, backup exclusion, invalid replacements, interrupted opt-ins, mismatched consent, erase and export validation. The type check uses the iPhoneOS SDK when available and reports a Mac Catalyst fallback otherwise.

The macOS WebKit test runs the packaged file against the production message handler, consent and storage code. It uses a temporary diary, synthetic sleep data and stand-ins for native sheets. It checks cancellation, an empty result, observer updates, interruption during a query, a fresh app launch with a saved connection, the visit image, backup contents, temporary file cleanup and erase. It never reads your Health data or sends files.

## Verify the iPhone product

With full Xcode selected, run these from the repository root. The first command builds an unsigned Release for a generic iPhone in a temporary directory. It fails if the iPhoneOS SDK is missing. The second command inspects an existing, locally signed archive. Replace the sample path with the actual archive path.

```sh
sh ios/test.sh --release
sh ios/test.sh --archive "/path/to/Demi.xcarchive"
```

Both commands inspect the arm64 executable, built app identity and version, launch configuration, icon metadata, permission descriptions and privacy manifest. They compare the packaged HTML and licenses byte for byte with this candidate. Run `npm run review` separately to check that the local HTML matches the frontend inputs. Archive inspection also verifies the code signature and checks the signed team, app identifier and HealthKit entitlement. A development signature needs another check after distribution signing. Neither command uploads anything or verifies the provisioning profile with Apple.

On a signed iPhone, test cancel, denial, no data, a new sleep recording while open, disconnect during sync, app switching, permission revocation, erase and relaunch. Test actual share destinations, inspect an exported JSON file and verify file protection and backup exclusion after repeated edits. Check VoiceOver navigation and the privacy cover with the phone locked. Validate the signed archive in Organizer and follow the [release checklist](app-store.md) before distribution.
