# Four Bridges — test checklist for Julia

This is a non-production prototype. Use only the built-in sample files and fictional details. Do not upload clients' documents or personal information or make payments. The customer flow and administration examples are independent; submitting a demo request does not create a real order or populate the administration list.

## Customer quote
- [ ] Select translation only, digital apostille only, and both together.
- [ ] Choose EUR, USD or BRL; select standard, certified or sworn translation; confirm document page counts and pricing.
- [ ] Verify a 3-page standard/certified translation: EUR 60, USD 60 or BRL 300. With urgency: EUR 72, USD 72 or BRL 360.
- [ ] Verify a 3-page sworn translation with one digital apostille: EUR 150, USD 150 or BRL 760. With urgency: EUR 174, USD 174 or BRL 880.
- [ ] Verify a two-document digital apostille-only estimate: EUR 60, USD 60 or BRL 320; no translation or urgency surcharge.
- [ ] Verify apostilles requiring a physical original or uncertain digital eligibility cannot continue. Digital eligibility is a declaration, not an automated legal/document verification.
- [ ] Check the delivery indications: texts under 30 pages, 7 business days; digital apostille, 7 days (whether calendar or business days is pending); urgent deadline pending.
- [ ] Compare the price with server reference rates; complete a simulated request with fictional details.
- [ ] Try a valid sample PDF, JPG or PNG, an unsupported filename/format, and file limits. Files are inspected locally, not uploaded.

## Pricing simulator
- [ ] Switch currencies, inspect the default 20% urgency surcharge and base rates, test a local temporary override and compare the resulting quote.
- [ ] Restore defaults and save for the selected currency when done. Local settings are independent per currency and browser; do not change production prices.

## Request management simulator
- [ ] Search and filter the eight fictional cases by order/payment status.
- [ ] FB-DEMO-001: review documents, confirm quote, record and verify a simulated payment, start work and simulate delivery.
- [ ] FB-DEMO-002: review digital apostille and Asaas/Pix payment. If a document requires a physical original, flag it as unsupported; no fulfillment. Reconcile simulated payment before cancellation/refund.
- [ ] FB-DEMO-003: unsuitable document paid by Zelle; record refund review, simulate refund, then cancel.
- [ ] FB-DEMO-004: combined translation and apostille.
- [ ] FB-DEMO-007: urgent fee included; simulate confirming turnaround with the customer before confirming quote/payment.
- [ ] Review provider labels (Wise, Asaas, Wells Fargo), activity history, mobile display and reset/reload behavior.
- [ ] Compare the compact six-stage markers in every request card with the detailed horizontal tracker. Verify that progress updates on workflow actions, payment changes do not advance operational milestones, on-hold/cancelled requests stop at the right stage, and delivered requests show all milestones completed.

## Not ready for live use
Google OAuth credentials/MFA, real requests, database, emails, file storage/scanning, payment integration/automatic reconciliation, retention/deletion, and dependency/security remediation remain pending. Urgent turnaround and whether the apostille's 7 days are business or calendar days need confirmation.
