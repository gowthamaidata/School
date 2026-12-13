import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const db = new PGlite()
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const sql = async (query, args = []) => (await db.query(query, args)).rows
const first = async (query, args = []) => Object.values((await sql(query, args))[0])[0]
const roles = ['principal','correspondent','admin','teacher','teacher','parent','student','principal']
async function as(n) {
  await db.exec('reset role; set role authenticated')
  await sql("select set_config('request.jwt.claim.sub',$1,false)", [id(n)])
}
async function count(table) { return Number(await first('select count(*) from ' + table)) }

before(async () => {
  await db.exec(`create schema auth; create role anon; create role authenticated;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth,public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon,authenticated;
    alter default privileges in schema public grant all on sequences to anon,authenticated;`)
  const migrations = ['01_schema','02_rls','04_workflows','05_fee_payments','06_admissions','07_reporting']
  for (let pass=0; pass<2; pass++) for (const file of migrations) {
    await db.exec(await readFile(new URL('../supabase/'+file+'.sql', import.meta.url),'utf8'))
  }
  for (const n of [10,11]) await sql("insert into schools(id,name,city,academic_year) values($1,'Sample','Karur','2026–27')",[id(n)])
  for (const [i,role] of roles.entries()) {
    await sql("insert into auth.users values($1,$2,now())",[id(i+1),'fixture'+i+'@example.invalid'])
    await sql('insert into profiles(id,school_id,role,full_name) values($1,$2,$3,$4)',[id(i+1),id(i===7?11:10),role,role])
  }
  for (const [section,school,teacher,standard] of [[20,10,4,8],[21,10,null,9],[22,11,null,8]]) {
    await sql("insert into sections(id,school_id,standard,section,academic_year,class_teacher_id) values($1,$2,$3,'A','2026–27',$4)", [id(section),id(school),standard,teacher?id(teacher):null])
    await sql("insert into students(id,school_id,section_id,admission_no,name) values($1,$2,$3,$4,'Sample pupil')",[id(section+10),id(school),id(section),String(section)])
  }
  for (const [profile,relation] of [[6,'parent'],[7,'self']]) await sql('insert into guardians(school_id,profile_id,student_id,relation) values($1,$2,$3,$4)', [id(10),id(profile),id(30),relation])
  for (const standard of [null,8,9]) await sql("insert into announcements(school_id,title,body,standard) values($1,'Circular','Sample text',$2)",[id(10),standard])
  await sql("insert into fee_records(id,school_id,student_id,amount_due,term,due_date) values($1,$2,$3,1000,1,current_date)",[id(40),id(10),id(30)])
})
after(() => db.close())

test('office, unassigned teacher, parent, student and second school see their own scope', async () => {
  for (const [actor,students,fees] of [[1,2,1],[2,2,1],[3,2,1],[4,1,0],[5,0,0],[6,1,1],[7,1,0],[8,1,0]]) {
    await as(actor); assert.equal(await count('students'),students); assert.equal(await count('fee_records'),fees)
  }
  await as(6); assert.equal(await count('announcements'),2); assert.equal(await count('profiles'),1)
  await db.exec('reset role; set role anon')
  await assert.rejects(count('students'))
})
test('role and tenant identity are immutable to application accounts', async () => {
  for (const actor of [1,3,6]) {
    await as(actor)
    await assert.rejects(sql("update profiles set role='principal' where id=$1",[id(actor)]))
  }
})
test('parent submission, duplicate rejection, assigned teacher review, family status and audit', async () => {
  await as(6)
  const submit = ward => first("select request_student_leave($1,(now() at time zone 'Asia/Kolkata')::date,'personal')",[id(ward)])
  await assert.rejects(submit(31))
  const request = await submit(30)
  await assert.rejects(submit(30))
  const approve = () => sql("select review_student_leave($1,'approved')",[request])
  await assert.rejects(approve())
  for (const actor of [5,7,8]) { await as(actor); assert.equal(await count('leave_requests'),0); await assert.rejects(approve()) }
  await as(4); await approve(); await assert.rejects(approve())
  await as(6); assert.equal(await first('select status from leave_requests'),'approved')
  await as(1); assert.equal(await count('audit_log'),2)
})
test('only authorized administrators can change access and initiate throttled recovery', async () => {
  const op = (target, action) => first('select manage_school_account($1,$2)',[id(target),action])
  await as(6); await assert.rejects(op(3,'deactivate'))
  await as(3); await assert.rejects(op(2,'deactivate')); await assert.rejects(op(8,'reset'))
  assert.match(await op(6,'reset'), /example\.invalid$/); await assert.rejects(op(6,'reset'))
  await op(6,'deactivate'); await as(6); assert.equal(await count('students'),0)
  await as(2); await op(6,'activate'); await as(6); assert.equal(await count('students'),1)
})
test('atomic fee installments, retry deduplication, balance, receipt scope and overpayment', async () => {
  const collect = (amount, key) => first("select collect_fee($1,$2,'Cash',$3)",[id(40),amount,id(key)])
  await as(4); await assert.rejects(collect(200,50))
  await as(3); await collect(200,50); await collect(200,50); await assert.rejects(collect(201,50))
  await collect(100.25,51); await assert.rejects(collect(900,52)); await assert.rejects(collect(-5,53))
  assert.equal(Number(await first('select amount_paid from fee_records')),300.25)
  assert.equal(await count('fee_payments'),2)
  assert.equal((await first('select school_day_summary(current_date)')).fees_outstanding,699.75)
  assert.equal(Number(await first('select amount from collection_months()')),300.25)
  await assert.rejects(sql('update fee_records set amount_paid=0'))
  await as(6); assert.equal(await count('fee_payments'),2)
  await as(8); assert.equal(await count('fee_payments'),0)
})
test('teacher register checks student membership and school links', async () => {
  const mark = (student, section) => sql("insert into attendance(school_id,student_id,section_id,date,status) values($1,$2,$3,current_date,'present')",[id(10),id(student),id(section)])
  await as(4); await mark(30,20); await assert.rejects(mark(31,20)); await assert.rejects(mark(31,21))
  await as(6); assert.equal(await count('attendance_summary'),1)
  await as(8); assert.equal(await count('attendance_summary'),0)
  await as(3); await assert.rejects(sql("insert into guardians(school_id,student_id,profile_id) values($1,$2,$3)",[id(10),id(32),id(6)]))
})

