'use client'

import { useEffect } from 'react'

/**
 * Registers the public install assets and offline fallback. Private
 * school pages and API responses stay out of the service worker cache.
 * Only registers in production — a cached SW during `next dev` is a nuisance.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (!('serviceWorker' in navigator)) return

    const onLoad = () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        /* SW is an enhancement — the app works fine without it */
      })
    }

    if (document.readyState === 'complete') onLoad()
    else window.addEventListener('load', onLoad)
    return () => window.removeEventListener('load', onLoad)
  }, [])

  return null
}
