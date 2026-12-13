/**
 * Supabase-backed repository.
 *
 * Implements the same surface as the demo repository, so switching
 * NEXT_PUBLIC_DATA_MODE from "demo" to "supabase" needs no component changes.
 *
 * ── STATUS ────────────────────────────────────────────────────────────
 * The queries here are written against the schema in supabase/01_schema.sql
 * and rely on the policies in supabase/02_rls.sql. They have NOT yet been
 * exercised against a live project — this file exists so that wiring up your
 * first real school is an afternoon of verification rather than a rewrite.
 * Work through docs/SUPABASE.md when you get there; expect to fix a column
 * name or two, not the structure.
 * ──────────────────────────────────────────────────────────────────────
 *
 * Note that RLS does most of the filtering. Queries deliberately do NOT add
 * `.eq('school_id', ...)` everywhere: the policy already restricts rows to the
 * caller's school, and duplicating that in the client invites the mistake of
 * trusting the client-side filter.
 */

import { gradeFor, pct, todayISO } from '@/lib/utils'
import { getSupabase, unwrap } from './supabase-client'
import type {
  Admission, Announcement, AttendanceRecord, AttendanceStatus, AttendanceSummary,
  ClassAttendanceRow, ClassSection, DashboardStats, Exam, FeeRecord, FeePayment, Homework,
  HomeworkCoverageRow, Mark, School, SessionUser, Staff, Student, Subject,
} from './types'

const sb = () => getSupabase()

// Supabase applies a configurable row cap. Always sort by a unique key and
// advance by the number returned, even when the project caps below 1,000.
async function allRows<T>(query: {
  range(from: number, to: number): PromiseLike<{
    data: T[] | null
    error: { message: string } | null
    count: number | null
  }>
}): Promise<T[]> {
  const rows: T[] = []
  do {
    const page = await query.range(rows.length, rows.length + 999)
    const batch = unwrap(page)
    if (!batch.length) break
    rows.push(...batch)
    if (page.count === null ? batch.length < 1000 : rows.length >= page.count) break
  } while (true)
  return rows
}

/* ── Row mappers ────────────────────────────────────────────────── */
/* The database uses snake_case; the app's types already do too, so most
   of these are pass-throughs with a couple of computed fields. */

// Optional translated names in imported registers may be null or blank.
function withTamilName<T extends {name: string; name_ta: string}>(row: T): T {
  return { ...row, name_ta: row.name_ta?.trim() || row.name }
}

function toSection(r: Record<string, unknown>): ClassSection {
  return {
    id: r.id as string,
    school_id: r.school_id as string,
    standard: r.standard as number,
    section: r.section as string,
    label: (r.label as string) ?? `${r.standard}-${r.section}`,
    class_teacher_id: (r.class_teacher_id as string) ?? null,
    room: (r.room as string) ?? '',
    strength: (r.strength as number) ?? 0,
  }
}

function toStaff(r: Record<string, unknown>): Staff {
  return {
    id: r.id as string,
    school_id: r.school_id as string,
    name: r.full_name as string,
    role: r.role as Staff['role'],
    designation: (r.designation as string) ?? '',
    designation_ta: (r.designation_ta as string) ?? '',
    phone: (r.phone as string) ?? '',
    email: (r.email as string) ?? '',
    subjects: (r.subjects as string[]) ?? [],
    class_teacher_of: (r.class_teacher_of as string[]) ?? [],
    joined_on: (r.joined_on as string) ?? '',
  }
}

