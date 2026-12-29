# Demi Circle

Circle is optional. The diary can be used without a social account. Tea rooms use a separate service and their own sharing controls. Neither surface has a public timeline.

## Audience and activity

1. Create an adult profile using a nickname and scarf. Store the recovery key privately. A new key invalidates the old key. Moving the profile signs out the previous browser and revokes open invites.
2. Send an invite to one person. A request discloses each participant’s nickname and scarf to the other. Verify the six matching characters over a trusted channel before accepting. A pending request grants no access to check-ins, visits or reactions.
3. Choose all current friends or a single friend. **Say hi**, **Tea break** and **Good night** share one preset and its server timestamp. Each profile can have six live posts. No diary events, sleep data, scores, private notes or files go to this stream.
4. Only the author can see who received a check-in and who reacted. The heart and wave buttons replace each other. Tap the selected reaction again to remove it. A new friendship never grants access to earlier posts.
5. Use the trash button to withdraw one post or use **Profile → Erase my check-ins and reactions**. Removing a friend clears that connection’s visits, game and deliveries on both sides. Other recipients keep their own copies of shared posts. A disconnected device can show old information until it reconnects. Recipients can independently retain screenshots.

The main client polls every three seconds while Circle is visible and every fifteen seconds elsewhere in the foreground. It sends no push notifications. There is one active browser session per profile. Two friends on two devices can interact. The same account does not stay active on both.

## Data lifetime

| Record | Removal |
| --- | --- |
| Single-use invite | First successful request, replacement, revocation, recovery, profile deletion or 24 hours |
| Pending connection | Acceptance, withdrawal, decline, block, either profile deletion or seven days |
| Friendship, latest visit and yarn progress | Removal, block or deletion of either account |
| Check-in, audience and reactions | 24 hours from posting or earlier withdrawal. Ending a connection deletes the corresponding delivery and reaction. Losing the last delivery deletes the post. |
| Block | Unblock or deletion of either account. The nickname is captured at block time. Unblocking never restores a friendship. |
| Report | Dismissal, deletion of either profile or 30 days from submission, whichever comes first |
| Profile and recovery credential | **Profile → Delete circle profile** or operator removal. Signing out, clearing browser data and session expiry do not delete a profile. |

The in-app deletion confirmation removes the remote Circle profile and linked records in a transaction. The local diary stays intact. Browser sign-out and local erasure alone cannot remove remote records. A lost session and lost recovery key require operator support with a documented identity verification process. Never ask someone to send their recovery key.

Upgrading adds tables without dropping existing records. The persistent service rejects the retired score and manual check-in actions. It omits legacy snapshots from responses immediately and scrubs them on their existing 24-hour schedule. New databases have no score columns. Keep the same database path across upgrades and update clients alongside the server.

The server filters expired posts and requests at read time. The existing relay initializes SQLite lazily, runs cleanup every five seconds once initialized and sweeps before writes. Physical cleanup depends on service uptime. Run an independent retention job if service traffic or uptime is intermittent. The operator must define backup expiry and prevent restored backups from reviving deleted data. SQLite and host backups are readable to authorized operators.

## Reports and operations

**Block or report** works on both pending requests and accepted friendships. Blocking removes the pair immediately. A blocked pair cannot reconnect in either direction, including after recovery. This restriction applies to those two Circle profiles. It cannot prevent replacement accounts or independent tea-room links.

**Report and block** queues the reason, reported nickname, both internal profile IDs, time and a random report ID in SQLite. No diary, device logs or free-form message is included. Only a person with local database access can review reports. The normal web API has no moderation endpoint.

Set `CIRCLE_DB` to the private, persistent database path for both the service and review utility. Set `CIRCLE_SUPPORT_EMAIL` to a monitored public address to display it under Profile and reporting controls. Restart the service after changing this value. The UI does not invent a fallback address.

From an authorized operator terminal with `CIRCLE_DB` already set, run these commands individually as appropriate.

```sh
node server/circle-review.mjs list
node server/circle-review.mjs dismiss REPORT_ID
node server/circle-review.mjs remove-profile REPORT_ID
```

The list shows open reports oldest first, with the nickname at report time, reason, creation time in Unix milliseconds and number of open reports against that profile. Review the context, including possible impersonation and mistaken reports. Dismissal deletes only the report. **Remove-profile permanently deletes the reported account and linked records.** Review the report ID before acting. Do not send the output to general logs.

Before launch, assign human reviewers, monitor the queue, define response and escalation times, provide a public support channel for signed-out users and test it end to end. The utility neither alerts staff nor contacts reporters. The nickname filter covers limited vocabulary, can miss abuse across languages and can reject legitimate names. Review it against the release languages. Assess the separate tea-room experience as well. See [Apple’s user-generated content guidance](https://developer.apple.com/app-store/review/guidelines/#user-generated-content) and [in-app account deletion guidance](https://developer.apple.com/support/offering-account-deletion-in-your-app/).
