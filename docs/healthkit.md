# Apple Health on iPhone

For a private Safari preview see [iPhone testing](ios-preview.md). Demi needs its signed iPhone app to read HealthKit. Safari, a Home Screen shortcut and an ordinary browser can’t read it. The app loads the real Demi web interface from **one dedicated HTTPS origin**. Use a host you control and trust with health information. All code served from that origin belongs to the same security boundary, even under a different path. Avoid shared hosting origins, user-uploaded scripts and third-party analytics. The app has its own website storage, separate from Safari.

## Build and connect

1. Build the current web app with Node 24, `npm ci` and `npm run build`. Serve `dist/` over HTTPS or use the Node server behind HTTPS for social features. A public deployment is optional.
2. Open [Daymark.xcodeproj](../ios/Daymark.xcodeproj) in full Xcode with an iOS SDK. In [Info.plist](../ios/Daymark/Info.plist) set **DaymarkURL** to the full app base URL, for example `https://rest.example.org/daymark/`. Include the trailing slash and use the same path as the build’s `BASE_PATH`. The empty default intentionally loads no site.
3. Select the Daymark target, choose a signing team and replace `org.example.daymark` with your own unique bundle identifier. Verify **Signing & Capabilities → HealthKit** is enabled for that App ID. Leave clinical records and background delivery off. Use a real iPhone on iOS 16 or later, enable Developer Mode if prompted and run the app. [Apple’s HealthKit setup guide](https://developer.apple.com/documentation/healthkit/setting-up-healthkit) covers hardware support and capabilities.
4. In **Sleep & recovery**, select **Connect** for Apple Health, confirm in the native alert and allow Sleep when iOS asks. Demi never requests write access. A watch or other sleep source must already be recording sleep in Health.
5. Reopen Demi after a sleep sync. Check the wake time and duration. For an additional check, leave Demi open while a new sleep sample arrives. Miso should update without a check-in. **Disconnect** stops the observer and forgets the app’s opt-in. Erasing the diary also asks the bridge to disconnect. Original readings stay in Health. Manage the separate system permission in the Health app.

## Private Wi-Fi testing

For Apple Health alone, serve the built files on a private network with a trusted certificate. For example, on a trusted Mac already running [Caddy](https://caddyserver.com/docs/automatic-https#local-https), use this Caddyfile with the Mac’s actual local hostname, LAN address and absolute path to `dist`. Build with the default `/` base.

```caddyfile
{
    auto_https disable_redirects
    skip_install_trust
}

https://my-mac.local:8443 {
    bind 192.168.1.20
    tls internal
    root * "/absolute/path/to/caffeine-tracker/dist"
    file_server
}
```

Run `caddy run --config /path/to/Caddyfile`. Keep the listener on trusted Wi-Fi with no internet port forwarding. Allow the iPhone through the Mac firewall. Only if you control this CA, securely transfer Caddy’s **public root certificate** to your test device, verify it and [enable trust in iOS](https://support.apple.com/en-us/102390). Keep the private key on the Mac. Remove the test profile after testing. Verify `https://my-mac.local:8443/` opens in iPhone Safari without any certificate warning, then set that exact URL in the app and rebuild. Allow local network access if prompted. Don’t use a plain HTTP address, disable certificate checks or point the app at Vite. For WHOOP, use a registered callback and [proxy the Node server](whoop.md) instead of serving static files.

## What moves between Health and Demi

- The app requests only Sleep Analysis after explicit confirmation. A completed authorization sheet means the integration was enabled. Apple keeps read permission private. A denial, revoked permission and no readable samples can all produce an empty list. Check Sleep access and the recording device if no nights appear. [HealthKit authorization](https://developer.apple.com/documentation/healthkit/authorizing-access-to-health-data)
- The query covers 14 local wake dates plus the prior day to capture the first overnight session. It selects only [asleep stages](https://developer.apple.com/documentation/healthkit/hkcategoryvaluesleepanalysis), merges overlapping intervals across devices and leaves gaps out of the duration. In-bed and awake samples don’t count. Gaps up to 90 minutes keep stages in one session. Daymark takes the longest session of at least three hours per local wake date. This heuristic can miss very short or split nights and mistake a long nap for main sleep. HealthKit has no universal nap flag. The wake time is the end of the last included sleep stage.
- The [WebKit reply handler](https://developer.apple.com/documentation/webkit/wkscriptmessagehandlerwithreply) accepts messages only from the main frame of the Daymark view, checking HTTPS, host and effective port. `status`, `connect` and `disconnect` return availability and connection flags. `sync` returns only a local date ID, end time in epoch milliseconds and rounded minutes asleep per night. Raw samples, device identifiers and stages stay out of the web interface. The native preference records only the enabled site. Daymark keeps summaries in memory and excludes them from friends and backups.
- Opening the app, foregrounding it and a visible [HealthKit observer](https://developer.apple.com/documentation/healthkit/hkobserverquery) refresh the readings. There is no closed-app polling. The separate WHOOP login view shares the cookie store for OAuth, has no HealthKit handler and limits navigation to the WHOOP sign-in and API hosts before returning to Daymark.

## Development checks

From the repository root, `ios/test.sh` runs synthetic interval and origin checks with the Swift command-line tools and validates the project and property lists. It reads no health data. With a Mac Catalyst SDK, `ios/test.sh --typecheck` also checks the Swift host against UIKit, WebKit and HealthKit. With full Xcode, compile without signing using

```sh
xcodebuild -project ios/Daymark.xcodeproj -scheme Daymark \
  -destination 'generic/platform=iOS' CODE_SIGNING_ALLOWED=NO build
```

On a signed device, also test canceling, denying access, connecting when Health is empty, returning from the background, disconnecting during a refresh and erasing the diary. Confirm that no prior readings reappear after relaunch.
