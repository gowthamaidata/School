'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BadgeIndianRupee,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Megaphone,
  TrendingUp,
  UserPlus,
  Wallet,
  ClipboardList,
} from 'lucide-react'
import { useSchoolData } from '@/components/school-workspace'
import { usePrefs } from '@/lib/i18n/provider'
import { useSession } from '@/lib/auth/session'
import { repo } from '@/lib/data/repository'
import { leaveList } from '@/lib/data/leave'
import type { SessionUser, ClassAttendanceRow } from '@/lib/data/types'
import { formatINR, formatNumber, cn, todayISO, formatDate } from '@/lib/utils'
import {
  Badge,
  Card,
  CardHeader,
  ChartFrame,
  Empty,
  ErrorState,
  Progress,
  Select,
  Skeleton,
} from '@/components/ui'
import { ManagementPanel } from './management-panel'
import { HeatGrid, TrendChart } from '@/components/charts'

async function snapshot(user: SessionUser) {
  const [stats, classes, low, trend, news, leave] = await Promise.all([
    repo.getDashboardStats(),
    repo.getClassAttendanceToday(),
    repo.getLowAttendanceStudents(75),
    repo.getCollectionTrend(),
    repo.getAnnouncements(4),
    user.role === 'admin' ? [] : leaveList(user, 'pending').catch(() => null),
  ])
  return { stats, classes, low, trend, news, leave }
}

type Snapshot = Awaited<ReturnType<typeof snapshot>>

