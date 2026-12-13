'use client'

import { useSchoolData } from '@/components/school-workspace'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { BookOpenCheck, CalendarDays, FileText, Save, TrendingUp } from 'lucide-react'

import { useUnsaved } from '../_academic/use-unsaved'
import { usePrefs } from '@/lib/i18n/provider'
import { useSession } from '@/lib/auth/session'
import { repo } from '@/lib/data/repository'
import type { ClassSection, Exam, Mark, Student, Subject } from '@/lib/data/types'
import { formatDate, gradeFor } from '@/lib/utils'
import {
  Badge, Button, Card, CardHeader, ChartFrame, Empty, Input, PageHeader,
  Select, Skeleton, Stat, Table, Td, Th, Toast,
} from '@/components/ui'
import { BarList } from '@/components/charts'

export default function ExamsPage() {
  const { t, locale } = usePrefs()
  const { subjects: allSubjects } = useSchoolData()
  const { user } = useSession()

  const [exams, setExams] = useState<Exam[]>([])
  const [sections, setSections] = useState<ClassSection[]>([])
  const [examId, setExamId] = useState('')
  const [sectionId, setSectionId] = useState('')
  const [preferredSubject, setSubjectId] = useState('')

  const [students, setStudents] = useState<Student[]>([])
  const [marks, setMarks] = useState<Mark[]>([])
  const [changes, setDraft] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const dirty = Object.keys(changes).length > 0
  const discard = useUnsaved(dirty, locale)
  /** Marks entry is a typing task, so the inputs are wired for the keyboard:
   *  Enter / ↓ moves to the next student, ↑ goes back. */
  const inputsRef = useRef<(HTMLInputElement | null)[]>([])

  useEffect(() => {
    let active = true
    Promise.all([repo.getExams(), repo.getSections()]).then(([e, s]) => {
      if (!active) return
      setExams(e)
      s = user?.role === 'teacher' ? s.filter(sec => user.section_ids?.includes(sec.id)) : s
      setSections(s)
      setExamId(e.find((x) => x.published)?.id ?? e[0]?.id ?? '')
      if (!e.length || !s.length) setLoading(false)
      const mine = user?.section_ids?.[0]
      setSectionId(mine && s.some((x) => x.id === mine) ? mine : s[0]?.id ?? '')
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [user])

  const section = sections.find((s) => s.id === sectionId)
  const subjects: Subject[] = useMemo(
    () => (section ? allSubjects.filter(s => s.standards.includes(section.standard)) : []),
    [section, allSubjects],
  )

  const subjectId = subjects.find(s => s.id === preferredSubject)?.id ?? subjects[0]?.id ?? ''
  const [revision, setRevision] = useState(0)
  function choose(set: (id: string) => void, id: string) {
    if (dirty && !window.confirm(discard)) return
    setDraft({})
    if (set !== setSubjectId) {
      setLoading(true)
      setStudents([])
      setMarks([])
    }
    set(id)
  }
  useEffect(() => {
    if (!examId || !sectionId) return
    let active = true
    Promise.all([repo.getStudents({ sectionId }), repo.getMarks(examId, sectionId)])
      .then(([roster, ms]) => {
        if (!active) return
        setStudents(roster)
        const enrolled = new Set(roster.map(s => s.id))
        setMarks(ms.filter(m => enrolled.has(m.student_id)))
        setDraft({})
        setLoading(false)
      }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [examId, sectionId, revision])

  const saved = useMemo(() => Object.fromEntries(marks.filter(m => m.subject_id === subjectId)
    .map(m => [m.student_id, m.absent ? 'AB' : String(m.marks_obtained ?? '')])), [marks, subjectId])
  const draft = useMemo<Record<string,string>>(() => ({ ...saved, ...changes }), [saved, changes])

  const subject = subjects.find((s) => s.id === subjectId)
  const maxMarks = subject?.max_marks ?? 100
  const passMarks = subject?.pass_marks ?? 35

  const stats = useMemo(() => {
    const values = Object.values(draft)
      .filter((v) => /^\d+(\.\d{1,2})?$/.test(v.trim()))
      .map(Number)
      .filter((n) => Number.isFinite(n) && n >= 0 && n <= maxMarks)
    if (values.length === 0) return { avg: 0, pass: 0, top: 0, entered: 0 }
    const avg = values.reduce((a, b) => a + b, 0) / values.length
    const pass = (values.filter((v) => v >= passMarks).length / values.length) * 100
    return {
      avg: Math.round(avg * 10) / 10,
      pass: Math.round(pass),
      top: Math.max(...values),
      entered: values.length,
    }
  }, [draft, passMarks, maxMarks])

  /** Grade spread for the subject in view — the one insight a teacher
   *  actually acts on while entering marks. */
  const distribution = useMemo(() => {
    const bands: { label: string; min: number; tone: 'leaf' | 'forest' | 'clay' | 'danger' }[] = [
      { label: 'A1–A2 (81%+)', min: 81, tone: 'leaf' },
      { label: 'B1–B2 (61–80%)', min: 61, tone: 'forest' },
      { label: 'C1–C2 (41–60%)', min: 41, tone: 'clay' },
      { label: locale === 'ta' ? '41%க்குக் கீழ்' : 'Below 41%', min: 0, tone: 'danger' },
    ]
    const values = Object.values(draft)
      .filter((v) => /^\d+(\.\d{1,2})?$/.test(v.trim()))
      .map(Number)
      .filter((n) => Number.isFinite(n) && n >= 0 && n <= maxMarks)
      .map((n) => (n / maxMarks) * 100)
    return bands.map((b, i) => {
      const upper = i === 0 ? Infinity : bands[i - 1].min
      const count = values.filter((v) => v >= b.min && v < upper).length
      return { label: b.label, value: count, display: String(count), tone: b.tone }
    })
  }, [draft, maxMarks, locale])

  function focusRow(index: number) {
    inputsRef.current[index]?.focus()
    inputsRef.current[index]?.select()
  }

  function onMarkKeyDown(e: React.KeyboardEvent<HTMLInputElement>, index: number) {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault()
      focusRow(Math.min(students.length - 1, index + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      focusRow(Math.max(0, index - 1))
    }
  }

  async function save() {
    if (!examId || !subjectId || saving || !dirty || !applicable) return
    const invalid = students.findIndex(s => {
      const value = (draft[s.id] ?? '').trim()
      return (!value && !!saved[s.id]) || value && value.toUpperCase() !== 'AB' && (!/^\d+(\.\d{1,2})?$/.test(value) || Number(value) > maxMarks)
    })
    if (invalid >= 0) {
      focusRow(invalid)
      setToast(locale === 'ta' ? 'செல்லுபடியான மதிப்பெண் அல்லது AB இடவும். சேமித்த மதிப்பெண்ணை அழிக்க முடியாது.' : 'Enter valid marks or AB. Saved marks cannot be blank.')
      return
    }
    setSaving(true)
    const entries = students.filter(s => changes[s.id] !== undefined && (draft[s.id] ?? '').trim() !== '').map((s) => {
      const raw = (draft[s.id] ?? '').trim()
      const isAbsent = raw.toUpperCase() === 'AB'
      const n = Number(raw)
      return {
        examId,
        studentId: s.id,
        subjectId,
        marks: isAbsent ? null : n,
      }
    })
    try {
      if (entries.length) await repo.saveMarks(entries)
      setDraft({})
      setToast(`${t('common.saved')} · ${locale === 'ta' ? subject?.name_ta : subject?.name}`)
      setLoading(true)
      setRevision(n => n + 1)
    } catch (err) {
      console.error('[exams] save failed', err)
      setToast(t('common.error'))
    } finally {
      setSaving(false)
    }
  }

  if (failed) return <Empty title={t('common.error')} action={<Button onClick={() => window.location.reload()}>{t('common.retry')}</Button>} />
  const selectedExam = exams.find(e => e.id === examId)
  const absentCount = Object.values(draft).filter(v => v.trim().toUpperCase() === 'AB').length
  const applicable = !!section && exams.some(e => e.id === examId && e.standards.includes(section.standard))
  return (
    <>
      <PageHeader
        eyebrow={locale === 'ta' ? selectedExam?.name_ta : selectedExam?.name}
        title={t('exam.title')}
        description={
          locale === 'ta'
            ? 'பாடவாரியாக மதிப்பெண்களைப் பதிவு செய்யுங்கள். சேமித்ததும் மதிப்பெண் அட்டை தானாகத் தயாராகும்.'
            : 'Enter marks subject by subject. Report cards build themselves the moment you save.'
        }
      />

      {/* ── Selectors ───────────────────────────────────── */}
      <Card className="mb-4">
        <div className="grid gap-2.5 p-3.5 sm:grid-cols-3">
          <div>
            <label htmlFor="exam-picker" className="label mb-1.5 block">{t('exam.examination')}</label>
            <Select id="exam-picker" value={examId} disabled={saving} onChange={(e) => choose(setExamId, e.target.value)}>
              {exams.map((e) => (
                <option key={e.id} value={e.id}>
                  {locale === 'ta' ? e.name_ta : e.name}
                  {!e.published ? locale === 'ta' ? ' (வரைவு)' : ' (draft)' : ''}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="exam-section" className="label mb-1.5 block">{t('common.class')}</label>
            <Select id="exam-section" value={sectionId} disabled={saving} onChange={(e) => choose(setSectionId, e.target.value)}>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {t('common.class')} {s.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="exam-subject" className="label mb-1.5 block">{t('exam.subject')}</label>
            <Select id="exam-subject" value={subjectId} disabled={saving} onChange={(e) => choose(setSubjectId, e.target.value)}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {locale === 'ta' ? s.name_ta : s.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      {/* ── How the class is doing, while you type ─────── */}
      <div className="grid gap-3 lg:grid-cols-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:col-span-2">
          <Stat
            label={t('exam.classAverage')}
            value={stats.entered ? stats.avg : '—'}
            tone={stats.avg >= 60 ? 'leaf' : stats.avg >= 45 ? 'clay' : 'danger'}
            sub={`${locale === 'ta' ? 'அதிகபட்சம்' : 'out of'} ${maxMarks}`}
            icon={<TrendingUp size={17} />}
          />
          <Stat
            label={t('exam.passPercent')}
            value={stats.entered ? `${stats.pass}%` : '—'}
            tone={stats.pass >= 90 ? 'leaf' : stats.pass >= 70 ? 'clay' : 'danger'}
            sub={`${locale === 'ta' ? 'தேர்ச்சி மதிப்பெண்' : 'pass mark'} ${passMarks}`}
            icon={<BookOpenCheck size={17} />}
          />
          <Stat
            label={locale === 'ta' ? 'உயர்ந்த மதிப்பெண்' : 'Highest'}
            value={stats.entered ? stats.top : '—'}
            tone="info"
            sub={stats.entered ? gradeFor((stats.top / maxMarks) * 100) : '—'}
          />
          <Stat
            label={locale === 'ta' ? 'பதிவு செய்யப்பட்டது' : 'Entered'}
            value={`${stats.entered + absentCount}/${students.length}`}
            tone="neutral"
            sub={t('exam.absent') + ' · ' + absentCount}
          />
        </div>

        <ChartFrame
          className="lg:col-span-3"
          title={locale === 'ta' ? 'தர விநியோகம்' : 'Grade spread'}
          hint={
            locale === 'ta'
              ? 'நீங்கள் பதிவு செய்யும்போதே புதுப்பிக்கப்படும்'
              : 'Updates live as you type — before anything is saved'
          }
          data={distribution.map((d) => ({ label: d.label, value: d.display }))}
        >
          {stats.entered === 0 ? (
            <Empty
              title={locale === 'ta' ? 'இன்னும் மதிப்பெண் இல்லை' : 'No marks entered yet'}
              hint={
                locale === 'ta'
                  ? 'கீழே மதிப்பெண்களைப் பதிவு செய்யத் தொடங்குங்கள்.'
                  : 'Start typing marks below and the spread appears here.'
              }
              icon={<TrendingUp size={24} />}
              className="py-8"
            />
          ) : (
            <BarList items={distribution} />
          )}
        </ChartFrame>
      </div>

      {/* ── Marks grid ──────────────────────────────────── */}
      <Card className="mt-4 overflow-hidden">
        <CardHeader
          className="flex-wrap"
          title={[t('exam.enterMarks'), locale === 'ta' ? subject?.name_ta : subject?.name].filter(Boolean).join(' · ')}
          hint={`${t('common.class')} ${section?.label ?? ''} · ${t('exam.maxMarks')} ${maxMarks} · ${
            locale === 'ta' ? 'வரவில்லை என்றால் AB' : 'type AB if absent'
          }`}
          action={
            <div className="flex items-center gap-2">
              {dirty && (
                <Badge tone="clay" dot>
                  {locale === 'ta' ? 'சேமிக்கப்படவில்லை' : 'Unsaved'}
                </Badge>
              )}
              <Button size="sm" onClick={save} loading={saving} disabled={loading || !dirty || !applicable || !subject}>
                <Save size={14} aria-hidden />
                {t('common.save')}
              </Button>
            </div>
          }
        />

        {!applicable || !subject ? <Empty title={locale === 'ta' ? 'இந்த வகுப்புக்குப் பொருந்தும் தேர்வைத் தேர்ந்தெடுக்கவும்' : 'Choose an exam and subject for this class'} /> : loading ? (
          <div className="space-y-1.5 p-3">
            {Array.from({ length: 10 }).map((_, i) => (
              <Skeleton key={i} className="h-11" />
            ))}
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t('att.rollNo')}</Th>
                <Th>{t('common.name')}</Th>
                <Th align="center">{t('exam.marksObtained')}</Th>
                <Th align="center">{t('exam.grade')}</Th>
                <Th align="right">{t('nav.reportCards')}</Th>
              </tr>
            </thead>
            <tbody>
              {students.map((s, index) => {
                const raw = draft[s.id] ?? ''
                const isAb = raw.toUpperCase() === 'AB'
                const n = Number(raw)
                const valid = /^\d+(\.\d{1,2})?$/.test(raw) && n <= maxMarks
                const grade = valid ? gradeFor((n / maxMarks) * 100) : isAb ? 'AB' : '—'
                const failed = valid && n < passMarks

                return (
                  <tr key={s.id} className="transition-colors hover:bg-surface-2/70">
                    <Td>
                      <span className="tabular font-mono text-xs text-ink-3">{s.roll_no}</span>
                    </Td>
                    <Td>
                      <div className="font-medium text-ink">
                        {locale === 'ta' ? s.name_ta : s.name}
                      </div>
                      <div className="font-mono text-2xs text-ink-3">{s.admission_no}</div>
                    </Td>
                    <Td align="center">
                      <Input
                        ref={(el) => {
                          inputsRef.current[index] = el
                        }}
                        value={raw}
                        onChange={(e) => {
                          const value = e.target.value.trim()
                          setDraft(d => {
                            const next = { ...d }
                            if (value.toUpperCase() === (saved[s.id] ?? '')) delete next[s.id]
                            else next[s.id] = value
                            return next
                          })
                        }}
                        disabled={saving}
                        onKeyDown={(e) => onMarkKeyDown(e, index)}
                        inputMode="text" autoCapitalize="characters" autoComplete="off"
                        maxLength={6}
                        placeholder="—"
                        invalid={!raw ? !!saved[s.id] : !isAb && !valid}
                        aria-label={`${t('exam.marksObtained')} — ${locale === 'ta' ? s.name_ta : s.name}`}
                        className={`mx-auto h-9 w-20 text-center font-mono tabular ${
                          failed ? 'text-danger' : ''
                        }`}
                      />
                    </Td>
                    <Td align="center">
                      {grade === '—' ? (
                        <span className="text-ink-3">—</span>
                      ) : (
                        <Badge tone={isAb ? 'neutral' : failed ? 'danger' : 'leaf'}>{grade}</Badge>
                      )}
                    </Td>
                    <Td align="right">
                      {exams.find(e => e.id === examId)?.published ? <Link
                        href={`/report-card/${s.id}?exam=${examId}`}
                        title={t('exam.generateReportCard')}
                        aria-label={`${t('exam.generateReportCard')} — ${locale === 'ta' ? s.name_ta : s.name}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-pill text-ink-3 ring-focus transition-colors hover:bg-surface-2 hover:text-forest"
                      >
                        <FileText size={15} aria-hidden />
                      </Link> : '—'}
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        )}
      </Card>

      {/* ── Exam schedule ───────────────────────────────── */}
      <Card className="mt-4 overflow-hidden">
        <CardHeader icon={<CalendarDays size={15} />} title={locale === 'ta' ? 'தேர்வு அட்டவணை' : 'Exam schedule'} />
        <div className="divide-y divide-line">
          {exams.map((e) => (
            <div key={e.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-ink">
                  {locale === 'ta' ? e.name_ta : e.name}
                </div>
                <div className="text-2xs text-ink-3">
                  {formatDate(e.start_date)} — {formatDate(e.end_date)} · {t('fee.term')} {e.term}
                </div>
              </div>
              <Badge tone={e.published ? 'leaf' : 'clay'} dot>
                {e.published
                  ? locale === 'ta' ? 'வெளியிடப்பட்டது' : 'Published'
                  : locale === 'ta' ? 'திட்டமிடப்பட்டது' : 'Scheduled'}
              </Badge>
            </div>
          ))}
        </div>
      </Card>

      {toast && <Toast message={toast} onDismiss={() => setToast(null)} />}
    </>
  )
}
