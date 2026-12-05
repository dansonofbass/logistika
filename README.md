# LOGISTIKA

Multilingual product-sourcing RFQ application built with Next.js 16, React Hook Form, Zod, next-intl, private Google Drive uploads, Google Sheets persistence, and Apps Script email notifications.

```sh
npm ci
npm run dev
```

On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`. Visit http://localhost:3000/en. Configure `.env.local` from `.env.example` for real submission. Explicit `LOCAL_MOCK_MODE=true` is available in development only and displays a demo warning.

## Included

- English, Persian, Russian, and Armenian routes with optimized locale fonts and Persian RTL. The language selector changes the locale in memory without remounting the form, preserving progress and compressed image data.
- Three steps plus review: up to 15 products, decimal quantities, translated canonical units, delivery urgency, contact validation, optional Telegram username, and explicit consent.
- Optional image selection/drop, previews, removal, metadata stripping, size/dimension/signature checks, browser compression, and server re-encoding. Up to 3 images per product, 5 MB original size, and 3 MB total submitted JSON.
- Configurable glass panel with 50% alpha, 10px blur, translucent border, and restrained depth based on the inspected portfolio CSS.
- Independent desktop/mobile background lists, two stationary opacity layers, 10-second transition cadence, 2-second fade, next-image preload, missing-image fallback, reduced motion, and hidden-tab pause.
- Bounded server validation and streaming body limits, honeypot, stable submission key, private secrets, and confirmed-persistence-only success.
- Google Apps Script's three-sheet write flow, deterministic image reuse, partial-write repair, escaped HTML email, formula protection, locking, and notification retry.
- Locale metadata, hreflang, Open Graph, robots, and sitemap when the actual site origin is configured.
- A three-second black logo intro, accessible animated confirmation, localized support links, and a responsive support footer. WhatsApp and phone are independently configured in `src/config/contact.ts`.

## Directory map

```text
src/app/                 Locale pages, entry redirect, API, SEO routes
src/components/          Form, in-memory locale provider, slideshow
src/config/              Design tokens and background lists
src/i18n/                next-intl server configuration
src/messages/            Complete en/fa/ru/hy dictionaries
src/lib/                 Shared validation and browser image processing
public/branding/         Approved logo, favicon, generated icon variants
public/backgrounds/      Desktop/mobile image locations
google-apps-script/      Google persistence, Drive, email and recovery
scripts/                 Translation source and favicon generator
tests/                   Vitest unit/integration and Playwright browser tests
docs/                    Google setup, deployment, design reference
```

See [Google setup](docs/GOOGLE_SETUP.md), [local/Vercel deployment and environment variables](docs/DEPLOYMENT.md), [design configuration](docs/DESIGN_REFERENCE.md), and [verification status](docs/VERIFICATION.md).

For the intro, animated confirmation, support configuration, changed files, and UI verification, see [EXPERIENCE.md](docs/EXPERIENCE.md).

## Remaining owner configuration

The approved horizontal logo and rabbit favicon are installed; generated icons come from the supplied rabbit PNG. All six supplied WebP photographs are configured in `src/config/backgrounds.ts`: three desktop images for widths >= 768px and three mobile images for widths < 768px. The slideshow starts a 2-second crossfade every 10 seconds.

The API is adapted to the owner's existing deployed Apps Script contract (`customer`, `delivery`, `items`, and image `filename/mimeType/base64`). The existing URL and secret are read from ignored `.env.local`; no deployment, spreadsheet, recipient, or credentials were replaced. Google ContentService redirects are restricted and followed as GET without the secret body. The stable order ID includes the original UTC date and random UUID. Uncertain retries preserve the identical body.

The live test reached the existing Google endpoint and followed its ContentService redirect, but Google returned `ok: false, persisted: false` with the generic message `Could not process request. Retry with same order ID.` The owner-confirmed target Sheet could not be independently read because the connector returned 403; an earlier read inspected a different same-named Sheet and does not establish the target?s contents. Live persistence, image storage, and owner notification are therefore **not verified**; the deployed script's execution error or current source is required to diagnose the backend failure. See [verification status](docs/VERIFICATION.md). The local `google-apps-script/Code.gs` is a legacy reference and must not be deployed over the owner's existing backend.

No shared rate-limit backend is configured. A browser refresh discards the in-memory form and key; check uncertain submissions in Sheets before creating another request. Google MailApp cannot guarantee exactly-once email delivery around execution failures. Translations should receive native-speaker editorial review before public launch. These limits are detailed in the setup documentation.
