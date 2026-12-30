# Four Bridges — translation and apostille delivery plan
**Working scope:** feature/translation-quote, separate protected Vercel preview. Never promote preview or process real customer data until the gates below are satisfied.

## Roadmap and status
| Phase | Deliverable | Status |
| --- | --- | --- |
| 1 | Multilingual quotation/local file inspection, reference EUR/USD/BRL rates and draft | Preview implemented |
| 2 | Server recomputation of preview quote; input validation; independent apostille; simulated pricing configuration | Preview implemented |
| 3 | Private Google OAuth foundation, verified exact email allowlist, short server-checked sessions | Implemented but disabled; real OAuth test, MFA, durable sessions and audit trail pending |
| 4 | Request workbench: search, status, document review, payment review, customer follow-up, simulated refund, delivery and activity | Preview implemented with synthetic fixtures only |
| 5 | Security hardening and dependency remediation (mandatory release gate) | Pending — see below |
| 6 | Persistent data model, private file quarantine and scanning, restricted staff access, retention/deletion, verified customer identity | Pending |
| 7 | Payment integrations (provider availability confirmed first), reconciliation, quote adjustment workflow, refund approval, notifications and secure delivery | Pending |
| 8 | Acceptance testing with Julia using synthetic data, privacy/terms review, production readiness and explicit release approval | Pending |

## Mandatory security gate: dependency findings recorded 30 Dec 2026
Previous preview audit: `npm audit --omit=dev --json` reported 40 affected dependency packages: 3 critical, 19 high, 18 moderate. Critical findings were in Next.js 16.2.10, cross-spawn 7.0.6 and Vite 7.3.6. A comparison of the affected dependency nodes showed the same versions before and after the OAuth change. This is a package-level advisory snapshot, **not** evidence that each vulnerability is reachable or exploitable; repeat the audit at remediation time.
- [ ] Inventory affected package versions, advisories, reachability and production impact, and prioritize critical/high items (including Next.js).
- [ ] Upgrade to supported patched versions through a separate tested change; review dependency graph and lockfile, avoid forced major-version upgrades, and retest quoting, locale routing, OAuth, preview gating and existing booking flow.
- [ ] Rerun production and development dependency scans. Resolve applicable critical/high findings; formally document any non-applicable or accepted residual advisory with owner, mitigation and review deadline. No unreviewed critical or high findings at release.
- [ ] Establish CI dependency scanning and release checks. Record audit results and regression tests in the release evidence.
- [ ] Review against OWASP ASVS 5.0 (target Level 2 appropriate for sensitive documents, subject to risk review): https://asvs.owasp.org/
- [ ] Verify non-public storage, upload limits, actual format validation, private quarantine/scanning and isolated parsing: https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
- [ ] Enforce staff MFA, durable revocable sessions with idle/absolute timeout, least-privilege roles, CSRF, per-order and per-file access control, distributed rate limits, secure logging with redaction, and incident/backup/deletion testing.
- [ ] Validate payments by provider/webhook signature and bank status, currency/amount/order matching, idempotency, duplicate events, refund and difference approvals, and authorization on server. Never authorize work from screenshots or client totals.
- [ ] Privacy review (applicable LGPD/GDPR obligations with business/legal owners), six-month retention from receipt, audit trails and deletion of all copies where required. No real files or payments until complete.

## Decisions from Julia
- Apostille may be ordered independently or together with translation. Only apostilles that can be processed digitally are in scope; do not offer procedures requiring a physical original in this release. Customer self-declaration is preliminary; staff must verify eligibility.
- Translation of texts under 30 pages: 7 business days. Digital apostille: 7 days; ask whether calendar or business days. Do not promise a combined delivery date or assume sequential/parallel processing.
- Confirmed prices include taxes. Standard/certified €20 or US$20 or R$100/page; sworn €40 or US$40 or R$200/page; apostille €30 or US$30 or R$160/document.
- Urgency surcharge: 20% on the translation portion only. Urgent turnaround was not specified. Show the priced estimate but do not confirm the quote or initiate a new payment until the deadline is agreed with the customer.
- Any price adjustment or refund is discussed directly with the customer; e.g., unsuitable documents. Do not autonomously charge differences or transfer refunds.
- Payment providers confirmed by Julia: Wise and Asaas for Pix/bank transfers; Wells Fargo for Zelle. Automatic verification if feasible, manual verification otherwise. Confirm account-specific access, country, currency, fees and reconciliation before integration.
- Retention: six months from document receipt.
- Preview limits: PDF/JPG/PNG only; 10 files, 15 MiB each, 50 MiB total. Confirm DOC/DOCX handling, limits and alternate secure submission channel.
- Confirm administrator identities, Google OAuth ownership, security controls, storage/data location, payment account ownership, urgent turnaround and whether apostille days are calendar or business days before activation.

## Request workbench demonstration
Routes `/admin/demo`, `/es/admin/demo`, `/pt/admin/demo` are accessible only when the explicit demo flag is enabled and not in Vercel production. All eight orders are fixed examples; the state and activity timeline exist only in component memory and reset on reload. No data leaves the component; no real messages, documents, payments, refunds or persistent records. This is separate from the Google OAuth-protected administrative route.
States: received → review → confirmed → working → ready → delivered, with customer follow-up and cancellation branches. Payment status is independent. A six-milestone horizontal tracker in each request detail and compact status strip in the list show the current operational stage, past milestones, and pending ones. Customer holds and cancellations stop at the last operational milestone; the full chronological event history is retained. A simulated paid unsuitable document can only be cancelled after simulated refund review and completion. Documents must be verified and payment verified before work begins; the 20% urgent surcharge is priced, but an unagreed urgent delivery time blocks quote confirmation and new payment. Physical-original apostilles cannot proceed; reconcile any money already received, then agree cancellation/refund with the customer. The approved price is only a reference demo calculation, not actual payment authorization. Changes in real data/operations will need an authenticated transactional server model, versioned quotes, authoritative payment state and an auditable event record. Record differences and partial refunds explicitly once Julia confirms the process.

## Payment verification investigation — documentation reviewed
- **Asaas (Pix / eligible Brazilian bank transfers):** first candidate for a sandbox proof of concept. Its payments webhook provides incoming-payment events, including Pix/TED associated with a charge. Create a charge linked to an internal order; verify webhook authentication, persist event IDs, query the authoritative payment, compare amount/currency/order and confirm only final received status. Some independent Pix credits have distinct events requiring account-specific availability. Official docs: https://docs.asaas.com/docs/payment-events and https://docs.asaas.com/docs/about-webhooks.
- **Wise (bank transfers / Pix where supported):** Wise Platform documents the incoming-transfer credited webhook with a signed notification and a resource ID. Business personal tokens have account-country and endpoint restrictions; do not assume Four Bridges can receive these incoming events or fetch statements. Confirm account region, supported rails, business permissions/sandbox and authoritative reconciliation. Official docs: https://docs.wise.com/api-reference/webhook-event/eventincomingtransfercredited and https://docs.wise.com/guides/developer/auth-and-security/personal-api-token.
- **Wells Fargo / Zelle:** Wells Fargo documents business receipt into the designated deposit account and email/SMS notifications; no self-service Zelle verification API was established from the documentation reviewed. Start with manual reconciliation against the bank account, not notifications or screenshots. Investigate an authorized business API only if the bank confirms eligibility. Official FAQ: https://www.wellsfargo.com/es/biz/help/faqs/zelle/.
- No provider has been connected. Do not request credentials by chat, use account scraping, read bank notification mail as proof of payment, or add an actual checkout until the release gates are satisfied.
