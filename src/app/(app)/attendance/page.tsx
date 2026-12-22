'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Clock3, RotateCcw, WifiOff, X } from 'lucide-react'

import { SchoolEmblem } from '@/components/school-emblem'
import './register.css'
import { useSchoolData } from '@/components/school-workspace'
import { useUnsaved } from '../_academic/use-unsaved'
import { usePrefs } from '@/lib/i18n/provider'
import { useSession } from '@/lib/auth/session'
import { leaveList } from '@/lib/data/leave'
import { repo } from '@/lib/data/repository'
import type { AttendanceStatus, ClassSection, Student } from '@/lib/data/types'
import { cn, formatDate, todayISO } from '@/lib/utils'
import {
  Badge, Button, Card, Modal, ConfirmDialog, Empty, PageHeader, Progress, SearchInput,
  Select, Skeleton, Toast,
} from '@/components/ui'

type Marks = Record<string, AttendanceStatus>

/* The three states, in the order a teacher thinks about them. Present is
   first and largest because it is the answer ~90% of the time. */
const STATUSES: { value: AttendanceStatus; icon: typeof Check; labelKey: 'att.present' | 'att.late' | 'att.absent' }[] = [
  { value: 'present', icon: Check, labelKey: 'att.present' },
  { value: 'late', icon: Clock3, labelKey: 'att.late' },
  { value: 'absent', icon: X, labelKey: 'att.absent' },
]

const MARK_STYLE: Record<AttendanceStatus, string> = {
  present: 'border-leaf bg-leaf text-white',
  late: 'border-clay-ink bg-clay-ink text-white dark:text-paper',
  absent: 'border-danger bg-danger text-white',
}

const HOVER_STYLE: Record<AttendanceStatus, string> = {
  present: 'hover:border-leaf/50 hover:text-leaf-ink',
  late: 'hover:border-clay/50 hover:text-clay',
  absent: 'hover:border-danger/50 hover:text-danger',
}

const ROW_TINT: Record<AttendanceStatus, string> = {
  present: 'bg-mint/[0.14]',
  late: 'bg-butter/[0.18]',
  absent: 'bg-blush/[0.18]',
}

export default function AttendancePage() {
  const { locale } = usePrefs()
  const { user } = useSession()

  const { sections: all } = useSchoolData()
  const sections = user?.role === 'teacher' ? all.filter(s => user.section_ids?.includes(s.id)) : all
  const [selected, setSelected] = useState(() => typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('section'))
  const sectionId = sections.find(s => s.id === selected)?.id ?? sections.find(s => s.id === user?.section_ids?.[0])?.id ?? sections[0]?.id
  if (!sectionId) return <Empty title={locale === 'ta' ? 'வகுப்பு ஒதுக்கப்படவில்லை' : 'No class assigned'} />
  return <Register key={sectionId} sections={sections} sectionId={sectionId} onSelect={setSelected} />
}

