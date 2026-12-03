'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CalendarDays } from 'lucide-react'
import { useSession } from '@/lib/auth/session'
import { usePrefs } from '@/lib/i18n/provider'
import { useSchoolData } from '@/components/school-workspace'
import { Button, Card, Field, Input, PageHeader, Select, Badge, Empty } from '@/components/ui'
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
  const [rows, setRows] = useState<LeaveRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [message, setMessage] = useState('')
  const labels = { pending: ta ? 'நிலுவை' : 'Pending', approved: ta ? 'ஒப்புதல்' : 'Approved', declined: ta ? 'மறுக்கப்பட்டது' : 'Declined',
    family: ta ? 'குடும்ப நிகழ்வு' : 'Family event', appointment: ta ? 'முன்பதிவு' : 'Appointment', personal: ta ? 'சொந்த காரணம்' : 'Personal' }
  const reload = useCallback(() => refresh(n => n + 1), [])
  useEffect(() => {
    if (!user) return
    let active = true
    setLoading(true)
    setFailed(false)
    leaveList(user, status || undefined, page).then(data => { if (active) setRows(data) })
      .catch(() => { if (active) setFailed(true) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [user, status, page, revision])
  async function act(operation: () => Promise<void>, success: string) {
    setBusy(true)
    setMessage('')
    try { await operation(); setMessage(success); setPage(0); reload() }
    catch { setMessage(ta ? 'சேமிக்க முடியவில்லை. தேதி, ஏற்கெனவே உள்ள பதிவு மற்றும் இணைப்பைச் சரிபார்க்கவும்.' : 'Could not save. Check the date, existing requests and your connection.') }
    finally { setBusy(false) }
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (user) void act(() => requestLeave(user, date, reason), ta ? 'விண்ணப்பம் சமர்ப்பிக்கப்பட்டது.' : 'Request submitted for review.')
  }
  return <>
    <PageHeader title={t('nav.leave')} description={parent ? (ta ? 'ஒரு பள்ளி நாளுக்கான விடுப்பைக் கோரி அதன் நிலையை இங்கே பார்க்கலாம்.' : 'Request a school day off and check the decision here.')
      : (ta ? 'குடும்பங்களின் விண்ணப்பங்களைப் பரிசீலிக்கவும். வருகைப் பதிவை தனியாகப் பதிவு செய்யவும்.' : 'Review family requests. Attendance is recorded separately in the class register.')} />
    {parent && <Card className="mb-4 p-4"><form onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
      <Field label={ta ? 'விடுப்பு தேதி' : 'Leave date'}><Input type="date" value={date} min={todayISO()} max={lastLeaveDate()} onChange={e => setDate(e.target.value)} required /></Field>
      <Field label={ta ? 'காரணம்' : 'Reason'}><Select value={reason} onChange={e => setReason(e.target.value as LeaveReason)}>{(['personal','family','appointment'] as const).map(key => <option key={key} value={key}>{labels[key]}</option>)}</Select></Field>
      <Button type="submit" loading={busy} disabled={!user?.student_id}>{ta ? 'விண்ணப்பி' : 'Request leave'}</Button>
    </form></Card>}
    {message && <p role="status" className="mb-3 rounded-md bg-surface-2 p-3 text-sm">{message}</p>}
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="font-semibold">{parent ? (ta ? 'எனது விண்ணப்பங்கள்' : 'My requests') : (ta ? 'பரிசீலனைப் பட்டியல்' : 'Review requests')}</h2>
        <Select aria-label={t('common.status')} className="w-auto" value={status} onChange={e => { setStatus(e.target.value as LeaveStatus | ''); setPage(0) }}>
          <option value="">{t('common.all')}</option>{(['pending','approved','declined'] as const).map(s => <option key={s} value={s}>{labels[s]}</option>)}
        </Select>
      </div>
      {loading ? <p role="status" className="p-4">{t('common.loading')}</p> : failed ? <button className="p-4" onClick={reload}>{ta ? 'மீண்டும் முயற்சி' : 'Unable to load. Try again'}</button>
        : !rows.length ? <Empty icon={<CalendarDays size={24} />} title={ta ? 'விண்ணப்பங்கள் இல்லை' : 'No requests in this view'} />
        : <ul className="divide-y divide-line">{rows.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><div className="font-semibold">{row.student} <span className="text-sm font-normal text-ink-2">· {sections.find(s => s.id === row.section)?.label}</span></div>
            <p className="mt-1 text-sm text-ink-2">{formatDate(row.leave_date)} · {labels[row.reason]}</p></div>
          <div className="flex flex-wrap items-center gap-2"><Badge tone={row.status === 'approved' ? 'leaf' : row.status === 'pending' ? 'clay' : 'neutral'}>{labels[row.status]}</Badge>
          {!parent && row.status === 'pending' && user && (['approved','declined'] as const).map(decision =>
            <Button key={decision} size="sm" variant={decision === 'approved' ? 'primary' : 'outline'} disabled={busy}
              onClick={() => act(() => decideLeave(user,row.id,decision), labels[decision])}>{decision === 'approved' ? (ta ? 'ஒப்புதல் அளி' : 'Approve') : (ta ? 'மறுக்கவும்' : 'Decline')}</Button>)}</div>
        </li>)}</ul>}
      {(page > 0 || rows.length === 25) && <div className="flex justify-end gap-2 p-3"><Button disabled={!page} onClick={() => setPage(p => p-1)}>‹</Button><Button disabled={rows.length < 25} onClick={() => setPage(p => p+1)}>›</Button></div>}
    </Card>
  </>
}
