'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, ChevronRight, FileText, Phone, MessageSquare, UserRound } from 'lucide-react'

import { usePrefs } from '@/lib/i18n/provider'
import { useSession } from '@/lib/auth/session'
import { repo } from '@/lib/data/repository'
import type {
  AttendanceSummary, ClassSection, Exam, FeeRecord, Student,
} from '@/lib/data/types'
import { formatDate, formatINR } from '@/lib/utils'
import {
  Avatar, Badge, Card, CardHeader, Empty, ErrorState, PageHeader, Progress, Skeleton, Stat,
  Table, Td, Th,
} from '@/components/ui'

const STATUS_TONE = {
  paid: 'leaf', partial: 'clay', pending: 'neutral', overdue: 'danger',
} as const

export default function StudentDetailPage() {
  const { id } = useParams<{ id: string }>()
  return <StudentProfile key={id} id={id} />
}

function StudentProfile({ id }: { id: string }) {
  const { user, can } = useSession()
  const { t, locale } = usePrefs()

  const [student, setStudent] = useState<Student | null>(null)
  const [section, setSection] = useState<ClassSection | null>(null)
  const [summary, setSummary] = useState<AttendanceSummary | null>(null)
  const [fees, setFees] = useState<FeeRecord[]>([])
  const [exams, setExams] = useState<Exam[]>([])
  const [failed, setFailed] = useState(false)
  const [revision, refresh] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    async function load() {
      const s = await repo.getStudent(id)
      if (!alive) return
      if (!s || (user?.role === 'teacher' && !user.section_ids?.includes(s.section_id))) {
        setStudent(null)
        setLoading(false)
        return
      }
      const [secs, sum, f, ex] = await Promise.all([
        repo.getSections(),
        repo.getAttendanceSummary(s.id),
        can('manage_fees') ? repo.getFeeRecordsForStudent(s.id) : Promise.resolve([]),
        repo.getExams(),
      ])
      if (!alive) return
      setStudent(s)
      setSection(secs.find((x) => x.id === s.section_id) ?? null)
      setSummary(sum)
      setFees(f)
      setExams(ex.filter((e) => e.published))
      setLoading(false)
    }
    load().catch(() => { if (alive) setFailed(true) })
    return () => {
      alive = false
    }
  }, [id, user, can, revision])

  if (failed) return <Card><ErrorState title={t('common.error')} retryLabel={t('common.retry')}
    onRetry={() => { setFailed(false); setLoading(true); refresh(n => n + 1) }} /></Card>

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-24" />
        <Skeleton className="h-40" />
      </div>
    )
  }

  if (!student) {
    return (
      <Card>
        <Empty
          title={t('common.noResults')}
          hint={
            locale === 'ta'
              ? 'இந்த மாணவர் பதிவு கிடைக்கவில்லை. பட்டியலுக்குத் திரும்பவும்.'
              : 'That student record could not be found. It may have been moved or removed.'
          }
          icon={<UserRound size={26} />}
          action={
            <Link href="/students" className="inline-flex items-center gap-2 rounded-md border border-line p-3 ring-focus">
                <ArrowLeft size={14} aria-hidden />
                {t('stu.title')}
            </Link>
          }
        />
      </Card>
    )
  }

  const outstanding = fees.reduce((s, f) => s + (f.amount_due - f.amount_paid), 0)
  const details: [string, string][] = [
    [t('stu.admissionNo'), student.admission_no],
    [t('common.class'), `${section?.label ?? '—'} · ${t('att.rollNo')} ${student.roll_no}`],
    [t('stu.dob'), formatDate(student.dob, 'long')],
    [t('stu.bloodGroup'), student.blood_group],
    ...(student.guardian_name ? [[locale === 'ta' ? 'பாதுகாவலர்' : 'Guardian', student.guardian_name] as [string, string]] : []),
    [t('stu.father'), student.father_name],
    [t('stu.mother'), student.mother_name],
    [t('stu.guardianPhone'), student.guardian_phone],
    [t('stu.address'), student.address],
  ]

  return (
    <>
      <Link
        href="/students"
        className="mb-4 inline-flex items-center gap-1.5 rounded-pill py-1 text-xs font-semibold text-ink-3 ring-focus transition-colors hover:text-forest"
      >
        <ArrowLeft size={14} aria-hidden />
        {t('stu.title')}
      </Link>

      <PageHeader
        eyebrow={`${section?.label ?? ''} · ${student.admission_no}`}
        title={locale === 'ta' && student.name_ta || student.name}
        description={student.name_ta && student.name_ta !== student.name ? (locale === 'ta' ? student.name : student.name_ta) : undefined}
        action={
          student.guardian_phone && <div className="flex flex-wrap gap-2">
            <a className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line bg-surface px-4 text-sm font-semibold ring-focus hover:bg-surface-2"
              href={`tel:${student.guardian_phone}`}>
              <Phone size={16} aria-hidden />
              {locale === 'ta' ? 'அழை' : 'Call'}
            </a>
            {/^[0-9]{10}$/.test(student.guardian_phone) && <a
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line bg-surface px-4 text-sm font-semibold ring-focus hover:bg-surface-2"
              href={`https://wa.me/91${student.guardian_phone}`}
              target="_blank" rel="noopener noreferrer"
            >
              <MessageSquare size={16} aria-hidden />
              WhatsApp
            </a>}
          </div>
        }
      />

      <div className={can('manage_fees') ? 'grid gap-3 sm:grid-cols-3' : 'grid gap-3 sm:grid-cols-2'}>
        <Stat
          label={t('stu.attendanceRate')}
          value={summary?.total ? `${summary.percentage}%` : '—'}
          tone={
            !summary?.total ? 'neutral' : summary.percentage >= 90
              ? 'leaf'
              : (summary?.percentage ?? 0) >= 75
                ? 'clay'
                : 'danger'
          }
          sub={
            <>
              <span className="tabular">
                {summary?.present ?? 0}/{summary?.total ?? 0}{' '}
                {locale === 'ta' ? 'நாட்கள்' : 'days'}
              </span>
              <Progress
                value={summary?.percentage ?? 0}
                className="mt-2"
                tone={(summary?.percentage ?? 0) >= 75 ? 'leaf' : 'danger'}
                label={t('stu.attendanceRate')}
              />
            </>
          }
        />
        {can('manage_fees') && <Stat
          label={locale === 'ta' ? 'கட்டண நிலுவை' : 'Fees outstanding'}
          value={fees.length ? formatINR(outstanding) : '—'}
          tone={!fees.length ? 'neutral' : outstanding > 0 ? 'danger' : 'leaf'}
          sub={
            !fees.length ? (locale === 'ta' ? 'கட்டணப் பதிவுகள் இல்லை' : 'No fee records') : outstanding > 0
              ? locale === 'ta'
                ? 'அனைத்துப் பருவங்களும்'
                : 'across all terms'
              : locale === 'ta'
                ? 'அனைத்துக் கட்டணங்களும் செலுத்தப்பட்டன'
                : 'all terms cleared'
          }
        />}
        <Stat
          label={locale === 'ta' ? 'தாமதம்' : 'Late arrivals'}
          value={summary?.late ?? 0}
          tone="clay"
          sub={locale === 'ta' ? 'இப்பருவத்தில்' : 'this term'}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {/* ── Profile ─────────────────────────────────── */}
        <Card>
          <CardHeader title={t('stu.profile')} />
          <div className="flex items-center gap-3.5 border-b border-line px-4 py-4 sm:px-5">
            <Avatar name={student.name} size={52} />
            <div className="min-w-0">
              <div className="font-semibold text-ink">
                {locale === 'ta' && student.name_ta || student.name}
              </div>
              <div className="text-2xs text-ink-3">
                {student.gender && <>{student.gender === 'M'
                  ? locale === 'ta' ? 'ஆண்' : 'Male'
                  : student.gender === 'F' ? locale === 'ta' ? 'பெண்' : 'Female'
                  : locale === 'ta' ? 'மற்றவை' : 'Other'} · </>}{locale === 'ta' ? 'சேர்ந்த நாள்' : 'Admitted'}{' '}
                {formatDate(student.admitted_on)}
              </div>
            </div>
          </div>
          <dl className="divide-y divide-line">
            {details.map(([k, v]) => (
              <div key={k} className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:gap-3 sm:px-5">
                <dt className="sm:w-32 shrink-0 text-ink-3">{k}</dt>
                <dd className="min-w-0 flex-1 break-words font-medium text-ink">{v || '—'}</dd>
              </div>
            ))}
            {student.transport_route && (
              <div className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:gap-3 sm:px-5">
                <dt className="sm:w-32 shrink-0 text-ink-3">
                  {locale === 'ta' ? 'போக்குவரத்து' : 'Transport'}
                </dt>
                <dd className="font-medium text-ink">{student.transport_route}</dd>
              </div>
            )}
          </dl>
        </Card>

        <div className="space-y-4">
          {/* ── Fees ──────────────────────────────────── */}
          {can('manage_fees') && <Card className="overflow-hidden">
            <CardHeader title={t('fee.title')} />
            <Link href={`/fees?q=${encodeURIComponent(student.admission_no)}`}
              className="block border-b border-line px-4 py-3 text-sm font-medium text-forest-ink underline ring-focus">
              {locale === 'ta' ? 'கட்டணப் பதிவுகளைத் திற' : 'Open fee records'}
            </Link>
            {!fees.length && <p className="p-4 text-sm text-ink-2">{locale === 'ta' ? 'கட்டணப் பதிவுகள் இல்லை' : 'No fee records'}</p>}
            <ul className="divide-y divide-line sm:hidden">
              {fees.map(f => <li key={f.id} className="space-y-2 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{t('fee.term')} {f.term}</strong>
                  <Badge tone={STATUS_TONE[f.status]}>{t(`fee.${f.status}`)}</Badge>
                </div>
                <dl className="text-ink-2">
                  <div className="flex flex-wrap justify-between gap-1"><dt>{t('common.amount')}</dt><dd className="tabular">{formatINR(f.amount_due)}</dd></div>
                  <div className="flex flex-wrap justify-between gap-1"><dt>{t('fee.paid')}</dt><dd className="tabular">{formatINR(f.amount_paid)}</dd></div>
                </dl>
              </li>)}
            </ul>
            {fees.length > 0 && <Table className="hidden sm:block" caption={t('fee.title')}>
              <thead>
                <tr>
                  <Th>{t('fee.term')}</Th>
                  <Th align="right">{t('common.amount')}</Th>
                  <Th align="right">{t('fee.paid')}</Th>
                  <Th>{t('common.status')}</Th>
                </tr>
              </thead>
              <tbody>
                {fees.map((f) => (
                  <tr key={f.id}>
                    <Td>
                      {t('fee.term')} {f.term}
                    </Td>
                    <Td align="right" className="tabular">
                      {formatINR(f.amount_due)}
                    </Td>
                    <Td align="right" className="tabular">
                      {f.amount_paid > 0 ? formatINR(f.amount_paid) : '—'}
                    </Td>
                    <Td>
                      <Badge tone={STATUS_TONE[f.status]}>{t(`fee.${f.status}`)}</Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>}
          </Card>}

          {/* ── Report cards ──────────────────────────── */}
          <Card>
            <CardHeader title={t('nav.reportCards')} />
            <div className="divide-y divide-line">
              {!exams.length && <p className="p-4 text-sm text-ink-2">{locale === 'ta' ? 'மதிப்பெண் அறிக்கைகள் இதுவரை வெளியிடப்படவில்லை.' : 'No report cards published yet.'}</p>}
              {exams.map((e) => (
                <Link
                  key={e.id}
                  href={`/report-card/${student.id}?exam=${e.id}`}
                  className="flex items-center gap-3 px-4 py-3.5 ring-focus transition-colors hover:bg-surface-2/70 sm:px-5"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill bg-lavender/35 text-forest-2" aria-hidden>
                    <FileText size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-ink">
                      {locale === 'ta' ? e.name_ta : e.name}
                    </div>
                    <div className="text-2xs text-ink-3">
                      {formatDate(e.start_date)} — {formatDate(e.end_date)}
                    </div>
                  </div>
                  <ChevronRight size={16} className="shrink-0 text-ink-3" aria-hidden />
                </Link>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  )
}
