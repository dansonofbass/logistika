# Existing production Google integration

The existing Google backend is working and live submissions are verified. Keep the current deployment, Script Properties, credentials, Sheet, folder and notification dropdown unchanged. No Apps Script redeployment is required for the latest frontend/API feedback changes. See [LIVE_SUBMISSION_VERIFICATION.md](LIVE_SUBMISSION_VERIFICATION.md) for the current results; SUBMISSION_REPAIR.md records the earlier historical handoff.

## Local configuration

The existing `.env.local` is ignored by Git and must remain private. It contains these server-only variables:

```dotenv
GOOGLE_APPS_SCRIPT_URL=
GOOGLE_APPS_SCRIPT_SECRET=
```

The owner-provided `/exec` URL has been placed in `.env.local`; the secret field was left empty for the owner to enter the **existing** secret. Do not overwrite a configured `.env.local` with `.env.example`, change the URL, or generate replacement credentials. The example file contains empty placeholders only. Next.js loads the values on the server. Restart the local server after editing them if it has not reloaded automatically.

The existing Apps Script continues to read its spreadsheet ID, private upload folder, and notification email from its own Script Properties. Next.js neither changes these properties nor chooses a notification recipient.

## Contract and persistence

The browser posts the existing form shape to `POST /api/requests`. The server validates the payload and images, then maps it to:

```text
secret                        Injected on the server only
orderId                       LG-YYYYMMDD- + random UUID without hyphens, uppercase
locale, consent
customer                      name, businessName, email, phone, preferredContact
delivery                      country, city, address, requestedDate, urgency
notes
items[]                       name, quantity, unit, notes, images[]
items[].images[]              filename, mimeType, base64
```

Preferred contact and urgency are lowercased. Optional Telegram usernames are preserved in the order notes. Images are decoded, checked against actual signatures/MIME, resized to at most 1400px, stripped of metadata by re-encoding, and forwarded as WebP. Each decoded forwarded image is below 2 MiB. The current client compression and schema are deliberately stricter. Both incoming and forwarded JSON are capped at 3,000,000 bytes. Product/image associations remain intact.

For new submissions, the random client UUID and UTC orderDate captured once when the form starts determine the order ID. An explicitly preserved, validated original orderId takes precedence; it must match the same random key. The server does not regenerate the date during retries or depend on local memory or a separate storage provider. Retrying the same key therefore derives the same ID even on another server instance or day. After an uncertain response the browser retains the identical submitted body and locks review editing; **Retry same request** sends that body again. A confirmed local validation/configuration failure unlocks editing. Refreshing the browser loses this in-memory attempt, so check Sheets before re-entering an uncertain request after a refresh.

The server POSTs only to the configured HTTPS `script.google.com/macros/s/.../exec` URL with automatic redirects disabled. A maximum of two 302/303 redirects may be followed, only to HTTPS `script.googleusercontent.com/macros/echo`, and only as GET requests **without the original body or secret**. Other hosts, ports, user information, paths, HTTP downgrades, and 307/308 body-replay redirects are rejected. One 45-second timeout covers the Google interaction, and response JSON is capped at 64 KiB.

Success requires literal `ok: true`, literal `persisted: true`, and an order ID matching the submitted ID. A failed or unknown notification status does not undo confirmed persistence or prompt creation of another order. The deployed backend owns private Drive storage, duplicate detection, recovery of partial writes, and email retries. The server adapter cannot independently guarantee these deployed implementation details; verify them live.

## Verification

First run the mocked suite and checks:

```sh
npm run test
npm run lint
npm run typecheck
npm run build
```

Then, with the existing secret configured and the local server running at `http://localhost:3000`, run:

```sh
npm run verify:google
```

This is an explicit **live** test. It uses the actual browser form and real API, submits a clearly labeled `LOGISTIKA INTEGRATION TEST — DO NOT FULFILL` request with two items and one synthetic image, and invokes the backend's existing owner email notification. It does not call Google directly from the browser or send any credentials to the browser.

The attempt is saved before sending to ignored `.local-verification/google-single.json`; rerunning the command reuses the same key and body. A successful run also retries the identical body once and requires the backend to report the same order ID and `duplicate: true`. Do not delete the marker or create a new key while the result is uncertain. The script does not print secrets, raw upstream error responses, or redirect tokens.

Independently verify the resulting order ID in the **existing** spreadsheet:

1. Exactly one Orders row with the test ID, customer marker, locale, consent, urgency, and notification status.
2. Exactly two OrderItems rows with the same ID and correct indices/quantities/units.
3. Exactly one OrderImages row linked to item 1, with a Drive file ID and WebP MIME.
4. Open the private image while signed into the owner account. Confirm an unrelated account has no access; never make it public to complete a test.
5. Verify the owner's inbox contains the notification for that ID, if the inbox is accessible. `notificationStatus: Sent` reports MailApp acceptance, not independent confirmation of inbox delivery.
6. Confirm the retry did not add more order, item, or image rows. A notification failure after persistence must remain a saved order; use the existing backend's retry process.

Do not claim independent Sheets, Drive, or inbox verification based only on an API success response.

## Failure meanings

| HTTP status | Meaning and action |
| --- | --- |
| 400 / 413 / 415 | Invalid fields/images, oversized JSON, or wrong content type; correct before retrying |
| 503 | Missing or invalid server configuration; enter the existing values, do not generate replacements |
| 502 | Google network/response/redirect/persistence confirmation problem; outcome may be uncertain, retry the identical request |
| 504 | Google timed out; outcome may be uncertain, retry the identical request |

Upstream messages and credentials are not reflected in API errors. If Google redirects to sign-in or returns HTML, check the **existing** deployment access and authorization with its owner. Do not substitute another deployment. If the deployed backend reports a field error, reconcile against its documented nested contract before changing infrastructure.
