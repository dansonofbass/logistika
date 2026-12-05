# Intro, confirmation and support

The existing application layout, brand artwork, glass tokens, form fields, Google API, credentials and storage integration are retained.

## Intro

`IntroPreloader.tsx` is mounted in the locale layout. It renders an opaque fixed black layer with only the approved contained PNG. The logo fades in over 800ms; the layer fades out from 2200ms to 3000ms. The removal timer accounts for elapsed CSS animation time so hydration does not add another three-second delay.

The application remains mounted underneath. Native `inert` and `aria-hidden` prevent underlying interaction while the intro is present. Scroll settings are restored, timers/listeners are cleaned up, and focus moves to the page heading. Reduced-motion users get immediate access. Completion is held only in the current document's client module, with no cookie or persistent storage, so form/locale changes and new requests do not replay the intro; refresh can replay it.

The slideshow loads its first image during the intro and starts its recurring ten-second schedule after completion. Its image sets, two-second opacity fade, centered cover positioning and permanent overlay retain their existing configuration. The form and success component do not own or reset slideshow state.

## Confirmation and feedback

`SuccessScreen.tsx` appears only after the existing API response passes the literal `ok === true`, `persisted === true` checks and includes a saved reference. Confirmed persistence triggers a 250ms form exit before the confirmation enters; the icon, message, reference and support area use staggered opacity and short vertical entrance animations. The same outer glass panel and background remain active. Reduced motion removes these animations and delays.

The confirmation heading receives focus, a live region announces the reference, the actual reference can be copied, and clipboard failures are shown accessibly. A new request resets form values and submission state without replaying the intro. A failed owner notification does not turn a saved request into a customer-facing failure. The explicit existing local mock mode retains its demo warning.

Step changes use a 150ms exit and 200ms entrance, preserving the React Hook Form controller and its values. Invalid fields receive focus; errors animate gently. Image previews animate in and out with cancellable removal timers. Submission displays an accessible localized busy state and spinner, and duplicate actions are disabled. Uncertain failures retain the identical request body and ID for retry.

## Contact settings

Change WhatsApp and phone independently in `src/config/contact.ts`. Every displayed support number and link in `SupportContacts.tsx`, the footer, and confirmation comes from this file. Phone numbers and reference IDs are isolated as LTR text, including in Persian.

WhatsApp opens safely in a new tab with a localized URL-encoded message. On confirmation it includes only the saved order reference, not customer names, email addresses or other form data. Telephone links use the configured `tel:` URI and defer to the device. Styling remains red, black, white and neutral gray; WhatsApp does not introduce decorative green.

All new text is provided in English, Persian, Russian and Armenian under `confirmation` and `support` in the existing dictionaries. `scripts/enhancement-messages.py` contains the additive translation source.

## Files

- Added: `src/config/contact.ts`; `src/components/layout/IntroPreloader.tsx`; `src/components/layout/Footer.tsx`; `src/components/support/SupportContacts.tsx`; `src/components/forms/SuccessScreen.tsx`; `src/components/forms/FormFeedback.tsx`; `src/components/forms/ProductImagePreview.tsx`.
- Updated: locale layout, RequestForm, BackgroundSlideshow's intro scheduling, globals.css, and the four message dictionaries.
- Tests: `tests/unit/preloader.test.tsx`, `tests/unit/support-success.test.tsx`, `tests/e2e/experience.spec.ts`, plus focused assertions in the existing form browser suite.

## Validation and limits

The unit/integration suite passed **81 tests across 7 files**. Chromium browser checks passed **29 tests**, including all four locales, all seven requested widths, intro behavior, reduced motion, copy/new-request actions, strict persistence gating, duplicate-action prevention, and slideshow continuity. The focused invalid-field focus test also passed after its final assertion was added. ESLint and TypeScript passed, and the production build completed successfully.

The production-rendered intro and English/Persian confirmation were visually inspected. Preview screenshots in this directory use synthetic, mocked confirmation IDs; they are design previews, not evidence of Google persistence.

Browser success responses in these tests are mocked intentionally. This enhancement task does not submit real orders or verify the paused Google backend. Clicking an actual WhatsApp or phone link was not used to send a message or initiate a call; link destinations and messages were verified. Physical mobile devices, Firefox and Safari were not exercised.
