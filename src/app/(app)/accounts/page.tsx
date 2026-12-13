'use client'

import { useEffect, useMemo, useState } from 'react'
import { useSession } from '@/lib/auth/session'
import { usePrefs } from '@/lib/i18n/provider'
import { IS_DEMO } from '@/lib/data/repository'
import { accounts, canManage, changeAccount, type Account } from '@/lib/data/accounts'
import { Badge, Button, Card, ConfirmDialog, ErrorState, PageHeader, SearchInput } from '@/components/ui'

export default function AccountsPage() {
  const { user } = useSession()
  const { t, locale } = usePrefs()
  const ta = locale === 'ta'
  const [query,setQuery] = useState('')
  const [page,setPage] = useState(0)
  const [revision,refresh] = useState(0)
  const request = useMemo(() => ({query: query.trim(), page, revision}), [query, page, revision])
  const [result,setResult] = useState<{ request: typeof request; rows: Account[]; failed?: boolean }>()
  const loading = result?.request !== request
  const rows = result?.rows ?? []
  const [reset, setReset] = useState(false)
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState('')
  const [target,setTarget] = useState<Account | null>(null)
  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      accounts(request.query, request.page)
        .then(rows => { if (active) setResult({ request, rows }) })
        .catch(() => { if (active) setResult({ request, rows: [], failed: true }) })
    },150)
    return () => { active = false; clearTimeout(timer) }
  }, [request])
  async function apply(row: Account, operation: 'reset' | 'activate' | 'deactivate') {
    if (!user || busy) return
    setBusy(true)
    try {
      await changeAccount(user,row,operation)
      setMessage(operation !== 'reset' ? t('common.saved') : IS_DEMO
        ? (ta ? 'மாதிரி மீட்டமைப்பு. மின்னஞ்சல் அனுப்பப்படவில்லை.' : 'Demo reset preview. No email was sent.')
        : (ta ? 'கணக்கின் மின்னஞ்சலுக்கு மீட்புக் கோரிக்கை அனுப்பப்பட்டது.' : 'Recovery requested for the verified account email.'))
      refresh(n => n+1)
    } catch { setMessage(ta ? 'கோரிக்கை தோல்வியடைந்தது. கணக்கு விவரங்களைச் சரிபார்த்து பிறகு முயற்சிக்கவும்.' : 'Request failed. Check the account status and retry later.') }
    finally { setBusy(false); setTarget(null) }
  }
  return <>
    <PageHeader title={t('nav.accounts')} description={ta ? 'பள்ளிக் கணக்குகளின் அணுகலையும் கடவுச்சொல் மீட்பையும் நிர்வகிக்கவும்.' : 'Manage access and request recovery for existing school accounts.'} />
    <Card>
      <div className="border-b border-line p-3"><SearchInput label={t('common.search')} placeholder={ta ? 'பெயரைத் தேடு' : 'Search by name'} value={query} onValueChange={value => { setQuery(value); setPage(0); setMessage('') }} /></div>
      {message && <p role="status" className="border-b border-line p-3 text-sm">{message}</p>}
      {loading ? <p className="p-4" role="status">{t('common.loading')}</p>
        : result?.failed ? <ErrorState title={t('common.error')} retryLabel={t('common.retry')} onRetry={() => refresh(n => n + 1)} />
        : <ul className="divide-y divide-line">{rows.map(row =>
        <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><strong>{row.full_name}</strong><p className="text-xs text-ink-2">{t(`role.${row.role}`)}</p></div>
          <div className="flex flex-wrap items-center gap-2"><Badge tone={row.active ? 'leaf' : 'neutral'}>{row.active ? (ta ? 'செயலில்' : 'Active') : (ta ? 'முடக்கப்பட்டது' : 'Inactive')}</Badge>
          {user && canManage(user,row) && <>
            {row.active && <Button size="sm" variant="outline" disabled={busy} onClick={() => { setReset(true); setTarget(row) }}>{ta ? 'கடவுச்சொல் மீட்பு' : 'Request reset'}</Button>}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setReset(false); setTarget(row) }}>{row.active ? (ta ? 'முடக்கு' : 'Deactivate') : (ta ? 'செயல்படுத்து' : 'Activate')}</Button></>}
          </div></li>)}</ul>}
      {!loading && !result?.failed && !rows.length && <p className="p-4">{ta ? 'கணக்குகள் இல்லை' : 'No matching accounts'}</p>}
      {!loading && (page>0 || rows.length===25) && <div className="flex justify-end gap-2 p-3"><Button aria-label={t('common.previous')} disabled={!page} onClick={() => setPage(p=>p-1)}>‹</Button><Button aria-label={t('common.next')} disabled={rows.length<25} onClick={() => setPage(p=>p+1)}>›</Button></div>}
    </Card>
    <ConfirmDialog open={!!target} busy={busy} tone={!reset && target?.active ? 'danger' : 'primary'} title={t('common.confirm')} description={target ? target.full_name + ' · ' + (reset ? (ta ? 'கடவுச்சொல் மீட்புக் கோரிக்கையை அனுப்பவா?' : 'Request account recovery?') : target.active ? (ta ? 'அணுகலை முடக்கவா?' : 'Deactivate access?') : (ta ? 'அணுகலை வழங்கவா?' : 'Activate access?')) : ''}
      confirmLabel={t('common.confirm')} cancelLabel={t('common.cancel')} onClose={() => { if (!busy) setTarget(null) }} onConfirm={() => target && apply(target,reset ? 'reset' : target.active ? 'deactivate' : 'activate')} />
  </>
}
