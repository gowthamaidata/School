# Palli 2.0 School Management

Palli is a bilingual school management demonstration for Tamil Nadu. A correspondent can review collections, an office administrator can admit a pupil and record an instalment, a class teacher can maintain the register, and a family can follow homework and leave decisions. The public deployment uses fictional records.

[Open the demonstration](https://school-sepia-eight.vercel.app) · [School meeting script](docs/DEMO_SCRIPT.md) · [Release assessment and roadmap](docs/PRODUCT_REVIEW.md)

## Run locally

Use Node 24 and the committed lockfile.

```sh
npm ci
npm run dev
```

Open localhost on port 3000. Demo mode is the default. Choose Principal, Correspondent, Office Admin, Teacher, Parent or Student. Use the same browser tab and the in-app sign-out control to switch roles. Most demo edits live in browser memory until a full reload. Leave requests, demo account activation and the selected actor use tab-scoped session storage. Closing the tab starts a fresh rehearsal.

## Product workflows

| Workflow | Current behaviour |
|---|---|
| Admissions | Office and management admit a pupil, assign the next section roll number, record a guardian and create the configured current-term fee charge. |
| Attendance and leave | A parent requests one date. An assigned teacher or school leader reviews it. The register shows approved leave and the teacher decides the attendance mark. |
| Fees | Record instalments and re-open individual receipts. Existing balances without transaction history display a term summary. Payments made outside the app are recorded manually. |
| Academics | Teachers post homework and enter subject marks. Families read published results. Missing marks and recorded absences have separate labels. Report cards can be printed. |
| Communications | Publish school-wide or standard-specific circulars in the family portal. Historical demo delivery figures are illustrative. External dispatch requires a provider integration. |
| Accounts | A correspondent or eligible office administrator can activate or deactivate permitted existing accounts and initiate recovery. Demo recovery is simulated. Provisioning a new login is an operator task. |
| Device support | Responsive browser application and install manifest. The service worker caches public installation assets and an offline landing page. Attendance awaiting submission stays in the open register. Reconnect and submit before closing it. |

## Data and access

The app uses Next.js, TypeScript and Postgres via Supabase. In database mode, sign-in uses the identity provider, protected page requests check the active school profile, and Postgres applies tenant and role policies. Fee collection, admission and leave review run as transactions with audit events. Student accounts are linked to a pupil and see their own academic portal. The public demo intentionally distributes synthetic fixtures to the browser.

See the [Palli 2.0 release guide](docs/PALLI-2.md), [database setup](docs/SUPABASE.md), [deployment](docs/DEPLOY.md) and [branding](docs/CUSTOMISE.md). Use a separate private staging project before handling institutional records.

## Verification

```sh
npm test
npm run typecheck
npm run lint
npm run build
```

The Node test suite executes migrations and synthetic cross-school workflows against embedded PostgreSQL. For the browser suite, install Python Playwright and Chromium in the test environment, build the application, then run `python tests/browser_smoke.py`. Set `CHROMIUM_PATH` for a custom browser executable. Optional `PALLI_AXE` points to a local axe-core script and `PALLI_SCREEN_DIR` captures screenshots. These test tools are development dependencies only.

For the extended regression suite, start the local production build in demo mode with `npm run start` and run `python tests/browser.py` in another terminal. It uses fictional data in temporary browser contexts. It checks corrections, mid-day admissions, print visibility, balances, class exports, guardian selection and saved preferences. See the [workflow checklist](docs/PALLI-2.md).

## Institutional deployment

Commercial use requires a separately validated hosted database, identity and recovery email configuration, restore testing, school approval of academic and privacy rules, and capacity testing. File uploads, live messaging and payment gateways are future integrations. No real school database or paid infrastructure is provisioned by this repository.