export const supabaseRepo = {
  /* ── School & reference data ─────────────────────────── */
  async getSchool(): Promise<School> {
    const rows = unwrap(await sb().from('schools').select('*').limit(1))
    const r = (rows as Record<string, unknown>[])[0]
    if (!r) throw new Error('No school row visible. Check that your profile row has the right school_id.')
    return {
      id: r.id as string,
      name: r.name as string,
      name_ta: (r.name_ta as string) ?? (r.name as string),
      board: r.board as School['board'],
      city: (r.city as string) ?? '',
      district: (r.district as string) ?? '',
      phone: (r.phone as string) ?? '',
      email: (r.email as string) ?? '',
      address: (r.address as string) ?? '',
      current_term: Number(r.current_term),
      academic_year: r.academic_year as string,
      udise_code: (r.udise_code as string) ?? '',
      logo_text: (r.logo_text as string) ?? 'TN',
      working_days_this_term: (r.working_days_term as number) ?? 58,
      term_fee_target: 0,
    }
  },

  async getSections(): Promise<ClassSection[]> {
    const rows = unwrap(
      await sb()
        .from('sections')
        .select('*, schools!inner(academic_year), students(count)')
        .eq('students.active', true)
        .order('standard')
        .order('section'),
    ) as Record<string, unknown>[]

    return rows.filter(r => (r.schools as School).academic_year === r.academic_year).map((r) => {
      const counts = r.students as { count: number }[] | undefined
      return toSection({ ...r, strength: counts?.[0]?.count ?? 0 })
    })
  },

  async getSubjects(): Promise<Subject[]> {
    const rows = unwrap(await sb().from('subjects').select('*').order('code')) as Subject[]
    return rows.map(withTamilName)
  },

  async getStaff(): Promise<Staff[]> {
    const [profiles, sections] = await Promise.all([
      sb().from('profiles').select('*').in('role', ['teacher','admin','principal','correspondent']).eq('active', true).order('full_name'),
      sb().from('sections').select('id, class_teacher_id, academic_year, schools!inner(academic_year)'),
    ])

    const secRows = unwrap(sections)
    const byTeacher = new Map<string, string[]>()
    for (const s of secRows) {
      const school = Array.isArray(s.schools) ? s.schools[0] : s.schools
      if (!s.class_teacher_id || s.academic_year !== school?.academic_year) continue
      byTeacher.set(s.class_teacher_id, [...(byTeacher.get(s.class_teacher_id) ?? []), s.id])
    }

    return (unwrap(profiles) as Record<string, unknown>[]).map((r) =>
      toStaff({ ...r, class_teacher_of: byTeacher.get(r.id as string) ?? [] }),
    )
  },

  /* ── Students ────────────────────────────────────────── */
  async admitStudent(input: Admission): Promise<string> {
    const { data, error } = await sb().rpc('admit_student', { ...input })
    if (error) throw error
    return data as string
  },

  async getStudents(filter?: {
    sectionId?: string
    standard?: number
    query?: string
  }): Promise<Student[]> {
    let q = sb().from('students').select('*, sections!inner(academic_year, schools!inner(academic_year))', { count: 'exact' }).eq('active', true)

    if (filter?.sectionId) q = q.eq('section_id', filter.sectionId)
    if (filter?.query) {
      const term = filter.query.replace(/[^\p{L}\p{M}\p{N} ./-]/gu, '').slice(0, 80)
      q = q.or(
        [
          `name.ilike.%${term}%`,
          `name_ta.ilike.%${term}%`,
          `admission_no.ilike.%${term}%`,
          `guardian_name.ilike.%${term}%`,
          `father_name.ilike.%${term}%`,
          `guardian_phone.ilike.%${term}%`,
        ].join(','),
      )
    }

    if (filter?.standard) q = q.eq('sections.standard', filter.standard)
    const rows = await allRows(q.order('roll_no').order('id'))
    return (rows.filter(row => row.sections.academic_year === row.sections.schools.academic_year) as Student[]).map(withTamilName)
  },

  async getStudent(id: string): Promise<Student | null> {
    const rows = unwrap(await sb().from('students').select('*').eq('id', id).limit(1)) as Student[]
    return rows[0] ? withTamilName(rows[0]) : null
  },

  /* ── Attendance ──────────────────────────────────────── */
  async getAttendanceForSection(sectionId: string, date: string): Promise<AttendanceRecord[]> {
    return allRows(sb().from('attendance').select('*', { count: 'exact' })
      .eq('section_id', sectionId).eq('date', date).order('id'))
  },

  async saveAttendance(input: {
    sectionId: string
    date: string
    markedBy: string
    entries: { studentId: string; status: AttendanceStatus }[]
  }): Promise<{ saved: number; absentees: Student[] }> {
    const schoolId = (await this.getSchool()).id

    const rows = input.entries.map((e) => ({
      school_id: schoolId,
      student_id: e.studentId,
      section_id: input.sectionId,
      date: input.date,
      status: e.status,
      marked_by: input.markedBy,
      marked_at: new Date().toISOString(),
    }))

    // (student_id, date) is unique, so re-submitting a class corrects it.
    unwrap(await sb().from('attendance').upsert(rows, { onConflict: 'student_id,date' }).select('id'))

    const absentIds = input.entries.filter((e) => e.status === 'absent').map((e) => e.studentId)
    const absentees = absentIds.length
      ? ((unwrap(await sb().from('students').select('*').in('id', absentIds)) as Student[]) ?? [])
      : []

    return { saved: rows.length, absentees }
  },

  async getAttendanceSummary(studentId: string): Promise<AttendanceSummary> {
    const { data, error } = await sb().from('attendance_summary')
      .select('student_id, present, absent, late, total, percentage').eq('student_id', studentId).maybeSingle()
    if (error) throw error
    return data ?? { student_id: studentId, present: 0, absent: 0, late: 0, total: 0, percentage: 0 }
  },

  async getLowAttendanceStudents(threshold = 75) {
    const rows = await allRows(sb().from('attendance_summary')
      .select('*, students!inner(*, sections!inner(*, schools!inner(academic_year)))', { count: 'exact' })
      .eq('students.active', true).lt('percentage', threshold)
      .order('percentage').order('student_id')) as Record<string, unknown>[]

    return rows
      .map((r) => {
        const student = r.students as Student | null
        if (!student) return null
        const section = (student as unknown as { sections?: Record<string, unknown> }).sections
        if (!section || section.academic_year !== (section.schools as School).academic_year) return null
        return {
          student: withTamilName(student),
          summary: {
            student_id: r.student_id as string,
            present: r.present as number,
            absent: r.absent as number,
            late: r.late as number,
            total: r.total as number,
            percentage: Number(r.percentage),
          },
          section: section ? toSection(section) : ({} as ClassSection),
        }
      })
      .filter(Boolean) as { student: Student; summary: AttendanceSummary; section: ClassSection }[]
  },

  async getClassAttendanceToday(date = todayISO()): Promise<ClassAttendanceRow[]> {
    const [sections, records] = await Promise.all([
      this.getSections(),
      allRows(sb().from('attendance').select('section_id, status, students!inner(section_id)', { count: 'exact' })
        .eq('date', date).eq('students.active', true).order('id')),
    ])
    const rows = records.filter(row => {
      const pupil = Array.isArray(row.students) ? row.students[0] : row.students
      return row.section_id === pupil?.section_id
    })

    return sections.map((sec) => {
      const mine = rows.filter((r) => r.section_id === sec.id)
      const present = mine.filter((r) => r.status !== 'absent').length
      const absent = mine.filter((r) => r.status === 'absent').length
      return {
        section_id: sec.id,
        label: sec.label,
        strength: sec.strength,
        present,
        absent,
        percentage: mine.length ? pct(present, mine.length) : 0,
        marked: mine.length > 0 && mine.length === sec.strength,
      }
    })
  },

  /* ── Fees ────────────────────────────────────────────── */
  async getFeeRecords(filter?: {
    term?: number
    status?: FeeRecord['status'] | 'unpaid'
    sectionId?: string
    query?: string
  }) {
    let q = sb().from('fee_records').select('*, students!inner(*, sections(*))', { count: 'exact' })

    if (filter?.term) q = q.eq('term', filter.term)
    if (filter?.status === 'unpaid') q = q.neq('status', 'paid')
    else if (filter?.status) q = q.eq('status', filter.status)

    if (filter?.sectionId) q = q.eq('students.section_id', filter.sectionId)
    const rows = await allRows(q.order('id')) as Record<string, unknown>[]

    let joined = rows
      .map((r) => {
        const student = r.students as (Student & { sections?: Record<string, unknown> }) | null
        if (!student) return null
        const { sections, ...rest } = student
        return {
          record: r as unknown as FeeRecord,
          student: withTamilName(rest),
          section: sections ? toSection(sections) : ({} as ClassSection),
        }
      })
      .filter(Boolean) as { record: FeeRecord; student: Student; section: ClassSection }[]

    if (filter?.query) {
      const term = filter.query.toLowerCase().trim()
      joined = joined.filter(
        (r) =>
          r.student.name.toLowerCase().includes(term) ||
          r.student.name_ta?.toLowerCase().includes(term) ||
          r.student.admission_no.toLowerCase().includes(term) ||
          (r.student.guardian_phone ?? '').includes(term),
      )
    }
    return joined
  },

  async getFeeRecordsForStudent(studentId: string): Promise<FeeRecord[]> {
    return unwrap(
      await sb().from('fee_records').select('*').eq('student_id', studentId).order('term'),
    ) as FeeRecord[]
  },

  async getFeePayments(feeId: string): Promise<FeePayment[]> {
    return allRows(sb().from('fee_payments').select('id, fee_id, amount, method, recorded_at, balance_after, receipt_no', { count: 'exact' })
      .eq('fee_id', feeId).order('recorded_at', { ascending: false }).order('receipt_no', { ascending: false }))
  },

  async recordPayment(input: { feeId: string; amount: number; method: string; requestId: string }): Promise<void> {
    const { error } = await sb().rpc('collect_fee', { fee: input.feeId, payment: input.amount, mode: input.method, request_id: input.requestId })
    if (error) throw error
  },

  async sendFeeReminders(term: number): Promise<number> {
    // Counting here; actual WhatsApp dispatch belongs in a server route or an
    // Edge Function so the API token never reaches the browser.
    const { count, error } = await sb().from('fee_records').select('id', { head: true, count: 'exact' })
      .eq('term', term).neq('status', 'paid')
    if (error) throw error
    return count ?? 0
  },

  /* ── Exams & marks ───────────────────────────────────── */
  async getExams(): Promise<Exam[]> {
    const rows = unwrap(await sb().from('exams').select('*').order('start_date')) as Exam[]
    return rows.map(exam => ({ ...withTamilName(exam), start_date: exam.start_date ?? '', end_date: exam.end_date ?? '' }))
  },

  async getMarks(examId: string, sectionId: string): Promise<Mark[]> {
    return allRows(sb().from('marks').select('*, students!inner(id)', { count: 'exact' })
      .eq('exam_id', examId).eq('students.section_id', sectionId).eq('students.active', true).order('id'))
  },

  async saveMarks(
    entries: { examId: string; studentId: string; subjectId: string; marks: number | null }[],
  ): Promise<number> {
    const schoolId = (await this.getSchool()).id
    const rows = entries.map((e) => ({
      school_id: schoolId,
      exam_id: e.examId,
      student_id: e.studentId,
      subject_id: e.subjectId,
      marks_obtained: e.marks,
      absent: e.marks === null,
      updated_at: new Date().toISOString(),
    }))

    unwrap(
      await sb()
        .from('marks')
        .upsert(rows, { onConflict: 'exam_id,student_id,subject_id' })
        .select('id'),
    )
    return rows.length
  },

  async getReportCard(studentId: string, examId: string) {
    const student = await this.getStudent(studentId)
    if (!student) return null

    const [sections, exams, subjects, marks, summary] = await Promise.all([
      this.getSections(),
      this.getExams(),
      this.getSubjects(),
      sb().from('marks').select('*').eq('exam_id', examId).eq('student_id', studentId),
      this.getAttendanceSummary(studentId),
    ])

    const section = sections.find((s) => s.id === student.section_id)
    const exam = exams.find((e) => e.id === examId)
    if (!section || !exam || !exam.standards.includes(section.standard)) return null

    const myMarks = unwrap(marks) as Mark[]
    const mySubjects = subjects.filter((s) => s.standards.includes(section.standard))

    const rows = mySubjects.map((sub) => {
      const m = myMarks.find((x) => x.subject_id === sub.id)
      const obtained = m?.absent ? null : (m?.marks_obtained ?? null)
      return {
        subject: sub,
        obtained,
        absent: m?.absent ?? false,
        max: sub.max_marks,
        grade: obtained === null ? '—' : gradeFor((obtained / sub.max_marks) * 100),
        passed: obtained !== null && obtained >= sub.pass_marks,
      }
    })

    const attempted = rows.filter((r) => r.obtained !== null)
    const total = attempted.reduce((s, r) => s + (r.obtained ?? 0), 0)
    const complete = rows.length > 0 && rows.every(row => row.absent || row.obtained !== null)
    const maxTotal = rows.reduce((s, r) => s + r.max, 0)
    const percentage = maxTotal ? Math.round((total / maxTotal) * 1000) / 10 : 0

    // Rank within the section.
    const classmates = unwrap(
      await sb().from('students').select('id').eq('section_id', student.section_id),
    ) as { id: string }[]

    const classMarks = unwrap(
      await sb()
        .from('marks')
        .select('student_id, marks_obtained, absent')
        .eq('exam_id', examId)
        .in('student_id', classmates.map((c) => c.id)),
    ) as { student_id: string; marks_obtained: number | null; absent: boolean }[]

    const totals = new Map<string, number>()
    for (const m of classMarks) {
      if (m.absent) continue
      totals.set(m.student_id, (totals.get(m.student_id) ?? 0) + Number(m.marks_obtained ?? 0))
    }
    const ranked = Array.from(totals.entries()).sort((a, b) => b[1] - a[1])
    const rank = ranked.findIndex(([id]) => id === studentId) + 1

    const staff = await this.getStaff()

    return {
      student,
      section,
      exam,
      rows,
      total,
      maxTotal,
      percentage,
      complete,
      grade: complete ? gradeFor(percentage) : '—',
      rank: rank || classmates.length,
      classSize: classmates.length,
      passed: complete && rows.every(r => r.passed),
      attendance: summary,
      classTeacher: staff.find((s) => s.id === section.class_teacher_id)?.name ?? '—',
    }
  },

  /* ── Communication ───────────────────────────────────── */
  async getAnnouncements(limit?: number): Promise<Announcement[]> {
    let q = sb().from('announcements').select('*').order('sent_at', { ascending: false })
    if (limit) q = q.limit(limit)
    return unwrap(await q) as Announcement[]
  },

  async getAnnouncementsForStudent(student: Student): Promise<Announcement[]> {
    const { data, error } = await sb().from('sections').select('standard').eq('id', student.section_id).single()
    if (error) throw error
    return unwrap(await sb().from('announcements').select('*').contains('channels', ['portal'])
      .or('section_id.is.null,section_id.eq.' + student.section_id)
      .or('standard.is.null,standard.eq.' + Number(data.standard))
      .order('sent_at', { ascending: false }).limit(5)) as Announcement[]
  },

  async sendAnnouncement(input: {
    title: string
    body: string
    standard: number | null
    channels: Announcement['channels']
    sentBy: string
  }): Promise<Announcement> {
    const school = await this.getSchool()
    const schoolId = school.id
    let countQuery = sb().from('students').select('id, sections!inner(id)', { count: 'exact', head: true })
      .eq('active', true).eq('sections.academic_year', school.academic_year)
    if (input.standard) countQuery = countQuery.eq('sections.standard', input.standard)
    const { count, error } = await countQuery
    if (error) throw error
    const recipients = count ?? 0

    const inserted = unwrap(
      await sb()
        .from('announcements')
        .insert({
          school_id: schoolId,
          title: input.title,
          body: input.body,
          standard: input.standard,
          channels: input.channels,
          sent_by: input.sentBy,
          recipients,
          delivered: 0,
          read: 0,
        })
        .select('*'),
    ) as Announcement[]

    // Actual WhatsApp/SMS dispatch goes in a server route or Edge Function,
    // which then updates `delivered`. See docs/WHATSAPP.md.
    return inserted[0]
  },

  /* ── Dashboard ───────────────────────────────────────── */
  async getDashboardStats(date = todayISO()): Promise<DashboardStats> {
    const { data, error } = await sb().rpc('school_day_summary', { school_day: date })
    if (error || !data) throw new Error('Dashboard unavailable')
    return data as DashboardStats
  },

  async getCollectionTrend(): Promise<{ month: string; amount: number }[]> {
    const { data, error } = await sb().rpc('collection_months')
    if (error) throw error
    return ((data ?? []) as { month_key: string; amount: number }[]).reverse().map(row => ({
      month: row.month_key,
      amount: Number(row.amount),
    }))
  },

  /** In Supabase mode people sign in for real, so there are no demo users. */
  async getDemoUsers(): Promise<SessionUser[]> {
    return []
  },

  /* ── Real auth ───────────────────────────────────────── */
  async currentUser(): Promise<SessionUser> {
    const { data, error } = await sb().auth.getUser()
    if (error) throw new Error(error.message)
    if (!data.user) throw new Error('Sign-in returned no user')

    const profiles = unwrap(
      await sb().from('profiles').select('*').eq('id', data.user.id).eq('active', true).limit(1),
    ) as Record<string, unknown>[]
    const p = profiles[0]
    if (!p) throw new Error('Signed in, but this account has no profile row yet.')

    const sections = unwrap(
      await sb().from('sections').select('id').eq('class_teacher_id', data.user.id),
    ) as { id: string }[]

    let studentIds: string[] = []
    if (p.role === 'parent' || p.role === 'student') {
      const wards = unwrap(
        await sb().from('guardians').select('student_id, students!inner(id)').eq('profile_id', data.user.id)
          .eq('students.active', true).order('student_id'),
      ) as { student_id: string }[]
      studentIds = wards.map(row => row.student_id)
    }

    return {
      id: p.id as string,
      school_id: p.school_id as string,
      name: p.full_name as string,
      role: p.role as SessionUser['role'],
      designation: (p.designation as string) ?? '',
      email: (p.email as string) ?? data.user.email ?? '',
      section_ids: sections.map((s) => s.id),
      ...(studentIds.length ? { student_id: studentIds[0], student_ids: studentIds } : {}),
    }
  },

  async signOut(): Promise<void> {
    await sb().auth.signOut()
  },

  /* ── Homework ──────────────────────────────────────────────── */

  async getHomework(opts: {
    sectionId?: string
    onOrAfter?: string
    limit?: number
  } = {}): Promise<Homework[]> {
    let q = sb()
      .from('homework')
      .select('*')
      .order('assigned_on', { ascending: false })
      .order('created_at', { ascending: false })

    if (opts.sectionId) q = q.eq('section_id', opts.sectionId)
    if (opts.onOrAfter) q = q.gte('assigned_on', opts.onOrAfter)
    if (opts.limit) q = q.limit(opts.limit)

    return unwrap(await q) as Homework[]
  },

  /**
   * A parent's view. The RLS policy already limits homework to sections their
   * child sits in, so this only needs the student's own section to order the
   * result — it is not what enforces the boundary.
   */
  async getHomeworkForStudent(studentId: string, limit = 20): Promise<Homework[]> {
    const student = unwrap(
      await sb().from('students').select('section_id').eq('id', studentId).single(),
    ) as { section_id: string } | null
    if (!student) return []

    return unwrap(
      await sb()
        .from('homework')
        .select('*')
        .eq('section_id', student.section_id)
        .order('assigned_on', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(limit),
    ) as Homework[]
  },

  async saveHomework(input: {
    sectionId: string
    subjectId: string
    title: string
    description: string
    dueOn: string
    assignedBy: string
    assignedOn?: string
  }): Promise<Homework> {
    const schoolId = (await this.getSchool()).id

    return unwrap(
      await sb()
        .from('homework')
        .insert({
          school_id: schoolId,
          section_id: input.sectionId,
          subject_id: input.subjectId,
          title: input.title.trim(),
          description: input.description.trim(),
          assigned_on: input.assignedOn ?? todayISO(),
          due_on: input.dueOn,
          assigned_by: input.assignedBy,
        })
        .select()
        .single(),
    ) as Homework
  },

  async deleteHomework(id: string): Promise<void> {
    unwrap(await sb().from('homework').delete().eq('id', id).select('id').single())
  },

  /**
   * Which sections have homework posted for a day.
   *
   * Every section is returned, including the ones with nothing — a coverage
   * view that silently omits the classes that did not post would hide exactly
   * the thing it exists to surface.
   */
  async getHomeworkCoverage(date?: string): Promise<HomeworkCoverageRow[]> {
    const day = date ?? todayISO()

    const [sections, rows] = await Promise.all([
      this.getSections(),
      sb()
        .from('homework')
        .select('section_id, subjects(name)')
        .eq('assigned_on', day),
    ])

    // PostgREST returns an embedded one-to-one as an object on some versions
    // and a single-element array on others, so normalise rather than assume.
    const hw = unwrap(rows) as {
      section_id: string
      subjects: { name: string } | { name: string }[] | null
    }[]

    const subjectName = (s: (typeof hw)[number]['subjects']): string => {
      if (!s) return ''
      return Array.isArray(s) ? (s[0]?.name ?? '') : s.name
    }

    return sections.map((sec) => {
      const mine = hw.filter((h) => h.section_id === sec.id)
      return {
        section_id: sec.id,
        label: sec.label,
        count: mine.length,
        subjects: mine.map((h) => subjectName(h.subjects)).filter(Boolean),
      }
    })
  },
}
