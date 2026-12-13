'use client'

import { useSession } from '@/lib/auth/session'
import { useSchoolData } from '@/components/school-workspace'

import { useEffect, useState, Suspense } from 'react'
import Link from 'next/link'
import { useParams, useSearchParams } from 'next/navigation'
import { ArrowLeft, Printer } from 'lucide-react'

import { usePrefs } from '@/lib/i18n/provider'
import { repo } from '@/lib/data/repository'
import type { Exam } from '@/lib/data/types'
import { formatDate, ordinal } from '@/lib/utils'
import { Badge, Button, Card, Select, Skeleton } from '@/components/ui'

type Report = NonNullable<Awaited<ReturnType<typeof repo.getReportCard>>>

function ReportCardInner() {
  const { user } = useSession()
  const family = user?.role === 'student' || user?.role === 'parent'
  const { school, sections } = useSchoolData()
  const { t, locale } = usePrefs()
  const params = useParams<{ id: string }>()
  const search = useSearchParams()

  const [exams, setExams] = useState<Exam[]>([])
  const [examId, setExamId] = useState('')
  const [report, setReport] = useState<Report | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    Promise.all([repo.getExams(), repo.getStudent(params.id)]).then(([e, student]) => {
      if (!active) return
      const standard = sections.find(s => s.id === student?.section_id)?.standard
      const published = e.filter(x => x.published && standard !== undefined && x.standards.includes(standard))
        .sort((a,b) => b.end_date.localeCompare(a.end_date))
      setExams(published)
      setExamId(published.find(x => x.id === search.get('exam'))?.id ?? published[0]?.id ?? '')
      if (!published.length) setLoading(false)
    }).catch(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [search, params.id, sections])

  useEffect(() => {
    if (!examId) return
    let alive = true
    repo.getReportCard(params.id, examId).then((r) => {
      if (alive) {
        setReport(r)
        setLoading(false)
      }
    }).catch(() => { if (alive) { setReport(null); setLoading(false) } })
    return () => {
      alive = false
    }
  }, [params.id, examId])

  if (!loading && !report) return <p role="status">{locale === 'ta' ? 'மதிப்பெண் அட்டை கிடைக்கவில்லை.' : 'No published report is available for this student.'}</p>
  if (loading || !report) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-[600px]" />
      </div>
    )
  }

  const { student, section, exam, rows, total, maxTotal, percentage, grade, rank, classSize } = report
  const attendancePct = report.attendance?.percentage ?? 0

  const pending = locale === 'ta' ? 'பதிவு நிலுவை' : 'Pending entry'
  const remark = locale === 'ta' ? 'ஆசிரியர் குறிப்புகளுக்கு' : 'For teacher comments'

  return (
    <>
      {/* ── Controls (hidden on print) ──────────────────── */}
      <div className="no-print">
        <Link
          href={family ? '/parent' : `/students/${student.id}`}
          className="mb-4 inline-flex items-center gap-1.5 rounded-pill py-1 text-xs font-semibold text-ink-3 ring-focus transition-colors hover:text-forest"
        >
          <ArrowLeft size={14} aria-hidden />
          {locale === 'ta' ? student.name_ta : student.name}
        </Link>

        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="label mb-1">{t('rc.progressReport')}</div>
            <h1 className="font-display text-[28px] font-semibold tracking-[-0.02em] text-ink">{t('rc.title')}</h1>
          </div>
          <div className="flex max-w-full flex-wrap items-end gap-2">
            <div className="w-full sm:w-64">
              <label htmlFor="report-exam" className="label mb-1.5 block">{t('exam.examination')}</label>
              <Select id="report-exam" value={examId} onChange={(e) => {setLoading(true); setExamId(e.target.value)}}>
                {exams.map((e) => (
                  <option key={e.id} value={e.id}>
                    {locale === 'ta' ? e.name_ta : e.name}
                  </option>
                ))}
              </Select>
            </div>
            <Button onClick={() => window.print()}>
              <Printer size={15} aria-hidden />
              {t('common.print')}
            </Button>
          </div>
        </div>
      </div>

      {/* ── The sheet ───────────────────────────────────── */}
      <Card className="print-area mx-auto max-w-[820px] overflow-hidden rounded-xl p-4 shadow-lift sm:p-9">
        {/* Letterhead */}
        <header className="border-b-2 border-forest pb-4 text-center">
          <div className="flex items-center justify-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-forest font-display text-base font-bold text-white">
              {school.logo_text}
            </span>
            <div>
              <h2 className="font-display text-xl font-bold leading-tight text-ink">
                {locale === 'ta' ? school.name_ta : school.name}
              </h2>
              <p className="text-xs text-ink-2">{school.address}</p>
              <p className="font-mono text-2xs text-ink-3">
                {school.phone} · UDISE {school.udise_code}
              </p>
            </div>
          </div>
          <div className="mt-3 inline-block border border-line px-4 py-1 font-mono text-xs uppercase tracking-[0.18em] text-ink-2">
            {t('rc.progressReport')} · {t('rc.academicYear')} {school.academic_year}
          </div>
        </header>

        {/* Student meta */}
        <section className="grid grid-cols-1 gap-x-8 gap-y-2.5 border-b border-line py-4 text-sm sm:grid-cols-3">
          {[
            [t('common.name'), locale === 'ta' ? student.name_ta : student.name],
            [t('stu.admissionNo'), student.admission_no],
            [t('common.class'), `${section.label} · ${t('att.rollNo')} ${student.roll_no}`],
            [t('exam.examination'), locale === 'ta' ? exam.name_ta : exam.name],
            [t('stu.father'), student.father_name],
            [t('common.date'), formatDate(exam.end_date, 'long')],
          ].map(([k, v]) => (
            <div key={k}>
              <div className="label">{k}</div>
              <div className="font-medium text-ink">{v}</div>
            </div>
          ))}
        </section>

        {/* Marks table — the sheet is designed for A4, so on a phone the
            table scrolls inside its own container rather than pushing the
            whole page sideways. Print is unaffected. */}
        <section className="thin-scroll -mx-1 overflow-x-auto px-1 py-4">
          <table className="w-full min-w-[30rem] border-collapse text-sm">
            <thead>
              <tr className="bg-forest text-white">
                <th className="border border-forest px-3 py-2 text-left font-semibold">
                  {t('exam.subject')}
                </th>
                <th className="border border-forest px-3 py-2 text-center font-semibold">
                  {t('exam.maxMarks')}
                </th>
                <th className="border border-forest px-3 py-2 text-center font-semibold">
                  {t('exam.marksObtained')}
                </th>
                <th className="border border-forest px-3 py-2 text-center font-semibold">
                  {t('exam.grade')}
                </th>
                <th className="border border-forest px-3 py-2 text-center font-semibold">
                  {t('rc.result')}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.subject.id}>
                  <td className="border border-line px-3 py-1.5 font-medium text-ink">
                    {locale === 'ta' ? r.subject.name_ta : r.subject.name}
                  </td>
                  <td className="tabular border border-line px-3 py-1.5 text-center text-ink-2">
                    {r.max}
                  </td>
                  <td className="tabular border border-line px-3 py-1.5 text-center font-semibold text-ink">
                    {r.obtained ?? (r.absent ? t('exam.absent') : pending)}
                  </td>
                  <td className="border border-line px-3 py-1.5 text-center font-mono text-xs">
                    {r.grade}
                  </td>
                  <td
                    className={`border border-line px-3 py-1.5 text-center text-xs font-semibold ${
                      r.obtained === null
                        ? 'text-ink-3'
                        : r.passed
                          ? 'text-leaf-ink'
                          : 'text-danger-ink'
                    }`}
                  >
                    {r.obtained === null ? '—' : r.passed ? t('rc.pass') : t('rc.fail')}
                  </td>
                </tr>
              ))}
              <tr className="bg-surface-2/70 font-bold">
                <td className="border border-line px-3 py-2 text-ink">{t('rc.totalMarks')}</td>
                <td className="tabular border border-line px-3 py-2 text-center text-ink">
                  {maxTotal}
                </td>
                <td className="tabular border border-line px-3 py-2 text-center text-ink">
                  {report.complete ? total : '—'}
                </td>
                <td className="border border-line px-3 py-2 text-center font-mono text-xs text-ink">
                  {grade}
                </td>
                <td
                  className={`border border-line px-3 py-2 text-center text-xs ${
                    report.passed ? 'text-leaf-ink' : 'text-danger-ink'
                  }`}
                >
                  {!report.complete ? pending : report.passed ? t('rc.pass') : t('rc.fail')}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* Summary strip */}
        <section className="grid grid-cols-2 gap-2 border-y border-line py-3 sm:grid-cols-4">
          {[
            { label: t('rc.percentage'), value: report.complete ? `${percentage}%` : '—' },
            ...(!family && report.complete ? [{ label: t('exam.rank'), value: `${locale === 'ta' ? rank : ordinal(rank)} / ${classSize}` }] : []),
            { label: t('exam.grade'), value: grade },
            {
              label: t('rc.daysPresent'),
              value: `${report.attendance?.present ?? 0}/${report.attendance?.total ?? 0}`,
            },
          ].map((s) => (
            <div key={s.label} className="text-center">
              <div className="label">{s.label}</div>
              <div className="tabular font-display text-xl font-semibold text-ink">{s.value}</div>
            </div>
          ))}
        </section>

        {/* Attendance + remarks */}
        <section className="grid gap-4 py-4 sm:grid-cols-2">
          <div>
            <div className="label mb-1.5">{t('stu.attendanceRate')}</div>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="tabular font-display text-2xl font-semibold text-ink">
                {report.attendance?.total ? `${attendancePct}%` : '—'}
              </span>
              {!!report.attendance?.total && <Badge tone={attendancePct >= 75 ? 'leaf' : 'danger'} dot>
                {attendancePct >= 75
                  ? locale === 'ta' ? 'போதுமானது' : 'Eligible'
                  : locale === 'ta' ? '75%க்குக் கீழ்' : 'Below 75%'}
              </Badge>}
            </div>
            <p className="mt-1 text-xs text-ink-3">
              {t('rc.workingDays')}: {report.attendance?.total ?? 0} ·{' '}
              {t('att.absent')}: {report.attendance?.absent ?? 0}
            </p>
          </div>
          <div>
            <div className="label mb-1.5">{t('rc.remarks')}</div>
            <p className="min-h-[48px] border-b border-dashed border-line pb-2 text-sm leading-relaxed text-ink-2">
              {remark}
            </p>
          </div>
        </section>

        {/* Signatures */}
        <footer className="grid grid-cols-3 gap-2 break-words pt-10 text-center">
          {[
            [t('rc.classTeacher'), report.classTeacher],
            [t('rc.principalSign'), ''],
            [t('rc.parentSign'), ''],
          ].map(([role, name]) => (
            <div key={role}>
              <div className="mx-auto mb-1.5 border-t border-ink-3" />
              <div className="text-xs font-semibold text-ink">{role}</div>
              {name && <div className="text-2xs text-ink-3">{name}</div>}
            </div>
          ))}
        </footer>
      </Card>
    </>
  )
}

export default function ReportCardPage() {
  const { id } = useParams<{id:string}>()
  return (
    <Suspense fallback={<Skeleton className="h-[600px]" />}>
      <ReportCardInner key={id} />
    </Suspense>
  )
}
