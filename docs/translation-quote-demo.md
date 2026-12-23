# Translation quotation prototype

This is a non-production demonstration using invented rates, in EUR. It does not send an actual request, email or file and does not persist contact details. All PDF counting and initial file checks happen in the browser; this is not malware scanning or a substitute for production server validation.

## Try it
- English: /services/translations/quote
- Spanish: /es/services/translations/quote
- Portuguese: /pt/services/translations/quote

Use the example documents or a fictional PDF. Select languages, translation type and urgency. Review the quote, fill the fictional contact details and simulate the request. The confirmation reference is a local demo identifier only.

## Development
- Install with `npm ci`.
- Start with `npm run dev` (the site may require its existing public Sanity settings).
- Run `npm run test:translation-demo` to test pricing and PDF inspection; `npx tsc --noEmit` for project type checking.
- Demo rates live in `lib/translations/demo-pricing.ts`; localized text is in `messages/{en,es,pt}/translationQuote.json`.
- The existing two translation service CTAs link to the new route. Do not merge this demo into production.

## Before launch
Confirm pricing model, currencies, language/service availability, tax treatment, approval flow, deadlines and file retention with Four Bridges. Implement a server-authorized quote engine, private storage, malware screening, authentication, rate limiting, database, notifications and privacy review before accepting real customer documents.

## Vercel Preview without Sanity
The FourBridges-Demo Preview environment uses `NEXT_PUBLIC_FOURBRIDGES_DEMO=1`. This explicitly disables CMS requests and the Studio route and displays a localized notice on the blog. No Sanity credentials or real data are needed. Do not set this flag in production. Without the flag, the original strict Sanity configuration remains unchanged.

## Local pricing administration
With the explicit preview flag enabled, open `/es/services/translations/quote/admin` (or the EN/PT equivalents). Edit rates per page/document, minimum charge, urgent fee and available languages. Use the simulator, then save. Only validated demo configuration is written to browser-local storage; it affects the customer quote in the same browser and origin, not other users. Restore defaults and save to reset. No actual administration login, server storage, real requests, word counting, tax or payment processing is implemented. The admin route is unavailable without the demo flag. Per-document counting uses one entry per file, not OCR-based document classification. Minimum is applied before the urgent surcharge. All assumptions must be confirmed before release.
