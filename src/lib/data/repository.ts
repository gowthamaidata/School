/**
 * Data repository.
 *
 * The whole app talks to this interface and nothing else. `demo` mode serves
 * the built-in seed from memory; `supabase` mode runs the same queries against
 * Postgres with Row-Level Security. Swapping between them is one env var and
 * requires no changes in any component.
 */

import { gradeFor, pct, todayISO } from '@/lib/utils'
import type {
  Admission, Announcement,
  AttendanceRecord,
  AttendanceStatus,
  AttendanceSummary,
  ClassAttendanceRow,
  ClassSection,
  DashboardStats,
  Exam,
  FeeRecord,
  FeePayment,
  Homework,
  HomeworkCoverageRow,
  Mark,
  School,
  SessionUser,
  Staff,
  Student,
  Subject,
} from './types'

import { supabaseRepo } from './supabase-repo'
import {
  ANNOUNCEMENTS,
  ATTENDANCE_SUMMARY,
  CURRENT_TERM,
  DAILY_ATTENDANCE,
  EXAMS,
  FEE_RECORDS, FEE_STRUCTURES,
  HOMEWORK,
  MARKS,
  SCHOOL,
  SECTIONS,
  STAFF,
  STUDENTS,
  SUBJECTS,
  subjectsForStandard,
} from './seed'

const configuredMode = process.env.NEXT_PUBLIC_DATA_MODE ?? 'demo'
if (configuredMode !== 'demo' && configuredMode !== 'supabase') throw new Error('Invalid school data mode')
export const DATA_MODE = configuredMode

export const IS_DEMO = DATA_MODE === 'demo'

/* ══════════════════════════════════════════════════════════
   Mutable in-memory store (demo mode)
   Changes made during a demo stick until the tab is reloaded,
   which is exactly what you want when showing a principal.
   ══════════════════════════════════════════════════════════ */
const summaries = Object.fromEntries(Object.entries(ATTENDANCE_SUMMARY).map(([id, row]) => [id, { ...row }]))
const store = {
  attendance: [...DAILY_ATTENDANCE],
  fees: FEE_RECORDS.map(row => ({ ...row })),
  payments: [] as FeePayment[],
  marks: [...MARKS],
  announcements: [...ANNOUNCEMENTS],
  homework: [...HOMEWORK],
}

const delay = (ms = 90) => new Promise((r) => setTimeout(r, ms))

/* ── Derived helpers ────────────────────────────────────── */

export function sectionById(id: string): ClassSection | undefined {
  return SECTIONS.find((s) => s.id === id)
}

export function studentById(id: string): Student | undefined {
  return STUDENTS.find((s) => s.id === id)
}

export function staffById(id: string): Staff | undefined {
  return STAFF.find((s) => s.id === id)
}

export function subjectById(id: string): Subject | undefined {
  return SUBJECTS.find((s) => s.id === id)
}

/* ══════════════════════════════════════════════════════════
   Public repository API
   ══════════════════════════════════════════════════════════ */

