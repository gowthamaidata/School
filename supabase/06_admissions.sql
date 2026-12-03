begin;
create or replace function public.admit_student(
  section uuid, admission text, pupil text, tamil_name text, birth_date date, guardian text, phone text
) returns uuid language plpgsql security definer set search_path = pg_catalog, public as $$
declare sec sections; school schools; student_id_new uuid; next_roll integer;
begin
  if not is_office() then raise insufficient_privilege; end if;
  select * into school from schools where id=current_school_id();
  select * into sec from sections where id=admit_student.section and school_id=school.id and academic_year=school.academic_year for update;
  if not found then raise exception 'Section unavailable for current academic year'; end if;
  if admission is null or upper(trim(admission)) !~ '^[A-Z0-9/-]{1,30}$' or pupil is null or length(trim(pupil)) not between 1 and 120
    or length(tamil_name)>120 or guardian is null or length(trim(guardian)) not between 1 and 120
    or phone is null or phone !~ '^[0-9]{10}$' or birth_date is null or birth_date >= (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Invalid admission details'; end if;
  if exists(select 1 from students where school_id=school.id and upper(admission_no)=upper(trim(admission))) then raise exception 'Admission number already registered'; end if;
  select coalesce(max(roll_no),0)+1 into next_roll from students where section_id=section;
  insert into students(school_id,section_id,admission_no,name,name_ta,dob,guardian_name,guardian_phone,roll_no,admitted_on)
    values(school.id,sec.id,upper(trim(admission)),trim(pupil),coalesce(nullif(trim(tamil_name),''),trim(pupil)),birth_date,trim(guardian),phone,next_roll,(now() at time zone 'Asia/Kolkata')::date)
    returning id into student_id_new;
  insert into fee_records(school_id,student_id,term,amount_due,due_date)
    select school.id,student_id_new,f.term,f.amount,f.due_date from fee_structures f
    where f.school_id=school.id and f.standard=sec.standard and f.term=school.current_term;
  insert into audit_log(school_id,actor_id,action,entity,entity_id) values(school.id,auth.uid(),'admitted','student',student_id_new);
  return student_id_new;
end $$;
alter table public.students add column if not exists guardian_name text;
revoke all on function public.admit_student(uuid,text,text,text,date,text,text) from public,anon;
grant execute on function public.admit_student(uuid,text,text,text,date,text,text) to authenticated;
commit;
