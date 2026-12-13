import { IS_DEMO, studentById } from './repository'
import { getSupabase } from './supabase-client'
import type { SessionUser } from './types'
import { todayISO } from '../utils'

export type LeaveReason = 'appointment' | 'family' | 'personal'
export type LeaveStatus = 'pending' | 'approved' | 'declined'
export interface LeaveRow {
  id: string
  student_id: string
  student: string
  section: string
  leave_date: string
  reason: LeaveReason
  status: LeaveStatus
}
const key = 'palli.demo.leave.v1'
function demoRows(): LeaveRow[] {
  return JSON.parse(sessionStorage.getItem(key) ?? '[]') as LeaveRow[]
}
function visible(user: SessionUser, row: LeaveRow) {
  if (user.role === 'parent') return user.student_id === row.student_id
  if (user.role === 'teacher') return user.section_ids?.includes(row.section)
  return user.role === 'principal' || user.role === 'correspondent'
}

export async function leaveList(user: SessionUser, status?: LeaveStatus, page = 0, date?: string, section?: string): Promise<LeaveRow[]> {
  const size = 25
  if (IS_DEMO) return demoRows().filter(row => visible(user, row) && (!status || row.status === status)
    && (!date || row.leave_date === date) && (!section || row.section === section))
    .sort((a, b) => b.leave_date.localeCompare(a.leave_date) || b.id.localeCompare(a.id)).slice(page * size, (page + 1) * size)
  let query = getSupabase().from('leave_requests').select('id, student_id, leave_date, reason, status, students!inner(name, section_id)')
  if (user.role === 'parent') {
    if (!user.student_id) return []
    query = query.eq('student_id', user.student_id)
  }
  if (status) query = query.eq('status',status)
  if (date) query = query.eq('leave_date',date)
  if (section) query = query.eq('students.section_id',section)
  const { data, error } = await query.order('leave_date', { ascending: false }).order('id').range(page * size, (page + 1) * size - 1)
  if (error) throw error
  return (data ?? []).map(row => {
    const student = Array.isArray(row.students) ? row.students[0] : row.students
    return { ...row, student: student.name, section: student.section_id }
  })
}

export function lastLeaveDate() {
  return todayISO(new Date(Date.now() + 90 * 86400000))
}
export async function requestLeave(user: SessionUser, date: string, reason: LeaveReason) {
  if (user.role !== 'parent' || !user.student_id || date < todayISO() || date > lastLeaveDate()) throw new Error('Invalid request')
  if (!IS_DEMO) {
    const { error } = await getSupabase().rpc('request_student_leave', { ward: user.student_id, school_day: date, category: reason })
    if (error) throw error
    return
  }
  const rows = demoRows()
  if (rows.some(row => row.student_id === user.student_id && row.leave_date === date)) throw new Error('Duplicate request')
  const student = studentById(user.student_id)
  if (!student) throw new Error('Missing student')
  rows.push({ id: crypto.randomUUID(), student_id: student.id, student: student.name, section: student.section_id,
    leave_date: date, reason, status: 'pending' })
  sessionStorage.setItem(key, JSON.stringify(rows))
}
export async function decideLeave(user: SessionUser, id: string, decision: 'approved' | 'declined') {
  if (!IS_DEMO) {
    const { error } = await getSupabase().rpc('review_student_leave', { request_id: id, decision })
    if (error) throw error
    return
  }
  const rows = demoRows()
  const row = rows.find(item => item.id === id)
  if (!row || !visible(user, row) || user.role === 'parent' || row.status !== 'pending') throw new Error('Request unavailable')
  row.status = decision
  sessionStorage.setItem(key, JSON.stringify(rows))
}