const demoRepo = {
  /* ── School & reference data ─────────────────────────── */
  async getSchool(): Promise<School> {
    await delay(30)
    const name = process.env.NEXT_PUBLIC_SCHOOL_NAME
    const city = process.env.NEXT_PUBLIC_SCHOOL_CITY
    return { ...SCHOOL, ...(name ? { name } : {}), ...(city ? { city } : {}) }
  },

  async getSections(): Promise<ClassSection[]> {
    await delay(30)
    return SECTIONS
  },

  async getSubjects(): Promise<Subject[]> {
    await delay(20)
    return SUBJECTS
  },

  async getStaff(): Promise<Staff[]> {
    await delay(40)
    return STAFF
  },

  /* ── Students ────────────────────────────────────────── */
  async admitStudent(input: Admission): Promise<string> {
    const section = sectionById(input.section)
    if (!section || !/^[A-Z0-9/-]{1,30}$/.test(input.admission) || !input.pupil.trim() || !input.guardian.trim()
      || !/^\d{10}$/.test(input.phone) || !input.birth_date || input.birth_date >= todayISO()
      || STUDENTS.some(s => s.admission_no.toUpperCase() === input.admission)) throw new Error('Invalid admission')
    const id = crypto.randomUUID()
    const roster = STUDENTS.filter(s => s.section_id === section.id)
    STUDENTS.push({ id, school_id: SCHOOL.id, section_id: section.id, admission_no: input.admission, name: input.pupil, name_ta: input.tamil_name || input.pupil,
      guardian_name: input.guardian, father_name: '', mother_name: '', guardian_phone: input.phone, dob: input.birth_date,
      roll_no: Math.max(0,...roster.map(s => s.roll_no))+1, active: true, admitted_on: todayISO(), gender: null, blood_group: '', guardian_email: '', address: '', transport_route: null })
    section.strength++
    summaries[id] = { student_id: id, present: 0, absent: 0, late: 0, total: 0, percentage: 0 }
    const fee = FEE_STRUCTURES.find(f => f.term === CURRENT_TERM && f.standard === section.standard)
    if (fee) store.fees.push({ id: crypto.randomUUID(), school_id: SCHOOL.id, student_id: id, term: fee.term, amount_due: fee.amount,
      amount_paid: 0, due_date: fee.due_date, status: fee.due_date < todayISO() ? 'overdue' : 'pending', paid_on: null, method: null, receipt_no: null })
    return id
  },

  async getStudents(filter?: {
    sectionId?: string
    standard?: number
    query?: string
  }): Promise<Student[]> {
    await delay(60)
    let out = STUDENTS.filter((s) => s.active)

    if (filter?.sectionId) out = out.filter((s) => s.section_id === filter.sectionId)
    if (filter?.standard) {
      const ids = SECTIONS.filter((x) => x.standard === filter.standard).map((x) => x.id)
      out = out.filter((s) => ids.includes(s.section_id))
    }
    if (filter?.query) {
      const q = filter.query.toLowerCase().trim()
      out = out.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.name_ta.toLowerCase().includes(q) ||
          s.guardian_name?.toLowerCase().includes(q) ||
          s.admission_no.toLowerCase().includes(q) ||
          s.father_name.toLowerCase().includes(q) ||
          s.guardian_phone.includes(q),
      )
    }
    return out
  },

  async getStudent(id: string): Promise<Student | null> {
    await delay(30)
    return STUDENTS.find((s) => s.id === id) ?? null
  },

  /* ── Attendance ──────────────────────────────────────── */
  async getAttendanceForSection(
    sectionId: string,
    date: string,
  ): Promise<AttendanceRecord[]> {
    await delay(60)
    return store.attendance.filter((a) => a.section_id === sectionId && a.date === date)
  },

  async saveAttendance(input: {
    sectionId: string
    date: string
    markedBy: string
    entries: { studentId: string; status: AttendanceStatus }[]
  }): Promise<{ saved: number; absentees: Student[] }> {
    await delay(320)

    const previous = new Map(store.attendance.filter(a => a.section_id === input.sectionId && a.date === input.date).map(a => [a.student_id, a.status]))
    for (const entry of input.entries) {
      const summary = summaries[entry.studentId]
      if (!summary) continue
      const before = previous.get(entry.studentId)
      if (!before) summary.total++
      summary.absent = Math.max(0, summary.absent + Number(entry.status === 'absent') - Number(before === 'absent'))
      summary.late = Math.max(0, summary.late + Number(entry.status === 'late') - Number(before === 'late'))
      summary.present = summary.total - summary.absent
      summary.percentage = pct(summary.present, summary.total)
    }
    // Remove any existing rows for this section/date, then insert fresh.
    store.attendance = store.attendance.filter(
      (a) => !(a.section_id === input.sectionId && a.date === input.date),
    )

    for (const e of input.entries) {
      store.attendance.push({
        id: `att_${e.studentId}_${input.date}`,
        school_id: SCHOOL.id,
        student_id: e.studentId,
        section_id: input.sectionId,
        date: input.date,
        status: e.status,
        marked_by: input.markedBy,
        marked_at: new Date().toISOString(),
      })
    }

    const absentees = input.entries
      .filter((e) => e.status === 'absent')
      .map((e) => studentById(e.studentId))
      .filter((s): s is Student => Boolean(s))

    return { saved: input.entries.length, absentees }
  },

  async getAttendanceSummary(studentId: string): Promise<AttendanceSummary> {
    await delay(20)
    return (
      summaries[studentId] ?? {
        student_id: studentId,
        present: 0, absent: 0, late: 0, total: 0, percentage: 0,
      }
    )
  },

  async getLowAttendanceStudents(threshold = 75): Promise<
    { student: Student; summary: AttendanceSummary; section: ClassSection }[]
  > {
    await delay(70)
    return Object.values(summaries)
      .filter((s) => s.total > 0 && s.percentage < threshold)
      .map((summary) => {
        const student = studentById(summary.student_id)!
        return { student, summary, section: sectionById(student.section_id)! }
      })
      .filter((r) => Boolean(r.student))
      .sort((a, b) => a.summary.percentage - b.summary.percentage)
  },

  async getClassAttendanceToday(date = todayISO()): Promise<ClassAttendanceRow[]> {
    await delay(80)
    return SECTIONS.map((sec) => {
      const rows = store.attendance.filter(
        (a) => a.section_id === sec.id && a.date === date,
      )
      const present = rows.filter((r) => r.status !== 'absent').length
      const absent = rows.filter((r) => r.status === 'absent').length
      return {
        section_id: sec.id,
        label: sec.label,
        strength: sec.strength,
        present,
        absent,
        percentage: rows.length ? pct(present, rows.length) : 0,
        marked: rows.length > 0 && rows.length === sec.strength,
      }
    })
  },

  /* ── Fees ────────────────────────────────────────────── */
  async getFeeRecords(filter?: {
    term?: number
    status?: FeeRecord['status'] | 'unpaid'
    sectionId?: string
    query?: string
  }): Promise<{ record: FeeRecord; student: Student; section: ClassSection }[]> {
    await delay(90)
    let rows = store.fees

    if (filter?.term) rows = rows.filter((f) => f.term === filter.term)
    if (filter?.status === 'unpaid') {
      rows = rows.filter((f) => f.status !== 'paid')
    } else if (filter?.status) {
      rows = rows.filter((f) => f.status === filter.status)
    }

    let joined = rows
      .map((record) => {
        const student = studentById(record.student_id)
        if (!student) return null
        return { record, student, section: sectionById(student.section_id)! }
      })
      .filter((r): r is { record: FeeRecord; student: Student; section: ClassSection } =>
        Boolean(r),
      )

    if (filter?.sectionId) {
      joined = joined.filter((r) => r.section.id === filter.sectionId)
    }
    if (filter?.query) {
      const q = filter.query.toLowerCase().trim()
      joined = joined.filter(
        (r) =>
          r.student.name.toLowerCase().includes(q) ||
          r.student.name_ta.toLowerCase().includes(q) ||
          r.student.admission_no.toLowerCase().includes(q) ||
          r.student.guardian_phone.includes(q),
      )
    }
    return joined
  },

  async getFeeRecordsForStudent(studentId: string): Promise<FeeRecord[]> {
    await delay(30)
    return store.fees.filter((f) => f.student_id === studentId).sort((a, b) => a.term - b.term)
  },

  async getFeePayments(feeId: string): Promise<FeePayment[]> {
    return store.payments.filter(p => p.fee_id === feeId).reverse()
  },

  async recordPayment(input: { feeId: string; amount: number; method: string; requestId: string }): Promise<void> {
    await delay(150)
    const rec = store.fees.find(f => f.id === input.feeId)
    if (!rec) throw new Error('Invoice unavailable')
    const prior = store.payments.find(p => p.id === input.requestId)
    if (prior) {
      if (prior.fee_id !== rec.id || prior.amount !== input.amount || prior.method !== input.method) throw new Error('Reference already used')
      return
    }
    if (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount !== Number(input.amount.toFixed(2))
      || Math.round(input.amount * 100) > Math.round(rec.amount_due * 100) - Math.round(rec.amount_paid * 100)) throw new Error('Invalid payment amount')
    rec.amount_paid = Number((rec.amount_paid + input.amount).toFixed(2))
    rec.status = rec.amount_paid === rec.amount_due ? 'paid' : 'partial'
    rec.paid_on = todayISO()
    rec.method = input.method
    const receipt = store.payments.length + 1
    rec.receipt_no = 'P-' + receipt
    store.payments.push({ id: input.requestId, fee_id: rec.id, amount: input.amount, method: input.method,
      recorded_at: new Date().toISOString(), balance_after: Number((rec.amount_due - rec.amount_paid).toFixed(2)), receipt_no: receipt })
  },

  async sendFeeReminders(term = CURRENT_TERM): Promise<number> {
    await delay(600)
    return store.fees.filter((f) => f.term === term && f.status !== 'paid').length
  },

  /* ── Exams & marks ───────────────────────────────────── */
  async getExams(): Promise<Exam[]> {
    await delay(30)
    return EXAMS
  },

  async getMarks(examId: string, sectionId: string): Promise<Mark[]> {
    await delay(90)
    const studentIds = STUDENTS.filter((s) => s.section_id === sectionId).map((s) => s.id)
    return store.marks.filter(
      (m) => m.exam_id === examId && studentIds.includes(m.student_id),
    )
  },

  async saveMarks(
    entries: { examId: string; studentId: string; subjectId: string; marks: number | null }[],
  ): Promise<number> {
    await delay(320)
    for (const e of entries) {
      const existing = store.marks.find(
        (m) =>
          m.exam_id === e.examId &&
          m.student_id === e.studentId &&
          m.subject_id === e.subjectId,
      )
      if (existing) {
        existing.marks_obtained = e.marks
        existing.absent = e.marks === null
      } else {
        store.marks.push({
          id: `mk_${e.examId}_${e.studentId}_${e.subjectId}`,
          school_id: SCHOOL.id,
          exam_id: e.examId,
          student_id: e.studentId,
          subject_id: e.subjectId,
          marks_obtained: e.marks,
          absent: e.marks === null,
          entered_by: 'stf_005',
        })
      }
    }
    return entries.length
  },

  /**
   * Full report card payload: subject rows, totals, grade, class rank
   * and attendance — everything the printed sheet needs.
   */
  async getReportCard(studentId: string, examId: string) {
    await delay(140)
    const student = studentById(studentId)
    if (!student) return null
    const section = sectionById(student.section_id)!
    const exam = EXAMS.find(e => e.id === examId && e.standards.includes(section.standard))
    if (!exam) return null
    const subjects = subjectsForStandard(section.standard)

    const rows = subjects.map((sub) => {
      const mark = store.marks.find(
        (m) => m.exam_id === examId && m.student_id === studentId && m.subject_id === sub.id,
      )
      const obtained = mark?.absent ? null : (mark?.marks_obtained ?? null)
      return {
        subject: sub,
        obtained,
        absent: mark?.absent ?? false,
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

    // Rank within the section for this exam.
    const classmates = STUDENTS.filter((s) => s.section_id === student.section_id)
    const totals = classmates
      .map((c) => {
        const t = store.marks
          .filter((m) => m.exam_id === examId && m.student_id === c.id && !m.absent)
          .reduce((s, m) => s + (m.marks_obtained ?? 0), 0)
        return { id: c.id, t }
      })
      .sort((a, b) => b.t - a.t)
    const rank = totals.findIndex((x) => x.id === studentId) + 1

    const summary = summaries[studentId]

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
      rank,
      classSize: classmates.length,
      passed: complete && rows.every(r => r.passed),
      attendance: summary,
      classTeacher: staffById(section.class_teacher_id ?? '')?.name ?? '—',
    }
  },

  /* ── Communication ───────────────────────────────────── */
  async getAnnouncements(limit?: number): Promise<Announcement[]> {
    await delay(50)
    const sorted = [...store.announcements].sort(
      (a, b) => +new Date(b.sent_at) - +new Date(a.sent_at),
    )
    return limit ? sorted.slice(0, limit) : sorted
  },

  async getAnnouncementsForStudent(student: Student): Promise<Announcement[]> {
    const section = sectionById(student.section_id)
    return (await demoRepo.getAnnouncements()).filter(item => item.channels.includes('portal')
      && (!item.section_id || item.section_id === student.section_id)
      && (!item.standard || item.standard === section?.standard)).slice(0, 5)
  },

  async sendAnnouncement(input: {
    title: string
    body: string
    standard: number | null
    channels: Announcement['channels']
    sentBy: string
  }): Promise<Announcement> {
    await delay(700)
    const recipients = input.standard
      ? STUDENTS.filter(
          (s) => sectionById(s.section_id)?.standard === input.standard,
        ).length
      : STUDENTS.length

    const ann: Announcement = {
      id: `ann_${Date.now()}`,
      school_id: SCHOOL.id,
      title: input.title,
      body: input.body,
      section_id: null,
      standard: input.standard,
      channels: input.channels,
      sent_by: input.sentBy,
      sent_at: new Date().toISOString(),
      recipients,
      delivered: 0,
      read: 0,
    }
    store.announcements.unshift(ann)
    return ann
  },

  /* ── Dashboard aggregate ─────────────────────────────── */
  async getDashboardStats(date = todayISO()): Promise<DashboardStats> {
    await delay(120)

    const todayRows = store.attendance.filter((a) => a.date === date)
    const present = todayRows.filter((r) => r.status !== 'absent').length
    const absent = todayRows.filter((r) => r.status === 'absent').length
    const markedSections = SECTIONS.filter(sec =>
      sec.strength > 0 && todayRows.filter(row => row.section_id === sec.id).length === sec.strength,
    ).length

    const termFees = store.fees.filter((f) => f.term === CURRENT_TERM)
    const collected = termFees.reduce((s, f) => s + Math.round(f.amount_paid * 100), 0) / 100
    const target = termFees.reduce((s, f) => s + Math.round(f.amount_due * 100), 0) / 100
    const defaulters = termFees.filter((f) => f.status !== 'paid').length

    const lowAttendance = Object.values(summaries).filter(
      (s) => s.total > 0 && s.percentage < 75,
    ).length

    return {
      total_students: STUDENTS.length,
      present_today: present,
      absent_today: absent,
      attendance_pct: todayRows.length ? pct(present, todayRows.length) : 0,
      sections_marked: markedSections,
      sections_total: SECTIONS.length,
      fees_collected: collected,
      fees_target: target,
      fees_outstanding: Number((target - collected).toFixed(2)),
      collection_pct: pct(collected, target),
      defaulter_count: defaulters,
      low_attendance_count: lowAttendance,
    }
  },

  /** 6-month fee collection series for the dashboard chart. */
  async getCollectionTrend(): Promise<{ month: string; amount: number }[]> {
    await delay(40)
    const buckets = new Map<string, number>()
    for (const fee of FEE_RECORDS) {
      if (fee.paid_on) {
        const key = fee.paid_on.slice(0,7)
        buckets.set(key, (buckets.get(key) ?? 0) + fee.amount_paid)
      }
    }
    for (const payment of store.payments) {
      const key = todayISO(new Date(payment.recorded_at)).slice(0,7)
      buckets.set(key, (buckets.get(key) ?? 0) + payment.amount)
    }
    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, amount]) => ({
        month,
        amount: Number(amount.toFixed(2)),
      }))
  },

  /* ── Demo sessions ───────────────────────────────────── */
  async getDemoUsers(): Promise<SessionUser[]> {
    await delay(20)
    const principal = STAFF.find((s) => s.role === 'principal')!
    const correspondent = STAFF.find((s) => s.role === 'correspondent')!
    const admin = STAFF.find((s) => s.designation === 'Accountant')!
    const teacher = STAFF.find((s) => s.role === 'teacher')!
    // A parent whose child has something worth looking at.
    const child = STUDENTS.find(
      (s) => teacher.class_teacher_of.includes(s.section_id),
    ) ?? STUDENTS[0]
    const sibling = STUDENTS.find(s => s.section_id !== child.section_id && s.name !== child.name)

    return [
      {
        id: principal.id, school_id: SCHOOL.id, name: principal.name,
        role: 'principal', designation: principal.designation, email: principal.email,
      },
      {
        id: correspondent.id, school_id: SCHOOL.id, name: correspondent.name,
        role: 'correspondent', designation: correspondent.designation, email: correspondent.email,
      },
      {
        id: admin.id, school_id: SCHOOL.id, name: admin.name,
        role: 'admin', designation: admin.designation, email: admin.email,
      },
      {
        id: teacher.id, school_id: SCHOOL.id, name: teacher.name,
        role: 'teacher', designation: teacher.designation, email: teacher.email,
        section_ids: teacher.class_teacher_of,
      },
      {
        id: `learner_${child.id}`, school_id: SCHOOL.id, name: child.name,
        role: 'student', designation: 'Student', email: '', student_id: child.id,
      },
      {
        id: `par_${child.id}`, school_id: SCHOOL.id,
        name: child.father_name, role: 'parent',
        designation: `Parent of ${child.name}`, email: child.guardian_email,
        student_id: child.id, student_ids: sibling ? [child.id, sibling.id] : [child.id],
      },
    ]
  },

  /* ── Homework ────────────────────────────────────────── */

  /**
   * Homework for one section, newest first.
   *
   * `onOrAfter` (YYYY-MM-DD) trims the history — parents want the last few
   * days, a teacher reviewing what they set wants a fortnight.
   */
  async getHomework(opts: {
    sectionId?: string
    onOrAfter?: string
    limit?: number
  } = {}): Promise<Homework[]> {
    await delay(60)
    let rows = store.homework
    if (opts.sectionId) rows = rows.filter((h) => h.section_id === opts.sectionId)
    if (opts.onOrAfter) rows = rows.filter((h) => h.assigned_on >= opts.onOrAfter!)

    const sorted = [...rows].sort((a, b) => {
      if (a.assigned_on !== b.assigned_on) return a.assigned_on < b.assigned_on ? 1 : -1
      return a.created_at < b.created_at ? 1 : -1
    })
    return opts.limit ? sorted.slice(0, opts.limit) : sorted
  },

  /** What a parent sees: their child's section only. */
  async getHomeworkForStudent(studentId: string, limit = 20): Promise<Homework[]> {
    await delay(60)
    const student = studentById(studentId)
    if (!student) return []
    return demoRepo.getHomework({ sectionId: student.section_id, limit })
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
    await delay(400)
    const hw: Homework = {
      id: `hw_${Date.now()}`,
      school_id: SCHOOL.id,
      section_id: input.sectionId,
      subject_id: input.subjectId,
      title: input.title.trim(),
      description: input.description.trim(),
      assigned_on: input.assignedOn ?? todayISO(),
      due_on: input.dueOn,
      assigned_by: input.assignedBy,
      created_at: new Date().toISOString(),
    }
    store.homework.unshift(hw)
    return hw
  },

  async deleteHomework(id: string): Promise<void> {
    await delay(200)
    const i = store.homework.findIndex((h) => h.id === id)
    if (i >= 0) store.homework.splice(i, 1)
  },

  /**
   * Which classes have homework posted for a given day.
   *
   * This is the principal's version of the feature: not the homework itself,
   * but whether every class actually got some. A correspondent asking "how do
   * I know my teachers are doing this?" is asking for exactly this screen.
   */
  async getHomeworkCoverage(date?: string): Promise<HomeworkCoverageRow[]> {
    await delay(80)
    const day = date ?? todayISO()
    const forDay = store.homework.filter((h) => h.assigned_on === day)

    return SECTIONS.map((sec) => {
      const rows = forDay.filter((h) => h.section_id === sec.id)
      return {
        section_id: sec.id,
        label: sec.label,
        count: rows.length,
        subjects: rows
          .map((h) => subjectById(h.subject_id)?.name ?? '')
          .filter(Boolean),
      }
    })
  },
}

/**
 * The repository the whole app talks to.
 *
 * Demo mode serves the in-memory seed; Supabase mode runs the same operations
 * against Postgres with RLS. The two implementations share a surface, so no
 * component ever knows which one it is using.
 */
export const repo = (IS_DEMO
  ? demoRepo
  : supabaseRepo) satisfies typeof demoRepo

export { demoRepo }
export { CURRENT_TERM, SCHOOL, SECTIONS, STAFF, STUDENTS, SUBJECTS, subjectsForStandard }
