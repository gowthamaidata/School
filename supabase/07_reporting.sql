-- Apply after 06_admissions.sql. Historical rows and balances are retained.
begin;

-- PostgreSQL numeric allows NaN, which compares greater than zero. Reject it
-- at the ledger boundary so the entire collection transaction rolls back.
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid='public.fee_payments'::regclass and conname='valid_payment_values') then
    alter table public.fee_payments add constraint valid_payment_values
      check (amount <> 'NaN'::numeric and balance_after <> 'NaN'::numeric) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.fee_records'::regclass and conname='valid_invoice_values') then
    alter table public.fee_records add constraint valid_invoice_values
      check (amount_due <> 'NaN'::numeric and amount_paid between 0 and amount_due) not valid;
  end if;
end $$;

create index if not exists payments_by_school_date on public.fee_payments(school_id, recorded_at desc);
create index if not exists active_school_roll on public.students(school_id, section_id, roll_no, id) where active;
create index if not exists fee_records_term_page on public.fee_records(school_id, term, id);

-- The register stores section, not term. Retain every historical mark, but
-- do not mix different academic years when reporting a pupil's attendance.
create or replace view public.attendance_summary with (security_invoker = true) as
select a.school_id, a.student_id,
  count(*) filter (where a.status <> 'absent') as present,
  count(*) filter (where a.status = 'absent') as absent,
  count(*) filter (where a.status = 'late') as late,
  count(*) as total,
  round(100.0 * count(*) filter (where a.status <> 'absent') / count(*), 1) as percentage
from public.attendance a
join public.sections sec on sec.id=a.section_id and sec.school_id=a.school_id
join public.schools school on school.id=sec.school_id and school.academic_year=sec.academic_year
group by a.school_id, a.student_id;
revoke all on public.attendance_summary from anon, authenticated;
grant select on public.attendance_summary to authenticated;

-- Restrict attendance metrics to the current roll. Keep all term invoices
-- even if a pupil leaves, to preserve the school's financial totals.
create or replace function public.school_day_summary(school_day date) returns jsonb
language plpgsql stable security invoker set search_path = pg_catalog, public as $$
begin
  if is_office() is not true then
    raise insufficient_privilege using message = 'Office access required';
  end if;
  return (
  with current_sections as (
    select sec.id from public.sections sec join public.schools s on s.id=sec.school_id
    where sec.academic_year=s.academic_year and s.id=current_school_id()
  ), roll as (
    select id, section_id from public.students
    where active and section_id in (select id from current_sections)
  ), registers as (
    select r.section_id, count(*) as strength, count(a.student_id) as marked,
      count(*) filter(where a.status <> 'absent') as present
    from roll r left join public.attendance a on a.student_id=r.id and a.section_id=r.section_id
      and a.date=school_day and a.school_id=current_school_id()
    group by r.section_id
  ), attendance_today as (
    select coalesce(sum(marked),0) as marked, coalesce(sum(present),0) as present,
      coalesce(sum(marked-present),0) as absent,
      count(*) filter(where marked=strength) as sections
    from registers
  ), fees as (
    select coalesce(sum(f.amount_paid),0) as paid, coalesce(sum(f.amount_due),0) as due,
      count(*) filter(where f.amount_paid<f.amount_due) as pending from fee_records f
      join schools s on s.id=f.school_id and s.current_term=f.term where s.id=current_school_id()
  )
  select jsonb_build_object('total_students',(select count(*) from roll),
    'present_today',a.present,'absent_today',a.absent,'attendance_pct',coalesce(round(100.0*a.present/nullif(a.marked,0),1),0),
    'sections_marked',a.sections,'sections_total',(select count(*) from current_sections),
    'fees_collected',f.paid,'fees_target',f.due,'fees_outstanding',f.due-f.paid,'defaulter_count',f.pending,
    'collection_pct',coalesce(round(100.0*f.paid/nullif(f.due,0),1),0),
    'low_attendance_count',(select count(*) from attendance_summary where percentage<75 and student_id in (select id from roll)))
  from attendance_today a, fees f);
end;
$$;
commit;
