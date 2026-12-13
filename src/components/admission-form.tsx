'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { useSchoolData } from './school-workspace'
import { usePrefs } from '@/lib/i18n/provider'
import { repo } from '@/lib/data/repository'
import { todayISO } from '@/lib/utils'
import { Button, Field, Input, Modal, Select } from './ui'

export function AdmissionForm({ open, close }: { open: boolean; close: () => void }) {
  const { sections, refreshSections } = useSchoolData()
  const { locale } = usePrefs()
  const router = useRouter()
  const ta = locale === 'ta'
  const [latestBirthDate] = useState(() => todayISO(new Date(Date.now() - 86400000)))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const field = (key: string) => String(data.get(key) ?? '').trim()
    if (!field('pupil') || !field('guardian')) {
      setError(ta ? 'மாணவர் மற்றும் பாதுகாவலர் பெயரை உள்ளிடவும்.' : 'Enter both the student and guardian names.')
      return
    }
    setBusy(true); setError('')
    try {
      const id = await repo.admitStudent({ section: field('section'), admission: field('admission').toUpperCase(), pupil: field('pupil'),
        tamil_name: field('tamil_name'), birth_date: field('birth_date'), guardian: field('guardian'), phone: field('phone') })
      void refreshSections()
      close()
      router.push('/students/' + id)
    } catch { setError(ta ? 'சேமிக்க முடியவில்லை. சேர்க்கை எண், வகுப்பு மற்றும் விவரங்களைச் சரிபார்க்கவும்.' : 'Could not admit this student. Check the admission number, current-year section and required details.') }
    finally { setBusy(false) }
  }
  return <Modal open={open} onClose={() => { if (!busy) { setError(''); close() } }} title={ta ? 'மாணவர் சேர்க்கை' : 'Admit a student'}>
    <form onSubmit={submit} autoComplete="off">
      {!sections.length && <p className="mb-4 text-sm text-danger-ink" role="alert">{ta ? 'இந்தக் கல்வியாண்டிற்கு வகுப்புகள் இல்லை.' : 'No classes are available for this academic year.'}</p>}
      <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
      <legend className="mb-3 text-sm font-medium text-forest-ink">{ta ? 'பள்ளிப் பதிவு' : 'School record'}</legend>
      <Field label={ta ? 'சேர்க்கை எண்' : 'Admission number'} hint={ta ? 'A–Z, 0–9, /, - மட்டும்' : 'Use A–Z, 0–9, / or -'}><Input name="admission" autoCapitalize="characters" required maxLength={30} pattern={String.raw`[A-Za-z0-9\/\-]+`} /></Field>
      <Field label={ta ? 'வகுப்பு' : 'Class and section'}><Select name="section" required defaultValue=""><option value="" disabled>{ta ? 'வகுப்பைத் தேர்வு செய்க' : 'Choose class'}</option>{sections.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</Select></Field>
      <Field label={ta ? 'மாணவர் பெயர்' : 'Student name'}><Input name="pupil" required maxLength={120} /></Field>
      <Field label={ta ? 'தமிழ்ப் பெயர் (விருப்பம்)' : 'Tamil name (optional)'}><Input name="tamil_name" maxLength={120} /></Field>
      <Field label={ta ? 'பிறந்த தேதி' : 'Date of birth'}><Input name="birth_date" type="date" required max={latestBirthDate} /></Field>
      </fieldset>
      <fieldset disabled={busy} className="mt-5 grid min-w-0 gap-4 border-t border-line pt-3 sm:grid-cols-2">
      <legend className="pr-3 text-sm font-medium text-forest-ink">{ta ? 'குடும்பத் தொடர்பு' : 'Family contact'}</legend>
      <Field label={ta ? 'பெற்றோர் / பாதுகாவலர்' : 'Parent or guardian name'}><Input name="guardian" required maxLength={120} /></Field>
      <Field label={ta ? 'பாதுகாவலர் கைப்பேசி எண்' : 'Guardian mobile (10 digits)'}><Input name="phone" type="tel" inputMode="numeric" pattern="[0-9]{10}" required maxLength={10} /></Field>
      </fieldset>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" disabled={busy} onClick={close}>{ta ? 'ரத்து' : 'Cancel'}</Button>
        <Button type="submit" disabled={!sections.length} loading={busy}>{ta ? 'சேர்க்கையைச் சேமி' : 'Save admission'}</Button></div>
      {error && <p role="alert" className="mt-3 text-sm text-danger-ink">{error}</p>}
    </form></Modal>
}
