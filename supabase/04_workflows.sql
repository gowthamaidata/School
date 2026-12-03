-- Apply after 01 and 02 in a reviewed migration transaction. PostgreSQL 15+.
begin;

create or replace view public.attendance_summary with (security_invoker = true) as
select school_id, student_id, count(*) filter (where status <> 'absent') as present,
  count(*) filter (where status = 'absent') as absent, count(*) filter (where status = 'late') as late,
  count(*) as total, round(100.0 * count(*) filter (where status <> 'absent') / count(*), 1) as percentage
from public.attendance group by school_id, student_id;

-- Validate tenant ownership of each referenced row without changing existing delete semantics.
create or replace function public.check_school_links() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
declare i integer; linked uuid; ok boolean;
begin
  for i in 0..(tg_nargs / 2 - 1) loop
    linked := (to_jsonb(new)->>tg_argv[2*i])::uuid;
    if linked is not null then
      execute format('select exists(select 1 from public.%I where id = $1 and school_id = $2)', tg_argv[2*i+1])
        into ok using linked, new.school_id;
      if not ok then raise exception 'Invalid school reference' using errcode = '23514'; end if;
    end if;
  end loop;
  return new;
end $$;

create or replace trigger school_links before insert or update on public.sections for each row execute function public.check_school_links('class_teacher_id','profiles');
create or replace trigger school_links before insert or update on public.students for each row execute function public.check_school_links('section_id','sections');
create or replace trigger school_links before insert or update on public.guardians for each row execute function public.check_school_links('student_id','students','profile_id','profiles');
create or replace trigger school_links before insert or update on public.attendance for each row execute function public.check_school_links('student_id','students','section_id','sections','marked_by','profiles');
create or replace trigger school_links before insert or update on public.fee_records for each row execute function public.check_school_links('student_id','students');
create or replace trigger school_links before insert or update on public.marks for each row execute function public.check_school_links('student_id','students','subject_id','subjects','exam_id','exams','entered_by','profiles');
create or replace trigger school_links before insert or update on public.homework for each row execute function public.check_school_links('section_id','sections','subject_id','subjects','assigned_by','profiles');
create or replace trigger school_links before insert or update on public.announcements for each row execute function public.check_school_links('section_id','sections','sent_by','profiles');

create or replace function public.check_register_entry() returns trigger language plpgsql
set search_path = pg_catalog, public as $$
begin
  if not exists (select 1 from public.students s where s.id = new.student_id and s.section_id = new.section_id and s.active) then
    raise exception 'Student is outside this register'; end if;
  if auth.uid() is not null then new.marked_by := auth.uid(); end if;
  return new;
end $$;
create or replace trigger check_register before insert or update on public.attendance for each row execute function public.check_register_entry();

create or replace function public.check_mark_entry() returns trigger language plpgsql
set search_path = pg_catalog, public as $$
begin
  if not exists (select 1 from public.subjects sub join public.students s on s.id = new.student_id
      join public.sections sec on sec.id = s.section_id join public.exams e on e.id = new.exam_id
      where sub.id = new.subject_id and sec.standard = any(sub.standards) and sec.standard = any(e.standards)
        and ((new.absent and new.marks_obtained is null) or
             (not new.absent and new.marks_obtained is not null and new.marks_obtained between 0 and sub.max_marks))) then
    raise exception 'Invalid subject, exam or mark'; end if;
  if auth.uid() is not null then new.entered_by := auth.uid(); end if;
  return new;
end $$;
create or replace trigger check_mark before insert or update on public.marks for each row execute function public.check_mark_entry();

