'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { Eye, EyeOff } from 'lucide-react'
import { getSupabase } from '@/lib/data/supabase-client'
import { supabaseRepo } from '@/lib/data/supabase-repo'
import { usePrefs } from '@/lib/i18n/provider'
import { Button, Field, Input } from '@/components/ui'

export function SchoolLogin() {
  const { locale } = usePrefs()
  const ta = locale === 'ta'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, show] = useState(false)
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
    <Field htmlFor="school-password" label={ta ? 'கடவுச்சொல்' : 'Password'}>
      <div className="relative">
        <Input id="school-password" className="pr-12" type={visible ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
        <button type="button" className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-md ring-focus"
          aria-label={visible ? ta ? 'கடவுச்சொல்லை மறை' : 'Hide password' : ta ? 'கடவுச்சொல்லைக் காட்டு' : 'Show password'}
          onClick={() => show(value => !value)}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button>
      </div>
    </Field>
    {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}
    <Button type="submit" className="w-full" loading={busy}>{ta ? 'உள்நுழைக' : 'Sign in'}</Button>
    <p className="text-xs text-ink-2">{ta ? 'கடவுச்சொல்லை மீட்டமைக்க பள்ளி அலுவலகத்தை அணுகவும்.' : 'For a password reset, contact your school office.'}</p>
    <Link className="block text-sm font-semibold text-forest-ink underline ring-focus" href="/recover">{ta ? 'மீட்புக் குறியீட்டை உள்ளிடுக' : 'Enter a recovery code'}</Link>
  </form>
}
