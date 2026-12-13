# Preparing a separate school staging environment

The public site is a synthetic rehearsal environment. Use an isolated Supabase project and a separate application deployment for a school pilot. These steps are operational instructions. No live migration or account creation takes place during Git deployment.

## Database installation

Use PostgreSQL 15 or later. Apply 01_schema.sql and 02_rls.sql, then 04_workflows.sql, 05_fee_payments.sql, 06_admissions.sql and 07_reporting.sql in that order. Run each file in its own transaction or batch. The enum change needs to commit before policies refer to a new student role. The optional 03_seed.sql is a reference template for a fresh, single-school staging database. Review the school ID, academic year, dates and fee amounts before importing it. Never run the template against a shared live database. On an existing installation, snapshot first, check previously inconsistent tenant links, and rehearse the migration and restore.

Use an explicit school UUID in each import. Import staging data outside the exposed public schema. Map class and section within that school and academic year. Preserve historic fee balances. Record future collections through collect_fee. Historic balances have no reconstructed instalment receipts.

## Upgrading an existing school from 06

Apply [07_reporting.sql](../supabase/07_reporting.sql) once in staging, then verify the school totals before promoting it. Allow a quiet window for index creation. The migration preserves the existing API, historical attendance, invoices and receipts. It checks new or edited invoice and payment amounts without rewriting past records. After reconciling any legacy anomalies with school administrators, validate the constraints in a separate maintenance transaction.

```sql
alter table public.fee_records validate constraint valid_invoice_values;
alter table public.fee_payments validate constraint valid_payment_values;
```

Confirm that section and school academic year labels match exactly. The attendance view includes the current academic year, since registers do not store term boundaries. Daily percentages use recorded pupils only, with late arrivals counted as present. A class is marked once its entire active roster has an entry. Current-term balances still include invoices for pupils who left. The monthly trend reflects ledger payments, so historical balances imported without receipts will not appear in it.

Verify a new admission to an already marked class reopens that register, check each linked child's portal separately, and compare unpaid totals with the school ledger. Only office roles may request the daily summary. Other authenticated roles now receive the explicit PostgreSQL permission error 42501. The previous app can use the updated reporting API if a web rollback is needed. A database rollback requires the rehearsed backup and reconciliation of any later writes.

## Identity and recovery

Set NEXT_PUBLIC_DATA_MODE to supabase and configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY using the project's public client key. Keep operator credentials in the provider's secret store. The web application requires no service-role key.

Disable public self-signup for a closed school. Create a verified Auth user using the operator console and link its UUID to an active profiles row in the correct school. Assign class_teacher_id on the appropriate sections. Use guardians to link a parent to their pupil. A student login uses a single profile-to-pupil guardians row with relation set to self. Parents can switch between their active linked pupils on the family landing page. Account creation and link changes are operator tasks.

Configure the Auth Site URL to the private deployment origin. Configure the recovery email to include the provider's one-time token and a link to the /recover page on that origin. The Supabase template variables are {{ .Token }} and {{ .SiteURL }}. The recipient enters their own email and code, then chooses a password. Configure authenticated SMTP, token expiry, password policy and provider rate limits. Test receipt, expired codes, reuse, deactivation and reactivation with disposable accounts. The account workflow limits reset requests per administrator and target. Supabase also applies its own limits to its public recovery endpoint. [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates) · [Auth limits](https://supabase.com/docs/guides/auth/rate-limits)

## Pilot acceptance

Verify each role through the hosted Auth and PostgREST endpoints with two synthetic schools. Cover an unassigned teacher, unrelated pupil, disabled account, unpublished exam, targeted circular, duplicate fee submission and a second administrator collecting on the same invoice. Review the school-day time zone, configured term, academic year, grading bands and school working days against the school's registers.

Back up the database and identity mappings and rehearse restoring into a separate project. Agree retention periods, deletion authority, incident contacts and support coverage with the school. Record recovery time and recovered transaction counts. Validate real Android devices, Tamil font availability, system printing and response times at 1,000 pupils and 100 staff before onboarding.
