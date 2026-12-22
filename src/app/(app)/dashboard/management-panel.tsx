import { useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Download, Search, Users, Calculator, UserRoundCog, BookOpen } from 'lucide-react'
import { useSchoolData } from '@/components/school-workspace'
import { usePrefs } from '@/lib/i18n/provider'
import { BarList } from '@/components/charts'
import { Card, CardHeader, Select } from '@/components/ui'
import type { ClassAttendanceRow, Role } from '@/lib/data/types'
import { formatNumber } from '@/lib/utils'

/** Management reports use section totals only. No pupil details enter the export. */
export function ManagementPanel({ role, classes }: { role: Role; classes: ClassAttendanceRow[] }) {
  const { sections } = useSchoolData()
  const { locale, t } = usePrefs()
  const ta = locale === 'ta'
  const [grade, setGrade] = useState('')
  const grades = new Map<number, number>()
  const numbers = new Map(sections.map((s) => [s.id, s.standard]))
  for (const section of classes) {
    const n = numbers.get(section.section_id)
    if (n !== undefined) grades.set(n, (grades.get(n) ?? 0) + section.strength)
  }
  const sorted = Array.from(grades).sort(([a], [b]) => a - b)
  const data = grade
    ? classes
        .filter((s) => numbers.get(s.section_id) === Number(grade))
        .map((s) => ({ label: s.label, value: s.strength }))
    : sorted.map(([n, value]) => ({ label: t('common.class') + ' ' + n, value }))
  const total = data.reduce((sum, d) => sum + d.value, 0)

  if (role === 'admin') {
    const icons = [Users, Calculator, BookOpen, UserRoundCog]
    const shortcuts = [
      [
        '/students',
        t('nav.students'),
        ta ? 'மாணவர் விவரங்கள் மற்றும் மதிப்பெண் அட்டைகள்' : 'Profiles and report cards',
      ],
      [
        '/fees?status=unpaid',
        ta ? 'நிலுவைப் பட்டியல்' : 'Outstanding fees',
        ta ? 'அதிக நிலுவை முதலில்' : 'Largest balances first',
      ],
      ['/fees', ta ? 'கட்டணப் பதிவேடு' : 'Fee ledger', ta ? 'தவணைகள் மற்றும் ரசீதுகள்' : 'Payments and receipts'],
      ['/accounts', t('nav.accounts'), ta ? 'கணக்கு அணுகல் மற்றும் மீட்பு' : 'Access and recovery'],
    ]
    return (
      <Card>
        <CardHeader title={ta ? 'பள்ளி அலுவலகம்' : 'School office'} icon={<Search size={16} />} />
        <div className="office-actions grid sm:grid-cols-2">
          {shortcuts.map(([href, title, hint], i) => {
            const Icon = icons[i]
            return (
              <Link
                key={href}
                href={href}
                className="ring-focus hover:bg-surface-2"
              >
                <Icon size={19} aria-hidden />
                <span className="flex items-center justify-between gap-2 text-sm font-semibold">
                  {title}
                  <ArrowUpRight size={16} aria-hidden />
                </span>
                <span className="mt-1 block text-xs text-ink-2">{hint}</span>
              </Link>
            )
          })}
        </div>
      </Card>
    )
  }
  const title = ta ? 'வகுப்பு வாரியாக மாணவர்கள்' : 'Enrolment by class'
  const csv = [[t('common.class'), t('common.students')], ...data.map((d) => [d.label, String(d.value)])]
    .map((row) => row.map((v) => '"' + v.replace(/^[=+@\-\s]/, "'$&").replaceAll('"', '""') + '"').join(','))
    .join('\r\n')
  return (
    <Card>
      <CardHeader
        title={title}
        hint={formatNumber(total) + ' ' + t('common.students')}
        className="flex-wrap"
        action={
          <Select
            value={grade}
            aria-label={t('common.class')}
            onChange={(event) => setGrade(event.target.value)}
          >
            <option value="">{t('common.all')}</option>
            {sorted.map(([n]) => (
              <option key={n} value={n}>
                {t('common.class')} {n}
              </option>
            ))}
          </Select>
        }
      />
      <div className="p-4">
        <BarList
          className="grid gap-2 sm:grid-cols-2 sm:gap-x-6"
          items={data.map((d) => ({ ...d, display: formatNumber(d.value) }))}
        />
        {data.length ? (
          <a
            download="palli-enrolment.csv"
            href={'data:text/csv;charset=utf-8,%EF%BB%BF' + encodeURIComponent(csv)}
            className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-forest ring-focus"
          >
            <Download size={16} aria-hidden />
            {ta ? 'பட்டியலைப் பதிவிறக்கு (CSV)' : 'Download totals (CSV)'}
          </a>
        ) : (
          t('common.noResults')
        )}
      </div>
    </Card>
  )
}
