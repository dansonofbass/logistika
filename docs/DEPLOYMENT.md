# Local and Vercel deployment

Requires Node.js 22.13+ (Node 24 recommended) and npm. On Windows with restricted PowerShell script execution, use `npm.cmd`.

```sh
npm ci
npm run dev
```

Open http://localhost:3000/en. Preserve the existing `.env.local` and enter the owner's existing secret in its empty secret field. Do not copy the example over a configured file. Browser language detection is applied at `/`. Real submission uses the existing Apps Script deployment; see [GOOGLE_SETUP.md](GOOGLE_SETUP.md). A local demo flag is ignored in production and must be absent or false for live verification.

## Assets

Supply `public/branding/logo.png` and `public/branding/favicon.png`. Never use the horizontal logo as the favicon. Run `npm run branding` to produce 16, 32, 48, 180, 192, and 512px icons plus a multi-size ICO from the approved rabbit icon. Then restart or rebuild. Add desktop/mobile WebP images and edit the arrays in `src/config/backgrounds.ts`. No unapproved replacement assets are included.

## Environment variables

| Variable | Purpose |
| --- | --- |
| GOOGLE_APPS_SCRIPT_URL | Google web app `/exec` endpoint, server only |
| GOOGLE_APPS_SCRIPT_SECRET | Matches API_SECRET in Google Script Properties, server only |
| NEXT_PUBLIC_SITE_URL | Your actual HTTPS site origin; used for canonical URLs and sitemap |
| NEXT_PUBLIC_CONTACT_EMAIL | Optional public contact address |
| LOCAL_MOCK_MODE | Explicit local development mock, never accepted in production |

Keep the existing Google deployment and Script Properties unchanged. Follow [GOOGLE_SETUP.md](GOOGLE_SETUP.md) for the existing production contract and live verification.

Push this directory to your repository and import it in Vercel as a Next.js project. Set the server and public environment variables, choose Node 24, and deploy using `npm run build`. No production domain is assumed in source. After deployment, submit a real request and verify every Google row, private image, and email. This live check is required before launch.

In Vercel → your project → Settings → Environment Variables:

1. Add `GOOGLE_APPS_SCRIPT_URL` with the exact existing value from local `.env.local`.
2. Add `GOOGLE_APPS_SCRIPT_SECRET` with the exact same existing secret from `.env.local`; mark it Sensitive when available.
3. Select **Production**. If Preview deployments should access this same backend, explicitly add the same values to Preview too; test orders there will reach the real spreadsheet and owner inbox.
4. Leave `LOCAL_MOCK_MODE` unset or false. Never add `NEXT_PUBLIC_` prefixes to either Google variable, and never paste the secret into source, a commit, build command, or logs.
5. Save and redeploy so the new deployment receives the variables. Changing a dashboard variable does not update an already-running deployment.

Do not create a different URL or secret for production. `.env.local` and `.env.production.local` are ignored and must not be committed. Configure the actual `NEXT_PUBLIC_SITE_URL` separately if canonical URLs and sitemap entries are required.

## Checks

```sh
npm run lint
npm run typecheck
npm run test
npx playwright install chromium
npm run test:e2e
npm run build
```

The endpoint caps streamed JSON at 3 MB; images are checked and re-encoded on the server. Keep requests below the hosting provider's request cap. The API timeout is 45 seconds, and its maximum function duration is 60 seconds. Use an appropriate Vercel plan and verify Google request latency. No persistent shared rate-limit service was supplied, so global rate limiting is not claimed or implemented. Configure a shared rate-limit service or platform WAF before advertising a high-traffic public endpoint. A honeypot and bounded input validation are included.

Next.js optimized fonts require network access during the initial build. No analytics, accounts, payment processing, or public image sharing is included.
