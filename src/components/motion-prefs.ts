'use client'

import { useSyncExternalStore } from 'react'
import { usePrefs } from '@/lib/i18n/provider'

const query = '(prefers-reduced-motion: reduce)'
function subscribe(notify: () => void) {
  const media = window.matchMedia(query)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

export function useMovement() {
  const { motion } = usePrefs()
  const reduced = useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => true)
  return motion && !reduced
}