test('office admission creates the class roll and configured fee together', async () => {
  await db.exec('reset role')
  await sql("insert into fee_structures(school_id,standard,term,label,amount,due_date) values($1,8,1,'Tuition',1500,current_date)",[id(10)])
  const admit = () => first("select admit_student($1,'TN/100','Sample child','','2015-01-01','Guardian','0000000000')",[id(20)])
  await as(4); await assert.rejects(admit())
  await as(3); const pupil = await admit(); await assert.rejects(admit())
  assert.equal(Number(await first('select amount_due from fee_records where student_id=$1',[pupil])),1500)
  await as(4); assert.equal(await count('students'),2)
})

test('daily reporting keeps alumni records but counts only the current active roll', async () => {
  await as(1)
  const summary = () => first('select school_day_summary(current_date)')
  const baseline = await summary()
  await db.exec('reset role')
  await sql("insert into sections(id,school_id,standard,section,academic_year) values($1,$2,8,'A','2025–26')",[id(90),id(10)])
  for (const [pupil,section] of [[91,90],[92,20]]) {
    await sql("insert into students(id,school_id,section_id,admission_no,name) values($1,$2,$3,$4,'Alumnus')",[id(pupil),id(10),id(section),String(pupil)])
    await sql("insert into attendance(school_id,student_id,section_id,date,status) values($1,$2,$3,current_date,'absent')",[id(10),id(pupil),id(section)])
  }
  await sql("update students set active=false where id=$1",[id(92)])
  await as(1)
  assert.deepEqual(await summary(), baseline)
  assert.equal(await first('select count(*)::int from attendance where student_id in ($1,$2)',[id(91),id(92)]),2)
})

test('ledger rejects non-finite values and settles the exact remaining paise', async () => {
  await db.exec('reset role')
  await sql("insert into fee_records(id,school_id,student_id,amount_due,term,due_date) values($1,$2,$3,10,3,current_date)",[id(93),id(10),id(30)])
  await as(3)
  const pay = (amount, key) => first("select collect_fee($1,$2,'UPI',$3)",[id(93),amount,id(key)])
  await assert.rejects(pay('NaN',94))
  await assert.rejects(pay('0.001',95))
  await pay('9.99',96)
  await pay('0.01',97)
  assert.equal(await first('select status from fee_records where id=$1',[id(93)]),'paid')
  assert.equal(Number(await first('select balance_after from fee_payments where id=$1',[id(97)])),0)
})

test('a class is pending after mid-day admission until the new pupil is marked', async () => {
  await as(1)
  const snapshot = () => first('select school_day_summary(current_date)')
  const partial = await snapshot()
  assert.equal(partial.present_today, 1)
  assert.equal(partial.sections_marked, 0)
  const admitted = await first("select id from students where admission_no='TN/100'")
  await as(4)
  await sql("insert into attendance(school_id,student_id,section_id,date,status) values($1,$2,$3,current_date,'late')", [id(10),admitted,id(20)])
  await assert.rejects(sql("insert into attendance(school_id,student_id,section_id,date,status) values($1,$2,$3,current_date,'absent')", [id(10),admitted,id(20)]), { code: '23505' })
  await as(1)
  const completed = await snapshot()
  assert.equal(completed.sections_marked, 1)
  assert.equal(completed.present_today, 2)
})

test('the daily summary explicitly denies non-office callers', async () => {
  for (const actor of [4,5,6,7]) {
    await as(actor)
    await assert.rejects(first('select school_day_summary(current_date)'), { code: '42501' })
  }
})

test('academic reporting excludes prior years without dropping historical rows', async () => {
  await as(1)
  assert.equal(await first('select count(*)::int from attendance_summary where student_id=$1',[id(91)]), 0)
  assert.equal(await first('select count(*)::int from attendance where student_id=$1',[id(91)]), 1)
  await db.exec('reset role; set role anon')
  await assert.rejects(count('attendance_summary'))
})

test('invalid new invoices fail before they can affect totals', async () => {
  await db.exec('reset role')
  for (const [due,paid] of [['NaN',0],[-5,0],[100,-1],[200,201],[10,'NaN']]) {
    await assert.rejects(sql('insert into fee_records(school_id,student_id,term,amount_due,amount_paid,due_date) values($1,$2,2,$3,$4,current_date)',[id(10),id(30),due,paid]), { code: '23514' })
  }
})
