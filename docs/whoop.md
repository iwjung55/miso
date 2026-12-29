# Connecting WHOOP to Daymark

Daymark can import up to 14 completed main sleeps. The server looks back 15 days to cover overnight sleeps, and Daymark uses the last 14 local wake dates. The connection is optional and belongs to one browser. It works through the Daymark Node server. Static hosting and the offline diary can’t complete a WHOOP authorization or fetch new records.

## Configure the server

1. Register the app in the [WHOOP Developer Dashboard](https://developer-dashboard.whoop.com/). Enable sleep and recovery access. The authorization request includes only `read:sleep`, `read:recovery` and `offline`. The last scope lets Daymark refresh credentials without asking you to sign in for every sync. [WHOOP setup](https://developer.whoop.com/docs/developing/getting-started/) and [OAuth guide](https://developer.whoop.com/docs/developing/oauth/).
2. Register the exact callback URL. For an app at `https://rest.example.org/daymark/`, use `https://rest.example.org/daymark/api/whoop/callback`. For an app at the origin root, use `https://rest.example.org/api/whoop/callback`. Omit the hash route.
3. Provide the following environment variables to the Node process. Keep secrets out of the repository, browser bundle, Vite variables, and request logs.

| Variable | Value |
| --- | --- |
| `PUBLIC_ORIGIN` | Exact HTTPS origin, for example `https://rest.example.org`, without a trailing slash. `WHOOP_ORIGIN` can override it for this integration. |
| `BASE_PATH` | Same path during build and runtime, including both slashes. Defaults to `/`. |
| `WHOOP_CLIENT_ID` and `WHOOP_CLIENT_SECRET` | Credentials for the registered WHOOP app. |
| `WHOOP_ENCRYPTION_KEY` | Stable, random 32-byte key in standard base64. Generate once with `openssl rand -base64 32` and keep in a secret manager, separate from the database. |
| `WHOOP_DB` | Optional private persistent SQLite file. Defaults to `.daymark/whoop.db`. Keep it outside the web root and separate from `CIRCLE_DB`. |

Run `npm run build` and `npm start` with a supported Node version that includes `node:sqlite`. Use one Node process per database. Pending authorizations and concurrent refresh coordination live in that process. A restart during authorization requires starting the connection again. Completed connections survive restarts if the database and key persist.

Serve the app and both WHOOP routes through the same trusted HTTPS proxy. Keep the Node listener private. Preserve Host, Origin, cookies and the callback query string. Exclude callback URLs, query strings, request and response bodies, cookies and authorization headers from logs and traces. Disable caching for the API. Apply request limits at the proxy. Do not expose a Vite development server. Review the [WHOOP design and approval guidance](https://developer.whoop.com/docs/developing/design-guidelines/) before public distribution.

## Consent and data handling

Open Daymark’s health connections in the browser you plan to use. Choose WHOOP, review the permissions and authorize with WHOOP. Return to the same browser within ten minutes. A one-use state and a separate secure, HTTP-only cookie bind the callback to that browser. The app receives a success or error flag in the URL fragment. The provider tokens remain on the server.

The server reads the [WHOOP v2 collections](https://developer.whoop.com/api/) during sync. It joins recovery by sleep ID and sends just the sleep ID, wake time, minutes asleep and available sleep performance, sleep need and recovery to the requesting browser. Sleep duration sums light, slow-wave and REM stages. Sleep need includes WHOOP’s signed nap adjustment. Pending or unscorable sleeps and naps are skipped. Recovery may arrive later or be absent during calibration.

The server processes raw records in memory. Its database holds only a hashed browser identifier, an expiry and encrypted credentials. It uses AES-256-GCM with a fresh nonce per write. An operator with the key and database can decrypt the credentials. Restrict access and protect backups. The Friends database and profile recovery key cannot restore a WHOOP connection. Browser access expires after 90 days. The configured server periodically purges expired grants. Changing the encryption key makes existing grants unreadable, so disconnect before retiring a key.

## Disconnect and verify

Disconnect while online, before clearing cookies. The server removes its stored credentials and attempts to revoke access at WHOOP. An offline browser cannot complete remote revocation. If WHOOP is unavailable, the browser has lost its cookie, or the app cannot confirm revocation, remove Daymark’s access from WHOOP directly. Deleting the server connection leaves the original records in WHOOP intact.

Run `node_modules/.bin/vitest run server/whoop.test.mjs` to exercise the flow with a local HTTP server, temporary SQLite files and simulated WHOOP responses. No credentials or provider calls are needed. A live check requires a registered app, HTTPS and a consenting member. Confirm the correct browser returns connected, sync a known scored night, then disconnect and confirm a fresh sync requires authorization.
