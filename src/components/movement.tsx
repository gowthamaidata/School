'use client'

import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { usePrefs } from '@/lib/i18n/provider'

export const selection = { type: 'spring', stiffness: 600, damping: 48, mass: 1 } as const
export const surface = { type: 'spring', stiffness: 480, damping: 42, mass: 1 } as const
export const instant = { duration: 0 } as const
export const exit = { duration: 0.14, ease: [0.22, 1, 0.36, 1] } as const

function subscribe(refresh: () => void) {
  const query = matchMedia('(prefers-reduced-motion: reduce)')
  query.addEventListener('change', refresh)
  return () => query.removeEventListener('change', refresh)
}

export function useMovement() {
  const { motion } = usePrefs()
  const allowed = useSyncExternalStore(subscribe,
    () => !matchMedia('(prefers-reduced-motion: reduce)').matches, () => false)
  return allowed && motion
}

export function Highlight({ id, className }: { id: string; className: string }) {
  const enabled = useMovement()
  return <motion.span aria-hidden className={'selection-fill ' + className}
    layoutId={enabled ? id : undefined} initial={false}
    transition={enabled ? selection : instant} />
}

// A transformed layout container must never become the containing block of a fixed bar.
export const ViewportContext = createContext<HTMLElement | null>(null)
export function ViewportLayer({ children }: { children: ReactNode }) {
  const target = useContext(ViewportContext)
  return target ? createPortal(children, target) : children
}
