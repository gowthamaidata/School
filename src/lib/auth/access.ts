import type { Role } from '../data/types'

/** Coarse capabilities — mirrors the RLS policies in supabase/rls.sql. */
export type Capability =
  | 'view_dashboard'
  | 'mark_attendance'
  | 'view_all_students'
  | 'manage_fees'
  | 'enter_marks'
  | 'send_announcements'
  | 'view_staff'
  | 'assign_homework'
  | 'manage_accounts'
  | 'leave_requests'
  | 'view_own_child'

export const MATRIX: Record<Role, Capability[]> = {
  correspondent: ['manage_accounts',
    'view_dashboard', 'view_all_students', 'manage_fees', 'send_announcements',
    'leave_requests', 'view_staff', 'enter_marks', 'mark_attendance', 'assign_homework',
  ],
  principal: [
    'view_dashboard', 'view_all_students', 'manage_fees', 'send_announcements',
    'leave_requests', 'view_staff', 'enter_marks', 'mark_attendance', 'assign_homework',
  ],
  // Office staff (Accountant, Office Superintendent) run fees, records and
  // announcements. Attendance and marks belong to the class teacher, so
  // those capabilities are deliberately absent here — enforced both in the
  // nav (AppShell hides the link) and by the route guard in AppShell (a
  // direct visit to /attendance bounces back), not just by hiding a link.
  admin: ['manage_accounts',
    'view_dashboard', 'view_all_students', 'manage_fees', 'send_announcements',
    'view_staff',
  ],
  // Teachers live in their classroom, not in whole-school numbers. No
  // dashboard — attendance is their landing page instead (see
  // homeRouteFor below and the sign-in redirect in src/app/page.tsx).
  teacher: ['leave_requests', 'mark_attendance', 'enter_marks', 'view_all_students', 'assign_homework'],
  parent: ['view_own_child', 'leave_requests'],
  student: ['view_own_child'],
}

/**
 * Where a role lands after sign-in (and where AppShell's route guard sends
 * anyone who ends up somewhere their role can't access — a stale bookmark,
 * the PWA's "Mark attendance" shortcut, browser back/forward, etc).
 */
export function homeRouteFor(role: Role): string {
  if (role === 'parent' || role === 'student') return '/parent'
  if (role === 'teacher') return '/attendance'
  return '/dashboard'
}

export const routes: Record<string, Capability> = {
  dashboard: 'view_dashboard', attendance: 'mark_attendance', homework: 'assign_homework',
  communication: 'send_announcements', leave: 'leave_requests', exams: 'enter_marks',
  students: 'view_all_students', staff: 'view_staff', accounts: 'manage_accounts',
  fees: 'manage_fees', parent: 'view_own_child',
}
