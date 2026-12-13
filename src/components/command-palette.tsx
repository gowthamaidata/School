'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState, useLayoutEffect } from 'react'
import { motion, useIsPresent } from 'motion/react'
import { surface, exit, instant, useMovement } from './movement'
import { useRouter } from 'next/navigation'
import { CornerDownLeft, Search, User, X } from 'lucide-react'

import { usePrefs } from '@/lib/i18n/provider'
import { cn } from '@/lib/utils'
import { useSession } from '@/lib/auth/session'
import { repo } from '@/lib/data/repository'
import type { Student, ClassSection } from '@/lib/data/types'

export interface CommandItem {
  id: string
  label: string
  hint?: string
  group: string
  icon?: React.ReactNode
  run: () => void
  keywords?: string
}

/**
 * ⌘K / Ctrl-K palette.
 *
 * Two jobs, both of which a school user does constantly: jump to a section of
 * the app, and find one student by name or admission number without first
 * navigating to the directory and filtering it. Students are loaded once when
 * the palette first opens, not on every keystroke — a 500-student roster
 * filters instantly in memory and never touches the network again.
 */
export function CommandPalette({
  onClose,
  keyboard,
  commands,
  canSeeStudents,
  placeholder = 'Search or jump to…',
}: {
  onClose: () => void
  keyboard: boolean
  commands: CommandItem[]
  canSeeStudents: boolean
  placeholder?: string
}) {
  const enabled = useMovement() && !keyboard
  const present = useIsPresent()
  const { user } = useSession()
  const { locale, t } = usePrefs()
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [students, setStudents] = useState<Student[]>([])
  const [sections, setSections] = useState<ClassSection[] | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [failed, setFailed] = useState(false)


  useEffect(() => {
    if (!canSeeStudents) return
    let active = true
    Promise.all([repo.getStudents(), repo.getSections()]).then(([s, sec]) => {
      if (!active) return
      setStudents(user?.role === 'teacher' ? s.filter(row => user.section_ids?.includes(row.section_id)) : s)
      setSections(sec)
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [canSeeStudents, user])

  useLayoutEffect(() => {
    const dialog = dialogRef.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  const sectionLabel = useCallback(
    (id: string) => sections?.find((s) => s.id === id)?.label ?? '',
    [sections],
  )

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    const nav = commands.filter(
      (c) =>
        !q ||
        c.label.toLowerCase().includes(q) ||
        (c.keywords ?? '').toLowerCase().includes(q),
    )
    const people: CommandItem[] =
      q.length >= 2 && canSeeStudents
        ? students
            .filter(
              (s) =>
                s.name.toLowerCase().includes(q) ||
                s.name_ta.includes(query.trim()) ||
                s.admission_no.toLowerCase().includes(q),
            )
            .slice(0, 6)
            .map((s) => ({
              id: `student-${s.id}`,
              label: locale === 'ta' && s.name_ta ? s.name_ta : s.name,
              hint: `${s.admission_no} · ${t('common.class')} ${sectionLabel(s.section_id)}`,
              group: t('nav.students'),
              icon: <User size={15} />,
              run: () => router.push(`/students/${s.id}`),
            }))
        : []
    return [...nav, ...people]
  }, [query, commands, students, canSeeStudents, router, sectionLabel, locale, t])

  // Keep the highlighted row in view when arrowing through a long list.
  useEffect(() => {
    const node = listRef.current?.querySelector<HTMLElement>('[data-active="true"]')
    node?.scrollIntoView({ block: 'nearest' })
  }, [active])



  const groups = results.reduce<Record<string, CommandItem[]>>((acc, item) => {
    ;(acc[item.group] ??= []).push(item)
    return acc
  }, {})

  function choose(item: CommandItem) {
    onClose()
    item.run()
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => (i + 1) % Math.max(1, results.length))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => (i - 1 + results.length) % Math.max(1, results.length))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const item = results[active]
      if (item) choose(item)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    }
  }

  let index = -1

  return (
    <motion.dialog ref={dialogRef}
      initial={enabled ? { y: -8, scale: 0.987, opacity: 0 } : false}
      animate={{ y: 0, scale: 1, opacity: 1 }}
      transition={enabled ? { ...surface, opacity: exit } : instant}
      exit={{ y: -5, opacity: 0, transition: enabled ? exit : instant }}
      data-leaving={!present || undefined} data-keyboard={keyboard || undefined}
      aria-label={placeholder}
      className="command-dialog rounded-2xl border border-line bg-surface text-ink shadow-pop"
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={e => {
        if (e.target !== e.currentTarget) return
        const box = e.currentTarget.getBoundingClientRect()
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) onClose()
      }}
    >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={17} className="shrink-0 text-ink-3" aria-hidden />
          <input
            role="combobox"
            aria-controls="palette-options"
            aria-expanded="true"
            aria-activedescendant={results[active] ? `choice-${active}` : undefined}
            onKeyDown={onKeyDown}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
            placeholder={placeholder}
            aria-label={placeholder}
            aria-autocomplete="list"
            className="h-14 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-3"
          />
          <button onClick={onClose} aria-label={t('common.close')} className="rounded-md p-2 text-ink-2 ring-focus hover:bg-surface-2">
            <X size={19} />
          </button>
        </div>

        {failed && <p className="p-3 text-sm text-danger" role="alert">
          {locale === 'ta' ? 'மாணவர் பட்டியல் கிடைக்கவில்லை. மீண்டும் தேடலைத் திறக்கவும்.' : 'Student list unavailable. Reopen search to retry.'}
        </p>}
        <div ref={listRef} id="palette-options" role="listbox" aria-label={t('common.search')} className="thin-scroll max-h-[52dvh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <p role="option" aria-disabled="true" aria-selected="false" className="px-3 py-8 text-center text-sm text-ink-3">
              {canSeeStudents && !sections && !failed ? t('common.loading') : t('common.noResults')}
            </p>
          ) : (
            Object.entries(groups).map(([group, items]) => (
              <div key={group} role="group" aria-label={group} className="mb-1 last:mb-0">
                <div className="label px-3 py-1.5">{group}</div>
                {items.map((item) => {
                  index += 1
                  const isActive = index === active
                  const myIndex = index
                  return (
                    <button
                      key={item.id}
                      id={`choice-${myIndex}`}
                      role="option"
                      tabIndex={-1}
                      aria-selected={isActive}
                      onMouseDown={e => e.preventDefault()}
                      data-active={isActive}
                      onMouseMove={() => setActive(myIndex)}
                      onClick={() => choose(item)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left transition-colors',
                        isActive ? 'bg-forest-dim text-ink' : 'text-ink-2',
                      )}
                    >
                      <span className={cn('shrink-0', isActive ? 'text-forest' : 'text-ink-3')}>
                        {item.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{item.label}</span>
                        {item.hint && (
                          <span className="block truncate text-xs text-ink-3">{item.hint}</span>
                        )}
                      </span>
                      {isActive && <CornerDownLeft size={14} className="shrink-0 text-ink-3" aria-hidden />}
                    </button>
                  )
                })}
              </div>
            ))
          )}
        </div>
    </motion.dialog>
  )
}

/** Registers the ⌘K / Ctrl-K shortcut and returns palette open state. */
export function useCommandPalette() {
  const [open, setOpen] = useState(false)
  const [keyboard, setKeyboard] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (document.querySelector('[data-school-dialog], .rail-drawer[open]')) return
        e.preventDefault()
        setKeyboard(true)
        setOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return { open, keyboard, setOpen: (next: boolean) => {
    if (next) setKeyboard(false)
    setOpen(next)
  } }
}
