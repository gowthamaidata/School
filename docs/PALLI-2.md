# Palli 2.0 release guide

The public site uses fictional records. Use only sample details. A school deployment needs a separate Supabase project and the [installation and verification steps](SUPABASE.md). Vercel does not apply SQL migrations.

## Product and data boundaries

- The App Router shell loads school context after resolving the signed-in identity. Navigation, search and workspace selection use capabilities. Supabase policies and transaction functions enforce access to real data. Demo accounts are only for evaluation.
- Each management workspace uses the same reporting data. The principal sees registers and follow-up work first. The correspondent can drill into enrolment by class and download aggregate totals. Office staff get direct links to admissions, collections and account administration.
- A day’s attendance uses recorded pupils as the denominator. A complete register requires the whole active class. The seven-day review uses the current roster, so it cannot reconstruct historic class transfers. Only the current day links to editing.
- The payment history and receipt component reads ledger entries. Monthly totals use recorded transactions across terms. Current-term figures use invoices. Imported balances without receipts will differ from the transaction trend.
- The service worker caches the public offline page, manifest and install icons. It does not keep signed-in pages for offline use. Portal publication does not send SMS or WhatsApp messages.

## Interface conventions

Use the shared tokens in `src/app/globals.css` and semantic Tailwind names. Use the ink variants for status text on tinted backgrounds. Reuse the controls in `src/components/ui`. The entry illustration and workspace have separate scoped styles. DM Sans handles the interface, Fraunces the school name and Noto Sans Tamil the Tamil script. Keep grade and payment values exact on first paint. Decorative motion follows system preferences, the interface setting and document visibility.

## Release checks

Run `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` in a demo checkout. The database tests create an isolated PostgreSQL database using PGlite. Start the demo with `npm run start`. Install Python Playwright with Chromium in a separate environment, then run `python tests/browser.py`. Set PORT if using a different localhost port. Never point the write tests at an institution's data.

| Area | Checks |
| --- | --- |
| Entry and navigation | All six role homes, logout, mobile drawer, restricted route redirect, keyboard search |
| Principal | Date review, unpaid filter, empty register, bulk marking, confirmation, portal publication |
| Correspondent | Class breakdown and CSV, account navigation |
| Office | Student lookup, empty search, admission, profile, overpayment block, instalment, receipt and new balance |
| Teacher | Correct a submitted register, post homework, reject invalid marks, save valid marks |
| Student and parent | Separate vocabulary, report card, leave submission and principal approval |
| Preferences | English and Tamil, light and dark, motion setting and persistence, 320 to 1920 pixel widths |
| Database | School and role isolation, account permissions, admission, leave, register membership, partial registers, academic year filtering, payment integrity and receipt permissions |

Before private rollout, rehearse the migration, compare ledger and register totals, test linked children and restricted access through real Supabase sessions, verify recovery email and confirm receipt and report printouts on school hardware. Use a fresh private browser context per identity. Check the release in a Vercel preview and record the previous production commit before deploying. Roll back the web deployment independently of any database change.
