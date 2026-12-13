'use client'

import { createContext, useContext, useEffect, useState, useCallback, useRef, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from '@/lib/auth/session'
import { usePrefs } from '@/lib/i18n/provider'
import { repo } from '@/lib/data/repository'
import type { School, ClassSection, Subject, Staff, SessionUser } from '@/lib/data/types'
import { AppShell } from './app-shell'

interface ReferenceData {
  school: School
  sections: ClassSection[]
  subjects: Subject[]
  staff: Staff[]
}
const ReferenceContext = createContext<(ReferenceData & { refreshSections: () => Promise<void> }) | null>(null)

export function useSchoolData() {
  const data = useContext(ReferenceContext)
  if (!data) throw new Error('School context is unavailable')
  return data
}

export function SchoolWorkspace({ children }: { children: ReactNode }) {
  const { user, loading } = useSession()
  const router = useRouter()
  useEffect(() => { if (!loading && !user) router.replace('/') }, [user, loading, router])
  if (!user) return <WorkspaceStatus />
  return <AuthenticatedWorkspace key={user.school_id + user.id} user={user}>{children}</AuthenticatedWorkspace>
}

function WorkspaceStatus({ retry }: { retry?: () => void }) {
  const { t, locale } = usePrefs()
  return <main className="grid min-h-screen place-content-center gap-3 p-6 text-center" role="status">
    {retry ? t('common.error') : t('common.loading')}
    {retry && <button className="rounded-md border border-line p-2" onClick={retry}>{locale === 'ta' ? 'மீண்டும் முயற்சி' : 'Try again'}</button>}
  </main>
}

function AuthenticatedWorkspace({ user, children }: { user: SessionUser; children: ReactNode }) {
  const [data, setData] = useState<ReferenceData | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    Promise.all([repo.getSchool(), repo.getSections(), repo.getSubjects(),
      user.role === 'parent' || user.role === 'student' ? Promise.resolve([]) : repo.getStaff(),
    ]).then(([school, sections, subjects, staff]) => {
      if (active) setData({ school, sections, subjects, staff })
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [user.id, user.role, attempt])
  // Keep roster totals fresh after a successful admission without remounting
  // the directory or losing its search state.
  const request = useRef(0)
  const refreshSections = useCallback(async () => {
    const id = ++request.current
    try {
      const sections = await repo.getSections()
      if (request.current === id) setData(previous => previous && { ...previous, sections })
    } catch {
      // A failed refresh must never turn an already saved admission into a retry.
      console.warn('Could not refresh class sizes')
    }
  }, [])
  if (!data) return <WorkspaceStatus retry={failed ? () => { setFailed(false); setAttempt(n => n + 1) } : undefined} />
  return <ReferenceContext.Provider value={{ ...data, refreshSections }}><AppShell>{children}</AppShell></ReferenceContext.Provider>
}
