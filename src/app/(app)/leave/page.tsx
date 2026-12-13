'use client'

import { useMemo, useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { repo } from '@/lib/data/repository'
import type { Student } from '@/lib/data/types'
import { CalendarDays } from 'lucide-react'
import { useSession } from '@/lib/auth/session'
import { usePrefs } from '@/lib/i18n/provider'
import { useSchoolData } from '@/components/school-workspace'
import { Button, Card, ConfirmDialog, Field, Input, PageHeader, Select, Badge, Empty } from '@/components/ui'
import { leaveList, requestLeave, decideLeave, lastLeaveDate, type LeaveRow, type LeaveReason, type LeaveStatus } from '@/lib/data/leave'
import { formatDate, todayISO } from '@/lib/utils'

export default function LeavePage() {
  const { user } = useSession()
  const { locale, t } = usePrefs()
  const { sections } = useSchoolData()
  const ta = locale === 'ta'
  const parent = user?.role === 'parent'
  const [date, setDate] = useState(todayISO())
  const [reason, setReason] = useState<LeaveReason>('personal')
  const [status, setStatus] = useState<LeaveStatus | ''>(parent ? '' : 'pending')
  const [page, setPage] = useState(0)
  const [revision, refresh] = useState(0)
  const [filterDate, setFilterDate] = useState('')
  const [section, setSection] = useState('')
  const [target, setTarget] = useState<{ row: LeaveRow; decision: 'approved' | 'declined' } | null>(null)
  const [busy, setBusy] = useState(false)
  const [ward, setWard] = useState<Student | null>()
  const selected = parent ? user?.student_id : undefined
  const request = useMemo(() => ({ status, page, filterDate, section, revision, user }),
    [status, page, filterDate, section, revision, user])
  const [result, setResult] = useState<{ request: typeof request; rows: LeaveRow[]; failed?: boolean }>()
  const loading = request !== result?.request
  const rows = result?.rows ?? []
  const failed = result?.failed
  const [message, setMessage] = useState('')
  const labels = { pending: ta ? 'நிலுவை' : 'Pending', approved: ta ? 'ஒப்புதல்' : 'Approved', declined: ta ? 'மறுக்கப்பட்டது' : 'Declined',
    family: ta ? 'குடும்ப நிகழ்வு' : 'Family event', appointment: ta ? 'முன்பதிவு' : 'Appointment', personal: ta ? 'சொந்த காரணம்' : 'Personal' }
  function reload() { refresh(n => n + 1) }
  useEffect(() => {
    if (!selected) return
    let active = true
    repo.getStudent(selected).then(student => { if (active) setWard(student) })
      .catch(() => { if (active) setWard(null) })
    return () => { active = false }
  }, [selected, revision])

  useEffect(() => {
    if (!request.user) return
    let active = true
    leaveList(request.user, request.status || undefined, request.page,
      request.filterDate || undefined, request.section || undefined)
      .then(rows => { if (active) setResult({ request, rows }) })
      .catch(() => { if (active) setResult({ request, rows: [], failed: true }) })
    return () => { active = false }
  }, [request])
  async function act(operation: () => Promise<void>, success: string) {
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      await operation()
      if (parent) { setStatus(''); setFilterDate('') }
      setMessage(success)
      setPage(0)
      reload()
    }
    catch { setMessage(ta ? 'சேமிக்க முடியவில்லை. தேதி, ஏற்கெனவே உள்ள பதிவு மற்றும் இணைப்பைச் சரிபார்க்கவும்.' : 'Could not save. Check the date, existing requests and your connection.') }
    finally { setBusy(false); setTarget(null) }
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (user && ward && ward.id === selected) void act(() => requestLeave(user, date, reason), ta ? 'விண்ணப்பம் சமர்ப்பிக்கப்பட்டது.' : 'Request submitted for review.')
  }
  return <>
    <PageHeader title={t('nav.leave')} description={parent ? (ta ? 'ஒரு பள்ளி நாளுக்கான விடுப்பைக் கோரி அதன் நிலையை இங்கே பார்க்கலாம்.' : 'Request a school day off and check the decision here.')
      : (ta ? 'குடும்பங்களின் விண்ணப்பங்களைப் பரிசீலிக்கவும். வருகைப் பதிவை தனியாகப் பதிவு செய்யவும்.' : 'Review family requests. Attendance is recorded separately in the class register.')} />
    {parent && <Card className="mb-4 p-4"><div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
      <strong>{ward && ward.id === selected ? (ta && ward.name_ta || ward.name) : !selected ? (ta ? 'குழந்தையின் கணக்கு இணைக்கப்படவில்லை.' : 'No child linked to this account.') : ward === null ? <button type="button" className="ring-focus underline" onClick={reload}>{t('common.retry')}</button> : t('common.loading')}</strong>
      <Link href="/parent" className="text-sm text-forest-ink underline ring-focus">
        {(user?.student_ids?.length ?? 0) > 1 ? ta ? 'குழந்தையை மாற்று' : 'Change child' : ta ? 'குழந்தையின் விவரம்' : 'Child overview'}
      </Link>
    </div>
    <form onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
      <Field label={ta ? 'விடுப்பு தேதி' : 'Leave date'}><Input type="date" value={date} min={todayISO()} max={lastLeaveDate()} onChange={e => setDate(e.target.value)} required /></Field>
      <Field label={ta ? 'காரணம்' : 'Reason'}><Select value={reason} onChange={e => setReason(e.target.value as LeaveReason)}>{(['personal','family','appointment'] as const).map(key => <option key={key} value={key}>{labels[key]}</option>)}</Select></Field>
      <Button type="submit" loading={busy} disabled={!ward || ward.id !== selected}>{ta ? 'விண்ணப்பி' : 'Request leave'}</Button>
    </form></Card>}
    {message && <p role="status" className="mb-3 rounded-md bg-surface-2 p-3 text-sm">{message}</p>}
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="font-semibold">{parent ? (ta ? 'எனது விண்ணப்பங்கள்' : 'My requests') : (ta ? 'பரிசீலனைப் பட்டியல்' : 'Review requests')}</h2>
        <Select aria-label={t('common.status')} className="w-full sm:w-auto" value={status} onChange={e => { setStatus(e.target.value as LeaveStatus | ''); setPage(0) }}>
          <option value="">{t('common.all')}</option>{(['pending','approved','declined'] as const).map(s => <option key={s} value={s}>{labels[s]}</option>)}
        </Select>
      </div>
      <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3">
        <Field className="w-full min-w-0 sm:flex-1" label={ta ? 'தேதி வாரியாக' : 'Filter by date'}>
          <Input type="date" value={filterDate} onChange={e => { setFilterDate(e.target.value); setPage(0) }} />
        </Field>
        {!parent && <Field className="w-full min-w-0 sm:flex-1" label={t('common.class')}>
          <Select value={section} onChange={e => { setSection(e.target.value); setPage(0) }}>
            <option value="">{t('common.all')}</option>
            {sections.filter(s => user?.role !== 'teacher' || user.section_ids?.includes(s.id)).map(s =>
              <option key={s.id} value={s.id}>{s.label}</option>)}
          </Select>
        </Field>}
        {(filterDate || section || status) && <Button variant="ghost" onClick={() => {
          setFilterDate(''); setSection(''); setStatus(''); setPage(0)
        }}>{t('common.clearFilters')}</Button>}
      </div>
      {loading ? <p role="status" className="p-4">{t('common.loading')}</p> : failed ? <button className="p-4" onClick={reload}>{ta ? 'மீண்டும் முயற்சி' : 'Unable to load. Try again'}</button>
        : !rows.length ? <Empty icon={<CalendarDays size={24} />} title={ta ? 'விண்ணப்பங்கள் இல்லை' : 'No requests in this view'} />
        : <ul className="divide-y divide-line">{rows.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><div className="font-semibold">{row.student} <span className="text-sm font-normal text-ink-2">· {sections.find(s => s.id === row.section)?.label}</span></div>
            <p className="mt-1 text-sm text-ink-2">{formatDate(row.leave_date)} · {labels[row.reason]}</p></div>
          <div className="flex flex-wrap items-center gap-2"><Badge tone={row.status === 'approved' ? 'leaf' : row.status === 'pending' ? 'clay' : 'neutral'}>{labels[row.status]}</Badge>
          {!parent && row.status === 'pending' && user && (['approved','declined'] as const).map(decision =>
            <Button key={decision} size="sm" variant={decision === 'approved' ? 'primary' : 'outline'} disabled={busy}
              onClick={() => setTarget({ row, decision })}>{decision === 'approved' ? (ta ? 'ஒப்புதல் அளி' : 'Approve') : (ta ? 'மறுக்கவும்' : 'Decline')}</Button>)}</div>
        </li>)}</ul>}
      {!loading && (page > 0 || rows.length === 25) && <div className="flex justify-end gap-2 p-3"><Button aria-label={t('common.previous')} disabled={!page} onClick={() => setPage(p => p-1)}>‹</Button><Button aria-label={t('common.next')} disabled={rows.length < 25} onClick={() => setPage(p => p+1)}>›</Button></div>}
    </Card>
    {target && user && <ConfirmDialog open busy={busy}
      title={target.decision === 'approved' ? (ta ? 'விடுப்புக்கு ஒப்புதல் அளிக்கவா?' : 'Approve leave?') : (ta ? 'விடுப்பை மறுக்கவா?' : 'Decline leave?')}
      description={`${target.row.student} · ${formatDate(target.row.leave_date, 'long')} · ${labels[target.row.reason]}`}
      tone={target.decision === 'approved' ? 'primary' : 'danger'}
      confirmLabel={t('common.confirm')} cancelLabel={t('common.cancel')} onClose={() => { if (!busy) setTarget(null) }}
      onConfirm={() => act(() => decideLeave(user, target.row.id, target.decision), `${target.row.student} · ${labels[target.decision]}`)} />}
  </>
}
