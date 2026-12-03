'use client'

import { useEffect, useState } from 'react'
import { useSession } from '@/lib/auth/session'
import { usePrefs } from '@/lib/i18n/provider'
import { IS_DEMO } from '@/lib/data/repository'
import { accounts, canManage, changeAccount, type Account } from '@/lib/data/accounts'
import { Badge, Button, Card, ConfirmDialog, PageHeader, SearchInput } from '@/components/ui'

export default function AccountsPage() {
  const { user } = useSession()
  const { t, locale } = usePrefs()
  const ta = locale === 'ta'
  const [rows,setRows] = useState<Account[]>([])
  const [query,setQuery] = useState('')
  const [page,setPage] = useState(0)
  const [revision,refresh] = useState(0)
  const [loading,setLoading] = useState(true)
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState('')
  const [target,setTarget] = useState<Account | null>(null)
  useEffect(() => {
    let active = true
    setLoading(true)
    const timer = setTimeout(() => {
      accounts(query.trim(),page).then(data => { if (active) setRows(data) })
        .catch(() => { if (active) { setRows([]); setMessage(t('common.error')) } })
        .finally(() => { if (active) setLoading(false) })
    },150)
    return () => { active = false; clearTimeout(timer) }
  }, [query,page,revision,t])
  async function apply(row: Account, operation: 'reset' | 'activate' | 'deactivate') {
    if (!user) return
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
      <div className="border-b border-line p-3"><SearchInput label={t('common.search')} placeholder={ta ? 'பெயரைத் தேடு' : 'Search by name'} value={query} onValueChange={value => { setQuery(value); setPage(0) }} /></div>
      {message && <p role="status" className="border-b border-line p-3 text-sm">{message}</p>}
      {loading ? <p className="p-4">{t('common.loading')}</p> : <ul className="divide-y divide-line">{rows.map(row =>
        <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><strong>{row.full_name}</strong><p className="text-xs text-ink-2">{t(`role.${row.role}`)}</p></div>
          <div className="flex flex-wrap items-center gap-2"><Badge tone={row.active ? 'leaf' : 'neutral'}>{row.active ? (ta ? 'செயலில்' : 'Active') : (ta ? 'முடக்கப்பட்டது' : 'Inactive')}</Badge>
          {user && canManage(user,row) && <>
            {row.active && <Button size="sm" variant="outline" disabled={busy} onClick={() => apply(row,'reset')}>{ta ? 'கடவுச்சொல் மீட்பு' : 'Request reset'}</Button>}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setTarget(row)}>{row.active ? (ta ? 'முடக்கு' : 'Deactivate') : (ta ? 'செயல்படுத்து' : 'Activate')}</Button></>}
          </div></li>)}</ul>}
      {!loading && !rows.length && <p className="p-4">{ta ? 'கணக்குகள் இல்லை' : 'No matching accounts'}</p>}
      {(page>0 || rows.length===25) && <div className="flex justify-end gap-2 p-3"><Button disabled={!page} onClick={() => setPage(p=>p-1)}>‹</Button><Button disabled={rows.length<25} onClick={() => setPage(p=>p+1)}>›</Button></div>}
    </Card>
    <ConfirmDialog open={!!target} title={t('common.confirm')} description={target ? target.full_name + ' · ' + (target.active ? (ta ? 'அணுகலை முடக்கவா?' : 'Deactivate access?') : (ta ? 'அணுகலை வழங்கவா?' : 'Activate access?')) : ''}
      confirmLabel={t('common.confirm')} cancelLabel={t('common.cancel')} onClose={() => setTarget(null)} onConfirm={() => target && apply(target,target.active ? 'deactivate' : 'activate')} />
  </>
}