create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  student_id uuid not null references public.students(id),
  leave_date date not null,
  reason text not null check (reason in ('appointment','family','personal')),
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  requested_by uuid not null references public.profiles(id),
  reviewed_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique(student_id, leave_date)
);
create index if not exists audit_account_cooldown on public.audit_log(entity_id, created_at desc) where action = 'reset';
create index if not exists audit_actor_cooldown on public.audit_log(actor_id, created_at desc) where action = 'reset';
create index if not exists leave_school_status on public.leave_requests(school_id, status, leave_date);
alter table public.leave_requests enable row level security;
revoke all on public.leave_requests from anon, authenticated;
grant select on public.leave_requests to authenticated;
drop policy if exists leave_read on public.leave_requests;
create policy leave_read on public.leave_requests for select to authenticated using (
  school_id = current_school_id() and (current_role_name() in ('principal','correspondent')
    or (current_role_name() = 'parent' and guards_student(student_id))
    or exists (select 1 from students s where s.id = student_id and teaches_section(s.section_id))));

create or replace function public.request_student_leave(ward uuid, school_day date, category text)
returns uuid language plpgsql security definer set search_path = pg_catalog, public as $$
declare request_id uuid; today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if current_role_name() is distinct from 'parent' or not guards_student(ward) then raise insufficient_privilege; end if;
  if school_day is null or school_day not between today and today+90 then raise exception 'Choose a date within the next 90 days'; end if;
  insert into leave_requests(school_id,student_id,leave_date,reason,requested_by)
    values(current_school_id(),ward,school_day,category,auth.uid()) returning id into request_id;
  insert into audit_log(school_id,actor_id,action,entity,entity_id) values(current_school_id(),auth.uid(),'requested','leave',request_id);
  return request_id;
end $$;

create or replace function public.review_student_leave(request_id uuid, decision text)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if decision is null or decision not in ('approved','declined') then raise exception 'Invalid decision'; end if;
  update leave_requests l set status = decision, reviewed_by = auth.uid(), reviewed_at = now()
    where l.id = request_id and l.status = 'pending' and l.school_id = current_school_id()
    and (current_role_name() in ('principal','correspondent') or exists
      (select 1 from students s where s.id = l.student_id and teaches_section(s.section_id)));
  if not found then raise exception 'Request unavailable or already reviewed'; end if;
  insert into audit_log(school_id,actor_id,action,entity,entity_id) values(current_school_id(),auth.uid(),decision,'leave',request_id);
end $$;

-- Authorized office administrators manage non-management accounts. A correspondent
-- can also manage administrators and principals. Peers and self are excluded.
create or replace function public.manage_school_account(target_id uuid, operation text)
returns text language plpgsql security definer set search_path = pg_catalog, public as $$
declare target profiles; actor user_role := current_role_name(); recipient text;
begin
  if actor is null or actor not in ('admin','correspondent') then raise insufficient_privilege; end if;
  select * into target from profiles where id = target_id and school_id = current_school_id() and id <> auth.uid() for update;
  if not found or target.role = 'correspondent' or (actor = 'admin' and target.role in ('principal','admin')) then raise insufficient_privilege; end if;
  if operation = 'reset' then
    if not target.active then raise exception 'Account inactive'; end if;
    perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
    if exists(select 1 from audit_log where entity='account' and action='reset' and entity_id=target_id and created_at > now()-interval '2 minutes')
       or (select count(*) from audit_log where actor_id=auth.uid() and action='reset' and created_at > now()-interval '1 hour') >= 10 then raise exception 'Reset limit reached'; end if;
    select email into recipient from auth.users where id=target_id and email_confirmed_at is not null;
    if recipient is null then raise exception 'Verified account email required'; end if;
  elsif operation in ('activate','deactivate') then
    update profiles set active=(operation='activate') where id=target_id;
  else raise exception 'Invalid operation'; end if;
  insert into audit_log(school_id,actor_id,action,entity,entity_id) values(current_school_id(),auth.uid(),operation,'account',target_id);
  return recipient;
end $$;
revoke all on function public.request_student_leave(uuid,date,text), public.review_student_leave(uuid,text),
  public.manage_school_account(uuid,text) from public, anon;
grant execute on function public.request_student_leave(uuid,date,text), public.review_student_leave(uuid,text),
  public.manage_school_account(uuid,text) to authenticated;
commit;
