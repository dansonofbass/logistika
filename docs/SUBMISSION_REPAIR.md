> Historical handoff. The live flow is now verified; see [LIVE_SUBMISSION_VERIFICATION.md](LIVE_SUBMISSION_VERIFICATION.md). Do not treat the old redeployment request below as a current requirement.

# Real submission repair

## Observed live behavior

The real browser Submit button sent a single-product, **no-image** POST to `/api/requests`. It left loading and retained the form after HTTP **502**. The saved ID is `LG-20261205-F3AC0D8FB5F24064B3332A78FEF07D0E`. The existing URL and secret were retained; mock mode is off.

An authenticated read-only probe returned `BACKEND_UNSPECIFIED`, stage `unknown`, version `unversioned`. The current Google catch hides the precise exception. No Sheet-ID, order-ID or permission hypothesis is asserted as the exact live cause.

The correct Sheet is `1mPpKl7JNwvogUOnUHx3wJCOsPcOkqNKV_X593kDfKPg`. Its connector metadata read returned **403 PERMISSION_DENIED**, so independent row/image verification is unavailable here. This does not prove the script's executing account lacks permission.

## Prepared repair

`google-apps-script/Code.gs` now contains a complete corrected implementation of the owner's **nested production contract** and correct existing Sheet ID. Existing API_SECRET, UPLOAD_FOLDER_ID and NOTIFICATION_EMAIL properties remain the source of configuration. No replacement spreadsheet, secret, deployment URL or provider was created.

Two concrete dependencies in the supplied source were repaired: notification/folder properties no longer block every order before processing, and no-image orders do not open Drive. A notification failure is recorded after storage, without turning a saved order into a customer-facing failure. Tests demonstrate these repairs but do not identify which exception the current unversioned deployment encountered.

Additional repairs include exact-operation error codes, private-folder checks without permission changes, stable IDs, partial-child-write repair, image filename reuse, notification retries, E.164 phone normalization, and safe server logs containing only allowlisted code/stage/version/order-reference fields. Raw exceptions, payloads and secrets are not exposed. The original layout and strict success checks are retained.

## Required update of the same deployment

Local source edits cannot change a deployed Google program; no working Apps Script editor/deployment tool is available in this environment.

1. Paste `google-apps-script/Code.gs` into **Code.gs in the existing project**.
2. Keep the existing properties, folder, recipient and spreadsheet.
3. Deploy → **Manage deployments** → Edit the **existing Web App** → **New version** → Deploy.
4. Keep the existing `/exec` URL. Do not create a new deployment or secret.

Saving source alone leaves the old `/exec` code active. The corrected deployment returns version `LG_BACKEND_20261205_2`.

## Verification after deployment

```sh
npm run diagnose:google
npm run verify:google -- --case=single
npm run verify:google -- --case=multiple
npm run verify:google -- --case=image
```

The diagnostic is authenticated and read-only. It reports exact safe operations such as `open_spreadsheet`, `check_headers`, `open_upload_folder`, `save_image`, `save_children` and `commit_order`. Resolve the first actual reported failure rather than repeatedly sending test records.

Each live case keeps its body, UUID and exact original ID in `.local-verification/google-<case>.json`, outside Playwright's disposable output directory. A corrupt marker stops testing rather than generating a replacement key. A successful case retries its same body once to verify the same order ID and duplicate flag. The no-image case must succeed before multiple-product/image cases are attempted.

Independently verify the same ID in Orders, OrderItems and OrderImages, the private image, and the owner notification when account visibility permits. No customer rows are deleted. Do not claim an inbox delivery from MailApp status alone.

## Results at handoff

**98 unit/integration tests**, **29 Chromium browser tests**, ESLint, TypeScript and production build passed. These include the corrected Apps Script with mocked Google services, safe error reporting, phone normalization, and the browser's loading/retry/confirmation behavior.

The actual no-image API result remains 502. No successful live order, image, duplicate response or owner email is verified. Multiple/image cases were deferred to avoid unnecessary records. Updating the same remote deployment is required before the prepared backend changes and precise diagnostics can run.

Changed source: Code.gs, the integration adapter, API error logging, live verification helper, new read-only diagnostic helper, `.gitignore`, package scripts, and integration tests. The former flat-contract source is retained as `google-apps-script/Legacy.flat-contract.gs.txt` for reference only; do not paste that archive into Apps Script.
