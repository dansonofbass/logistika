> Current live outcome: both real submission cases succeeded. See [LIVE_SUBMISSION_VERIFICATION.md](LIVE_SUBMISSION_VERIFICATION.md). Earlier failure/deployment observations below are historical.

# Verification status

Verified locally on December 5, 2026 with Node 24 and the locked npm dependencies.

| Check | Result |
| --- | --- |
| ESLint | Passed |
| TypeScript | Passed after the production build regenerated route types |
| Vitest | 115 tests passed across 8 files |
| Playwright Chromium | 34 tests passed |
| Next.js production build | Passed |
| Dependency audit | Zero reported vulnerabilities after upgrading sharp |
| Branding generation | Generated ICO and 16/32/48/180/192/512 PNG sizes from approved favicon |

Unit and integration coverage includes validation, Unicode quantities, phone/email/consent rejection, body limits, missing server configuration, explicit mock restrictions, invalid image content, persistence confirmation, and persisted-order behavior when email fails. The Apps Script suite uses mocked Google services to exercise secret rejection, idempotent retries, image reuse, partial child-write repair, formula protection, and notification recovery. It does not contact Google.

Slideshow tests use fake timers and image-loading mocks to verify 10-second transition starts, 2-second opacity transition styling, looping, mobile selection, reduced motion, a single image, unavailable-image skipping, hidden-tab pausing, and cleanup.

Browser coverage includes all four locale routes, Persian RTL on language change, product addition/removal and validation, back navigation, image preview preservation through locale switching, review and mocked confirmed submission, glass alpha/blur/opaque content, and no horizontal overflow at widths 320, 375, 430, 768, 1024, 1440, and 1920.

Desktop English and mobile Persian screenshots are included in this directory. The supplied desktop/mobile photography is now configured. Actual-device crossfade quality still requires owner acceptance. The portfolio CSS was inspected; a side-by-side browser comparison was not performed. Playwright ran Chromium, not Safari, Firefox, or physical mobile devices. A real camera capture was not tested.

## Existing production integration attempt

The existing deployment and credentials were retained. `.env.local` was created with the supplied endpoint and an empty secret field; the owner subsequently entered their existing secret. The file remains ignored. No secret was printed, hardcoded, or sent to the browser.

The server now forwards the exact nested production shape and validates actual image signatures/decoding before re-encoding. Added mock tests cover all four locales, JPEG/PNG/WebP, the exact field structure and lowercased enums, server-only secret injection, trusted/untrusted ContentService redirects, body replay prevention, redirect bounds, oversized/HTML responses, duplicate responses, notification failure after persistence, network/timeout retries, midnight-stable IDs, missing secrets, and redacted authentication errors. Browser tests additionally verify the identical submitted body is retried after failure and review editing is locked while the outcome is uncertain.

An actual browser-form submission with two clearly labeled synthetic test items and one image reached the Google deployment. The endpoint returned a 302 to `script.googleusercontent.com`; its ContentService response was HTTP 200 JSON with `ok: false`, no persistence confirmation, and the generic message **Could not process request. Retry with same order ID.** The local API correctly returned 502 and did not display success. No raw Google response was exposed to the browser.

The original attempted identifier was `LG-104B2FC8F22741EC8DB454E4598E0223`. A diagnostic revision also attempted `LG-20261205-104B2FC8F22741EC8DB454E4598E0223` after incorrectly inferring an ID-format error from the generic message. The subsequently supplied deployed source confirms both formats pass its ID validation; neither generic response establishes that the ID was the failure. Both attempted IDs are recorded locally for audit. The saved attempt is now explicitly pinned to its original ID; no further submission has been made after that recovery change.

The connected Drive search initially found a different same-named Sheet (`1zzw4YCkiuCtgWZq6iCY6va5ULYnNfrQ0Gbxu-PuD3oI`), whose first rows had headers only. The owner later confirmed that the actual deployed destination is `1mPpKl7JNwvogUOnUHx3wJCOsPcOkqNKV_X593kDfKPg`, matching CONFIG.SPREADSHEET_ID in their pasted script. A connector metadata read of the actual destination returned **403 PERMISSION_DENIED**. The earlier read therefore does not establish whether the actual destination contains any test rows, nor does connector denial alone prove that the script's executing account lacks access. No spreadsheet ID or permission was changed.

The pasted deployed doPost logs its actual exception with `console.error("Submission error: " + error.message)` and returns only a generic message. The mapped payload is consistent with its validation and saveImage contract. To identify the real cause, inspect that exact exception in Apps Script ? Executions. Possibilities such as missing Script Properties, sheet authorization, incorrect headers, or private-folder access must not be asserted as the cause without the log.

No confirmed Orders or OrderItems persistence, no confirmed Drive image, no confirmed owner notification, and no real duplicate response were obtained. The script's current source or its execution error is needed for further diagnosis. Browser/desktop access to Apps Script logs was unavailable in this environment. The local legacy Code.gs was not redeployed, and no new spreadsheet, secret, or provider was introduced. The live test marker is retained under ignored `test-results/google-live-attempt.json` for safe retry.

Google permissions, successful storage, actual quota behavior, owner inbox delivery, and Vercel deployment remain unverified. After the existing backend error is resolved, rerun the saved attempt and independently check the same order ID in the three tabs and owner inbox as described in GOOGLE_SETUP.md.


## Current real-submission repair

See [SUBMISSION_REPAIR.md](SUBMISSION_REPAIR.md) for the latest live result, corrected production code and required update of the same deployment. Older observations above are historical.
