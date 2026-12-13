'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { AdmissionForm } from '@/components/admission-form'
import { useSession } from '@/lib/auth/session'
import { useSearchParams } from 'next/navigation'
import { useSchoolData } from '@/components/school-workspace'
import Link from 'next/link'
import { ChevronRight, Download, Phone, UserPlus, Users } from 'lucide-react'

import { usePrefs } from '@/lib/i18n/provider'
import { todayISO } from '@/lib/utils'
import { repo } from '@/lib/data/repository'
import type { Student } from '@/lib/data/types'
import {
  Avatar, Badge, Button, Card, CardHeader, Empty, ErrorState, PageHeader, Pagination,
  SearchInput, Select, Skeleton, Table, Td, Th,
} from '@/components/ui'

const PAGE_SIZE = 40

export default function StudentsPage() {
  return <Suspense fallback={<Skeleton className="h-32" />}><Directory /></Suspense>
}

function Directory() {
  const params = useSearchParams()
  const { sections: schoolSections } = useSchoolData()
  const { can, user } = useSession()
  const { t, locale } = usePrefs()

  const sections = useMemo(() => user?.role === 'teacher'
    ? schoolSections.filter(section => user.section_ids?.includes(section.id))
    : schoolSections, [schoolSections, user])
  const [query, setQuery] = useState('')
  const [sectionId, setSectionId] = useState('')
  const [sort, setSort] = useState('roll')
  const [importOpen, setImportOpen] = useState(false)
  const [page, setPage] = useState(0)
  const [revision, refresh] = useState(0)
  const request = useMemo(() => ({ query: query.trim(), sectionId, revision }), [query, sectionId, revision])
  const [result, setResult] = useState<{ request: typeof request; rows: Student[]; failed?: boolean }>()
  const loading = result?.request !== request

  useEffect(() => {
    let alive = true
    const timer = setTimeout(async () => {
      try {
        const rows = await repo.getStudents({ query: request.query || undefined, sectionId: request.sectionId || undefined })
        if (alive) setResult({ request, rows: user?.role === 'teacher'
          ? rows.filter(row => user.section_ids?.includes(row.section_id)) : rows })
      } catch {
        if (alive) setResult({ request, rows: [], failed: true })
      }
    }, request.query ? 180 : 0)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [request, user])

  const students = useMemo(() => {
    const rows = result?.rows ?? []
    const order = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' })
    const name = (row: Student) => locale === 'ta' && row.name_ta || row.name
    if (sort === 'name') return [...rows].sort((a,b) => order.compare(name(a), name(b)))
    if (sort === 'admission') return [...rows].sort((a,b) => order.compare(a.admission_no, b.admission_no))
    if (sort === 'new') return [...rows].sort((a,b) => b.admitted_on.localeCompare(a.admitted_on))
    return rows
  }, [result, sort, locale])

  const sectionMap = useMemo(
    () => Object.fromEntries(sections.map((s) => [s.id, s])),
    [sections],
  )

  const pageRows = useMemo(
    () => students.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    [students, page],
  )

  const filtered = Boolean(query || sectionId)

  function exportCsv() {
    const header = [
      'admission_no', 'name', 'name_tamil', 'class', 'roll_no', 'gender', 'dob',
      'father_name', 'mother_name', 'guardian_name', 'guardian_phone', 'address',
    ]
    const lines = students.map((s) =>
      [
        s.admission_no, s.name, s.name_ta, sectionMap[s.section_id]?.label ?? '',
        s.roll_no, s.gender, s.dob, s.father_name, s.mother_name,
        s.guardian_name, s.guardian_phone, s.address,
      ]
        .map((v) => `"${String(v ?? '').replace(/^(\s*[=+@-]|[\t\r])/, "'$1").replace(/"/g, '""')}"`)
        .join(','),
    )
    const blob = new Blob(['\uFEFF', [header.join(','), ...lines].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `students-${todayISO()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <PageHeader
        eyebrow={`${students.length} ${t('common.students')}`}
        title={t('stu.title')}
        description={
          locale === 'ta'
            ? 'மாணவர் விவரங்கள், பெற்றோர் தொடர்பு, வருகை மற்றும் கட்டண நிலை.'
            : 'Student records, guardian contacts, attendance and fee status in one place.'
        }
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" aria-label={locale === 'ta' ? 'பட்டியலை CSV கோப்பாகப் பதிவிறக்கு' : 'Export results as CSV'} disabled={loading || !students.length} onClick={exportCsv}>
              <Download size={15} aria-hidden />
              CSV
            </Button>
            {can('manage_fees') && <Button size="sm" onClick={() => setImportOpen(true)}>
              <UserPlus size={15} aria-hidden />
              {locale === 'ta' ? 'மாணவர் சேர்க்கை' : 'Admit student'}
            </Button>}
          </div>
        }
      />

      {/* ── Filters ─────────────────────────────────────── */}
      <Card className="mb-4">
        <div className="grid grid-cols-1 items-center gap-2.5 p-3.5 md:grid-cols-[minmax(0,1fr)_auto_auto]">
          <SearchInput
            value={query}
            onValueChange={value => { setQuery(value); setPage(0) }}
            label={locale === 'ta' ? 'மாணவர் பெயர், சேர்க்கை எண், பாதுகாவலர் அல்லது தொலைபேசி' : 'Student name, admission number, guardian or phone'}
            placeholder={
              locale === 'ta'
                ? 'பெயர் அல்லது எண்'
                : 'Name, ID or phone'
            }
            className="min-w-0 flex-1"
          />
          <Select
            value={sectionId}
            onChange={e => { setSectionId(e.target.value); setPage(0) }}
            aria-label={t('att.selectClass')}
            className="md:w-44"
          >
            <option value="">
              {t('common.all')} — {t('common.class')}
            </option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {t('common.class')} {s.label} ({s.strength})
              </option>
            ))}
          </Select>
          <Select aria-label={locale === 'ta' ? 'வரிசைப்படுத்து' : 'Sort students'} className="md:w-44"
            value={sort} onChange={e => { setSort(e.target.value); setPage(0) }}>
            <option value="roll">{locale === 'ta' ? 'பதிவேட்டு வரிசை' : 'Register order'}</option>
            <option value="name">{locale === 'ta' ? 'பெயர் வரிசை' : 'Name A–Z'}</option>
            <option value="admission">{t('stu.admissionNo')}</option>
            <option value="new">{locale === 'ta' ? 'புதிய சேர்க்கைகள்' : 'Newest first'}</option>
          </Select>
          {filtered && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setPage(0); setQuery('')
                setSectionId('')
              }}
            >
              {t('common.clearFilters')}
            </Button>
          )}
        </div>
      </Card>

      <div id="student-results" tabIndex={-1} className="scroll-mt-20 rounded-lg">
      <Card className="overflow-hidden">
        <CardHeader
          icon={<Users size={15} />}
          title={t('stu.title')}
          hint={`${students.length} ${t('common.records')}`}
        />

        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : result?.failed ? (
          <ErrorState title={t('common.error')} retryLabel={t('common.retry')} onRetry={() => refresh(n => n + 1)} />
        ) : students.length === 0 ? (
          <Empty
            title={t('common.noResults')}
            hint={
              locale === 'ta'
                ? 'வேறு பெயரையோ வகுப்பையோ முயற்சிக்கவும்.'
                : 'Try a different name, or clear the class filter.'
            }
            icon={<Users size={26} />}
            action={
              filtered ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPage(0); setQuery('')
                    setSectionId('')
                  }}
                >
                  {t('common.clearFilters')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Phones get cards: six columns do not survive a 360px screen,
                and a horizontally scrolling table is worse than a stack. */}
            <ul className="divide-y divide-line sm:hidden">
              {pageRows.map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/students/${s.id}`}
                    className="flex items-center gap-3 px-4 py-3 ring-focus transition-colors hover:bg-surface-2/70"
                  >
                    <Avatar name={s.name} size={40} />
                    <div className="min-w-0 flex-1">
                      <div className="break-words text-sm font-medium text-ink">
                        {locale === 'ta' && s.name_ta || s.name}
                      </div>
                      <div className="truncate text-2xs text-ink-3">
                        {t('common.class')} {sectionMap[s.section_id]?.label ?? '—'} ·{' '}
                        <span className="font-mono">{s.admission_no}</span>
                      </div>
                    </div>
                    <ChevronRight size={16} className="shrink-0 text-ink-3" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>

            <div className="hidden sm:block">
              <Table caption={t('stu.title')}>
                <thead>
                  <tr>
                    <Th>{t('common.name')}</Th>
                    <Th>{t('common.class')}</Th>
                    <Th>{t('stu.admissionNo')}</Th>
                    <Th className="hidden lg:table-cell">{t('stu.father')}</Th>
                    <Th>{t('common.phone')}</Th>
                    <Th align="center" className="hidden xl:table-cell">
                      {t('stu.bloodGroup')}
                    </Th>
                    <Th align="right">
                      <span className="sr-only">{t('common.actions')}</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((s) => (
                    <tr key={s.id} className="group relative transition-colors hover:bg-surface-2/70">
                      <Td>
                        {/* One link per row, stretched across it: the whole row
                            is clickable for a mouse and reachable with one tab
                            stop for the keyboard. */}
                        <Link
                          href={`/students/${s.id}`}
                          className="flex items-center gap-3 ring-focus after:absolute after:inset-0"
                        >
                          <Avatar name={s.name} size={34} />
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-ink">
                              {locale === 'ta' && s.name_ta || s.name}
                            </span>
                            <span className="block truncate text-2xs text-ink-3">
                              {s.name_ta !== s.name && (locale === 'ta' ? s.name : s.name_ta)}
                            </span>
                          </span>
                        </Link>
                      </Td>
                      <Td>
                        <span className="font-mono text-xs">
                          {sectionMap[s.section_id]?.label ?? '—'}
                        </span>
                      </Td>
                      <Td>
                        <span className="font-mono text-xs">{s.admission_no}</span>
                      </Td>
                      <Td className="hidden max-w-[180px] truncate lg:table-cell">{s.father_name}</Td>
                      <Td>
                        <a
                          href={`tel:${s.guardian_phone}`}
                          className="relative inline-flex items-center gap-1.5 font-mono text-xs text-forest ring-focus hover:underline"
                        >
                          <Phone size={12} aria-hidden />
                          {s.guardian_phone}
                        </a>
                      </Td>
                      <Td align="center" className="hidden xl:table-cell">
                        <Badge tone="neutral">{s.blood_group || '—'}</Badge>
                      </Td>
                      <Td align="right">
                        <ChevronRight
                          size={16}
                          className="ml-auto text-ink-3 opacity-0 transition-opacity group-hover:opacity-100"
                          aria-hidden
                        />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>

            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={students.length}
              onPage={next => {
                setPage(next)
                document.getElementById('student-results')?.focus()
              }}
              labels={{
                previous: t('common.previous'),
                next: t('common.next'),
                showing: (a, b, n) => t('common.showingOf', { a, b, n }),
              }}
            />
          </>
        )}
      </Card>

      </div>
      {can('manage_fees') && (importOpen || params.get('admit') === '1') && (
        <AdmissionForm open close={() => {
          setImportOpen(false)
          if (params.has('admit')) window.history.replaceState(null, '', '/students')
        }} />
      )}
    </>
  )
}