export default function DashboardPage() {
  const { t } = usePrefs()
  const { user, can } = useSession()
  const [data, setData] = useState<Snapshot | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const allowed = can('view_dashboard')

  useEffect(() => {
    if (!user || !allowed) return
    let active = true
    snapshot(user)
      .then((result) => {
        if (active) setData(result)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [user, allowed, attempt])

  if (failed)
    return (
      <Card>
        <ErrorState
          title={t('common.error')}
          hint={t('common.errorHint')}
          retryLabel={t('common.retry')}
          onRetry={() => {
            setFailed(false)
            setAttempt((n) => n + 1)
          }}
        />
      </Card>
    )
  if (!user || !allowed || !data)
    return (
      <div role="status" aria-label={t('common.loading')} className="space-y-5">
        <Skeleton className="h-16" />
        <Skeleton className="h-40" />
        <Skeleton className="h-96" />
      </div>
    )
  return <Overview user={user} data={data} />
}

const unpaid = '/fees?status=unpaid'

function Overview({ user, data }: { user: SessionUser; data: Snapshot }) {
  const { school, staff } = useSchoolData()
  const { locale, t } = usePrefs()
  const { stats, classes, low, trend, news, leave } = data
  const ta = locale === 'ta'
  const office = user.role === 'admin'
  const principal = user.role === 'principal'
  const date = new Intl.DateTimeFormat(ta ? 'ta-IN' : 'en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const hour = Number(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', timeZone: 'Asia/Kolkata' }))
  const greeting = t(hour < 12 ? 'greet.morning' : hour < 17 ? 'greet.afternoon' : 'greet.evening')
  const pending = classes.filter((c) => !c.marked)
  const points = trend.map(({ month, amount }) => ({
    label: new Date(month + '-01').toLocaleDateString(ta ? 'ta-IN' : 'en-IN', {
      month: 'short',
      timeZone: 'Asia/Kolkata',
    }),
    value: amount,
    display: formatINR(amount),
  }))

  const actions = [
    ...(!office && pending.length
      ? [
          {
            icon: Clock,
            title: t('dash.notMarkedYet'),
            href: '/attendance?section=' + encodeURIComponent(pending[0].section_id),
            detail:
              pending.length +
              ' ' +
              t('dash.classesPending') +
              ' · ' +
              pending
                .slice(0, 3)
                .map((c) => c.label)
                .join(', ') +
              (pending.length > 3 ? '…' : ''),
            tone: 'bg-clay-dim text-clay-ink',
          },
        ]
      : []),
    ...(stats.defaulter_count
      ? [
          {
            icon: BadgeIndianRupee,
            title: t('dash.feeDefaulters'),
            href: unpaid,
            detail:
              formatNumber(stats.defaulter_count) +
              ' ' +
              t('common.records') +
              ' · ' +
              formatINR(stats.fees_outstanding),
            tone: 'bg-info-dim text-info-ink',
          },
        ]
      : []),
    ...(low.length
      ? [
          {
            icon: AlertTriangle,
            title: t('dash.lowAttendance'),
            href: '#low-attendance',
            detail: ta ? low.length + ' மாணவர்களின் வருகை 75%க்குக் கீழ்' : low.length + ' students below 75%',
            tone: 'bg-danger-dim text-danger-ink',
          },
        ]
      : []),
    ...(leave?.length !== 0
      ? [
          {
            icon: ClipboardList,
            title: t('nav.leave'),
            href: '/leave',
            tone: 'bg-forest-dim text-forest-ink',
            detail: leave
              ? (leave.length === 25 ? '25+' : leave.length) + (ta ? ' நிலுவையில்' : ' awaiting review')
              : t('common.error'),
          },
        ]
      : []),
  ]
  if (!principal) actions.sort((a, b) => Number(b.href === unpaid) - Number(a.href === unpaid))
  const primary = office
    ? { href: '/students?admit=1', icon: UserPlus, label: ta ? 'மாணவர் சேர்க்கை' : 'Admit student' }
    : principal
      ? { href: '/attendance', icon: CalendarCheck2, label: t('nav.attendance') }
      : { href: '/fees', icon: Wallet, label: ta ? 'கட்டண விவரம்' : 'View fees' }

  const metrics = [
    {
      label: t('dash.attendanceToday'),
      value:
        stats.present_today + stats.absent_today ? stats.attendance_pct + '%' : ta ? 'பதிவில்லை' : 'Unmarked',
      detail:
        stats.present_today + ' ' + t('att.present') + ' · ' + stats.absent_today + ' ' + t('att.absent'),
      href: '#classes',
    },
    {
      label: t('dash.totalStudents'),
      value: formatNumber(stats.total_students),
      detail:
        classes.length +
        ' ' +
        t('common.sections') +
        ' · ' +
        staff.length +
        ' ' +
        (ta ? 'பணியாளர்கள்' : 'staff'),
      href: '/students',
    },
    {
      label: t('dash.feeCollected'),
      value: formatINR(stats.fees_collected),
      detail: stats.collection_pct + '% ' + t('dash.ofTarget') + ' · ' + formatINR(stats.fees_target),
      href: '/fees',
    },
    {
      label: t('dash.feePending'),
      value: formatINR(stats.fees_outstanding),
      detail:
        t('fee.term') + ' ' + school.current_term + ' · ' + stats.defaulter_count + ' ' + t('common.records'),
      href: unpaid,
    },
  ]
  const queue = (
    <Card className="order-first overflow-hidden xl:order-none">
      <CardHeader
        title={t('dash.needsYou')}
        action={<Badge tone={actions.length ? 'clay' : 'leaf'}>{actions.length}</Badge>}
      />
      {!actions.length && (
        <Empty title={t('dash.allClear')} hint={t('dash.allClearHint')} icon={<CheckCircle2 size={24} />} />
      )}
      <ul className="divide-y divide-line">
        {actions.map((a) => (
          <li key={a.href}>
            <Link href={a.href} className="flex items-center gap-3 p-4 ring-focus hover:bg-surface-2 sm:px-5">
              <span className={cn('rounded-lg p-2', a.tone)}>
                <a.icon size={18} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink">{a.title}</span>
                <span className="mt-1 block text-xs leading-relaxed text-ink-2">{a.detail}</span>
              </span>
              <ArrowRight size={16} className="text-ink-3" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
  const collections = (
    <ChartFrame
      title={t('dash.collectionTrend')}
      hint={ta ? 'வசூலான மாதங்கள் · அனைத்துப் பருவங்கள்' : 'Months with payments · all terms'}
      action={<TrendingUp size={18} className="text-forest" aria-hidden />}
      data={points.map((p) => ({ label: p.label, value: p.display }))}
    >
      {points.length ? (
        <TrendChart points={points} />
      ) : (
        <Empty title={ta ? 'இன்னும் வசூல் இல்லை' : 'No collections yet'} icon={<TrendingUp size={24} />} />
      )}
    </ChartFrame>
  )
  const register = <ClassRegister classes={classes} editable={!office} />

  return (
    <div className="space-y-5">
      <header className="dashboard-heading flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-sm font-medium text-ink-2">
            {date.format(new Date())} · {school.academic_year}
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {greeting}, {user.name.split(' ')[0]}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2 text-sm font-semibold">
          <Link
            className="flex min-h-11 items-center rounded-lg border border-line bg-surface px-4 ring-focus hover:bg-surface-2"
            href={office ? '/fees' : principal ? '/exams' : '/accounts'}
          >
            {t(office ? 'fee.collectPayment' : principal ? 'nav.exams' : 'nav.accounts')}
          </Link>
          <Link
            href={primary.href}
            className="flex min-h-11 items-center gap-2 rounded-lg bg-forest-2 px-4 text-white ring-focus hover:brightness-110"
          >
            <primary.icon size={17} aria-hidden />
            {primary.label}
          </Link>
        </div>
      </header>

      <section
        aria-label={t('dash.title')}
        className="dashboard-metrics grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-surface shadow-card xl:grid-cols-4"
      >
        {(principal
          ? metrics
          : office
            ? [metrics[3], metrics[2], metrics[1], metrics[0]]
            : [...metrics.slice(2), ...metrics.slice(0, 2)]
        ).map((m, i) => (
          <Link
            key={m.href}
            href={m.href}
            className={cn(
              'group relative flex min-w-0 flex-col gap-1.5 p-3 ring-focus sm:gap-2 sm:p-5',
              i === 0
                ? 'overflow-hidden bg-[#103953] text-white hover:bg-[#123f59]'
                : 'border-line text-ink hover:bg-surface-2',
              i > 0 && 'border-t xl:border-l xl:border-t-0',
              i === 1 && 'border-t-0',
              i % 2 === 1 && 'border-l',
            )}
          >
            {i === 0 && (
              <svg
                viewBox="0 0 135 145"
                aria-hidden
                className="pointer-events-none absolute right-0 top-0 h-full opacity-20"
              >
                {Array.from({ length: 11 }, (_, j) => (
                  <path
                    key={j}
                    d={`M ${15 + j * 7} 150 Q ${8 + j * 8} 66 148 ${-5 + j * 8}`}
                    fill="none"
                    stroke="#77edcd"
                  />
                ))}
              </svg>
            )}
            <span className="relative flex justify-between gap-1 text-xs sm:text-sm font-medium">
              {m.label}
              <ArrowUpRight
                size={16}
                aria-hidden
                className="hidden sm:block shrink-0 transition-transform group-hover:translate-x-0.5"
              />
            </span>
            <strong className="tabular relative break-words text-base min-[390px]:text-lg font-semibold tracking-tight sm:text-2xl">
              {m.value}
            </strong>
            <span
              className={cn(
                'relative text-[11px] sm:text-xs leading-relaxed',
                i ? 'text-ink-2' : 'text-white',
              )}
            >
              {m.detail}
            </span>
          </Link>
        ))}
      </section>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        {principal ? register : <ManagementPanel role={user.role} classes={classes} />}
        {queue}
        {collections}
        <AttendanceAlerts low={low} />
        {!principal && <div className="xl:col-span-2">{register}</div>}
      </div>
      <Card className="overflow-hidden">
        <CardHeader
          icon={<Megaphone size={16} />}
          title={t('dash.recentActivity')}
          action={
            <Link
              href="/communication"
              className="inline-flex items-center gap-1 text-sm font-semibold text-forest ring-focus hover:underline"
            >
              {t('common.viewAll')} <ArrowUpRight size={14} aria-hidden />
            </Link>
          }
        />
        {!news.length && (
          <Empty title={ta ? 'அறிவிப்புகள் இல்லை' : 'No announcements yet'} icon={<Megaphone size={24} />} />
        )}
        <ol className="divide-y divide-line">
          {news.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
              <span className="break-words text-sm font-medium text-ink">{a.title}</span>
              <span className="flex flex-wrap items-center gap-2 text-xs text-ink-2">
                {date.format(new Date(a.sent_at))} ·{' '}
                {a.channels.every((channel) => channel === 'portal')
                  ? t('msg.channelPortal')
                  : `${a.delivered}/${a.recipients} ${t('msg.delivered')}`}
                {a.channels.includes('whatsapp') && <Badge tone="leaf">WhatsApp</Badge>}
              </span>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  )
}

function ClassRegister({ classes: initial, editable }: { classes: ClassAttendanceRow[]; editable: boolean }) {
  const { t, locale } = usePrefs()
  const ta = locale === 'ta'
  const [filter, setFilter] = useState('all')
  const today = todayISO()
  const [day, setDay] = useState(today)
  const [previous, setPrevious] = useState<{ day: string; rows: ClassAttendanceRow[] | null }>()
  useEffect(() => {
    if (day === today) return
    let active = true
    repo
      .getClassAttendanceToday(day)
      .then((rows) => {
        if (active) setPrevious({ day, rows })
      })
      .catch(() => {
        if (active) setPrevious({ day, rows: null })
      })
    return () => {
      active = false
    }
  }, [day, today])
  const historical = day !== today
  const waiting = historical && previous?.day !== day
  const failed = historical && !waiting && !previous?.rows
  const classes = historical ? (previous?.rows ?? []) : initial
  const dates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today)
    d.setUTCDate(d.getUTCDate() - i)
    return d.toISOString().slice(0, 10)
  })
  const pending = classes.filter((c) => !c.marked)
  const watch = classes.filter((c) => c.marked && c.percentage < 90)
  const rows = filter === 'all' ? classes : filter === 'watch' ? watch : pending
  const marked = classes.length - pending.length
  return (
    <Card id="classes" className="scroll-mt-24 overflow-hidden">
      <CardHeader
        className="flex-wrap"
        title={t('dash.classwiseAttendance')}
        hint={
          waiting
            ? t('common.loading')
            : failed
              ? t('common.error')
              : marked + '/' + classes.length + ' ' + t('dash.marked')
        }
        action={
          <div className="flex flex-wrap gap-2">
            <Select
              className="w-auto flex-1"
              aria-label={t('common.date')}
              value={day}
              onChange={(e) => {
                setDay(e.target.value)
                setPrevious(undefined)
                setFilter('all')
              }}
            >
              {dates.map((d, i) => (
                <option key={d} value={d}>
                  {i === 0 ? (ta ? 'இன்று' : 'Today') : formatDate(d, 'day')}
                </option>
              ))}
            </Select>
            <Select
              className="w-auto flex-1"
              aria-label={t('common.filter')}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">
                {t('common.all')} ({classes.length})
              </option>
              <option value="watch">
                {ta ? '90%க்குக் கீழ்' : 'Below 90%'} ({watch.length})
              </option>
              <option value="pending">
                {ta ? 'பதிவில்லை' : 'Unmarked'} ({pending.length})
              </option>
            </Select>
          </div>
        }
      />
      {waiting ? (
        <Skeleton className="m-5 h-40" />
      ) : failed ? (
        <button className="p-5 text-forest underline" onClick={() => setDay(today)}>
          {ta ? 'இன்றைய பதிவுக்குத் திரும்பு' : 'Return to today'}
        </button>
      ) : (
        <div className="p-4 sm:p-5">
          {historical && (
            <p className="mb-3 text-xs text-ink-2">
              {formatDate(day, 'long')} ·{' '}
              {ta ? 'தற்போதைய வகுப்புப் பட்டியலின் அடிப்படையில்' : 'Based on the current roster'}
            </p>
          )}
          {!!classes.length && (
            <Progress label={t('dash.marked')} value={(100 * marked) / classes.length} className="mb-4" />
          )}
          {!rows.length ? (
            <Empty
              title={ta ? 'இங்கு வகுப்புகள் இல்லை' : 'No classes in this view'}
              icon={<CheckCircle2 size={24} />}
            />
          ) : (
            <HeatGrid
              className="grid-cols-3 min-[460px]:grid-cols-4 sm:grid-cols-6 lg:grid-cols-6 xl:grid-cols-6"
              cells={rows.map((c) => ({
                id: c.section_id,
                label: c.label,
                value: c.marked ? c.percentage : null,
                detail: c.marked
                  ? c.present + '/' + (c.present + c.absent) + ' ' + t('att.present')
                  : t('dash.notMarkedYet'),
                href:
                  editable && !historical
                    ? '/attendance?section=' + encodeURIComponent(c.section_id)
                    : undefined,
              }))}
            />
          )}
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-ink-2">
            <span>
              <i className="inline-block h-3 w-3 rounded-sm bg-mint dark:bg-leaf" /> 90%+
            </span>
            <span>
              <i className="inline-block h-3 w-3 rounded-sm bg-butter dark:bg-clay" /> 80–89%
            </span>
            <span>
              <i className="inline-block h-3 w-3 rounded-sm bg-blush dark:bg-danger" /> &lt;80%
            </span>
            <span>— {t('dash.notMarkedYet')}</span>
          </div>
        </div>
      )}
    </Card>
  )
}

function AttendanceAlerts({ low }: { low: Snapshot['low'] }) {
  const { t, locale } = usePrefs()
  return (
    <Card id="low-attendance" className="scroll-mt-24 overflow-hidden">
      <CardHeader
        icon={<AlertTriangle size={15} />}
        title={t('dash.lowAttendance')}
        hint={locale === 'ta' ? '75%க்குக் கீழ்' : 'Attendance below 75%'}
        action={<Badge tone="danger">{low.length}</Badge>}
      />
      <div className="thin-scroll max-h-[310px] overflow-y-auto">
        {low.length === 0 ? (
          <Empty
            title={locale === 'ta' ? 'எச்சரிக்கை இல்லை' : 'No one below 75%'}
            icon={<CheckCircle2 size={24} />}
          />
        ) : (
          <ul>
            {low.map(({ student, summary, section }) => (
              <li key={student.id}>
                <Link
                  href={`/students/${student.id}`}
                  className="flex items-center gap-3 border-b border-line px-4 py-3 ring-focus transition-colors last:border-0 hover:bg-surface-2/70 sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="break-words text-sm font-medium text-ink">
                      {locale === 'ta' ? student.name_ta : student.name}
                    </div>
                    <div className="truncate text-2xs text-ink-3">
                      {t('common.class')} {section.label} ·{' '}
                      <span className="font-mono">{student.admission_no}</span>
                    </div>
                  </div>
                  <div className="w-20 shrink-0 text-right">
                    <div className="tabular text-sm font-semibold text-danger">{summary.percentage}%</div>
                    <Progress
                      value={summary.percentage}
                      tone="danger"
                      size="sm"
                      className="mt-1"
                      label={`${student.name} ${t('stu.attendanceRate')}`}
                    />
                  </div>
                  <ArrowRight size={14} className="shrink-0 text-ink-3" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  )
}
