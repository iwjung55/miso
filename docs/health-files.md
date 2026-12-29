# Import sleep from Apple Health on iPhone

Use this for a one-time reading in Safari. It works without a signed iPhone app. For automatic updates see [HealthKit setup](healthkit.md).

1. In Health, open Summary and tap your photo or initials. Choose **Export All Health Data** and save the ZIP to Files. [Apple’s export guide](https://support.apple.com/guide/iphone/iph5ede58c3d/ios) describes the XML export.
2. In Demi, open **Sleep & recovery** → **Import Apple Health data** → **Choose file**. Pick that ZIP or its extracted `export.xml`.
3. Review the file name and tap **Import sleep**. Keep the page open. **Cancel** or closing the import panel stops the read. A failed replacement leaves the previous summary intact.
4. Check the wake times under **Recent mornings**. Use **Clear import** or reload the page to forget the summaries.

The export includes your entire health history. Save it under **On My iPhone** to keep it out of cloud storage. Delete the ZIP and any extracted files from Files and Recently Deleted when you no longer need them. Clearing the import in Demi leaves those original files untouched.

## How the reading works

A local worker scans the selected XML in chunks and returns only the source, wake time and rounded minutes asleep. The app never uploads the export or writes its summaries to the diary, backups or friend activity. The browser may load the worker script from the app origin.

The calculation follows [the native sleep rules](../ios/Daymark/SleepNights.swift). It uses each timestamp’s numeric offset, merges overlapping asleep stages and excludes awake and in-bed time. A break of up to 90 minutes keeps stages in the same session without adding sleep minutes. The longest session of at least three hours per local wake date counts, across the latest 14 days including today. The wake time is the end of the last included stage. Short or split sleep may be missed and a long nap may count. Synced readings take priority on dates present in both sources.

## If the import fails

- In Files, tap the ZIP to expand it. Pick `export.xml` from the Apple Health folder. Skip `export_cda.xml`. If a file lives in cloud storage, let it finish downloading before you try again.
- Use a complete UTF-8 export with recent sleep recorded in Health. A file containing only in-bed or awake recordings cannot supply a sleep duration.
- The reader accepts a ZIP up to 2 GiB with up to 50,000 entries and an 8 MiB directory. It requires a single unencrypted `export.xml`, up to 4 GiB. The same XML size limit applies to extracted files. It limits each record’s opening tag to 64 KiB and recent sleep samples to 100,000. For a larger XML file use the signed HealthKit app.

The automated checks use synthetic records. Run `npm test -- src/health/files` and `npm run test:browser -- e2e/healthFiles.pw.ts`.