function Register({ sections, sectionId, onSelect }: { sections: ClassSection[]; sectionId: string; onSelect: (id: string) => void }) {
  const { t, locale } = usePrefs()
  const ta = locale === 'ta'
  const { user } = useSession()
  const [original, setOriginal] = useState<Marks>({})
  const [review, setReview] = useState(false)
  const [failed, setFailed] = useState(false)
  const [filter, setFilter] = useState<AttendanceStatus | 'all' | 'unmarked'>('all')
  const [date] = useState(() => todayISO())
  const [students, setStudents] = useState<Student[]>([])
  const [marks, setMarks] = useState<Marks>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const savedCount = Object.keys(original).length
  const hasSavedMarks = savedCount > 0
  const [toast, setToast] = useState<{ msg: string; tone?: 'forest' | 'danger' } | null>(null)
  const [approvedLeave, setApprovedLeave] = useState<string[]>([])
  const [online, setOnline] = useState(true)
  const [confirmAllOpen, setConfirmAllOpen] = useState(false)
  const [query, setQuery] = useState('')

  // Live stopwatch — starts on first tap, so the demo can show the real number.
  // `startedAt` is a ref (it must not itself trigger renders), but whether the
  // clock is running is state, because the UI reads it during render.
  const [elapsed, setElapsed] = useState(0)
  const [timing, setTiming] = useState(false)
  const startedAt = useRef<number | null>(null)
  const [finalTime, setFinalTime] = useState<number | null>(null)

  /* ── Online/offline ─────────────────────────────────── */
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine)
    sync()
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
    }
  }, [])

  useEffect(() => {
    let alive = true
    Promise.all([
      repo.getStudents({ sectionId }),
      repo.getAttendanceForSection(sectionId, date),
    ]).then(([roster, existing]) => {
      if (!alive) return
      setStudents(roster)
      const current = new Set(roster.map(s => s.id))
      const m = Object.fromEntries(existing.filter(r => current.has(r.student_id)).map(r => [r.student_id, r.status]))
      setMarks(m)
      setOriginal(m)
      setLoading(false)
    }).catch(() => { if (alive) setFailed(true) })
    return () => {
      alive = false
    }
  }, [sectionId, date])

  useEffect(() => {
    let active = true
    if (user && sectionId) {
      async function loadApproved() {
        const ids: string[] = []
        for (let page = 0; active; page++) {
          const batch = await leaveList(user!, 'approved', page, date, sectionId)
          ids.push(...batch.map(row => row.student_id))
          if (batch.length < 25) break
        }
        if (active) setApprovedLeave(ids)
      }
      void loadApproved().catch(() => { if (active) setToast({ msg: locale === 'ta' ? 'விடுப்புத் தகவல் கிடைக்கவில்லை' : 'Leave information unavailable', tone: 'danger' }) })
    }
    return () => { active = false }
  }, [sectionId, date, user, locale])

  /* ── Stopwatch tick ─────────────────────────────────── */
  useEffect(() => {
    if (!timing || finalTime !== null) return
    const id = setInterval(() => {
      if (startedAt.current !== null) setElapsed(Date.now() - startedAt.current)
    }, 500)
    return () => clearInterval(id)
  }, [timing, finalTime])

  const beginTiming = useCallback(() => {
    if (startedAt.current === null) {
      startedAt.current = Date.now()
      setElapsed(0)
      setTiming(true)
    }
  }, [])

  const setMark = useCallback(
    (studentId: string, status: AttendanceStatus) => {
      setFinalTime(null)
      beginTiming()
      setMarks((m) => ({ ...m, [studentId]: status }))
    },
    [beginTiming],
  )

  const markAllPresent = useCallback(() => {
    beginTiming()
    setMarks(Object.fromEntries(students.map((s) => [s.id, 'present' as AttendanceStatus])))
  }, [students, beginTiming])

  /** Fills only the untouched students — the fastest honest path once a
   *  teacher has picked out the few who are away. */
  const markRestPresent = useCallback(() => {
    beginTiming()
    setMarks((m) => {
      const next = { ...m }
      for (const s of students) if (!next[s.id]) next[s.id] = 'present'
      return next
    })
  }, [students, beginTiming])

  const resetMarks = useCallback(() => {
    setMarks(original)
    startedAt.current = null
    setTiming(false)
    setElapsed(0)
    setFinalTime(null)
  }, [original])

  const counts = useMemo(() => {
    const vals = Object.values(marks)
    return {
      present: vals.filter((v) => v === 'present').length,
      absent: vals.filter((v) => v === 'absent').length,
      late: vals.filter((v) => v === 'late').length,
      done: vals.length,
    }
  }, [marks])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const rows = students.filter(s => filter === 'all' || (filter === 'unmarked' ? !marks[s.id] : marks[s.id] === filter))
    if (!q) return rows
    return rows.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.name_ta.includes(query.trim()) ||
        s.admission_no.toLowerCase().includes(q) ||
        String(s.roll_no) === q,
    )
  }, [students, query, marks, filter])

  const complete = students.length > 0 && counts.done === students.length
  const remaining = students.length - counts.done

  const changed = students.filter(s => marks[s.id] !== original[s.id])
  const dirty = changed.length > 0
  const saved = complete && hasSavedMarks && !dirty
  const reviewRows = students.filter(s =>
    (hasSavedMarks ? marks[s.id] !== original[s.id] : marks[s.id] !== 'present') || approvedLeave.includes(s.id))
  const reviewLabel = ta ? 'சரிபார்க்கவும்' : 'Review attendance'
  const discard = useUnsaved(dirty, locale)
  async function submit() {
    if (!complete || !user || !dirty || saving) return
    setReview(false)
    if (date !== todayISO()) {
      setToast({ msg: ta ? 'நாள் மாறிவிட்டது. பக்கத்தைப் புதுப்பிக்கவும்.' : 'The day changed. Reload for today’s register.', tone: 'danger' })
      return
    }
    setSaving(true)
    if (startedAt.current !== null) setFinalTime(Date.now() - startedAt.current)

    const entries = students.map((s) => ({
      studentId: s.id,
      status: marks[s.id] ?? ('present' as AttendanceStatus),
    }))

    if (!online) {
      setSaving(false)
      setFinalTime(null)
      setToast({ msg: t('att.offlineNote'), tone: 'danger' })
      return
    }

    try {
      const { absentees } = await repo.saveAttendance({
        sectionId,
        date,
        markedBy: user.id,
        entries,
      })
      setOriginal(marks)
      setTiming(false)
      startedAt.current = null
      setFilter('all')
      setToast({
        msg:
          absentees.length > 0
            ? `${t('att.submitted')} · ${absentees.length} ${
                locale === 'ta' ? 'மாணவர்கள் வரவில்லை' : 'marked absent'
              }`
            : t('att.submitted'),
      })
    } catch (err) {
      setFinalTime(null)
      console.error('[attendance] save failed', err)
      setToast({ msg: t('common.error'), tone: 'danger' })
    } finally {
      setSaving(false)
    }
  }

  if (failed) return <Empty title={t('common.error')} action={<Button onClick={() => window.location.reload()}>{t('common.retry')}</Button>} />
  const section = sections.find((s) => s.id === sectionId)
  const seconds = ((finalTime ?? elapsed) / 1000).toFixed(1)

  return (
    <>
      <PageHeader
        className="register-heading"
        action={<SchoolEmblem role="teacher" />}
        eyebrow={formatDate(date, 'day')}
        title={t('att.title')}
        description={
          locale === 'ta'
            ? 'வருகையைக் குறிக்கவும். சேமிக்கும் முன் விடுப்புகளைச் சரிபார்க்கவும்.'
            : 'Tap a status beside each name. Review leave before saving.'
        }
      />

      {/* ══ Control bar: which class, how far along, and the two shortcuts
             that actually save time. Sticky so it stays reachable while
             scrolling a 40-name roster. ══ */}
      {/* Sticky from `lg` up only: on a phone this bar is tall enough that
          pinning it would cover a third of the roster it is meant to help with. */}
      <Card className="roll-tools mb-4 overflow-hidden lg:sticky lg:top-14 lg:z-10 lg:shadow-lift">
        <div className="flex flex-col gap-3 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-0 basis-full sm:flex-1 sm:max-w-xs">
              <label htmlFor="attendance-section" className="label mb-1.5 block">
                {t('att.selectClass')}
              </label>
              <Select
                id="attendance-section"
                value={sectionId}
                disabled={saving}
                onChange={(e) => { if (!dirty || window.confirm(discard)) onSelect(e.target.value) }}
              >
                {sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {t('common.class')} {s.label} · {s.id === sectionId && !loading ? students.length : s.strength} {t('common.students')}
                  </option>
                ))}
              </Select>
            </div>

            <div className="roll-totals flex flex-wrap items-center gap-2">
              <Badge tone="leaf" dot>
                {t('att.present')} <b key={counts.present}>{counts.present}</b>
              </Badge>
              <Badge tone="clay" dot>
                {t('att.late')} <b key={counts.late}>{counts.late}</b>
              </Badge>
              <Badge tone="danger" dot>
                {t('att.absent')} <b key={counts.absent}>{counts.absent}</b>
              </Badge>
              {timing && (
                <span className="tabular ml-auto flex items-center gap-1.5 rounded-pill bg-forest-dim px-2.5 py-1 font-mono text-xs font-semibold text-forest">
                  <Clock3 size={13} aria-hidden />
                  {seconds}s
                </span>
              )}
              {!online && (
                <Badge tone="clay" className="ml-auto">
                  <WifiOff size={11} aria-hidden /> {ta ? 'இணைய இணைப்பு இல்லை' : 'Offline'}
                </Badge>
              )}
            </div>

            {dirty && (
              <Button variant="ghost" size="sm" disabled={saving} onClick={() => { if (window.confirm(discard)) resetMarks() }}>
                <RotateCcw size={14} aria-hidden />
                {hasSavedMarks ? ta ? 'மாற்றங்களை ரத்துசெய்' : 'Undo changes' : t('att.clearMarks')}
              </Button>
            )}
          </div>

          {/* Progress is the honest answer to "how much is left" — a bar
              beats a fraction buried in a badge. */}
          <div className="flex items-center gap-3">
            <Progress
              value={students.length ? (counts.done / students.length) * 100 : 0}
              tone={complete ? 'leaf' : 'forest'}
              size="sm"
              className="flex-1"
              label={t('att.title')}
            />
            <span className="tabular shrink-0 text-xs font-semibold text-ink-2">
              {complete ? (
                <span className="text-leaf-ink">{t('att.everyoneMarked')}</span>
              ) : (
                <>
                  {remaining} {t('att.remaining')}
                </>
              )}
            </span>
          </div>
        </div>

        {hasSavedMarks && savedCount < students.length && (
          <p className="border-t border-line bg-forest-dim px-4 py-2.5 text-sm text-forest-ink">
            {ta ? 'ஏற்கெனவே சேமித்தவை' : 'Previously saved'} · {savedCount}/{students.length}
          </p>
        )}
        {saved && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line bg-leaf-dim px-4 py-2.5 text-xs font-medium text-leaf-ink">
            <Check size={14} className="animate-bounce-check" aria-hidden />
            {t('att.alreadyMarked')} · {ta ? 'திருத்த, வருகை நிலையைத் தட்டவும்' : 'Tap a status to correct it'}
            {finalTime !== null && (
              <span className="tabular ml-auto font-mono font-semibold">
                {t('att.tookSeconds', { n: seconds })}
              </span>
            )}
          </div>
        )}
      </Card>

      {/* ══ Roster ══
          Two columns from `xl` up. The old single full-width row put the
          three controls a long mouse-travel away from the name they belong
          to; keeping each row narrow keeps name and control together. */}
      <section className="mb-36 lg:mb-24">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              {t('common.class')} {section?.label ?? ''}
            </h2>
            <p className="text-xs text-ink-3">
              {section?.room ? `${section.room} · ` : ''}
              {students.length} {t('common.students')}
            </p>
          </div>
          <Select aria-label={t('common.status')} className="w-full sm:w-auto" value={filter} onChange={e => setFilter(e.target.value as typeof filter)}>
            <option value="all">{ta ? 'அனைவரும்' : 'All students'} · {students.length}</option>
            <option value="unmarked">{ta ? 'பதிவாகாதவர்கள்' : 'Unmarked'} · {remaining}</option>
            {STATUSES.map(x => <option key={x.value} value={x.value}>{t(x.labelKey)} · {counts[x.value]}</option>)}
          </Select>
          <SearchInput
            value={query}
            onValueChange={setQuery}
            label={t('att.searchStudent')}
            placeholder={ta ? 'பெயர் அல்லது எண்' : 'Name or roll number'}
            className="w-full sm:w-72"
          />
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {Array.from({ length: 10 }).map((_, i) => (
              <Skeleton key={i} className="h-[58px]" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <Card>
            <Empty
              title={t('common.noResults')}
              hint={locale === 'ta' ? 'வேறு பெயரை முயற்சிக்கவும்.' : 'Try another name or roll number.'}
              action={
                <Button variant="outline" size="sm" onClick={() => {setQuery(''); setFilter('all')}}>
                  {t('common.clearFilters')}
                </Button>
              }
            />
          </Card>
        ) : (
          <ul className="register grid grid-cols-1 gap-2 md:grid-cols-2">
            {visible.map((s) => {
              const mark = marks[s.id]
              return (
                <li
                  key={s.id}
                  data-mark={mark}
                  className={cn(
                    'flex min-w-0 items-center gap-1 sm:gap-3 rounded-md border border-line bg-surface px-1.5 sm:px-3 py-2.5 transition-colors duration-200',
                    mark && ROW_TINT[mark],
                  )}
                >
                  <span className="tabular w-5 shrink-0 text-center font-mono text-xs text-ink-3">
                    {s.roll_no}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="break-words text-sm font-medium text-ink">
                      {locale === 'ta' ? s.name_ta : s.name}
                    </div>
                    <div className="truncate font-mono text-2xs text-ink-3">{s.admission_no}</div>
                    {approvedLeave.includes(s.id) && <span className="text-xs text-forest-ink">{locale === 'ta' ? 'விடுப்பு அனுமதி' : 'Approved leave'}</span>}
                  </div>

                  {/* One control, three states — grouped so it reads as a
                      single choice rather than three separate buttons. */}
                  <div
                    className="flex shrink-0 gap-1 rounded-pill bg-surface-2 p-1"
                    role="group"
                    aria-label={`${t('common.status')} — ${ta ? s.name_ta : s.name}`}
                  >
                    {STATUSES.map(({ value, icon: Icon, labelKey }) => {
                      const active = mark === value
                      return (
                        <button
                          key={value}
                          disabled={saving}
                          aria-pressed={active}
                          onClick={() => { if (!active) setMark(s.id, value) }}
                          aria-label={`${t(labelKey)} — ${ta ? s.name_ta : s.name}`}
                          title={t(labelKey)}
                          className={cn(
                            'flex h-11 w-11 items-center justify-center rounded-pill border transition-colors duration-150 ease-soft ring-focus-tight active:scale-90',
                            active
                              ? MARK_STYLE[value]
                              : cn('border-transparent bg-surface text-ink-3', HOVER_STYLE[value]),
                          )}
                        >
                          <Icon size={16} strokeWidth={2.4} aria-hidden />
                        </button>
                      )
                    })}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* ══ Submit bar ══
          Sits above the mobile tab bar and clears it; the roster carries
          matching bottom margin so the last student is never hidden. */}
      {!saved && students.length > 0 && (
        <div className="no-print fixed inset-x-0 bottom-[var(--tabbar)] z-20 border-t border-line bg-surface px-4 py-3 shadow-lift lg:bottom-0 lg:left-[var(--rail-width,16rem)] lg:px-8">
          <div className="mx-auto flex max-w-[86rem] flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-ink" role="status">
              {complete ? hasSavedMarks ? (ta ? 'திருத்தங்கள்' : 'Corrections') + ' · ' + changed.length : t('att.readyToSubmit') : remaining + ' ' + t('att.remaining')}
            </span>
            {complete ? <Button onClick={() => setReview(true)} loading={saving}>{reviewLabel}</Button>
              : <Button variant="outline" onClick={counts.done ? markRestPresent : () => setConfirmAllOpen(true)}>{t(counts.done ? 'att.markRestPresent' : 'att.markAllPresent')}</Button>}
          </div>
        </div>
      )}

      <Modal open={review} onClose={() => setReview(false)}
        title={reviewLabel}
        description={t('common.class') + ' ' + section?.label + ' · ' + formatDate(date, 'long')}
        footer={<>
          <Button variant="ghost" onClick={() => setReview(false)}>{t('common.cancel')}</Button>
          <Button onClick={submit} loading={saving}>{hasSavedMarks ? ta ? 'திருத்தங்களைச் சேமி' : 'Save corrections' : t('att.submitAttendance')}</Button>
        </>}>
        <div className="flex flex-wrap gap-2">
          {STATUSES.map(x => <Badge key={x.value}>{t(x.labelKey)} · {counts[x.value]}</Badge>)}
        </div>
        <ul className="mt-3 divide-y divide-line text-sm">
          {review && complete && reviewRows.map(s => (
            <li key={s.id} className="flex justify-between gap-2 py-2">
              <span>{ta ? s.name_ta : s.name} {approvedLeave.includes(s.id) && <small>· {ta ? 'விடுப்பு அனுமதி' : 'Approved leave'}</small>}</span>
              <strong>{t(`att.${marks[s.id]}`)}</strong>
            </li>
          ))}
        </ul>
      </Modal>

      <ConfirmDialog
        open={confirmAllOpen}
        onClose={() => setConfirmAllOpen(false)}
        onConfirm={() => {
          markAllPresent()
          setConfirmAllOpen(false)
        }}
        title={t('common.areYouSure')}
        description={
          locale === 'ta'
            ? 'அனைவருக்கும் வருகையைக் குறிக்கவா? சமர்ப்பிக்கும் முன் விடுப்புகளைச் சரிபார்க்கவும்.'
            : 'Mark every student present? Review approved leave and exceptions before you submit.'
        }
        confirmLabel={t('common.confirm')}
        cancelLabel={t('common.cancel')}
        tone="primary"
      />

      {toast && (
        <Toast message={toast.msg} tone={toast.tone ?? 'forest'} onDismiss={() => setToast(null)} />
      )}
    </>
  )
}
