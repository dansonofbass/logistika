# Review → Submit: verified live

Verified on **December 6, 2026 (Asia/Yerevan)** using the existing local website and existing Google deployment. The order-date segment is UTC and was preserved on retries.

## Actual results

| Case | Saved order ID | First response | Same-body replay | Notification |
| --- | --- | --- | --- | --- |
| One product, no image | LG-20261205-F3AC0D8FB5F24064B3332A78FEF07D0E | HTTP 200, ok=true, persisted=true, duplicate=false | HTTP 200, same ID, duplicate=true | Sent |
| One product, one image | LG-20261205-EE6DEB5C44294E9CB59669BDD49B53FF | HTTP 200, ok=true, persisted=true, duplicate=false | HTTP 200, same ID, duplicate=true | Sent |

The actual browser form was completed through Products → Delivery → Contact → Review → Submit. The API calls were real, not fulfilled with fake responses. The verification helper preserved each test's exact key, ID and payload. The animated confirmation displayed the returned saved reference in both cases. After the repository changes, both saved payloads were replayed once more and returned HTTP 200, persisted=true, duplicate=true and Sent. Those checks did not create replacement IDs or additional test orders.

## Persistence, images and email evidence

Authenticated backend persistence confirmation and subsequent duplicate responses establish that the backend can find the saved orders. Actual notification messages contain the correct target spreadsheet link and requested item details. The image-case email also contains a private Drive link for `logistika-test-reference.webp`, file ID `18nqHxmsNr6NfxAAYUyrBpgkJNpMz0tDc`.

Both notification emails were independently found and read in the connected recipient Gmail account. **Both landed in Spam**, so delivery to the account is verified, not placement in Inbox:

- [No-image notification](https://mail.google.com/mail/u/?authuser=danielfarahbakhshy%40gmail.com#all/1a247e6c2ce8fd17)
- [Image notification](https://mail.google.com/mail/u/?authuser=danielfarahbakhshy%40gmail.com#all/1a247e7731a05a0d)

Direct connector inspection of the correct spreadsheet returned 403. Direct retrieval of the private image returned 404 for the connected Drive account, which can represent missing access. Consequently, independent grid-cell reads and inspection of the private image bytes/folder membership were **not** verified. No permissions or sharing were changed to work around these limits. Image persistence is supported by the successful real upload response and the Drive link in the actual email, not a direct file read.

## Previous failure and fixes

Before any source edit in this run, the previously failing no-image payload, with the same preserved ID, succeeded against the existing endpoint. The owner reported fixing notification_status validation to include Pending, Sent, Failed and Sending. The supplied script writes Pending while committing the Orders row and Sending before email; a restrictive dropdown can reject those writes. The earlier deployed catch returned only a generic error, so its precise historical exception and whether the rejected operation was Pending or Sending were not captured. That distinction cannot be honestly reconstructed from the old 502 alone. This run did not change the dropdown or Google deployment.

The remaining repository problems were concrete:

1. `handleSubmit` had no invalid-submit callback, so a final Zod rejection could produce no visible message. A regression test reproduces this with an invalid internal UUID; the form now shows feedback and does not send an invalid request.
2. Every request failure used one generic customer message. The API now returns an allowlisted public category; the frontend displays localized, actionable feedback for invalid fields/images, excessive size, unavailable/busy service, timeout and unconfirmed persistence.
3. The adapter discarded recognized safe backend operation codes unless a particular optional version marker was present. It now retains allowlisted codes/stages independently of that marker while still suppressing raw exceptions and credentials.

The same request body and ID remain preserved after uncertain failures. Literal ok=true and persisted=true are still mandatory for success. Failed/Pending/Sending notifications do not turn confirmed storage into failure. Existing E.164 normalization, nested customer/delivery/items mapping, image validation/compression and trusted GET-only ContentService redirect handling remain in place.

## Modified files in this run

- `src/components/forms/RequestForm.tsx`
- `src/app/api/requests/route.ts`
- `src/lib/integrations/google-apps-script.ts`
- New `src/lib/validation/submission-errors.ts`
- `src/messages/en.json`, `fa.json`, `ru.json`, `hy.json`
- New `scripts/submission-messages.py`; translation preservation in `scripts/messages.py`
- `tests/integration/api.test.ts`, `tests/integration/google-production.test.ts`
- New `tests/unit/submission-errors.test.ts`, `tests/e2e/submission.spec.ts`
- Documentation updates linking this current report

No edits were made to the actual Google deployment, .env.local, API secret, Sheet ID, Drive folder, notification dropdown, contact numbers, design tokens, preloader or slideshow. **No Apps Script redeployment is required for these repository changes.**

## Checks

- TypeScript: passed
- ESLint: passed
- Vitest unit/integration: **115 tests passed across 8 files**
- Playwright Chromium: **34 tests passed**
- Next.js production build: passed

The live test records are clearly labeled synthetic requests and retained for audit. No customer data or test records were deleted. Secrets were never printed or sent to the browser.
