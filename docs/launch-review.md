# Demi · US prelaunch review for the browser

This checklist covers the optional online Circle, web hosting and other browser features. The offline iPhone candidate has a [separate review and release checklist](app-store.md).

Scope covers the local web app, its Node server and the six concerns in the [reference Reel](https://www.instagram.com/reel/DdyqycEINNe/). This is a code review and operating checklist. The Reel’s penalty examples are unreliable as a forecast of liability. No filing, payment, publication or deployment was made.

## 1 · Who can connect

Demi's existing adult caffeine estimates informed the choice of an 18+ social policy. The diary has no signup. Friends, invite links, profile recovery, day rooms and tea breaks now ask for age in years before opening social forms on a new browser. The input is cleared after submission. The app remembers an affirmative flag locally or a retry time one day later. The server requires an affirmative boolean for profile creation, recovery and either room seat. It does not need a birthday or exact age. Signing out of a circle, deleting a profile or erasing app data clears the result.

A shared browser can retain another person's result. A user can misstate their age, clear storage or modify a request. This screen provides no identity assurance or parental consent. The local diary remains accessible. Preexisting sessions should be reviewed before enabling a shared server.

Before public release, have counsel evaluate the intended and actual audience, including the illustrated cat, rewards, marketing, and any data or persistent identifiers collected by hosting infrastructure before screening. A general-audience service with actual knowledge of under-13 use and a child-directed service have different obligations. A gate alone cannot resolve that classification. See the [FTC COPPA guidance](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions). Review the adult-only positioning and handling of health data in each launch jurisdiction.

## 2 · Fonts

DM Sans comes from a bundled Fontsource package. The production policy restricts fonts to the app origin. Keep the font licenses with redistributed assets and check that hosting templates never inject remote stylesheets.

## 3 · Session recording

No session recorder or analytics SDK was found. Replay in Science recalculates a drink scenario on the device. Production restricts scripts and network connections to the same origin. Check the actual host for injected scripts, proxy logs and monitoring before release. Keep request bodies, IP retention, cookies, recovery keys, invitation links and diary contents out of analytics. Publish an operator-specific privacy notice and a working deletion contact before launch. Distinguish local erasure from deleting a circle profile and address server backup retention.

## 4 · Marketing mail

The app has no mailing list, sender or promotional email. A person shares an invite using their own device. If marketing is added, require accurate sender information, truthful subjects, appropriate ad identification, a valid postal address, an easy unsubscribe method and a tested suppression list. Honor opt-outs within ten business days and keep the mechanism working for at least 30 days after sending. See the [FTC CAN-SPAM guide](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business).

## 5 · Renewals

There is no payment, subscription or renewal flow. Before enabling recurring billing, put price, frequency, any trial conversion date and amount, renewal terms and cancellation instructions beside the purchase control. Obtain affirmative consent, retain proof, send acknowledgments and required reminders, and test online cancellation end to end. Review the [California Attorney General’s guidance](https://oag.ca.gov/node/608083) and applicable laws in every market before accepting payment.

## 6 · Copyright and agent registration

The server accepts nicknames and limited social interactions. Postcard images and backup imports are processed locally. No hosted media upload or public feed was found. Have counsel assess whether the service needs a Section 512 strategy for existing user material or future uploads. Registration alone does not establish protection.

If the operator decides to seek the relevant protection, follow these steps.

1. Identify the actual legal operator, business address, app and domain aliases, and an authorized agent with a monitored contact address, phone and email. Review which fields will be public.
2. Check the [Copyright Office directory](https://www.copyright.gov/dmca-directory/) for an existing designation. An authorized representative can sign in or register, enter the provider, alternate names and agent details, then review and certify the filing.
3. Confirm the fee before paying. The [official FAQ](https://www.copyright.gov/dmca-directory/faq.html) lists $6 per designation, amendment or resubmission. Verify the directory entry, publish matching agent information in an accessible location, update changes promptly and renew before three years elapse.
4. Assign responsibility for notices, prompt removal or restriction where appropriate, user notification, counter-notices, restoration and documented handling of repeat infringement. Review [Section 512 requirements](https://www.copyright.gov/512/) with counsel, including standard technical measures.

## Recheck before release

Run `npm test` and `npm run test:browser` with the test browser installed. The circle tests check blocked links after reload, signup data and first-party fonts. Repeat the network review on the actual production origin before opening it to users. Review this checklist again when introducing external integrations, payments, marketing or uploads.
