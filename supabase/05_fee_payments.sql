begin;
create table if not exists public.fee_payments (
  id uuid primary key,
  school_id uuid not null references public.schools(id),
  fee_id uuid not null references public.fee_records(id),
  amount numeric(10,2) not null check (amount > 0),
  method text not null,
  recorded_by uuid not null references public.profiles(id),
  recorded_at timestamptz not null default now(),
  balance_after numeric(10,2) not null check (balance_after >= 0),
  receipt_no bigint generated always as identity unique
);
create index if not exists fee_payments_history on public.fee_payments(fee_id, recorded_at desc);
alter table public.fee_payments enable row level security;
revoke all on public.fee_payments from anon, authenticated;
grant select on public.fee_payments to authenticated;
drop policy if exists payments_read on public.fee_payments;
create policy payments_read on public.fee_payments for select to authenticated using (
  school_id = current_school_id() and (is_office() or (current_role_name() = 'parent' and
    exists(select 1 from fee_records f where f.id = fee_id and guards_student(f.student_id)))));
-- Balances and receipts are changed together only through the transaction below.
revoke insert, update, delete, truncate on public.fee_records from authenticated, anon;
drop policy if exists fee_records_manage on public.fee_records;
create or replace function public.collect_fee(fee uuid, payment numeric, mode text, request_id uuid)
returns uuid language plpgsql security definer set search_path = pg_catalog, public as $$
declare invoice fee_records; previous fee_payments; remaining numeric; receipt bigint;
begin
  if not is_office() then raise insufficient_privilege; end if;
  if payment is null or payment <= 0 or payment <> round(payment, 2) or mode is null or mode not in ('UPI','Cash','Cheque','Bank transfer','Card')
    or request_id is null then raise exception 'Invalid payment'; end if;
  select * into invoice from fee_records where school_id=current_school_id() and id=fee for update;
  if not found then raise insufficient_privilege; end if;
  select * into previous from fee_payments where id=request_id;
  if found then
    if previous.fee_id <> fee or previous.amount <> payment or previous.method <> mode or previous.recorded_by <> auth.uid() then
      raise exception 'Payment reference already used'; end if;
    return previous.id;
  end if;
  remaining := invoice.amount_due - invoice.amount_paid - payment;
  if remaining < 0 then raise exception 'Payment exceeds remaining balance'; end if;
  insert into fee_payments(id,school_id,fee_id,amount,method,recorded_by,balance_after)
    values(request_id,current_school_id(),fee,payment,mode,auth.uid(),remaining) returning receipt_no into receipt;
  update fee_records set amount_paid=amount_paid+payment, method=mode,
    paid_on=(now() at time zone 'Asia/Kolkata')::date, receipt_no='P-' || receipt where id=fee;
  insert into audit_log(school_id,actor_id,action,entity,entity_id)
    values(current_school_id(),auth.uid(),'collected','payment',request_id);
  return request_id;
end $$;
revoke all on function public.collect_fee(uuid,numeric,text,uuid) from public, anon;
grant execute on function public.collect_fee(uuid,numeric,text,uuid) to authenticated;
-- Aggregate on the database so HTTP row caps cannot truncate management totals.
create or replace function public.school_day_summary(school_day date) returns jsonb
language sql stable security invoker set search_path = pg_catalog, public as $$
  with attendance_today as (
    select count(*) as marked, count(*) filter(where status <> 'absent') as present,
      count(*) filter(where status='absent') as absent, count(distinct section_id) as sections
    from attendance where date=school_day and school_id=current_school_id()
  ), fees as (
    select coalesce(sum(f.amount_paid),0) as paid, coalesce(sum(f.amount_due),0) as due,
      count(*) filter(where f.amount_paid<f.amount_due) as pending from fee_records f
      join schools s on s.id=f.school_id and s.current_term=f.term where s.id=current_school_id()
  )
  select jsonb_build_object('total_students',(select count(*) from students where active),
    'present_today',a.present,'absent_today',a.absent,'attendance_pct',coalesce(round(100.0*a.present/nullif(a.marked,0),1),0),
    'sections_marked',a.sections,'sections_total',(select count(*) from sections sec join schools s on s.id=sec.school_id and s.academic_year=sec.academic_year),
    'fees_collected',f.paid,'fees_target',f.due,'fees_outstanding',f.due-f.paid,'defaulter_count',f.pending,
    'collection_pct',coalesce(round(100.0*f.paid/nullif(f.due,0),1),0),
    'low_attendance_count',(select count(*) from attendance_summary where percentage<75))
  from attendance_today a, fees f where is_office()
$$;
create or replace function public.collection_months() returns table(month_key text, amount numeric)
language sql stable security invoker set search_path = pg_catalog, public as $$
  select to_char(recorded_at at time zone 'Asia/Kolkata','YYYY-MM'), sum(fee_payments.amount)
  from fee_payments where school_id=current_school_id() and is_office()
  group by 1 order by 1 desc limit 6
$$;
revoke all on function public.school_day_summary(date), public.collection_months() from public,anon;
grant execute on function public.school_day_summary(date), public.collection_months() to authenticated;
commit;
