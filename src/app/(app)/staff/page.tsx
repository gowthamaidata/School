'use client'

import { useMemo, useState } from 'react'
import { GraduationCap, Phone } from 'lucide-react'

import { usePrefs } from '@/lib/i18n/provider'
import { useSchoolData } from '@/components/school-workspace'
import { formatDate } from '@/lib/utils'
import {
  Avatar, Badge, Button, Card, Empty, PageHeader, SearchInput, Select,
} from '@/components/ui'

export default function StaffPage() {
  const { t, locale } = usePrefs()

  const { staff, sections, subjects } = useSchoolData()
  const tamilSubjects = useMemo(
    () => new Map(subjects.map(subject => [subject.name, subject.name_ta])),
    [subjects],
  )
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [sort, setSort] = useState('name')

  const sectionLabel = useMemo(
    () => Object.fromEntries(sections.map((s) => [s.id, s.label])),
    [sections],
  )

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim()
    return staff.filter((s) => {
      if (role && s.role !== role) return false
      if (!q) return true
      return (
        s.name.toLowerCase().includes(q) ||
        s.designation.toLowerCase().includes(q) ||
        s.designation_ta.includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.class_teacher_of.some(id => sectionLabel[id]?.toLowerCase().includes(q)) ||
        s.subjects.some(sub => sub.toLowerCase().includes(q) || tamilSubjects.get(sub)?.includes(q)) ||
        s.phone.includes(q)
      )
    }).sort((a,b) => sort === 'joined' ? b.joined_on.localeCompare(a.joined_on) : a.name.localeCompare(b.name, locale))
  }, [staff, query, role, sectionLabel, sort, locale, tamilSubjects])

  const counts = useMemo(
    () => ({
      teachers: staff.filter((s) => s.role === 'teacher').length,
      admin: staff.filter((s) => s.role === 'admin').length,
      total: staff.length,
    }),
    [staff],
  )

  return (
    <>
      <PageHeader
        eyebrow={`${counts.total} ${locale === 'ta' ? 'பணியாளர்கள்' : 'staff members'}`}
        title={t('staff.title')}
        description={
          locale === 'ta'
            ? `${counts.teachers} ஆசிரியர்கள் · ${counts.admin} அலுவலகப் பணியாளர்கள்`
            : `${counts.teachers} teaching staff · ${counts.admin} office staff`
        }
      />

      <Card className="mb-4">
        <div className="grid gap-2.5 p-3.5 md:grid-cols-[minmax(0,1fr)_180px_180px]">
          <SearchInput
            value={query}
            onValueChange={setQuery}
            label={t('common.search')}
            placeholder={
              locale === 'ta' ? 'பெயர் அல்லது பாடம்' : 'Name, subject or class'
            }
          />
          <Select value={role} onChange={(e) => setRole(e.target.value)} aria-label={t('common.filter')}>
            <option value="">{t('common.all')}</option>
            <option value="teacher">{t('role.teacher')}</option>
            <option value="admin">{t('role.admin')}</option>
            <option value="principal">{t('role.principal')}</option>
            <option value="correspondent">{t('role.correspondent')}</option>
          </Select>
          <Select value={sort} onChange={e => setSort(e.target.value)} aria-label={locale === 'ta' ? 'வரிசைப்படுத்து' : 'Sort staff'}>
            <option value="name">{locale === 'ta' ? 'பெயர் வரிசை' : 'Name A–Z'}</option>
            <option value="joined">{locale === 'ta' ? 'புதிதாகச் சேர்ந்தோர்' : 'Recently joined'}</option>
          </Select>
        </div>
        {(query || role) && <div className="flex items-center justify-between px-4 pb-3">
          <span role="status" className="text-sm text-ink-2">{filtered.length} {t('common.records')}</span>
          <Button size="sm" variant="ghost" onClick={() => { setQuery(''); setRole('') }}>{t('common.clearFilters')}</Button>
        </div>}
      </Card>

      {filtered.length === 0 ? (
        <Card>
          <Empty
            title={t('common.noResults')}
            hint={
              locale === 'ta'
                ? 'வேறு பெயரையோ பாடத்தையோ முயற்சிக்கவும்.'
                : 'Try another name, subject or designation.'
            }
            icon={<GraduationCap size={26} />}
          />
        </Card>
      ) : (
        /* A staff directory is a set of people, not a spreadsheet — cards
           carry a face, a role and a phone number in one glance, and they
           reflow to one column on a phone without a horizontal scroll. */
        <ul className="stagger-in grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((s) => (
            <li key={s.id}>
              <Card className="flex h-full flex-col gap-3 p-4">
                <div className="flex items-start gap-3">
                  <Avatar name={s.name} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="break-words font-display text-[15px] font-semibold text-ink">
                      {s.name}
                    </div>
                    <div className="break-words text-xs text-ink-2">
                      {locale === 'ta' ? s.designation_ta || t(`role.${s.role}`) : s.designation || t(`role.${s.role}`)}
                    </div>
                    {s.joined_on && <div className="mt-0.5 text-xs text-ink-3">
                      {locale === 'ta' ? 'சேர்ந்த நாள்' : 'Joined'} {formatDate(s.joined_on)}
                    </div>}
                  </div>
                  {s.class_teacher_of.some(id => sectionLabel[id]) && (
                    <Badge tone="forest" className="shrink-0">
                      {s.class_teacher_of.map(id => sectionLabel[id]).filter(Boolean).join(', ')}
                    </Badge>
                  )}
                </div>

                {s.subjects.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {s.subjects.map((sub) => (
                      <Badge key={locale === 'ta' ? tamilSubjects.get(sub) || sub : sub} tone="neutral">
                        {locale === 'ta' ? tamilSubjects.get(sub) || sub : sub}
                      </Badge>
                    ))}
                  </div>
                )}

                <div className="mt-auto grid gap-1">
                  {s.email && <a className="break-all py-2 text-sm text-forest-ink underline ring-focus" href={`mailto:${s.email}`}>{s.email}</a>}
                  {s.phone && <a
                  href={`tel:${s.phone}`}
                  className="min-h-11 inline-flex items-center gap-2 rounded-md bg-surface-2/70 px-3 py-2 font-mono text-xs text-forest ring-focus transition-colors hover:bg-surface-3"
                >
                  <Phone size={13} aria-hidden />
                  {s.phone}
                </a>}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

    </>
  )
}
