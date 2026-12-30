# Translation and apostille preview
Routes: /services/translations/quote and /services/translations/quote/admin with optional /es or /pt prefix. Set NEXT_PUBLIC_FOURBRIDGES_DEMO=1 in preview only (disables Sanity). Run npm run test:translation-demo.
Prices use independent EUR/USD/BRL tables in browser storage v3 (the older v2 local test overrides are ignored so the newly confirmed defaults appear). Each file represents one document. The reference urgency surcharge is 20% of translation only; local simulator overrides remain fictional. Urgent turnaround remains unconfirmed. Digital apostilles only: 7 days (calendar/business days not yet specified); physical-original or unknown eligibility blocks the simulated quote. Convert Word to PDF first. Limits: 10 files, 15 MiB each, 50 MiB total, 200 pages/file. Use fictional data only.

## Production gates — OWASP ASVS and File Upload / Third Party Payment Gateway cheat sheets
- Never trust client prices, file metadata or IDs. Recompute pages, rates, units, currency and totals server-side. Reject altered amounts, unknown rates, unsupported physical apostilles and unresolved urgent delivery terms before checkout.
- Reject excess request size, quotas, spoofed type and malformed documents on server. Private quarantine, generated names, isolated resource-limited parsing and malware screening before release. Never expose public Drive links.
- Verify email ownership for guest access. Require staff MFA and explicit order authorization for every read/write and download. Test cross-order denial, expired links, provider revocation, rate limits and CSRF.
- Verify provider signatures and bank status, match amount, currency and order before fulfillment. Test duplicate and replayed events, mismatch and refund scenarios. Screenshots are not proof.
- Exclude personal data from logs and analytics. Define LGPD handling and retention for each copy. Test deletion six months after receipt including Drive trash and external provider copies.
These are pending controls, not a compliance assessment. No payment, mail, Drive or real upload integration.

## Optional server comparison
On review, the comparison button posts only mode, service, currency, urgency, page counts, apostille count and self-declared digital eligibility to /api/translation-estimate. No contact information, names, document IDs or bytes. Browser overrides are never used by the endpoint. Input counts and digital eligibility are unverified, so this is not payment authorization. Only enabled in preview with the demo flag. Perimeter rate limits, authentication for privileged actions and server-side file inspection remain production gates.
Run the compile command in tests/estimate-api.test.cjs then node --test tests/estimate-api.test.cjs.
