'use client'

import { useState, type FormEvent } from 'react'
import { getSupabase } from '@/lib/data/supabase-client'
import { supabaseRepo } from '@/lib/data/supabase-repo'
import { usePrefs } from '@/lib/i18n/provider'
import { Button, Field, Input } from '@/components/ui'

export function SchoolLogin() {
  const { locale } = usePrefs()
  const ta = locale === 'ta'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const client = getSupabase()
      const result = await client.auth.signInWithPassword({ email: email.trim(), password })
      if (result.error) throw result.error
      try { await supabaseRepo.currentUser() } catch (err) {
        await client.auth.signOut({ scope: 'local' })
        throw err
      }
    } catch {
      setError(ta ? 'உள்நுழைய முடியவில்லை. விவரங்களைச் சரிபார்க்கவும் அல்லது அலுவலகத்தை அணுகவும்.' : 'Sign-in failed. Check your details or contact the school office.')
    } finally { setBusy(false) }
  }
  return <form className="mt-4 max-w-md space-y-4" onSubmit={submit}>
    <Field label={ta ? 'மின்னஞ்சல்' : 'School account email'}><Input type="email" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} /></Field>
    <Field label={ta ? 'கடவுச்சொல்' : 'Password'}><Input type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></Field>
    {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}
    <Button type="submit" loading={busy}>{ta ? 'உள்நுழைக' : 'Sign in'}</Button>
    <p className="text-xs text-ink-2">{ta ? 'கடவுச்சொல்லை மீட்டமைக்க பள்ளி அலுவலகத்தை அணுகவும்.' : 'For a password reset, contact your school office.'}</p>
  </form>
}
