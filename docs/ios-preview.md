# Test Demi privately on your iPhone

This preview runs from your Mac on trusted private Wi-Fi. It uses Safari and a file you choose. It does not install the native app or enable ongoing HealthKit access.

## Connect

1. Keep your Mac awake and join the same trusted private Wi-Fi on both devices. Avoid public networks and port forwarding. Open [the local pairing guide on your Mac](http://127.0.0.1:5188/). If it has expired, use the launcher supplied with the test build. From a clean source copy on a Mac with Node 24+, OpenSSL 3 and the Swift tools, run `npm ci` once and `npm run phone` to start each session.
2. The pairing page is visible on this Mac only. AirDrop **only Demi-preview.cer** from this page to your own iPhone. Do not transfer the private .daymark directory. This is optional and grants system-level trust if installed. If you do not want to change trust, use the Mac preview instead.
3. Verify the name and SHA-256 fingerprint in the iPhone profile details match those on this Mac before installing. Stop on any mismatch. Install under **Settings → General → VPN & Device Management** and enable only that certificate under **General → About → Certificate Trust Settings**. [Apple explains certificate trust](https://support.apple.com/en-us/102390).
4. Scan the private QR using Camera, then open Safari. Stop on any security warning. The link grants access to this preview during its eight-hour session. Never publish the code. Pair a second trusted device separately on the same network before sending a Friends invite. Each person needs their own Circle profile.
5. When done, close the preview, turn off trust and remove the test profile in **VPN & Device Management**. Stop the server with Control-C in its terminal or let it expire. Remove stale profiles if you repeat this test. The temporary issuer signs one local server certificate, then its signing key is discarded. Certificates expire after three days. The app can keep a cached local copy after server expiry.

## Test a real night

In Health, tap your picture → **Export All Health Data** → **Save to Files** → **On My iPhone**. The ZIP can include your entire health history. Keep it off shared drives and do not send it to anyone. [Apple’s export guide](https://support.apple.com/guide/iphone/iph5ede58c3d/ios) describes the export.

In Demi choose **Start my day → Import Apple Health → Import Apple Health data → Choose file**. Select the ZIP, then **Import sleep**. If needed, unzip in Files and pick export.xml. Check Recent mornings and the sleep goal. Return to Today. Miso’s pose and score should reflect that morning. A six-hour night against an eight-hour goal gives 75. The number describes duration alone. See [summary rules and size limits](health-files.md).

The import is processed locally and up to 14 days of summaries stay in memory. Reloading, iOS reclaiming the tab or Clear import discards them. A fresh export is required for a new night. Remove unwanted copies including in Recently Deleted. The app cannot remove files from Files for you.

## Data and access

Browser data belongs to the address, port and browser profile that opened it. A changed LAN address can look like a new diary. Back up the diary privately before changing Wi-Fi or clearing site data. Never share the JSON backup. A fresh QR is required each time the server restarts. If pairing fails, check the Mac is awake, that its Wi-Fi address has not changed and that client isolation is off on your own trusted network. Do not bypass a certificate warning.

The preview database for persistent profiles is `.daymark/phone/friends.db`. Delete the Circle profile from Friends → Profile while online before erasing the diary if you want both removed. Switched browsers can recover a profile with its saved key. Rooms expire and disappear on a server restart. To also remove the cached app, clear the specific site in Safari website data after taking any needed backups. This erases local records for that origin.
