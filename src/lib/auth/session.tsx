'use client'

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { repo, IS_DEMO } from '@/lib/data/repository'
import { supabaseRepo } from '@/lib/data/supabase-repo'
import { getSupabase } from '@/lib/data/supabase-client'
import { homeRouteFor, MATRIX, type Capability } from './access'
export { homeRouteFor, type Capability } from './access'
import type { SessionUser } from '@/lib/data/types'

interface SessionValue {
  user: SessionUser | null
  loading: boolean
  signIn: (user: SessionUser) => void
  signOut: () => void
  selectStudent: (id: string) => void
  /** Route-level capability check. */
  can: (capability: Capability) => boolean
}

const SessionContext = createContext<SessionValue | null>(null)

function inactiveDemoUsers(): string[] {
  try {
    const ids: unknown = JSON.parse(sessionStorage.getItem('palli.demo.inactive') ?? '[]')
    return Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    let active = true
    if (IS_DEMO) {
      async function restoreDemo() {
        try {
          const id = sessionStorage.getItem('palli.demo.actor')
          const users = id && !inactiveDemoUsers().includes(id) ? await repo.getDemoUsers() : []
          if (active) setUser(users.find((candidate) => candidate.id === id) ?? null)
        } catch {
          // A browser with storage disabled can still start a fresh demo.
          if (active) setUser(null)
        } finally {
          if (active) setLoading(false)
        }
      }
      void restoreDemo()
      return () => { active = false }
    }

    let revision = 0
    let account: string | undefined
    const client = getSupabase()
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      const current = ++revision
      if (!session) {
        account = undefined
        setUser(null)
        setLoading(false)
        return
      }
      // Hide the previous account's cached records immediately when a
      // different account signs in from another tab.
      if (session.user.id !== account) {
        account = session.user.id
        setLoading(true)
        setUser(null)
      }
      // Supabase releases its auth lock after this callback returns.
      setTimeout(async () => {
        if (!active || revision !== current) return
        try {
          const identity = await supabaseRepo.currentUser()
          if (active && revision === current) {
            setUser(previous => {
              const selected = previous?.student_id
              if (previous?.id === identity.id && previous.school_id === identity.school_id &&
                  selected && identity.student_ids?.includes(selected)) {
                return { ...identity, student_id: selected }
              }
              return identity
            })
          }
        } catch {
          if (active && revision === current) setUser(null)
        } finally {
          if (active && revision === current) setLoading(false)
        }
      }, 0)
    })
    return () => { active = false; data.subscription.unsubscribe() }
  }, [])

  const signIn = useCallback((u: SessionUser) => {
    if (!IS_DEMO) return
    try { sessionStorage.setItem('palli.demo.actor', u.id) } catch { /* tab only */ }
    setUser(u)
    router.push(homeRouteFor(u.role))
  }, [router])

  const signOut = useCallback(async () => {
    if (!IS_DEMO) {
      const { error } = await getSupabase().auth.signOut({ scope: 'local' })
      if (error) { window.alert(document.documentElement.lang==='ta' ? 'வெளியேற முடியவில்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயல்க.' : 'Could not sign out. Reconnect and retry.'); return }
    }
    try { sessionStorage.removeItem('palli.demo.actor') } catch { /* blocked storage */ }
    setUser(null)
    router.replace('/')
  }, [router])

  const selectStudent = useCallback((id: string) => {
    setUser(previous => previous?.role === 'parent' && previous.student_ids?.includes(id)
      ? { ...previous, student_id: id } : previous)
  }, [])

  const can = useCallback(
    (capability: Capability) => {
      if (!user) return false
      return MATRIX[user.role]?.includes(capability) ?? false
    },
    [user],
  )

  return (
    <SessionContext.Provider value={{ user, loading, signIn, signOut, selectStudent, can }}>
      {children}
    </SessionContext.Provider>
  )
}

export function useSession(): SessionValue {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>')
  return ctx
}

/** Convenience for demo sign-in buttons. Exposes a loading flag so callers can
 * distinguish "still fetching" from "genuinely no demo users" (e.g. in
 * supabase mode, where getDemoUsers() legitimately returns an empty list). */
export function useDemoUsers() {
  const [users, setUsers] = useState<SessionUser[]>([])
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let alive = true
    repo.getDemoUsers().then((u) => {
      if (!alive) return
      const inactive = IS_DEMO ? inactiveDemoUsers() : []
      setUsers(u.filter(person => !inactive.includes(person.id)))
      setLoading(false)
    })
    return () => {
      alive = false
    }
  }, [])
  return { users, loading }
}
