'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { Brand } from '@/components/brand'
import { getSupabase } from '@/lib/data/supabase-client'
import { IS_DEMO } from '@/lib/data/repository'
import { Button, Field, Input } from '@/components/ui'
import { usePrefs } from '@/lib/i18n/provider'

export default function RecoverPage() {
  const { locale, setLocale, t } = usePrefs()
  const ta = locale === 'ta'
  const [verified, setVerified] = useState(false)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    if (busy) return
    if (verified && fields.get('password') !== fields.get('confirm')) {
      setError(ta ? 'கடவுச்சொற்கள் பொருந்தவில்லை.' : 'The passwords do not match.')
      return
    }
    setBusy(true); setError('')
    try {
      const client = getSupabase()
      if (!verified) {
        const result = await client.auth.verifyOtp({ type: 'recovery', email: String(fields.get('email')).trim(), token: String(fields.get('code')).trim() })
        if (result.error) throw result.error
        setVerified(true)
      } else {
        const result = await client.auth.updateUser({ password: String(fields.get('password')) })
        if (result.error) throw result.error
        await client.auth.signOut({ scope: 'local' })
        setDone(true)
      }
    } catch { setError(ta ? 'விவரங்களைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.' : 'Check the code, expiry and password requirements, then try again.') }
    finally { setBusy(false) }
  }
  return <main className="grid min-h-dvh place-items-center px-4 py-8"><div className="w-full max-w-md space-y-5 rounded-xl border border-line bg-surface p-5 shadow-card sm:p-8">
    <div className="flex items-center justify-between text-sm font-semibold text-forest-ink">
      <Link href="/" className="ring-focus"><Brand /></Link>
      <Button variant="outline" onClick={() => setLocale(ta ? 'en' : 'ta')}>{ta ? 'English' : 'தமிழ்'}</Button>
    </div><h1 className="text-2xl font-semibold">{ta ? 'கடவுச்சொல் மீட்பு' : 'Recover school account'}</h1>
    {done || IS_DEMO ? <p>{IS_DEMO ? (ta ? 'மாதிரிக் கணக்குக்கு கடவுச்சொல் தேவையில்லை.' : 'Demo accounts use the role picker.') : (ta ? 'கடவுச்சொல் மாற்றப்பட்டது.' : 'Password updated.')}</p> :
    <form key={verified ? 'password' : 'otp'} onSubmit={submit} className="space-y-4">{verified ?
      <><Field label={ta ? 'புதிய கடவுச்சொல் (குறைந்தது 12 எழுத்துகள்)' : 'New password (at least 12 characters)'}><Input type="password" name="password" minLength={12} autoComplete="new-password" required /></Field>
      <Field label={ta ? 'கடவுச்சொல்லை மீண்டும் உள்ளிடுக' : 'Confirm new password'}><Input type="password" name="confirm" minLength={12} autoComplete="new-password" required /></Field></>
      : <><Field label={t('auth.email')}><Input type="email" name="email" autoComplete="email" required /></Field>
        <Field label={ta ? 'மின்னஞ்சலில் வந்த குறியீடு' : 'Recovery code from your email'}><Input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={12} required /></Field></>}
      {error && <p role="alert">{error}</p>}<Button type="submit" loading={busy} className="w-full">{verified ? t('common.save') : t('common.confirm')}</Button></form>}
    <Link href="/" className="block text-forest-ink underline">{t('auth.signIn')}</Link>
  </div></main>
}
