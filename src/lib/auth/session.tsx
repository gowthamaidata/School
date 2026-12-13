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

const childKey = (u: SessionUser) => `palli.child.${u.school_id}.${u.id}`

// The tab remembers a selection. Only the current session's guardian links
// can authorize it, including after a school administrator removes a link.
function restoreChild(u: SessionUser): SessionUser {
  if (u.role === 'parent') {
    try {
      const selected = sessionStorage.getItem(childKey(u))
      if (selected && u.student_ids?.includes(selected)) return { ...u, student_id: selected }
    } catch {
      /* storage is optional */
    }
  }
  return u
}

function inactiveDemoUsers(): string[] {
  try {
    const ids: unknown = JSON.parse(sessionStorage.getItem('palli.demo.inactive') ?? '[]')
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [restoreFailed, setRestoreFailed] = useState(false)
  const router = useRouter()

  useEffect(() => {
    let active = true
    if (IS_DEMO) {
      async function restoreDemo() {
        let id: string | null = null
        try {
          id = sessionStorage.getItem('palli.demo.actor')
        } catch {
          /* fresh demo */
        }
        try {
          const users = id && !inactiveDemoUsers().includes(id) ? await repo.getDemoUsers() : []
          const actor = users.find((candidate) => candidate.id === id)
          if (active) setUser(actor ? restoreChild(actor) : null)
        } catch {
          if (active) setRestoreFailed(true)
        } finally {
          if (active) setLoading(false)
        }
      }
      void restoreDemo()
      return () => {
        active = false
      }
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
          const identity = restoreChild(await supabaseRepo.currentUser())
          if (active && revision === current) {
            setUser((previous) => {
              const selected = previous?.student_id
              if (
                previous?.id === identity.id &&
                previous.school_id === identity.school_id &&
                selected &&
                identity.student_ids?.includes(selected)
              ) {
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
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  const signIn = useCallback(
    (u: SessionUser) => {
      if (!IS_DEMO) return
      try {
        sessionStorage.setItem('palli.demo.actor', u.id)
      } catch {
        /* tab only */
      }
      setUser(u)
      router.push(homeRouteFor(u.role))
    },
    [router],
  )

  const signOut = useCallback(async () => {
    if (!IS_DEMO) {
      const { error } = await getSupabase().auth.signOut({ scope: 'local' })
      if (error) {
        window.alert(
          document.documentElement.lang === 'ta'
            ? 'வெளியேற முடியவில்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயல்க.'
            : 'Could not sign out. Reconnect and retry.',
        )
        return
      }
    }
    try {
      sessionStorage.removeItem('palli.demo.actor')
    } catch {
      /* blocked storage */
    }
    if (user?.role === 'parent') {
      try {
        sessionStorage.removeItem(childKey(user))
      } catch {
        /* blocked storage */
      }
    }
    setUser(null)
    router.replace('/')
  }, [router, user])

  const selectStudent = useCallback(
    (id: string) => {
      if (user?.role !== 'parent' || !user.student_ids?.includes(id)) return
      try {
        sessionStorage.setItem(childKey(user), id)
      } catch {
        /* in-memory selection */
      }
      setUser((previous) =>
        previous?.role === 'parent' && previous.student_ids?.includes(id)
          ? { ...previous, student_id: id }
          : previous,
      )
    },
    [user],
  )

  const can = useCallback(
    (capability: Capability) => {
      if (!user) return false
      return MATRIX[user.role]?.includes(capability) ?? false
    },
    [user],
  )

  if (restoreFailed) return <DemoRetry />
  return (
    <SessionContext.Provider value={{ user, loading, signIn, signOut, selectStudent, can }}>
      {children}
    </SessionContext.Provider>
  )
}

export function DemoRetry() {
  return (
    <div role="alert" className="grid justify-items-center gap-4 p-8 text-center">
      <p>
        Could not load the demo school.
        <br />
        <span lang="ta">மாதிரிப் பள்ளியைத் திறக்க முடியவில்லை.</span>
      </p>
      <button className="rounded-lg border border-line p-3 text-forest" onClick={() => location.reload()}>
        Try again · <span lang="ta">மீண்டும் முயற்சி</span>
      </button>
    </div>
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
  const [failed, setFailed] = useState(false)
  const [users, setUsers] = useState<SessionUser[]>([])
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let alive = true
    repo
      .getDemoUsers()
      .then((u) => {
        if (!alive) return
        const inactive = IS_DEMO ? inactiveDemoUsers() : []
        setUsers(u.filter((person) => !inactive.includes(person.id)))
        setLoading(false)
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [])
  return { users, loading, failed }
}
