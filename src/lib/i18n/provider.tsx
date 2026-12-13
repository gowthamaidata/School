'use client'

import React, { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from 'react'
import { translate, type Locale, type TranslationKey } from './dictionary'

type Theme = 'light' | 'dark'

interface PrefsValue {
  motion: boolean
  setMotion: (value: boolean) => void
  locale: Locale
  setLocale: (l: Locale) => void
  theme: Theme
  setTheme: (t: Theme) => void
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string
}

const PrefsContext = createContext<PrefsValue | null>(null)

const LOCALE_KEY = 'palli.locale'
const THEME_KEY = 'palli.theme'

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function safeSet(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    /* private mode / blocked storage — preference just won't persist */
  }
}

function subscribe(refresh: () => void) {
  const media = matchMedia('(prefers-color-scheme: dark)')
  media.addEventListener('change', refresh)
  window.addEventListener('storage', refresh)
  window.addEventListener('palli-prefs', refresh)
  return () => {
    media.removeEventListener('change', refresh)
    window.removeEventListener('storage', refresh)
    window.removeEventListener('palli-prefs', refresh)
  }
}

const temporary = new Map<string, string>()
function read(key: string) {
  return temporary.get(key) ?? safeGet(key)
}
function update(key: string, value: string) {
  if (key === LOCALE_KEY) document.documentElement.lang = value
  safeSet(key, value)
  if (safeGet(key) !== value) temporary.set(key, value)
  else temporary.delete(key)
  window.dispatchEvent(new Event('palli-prefs'))
}

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const locale = useSyncExternalStore<Locale>(
    subscribe,
    () => (read(LOCALE_KEY) === 'ta' ? 'ta' : 'en'),
    () => 'en',
  )
  const theme = useSyncExternalStore<Theme>(
    subscribe,
    () =>
      (read(THEME_KEY) ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark'
        ? 'dark'
        : 'light',
    () => 'light',
  )
  const motion = useSyncExternalStore(
    subscribe,
    () => read('palli.motion') !== 'off',
    () => true,
  )
  const setLocale = useCallback((l: Locale) => update(LOCALE_KEY, l), [])
  const setTheme = useCallback((t: Theme) => update(THEME_KEY, t), [])
  const setMotion = useCallback((on: boolean) => update('palli.motion', on ? 'on' : 'off'), [])

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
    root.lang = locale
    root.dataset.motion = motion ? 'on' : 'off'
  }, [locale, theme, motion])

  useEffect(() => {
    const sync = () => document.documentElement.classList.toggle('paused', document.hidden)
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [])

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => {
      let out = translate(key, locale)
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          out = out.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v))
        }
      }
      return out
    },
    [locale],
  )

  return (
    <PrefsContext.Provider value={{ motion, setMotion, locale, setLocale, theme, setTheme, t }}>
      {children}
    </PrefsContext.Provider>
  )
}

export function usePrefs(): PrefsValue {
  const ctx = useContext(PrefsContext)
  if (!ctx) throw new Error('usePrefs must be used inside <PrefsProvider>')
  return ctx
}

/** Convenience hook when you only need the translate function. */
export function useT() {
  return usePrefs().t
}
