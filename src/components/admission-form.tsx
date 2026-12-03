'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { useSchoolData } from './school-workspace'
import { usePrefs } from '@/lib/i18n/provider'
import { repo } from '@/lib/data/repository'
import { todayISO } from '@/lib/utils'
import { Button, Field, Input, Modal, Select } from './ui'

export function AdmissionForm({ open, close }: { open: boolean; close: () => void }) {
  const { sections } = useSchoolData()
  const { locale } = usePrefs()
  const router = useRouter()
  const ta = locale === 'ta'
  const [latestBirthDate] = useState(() => todayISO(new Date(Date.now() - 86400000)))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const field = (key: string) => String(data.get(key) ?? '').trim()
    setBusy(true); setError('')
    try {
      const id = await repo.admitStudent({ section: field('section'), admission: field('admission').toUpperCase(), pupil: field('pupil'),
        tamil_name: field('tamil_name'), birth_date: field('birth_date'), guardian: field('guardian'), phone: field('phone') })
      close()
      router.push('/students/' + id)
    } catch { setError(ta ? 'சேமிக்க முடியவில்லை. சேர்க்கை எண், வகுப்பு மற்றும் விவரங்களைச் சரிபார்க்கவும்.' : 'Could not admit this student. Check the admission number, current-year section and required details.') }
    finally { setBusy(false) }
  }
  return <Modal open={open} onClose={() => { if (!busy) { setError(''); close() } }} title={ta ? 'மாணவர் சேர்க்கை' : 'Admit a student'}>
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={submit}>
      <Field label={ta ? 'சேர்க்கை எண்' : 'Admission number'}><Input name="admission" required maxLength={30} pattern={String.raw`[A-Za-z0-9\/\-]+`} /></Field>
      <Field label={ta ? 'வகுப்பு' : 'Class and section'}><Select name="section" required>{sections.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</Select></Field>
      <Field label={ta ? 'மாணவர் பெயர்' : 'Student name'}><Input name="pupil" required maxLength={120} /></Field>
      <Field label={ta ? 'தமிழ்ப் பெயர் (விருப்பம்)' : 'Tamil name (optional)'}><Input name="tamil_name" maxLength={120} /></Field>
      <Field label={ta ? 'பிறந்த தேதி' : 'Date of birth'}><Input name="birth_date" type="date" required max={latestBirthDate} /></Field>
      <Field label={ta ? 'பெற்றோர் / பாதுகாவலர்' : 'Parent or guardian name'}><Input name="guardian" required maxLength={120} /></Field>
      <Field label={ta ? 'பாதுகாவலர் கைப்பேசி எண்' : 'Guardian mobile (10 digits)'}><Input name="phone" type="tel" inputMode="numeric" pattern="[0-9]{10}" required maxLength={10} /></Field>
      <div className="flex items-end"><Button type="submit" loading={busy}>{ta ? 'சேர்க்கையைச் சேமி' : 'Save admission'}</Button></div>
      {error && <p role="alert" className="text-sm text-danger-ink sm:col-span-2">{error}</p>}
    </form></Modal>
}
