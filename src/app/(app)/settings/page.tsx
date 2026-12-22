'use client'

import './preferences.css'

import { useSchoolData } from '@/components/school-workspace'

import { useEffect, useState } from 'react'
import { Check, Database, Download, Languages, Moon, School, Smartphone, Sun } from 'lucide-react'

import { usePrefs } from '@/lib/i18n/provider'
import { useSession } from '@/lib/auth/session'
import { DATA_MODE, IS_DEMO } from '@/lib/data/repository'
import { LOCALES } from '@/lib/i18n/dictionary'
import { Badge, Button, Card, CardHeader, PageHeader } from '@/components/ui'

/** Minimal shape of the beforeinstallprompt event (not in lib.dom yet). */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export default function SettingsPage() {
  const { school } = useSchoolData()
  const { t, locale, setLocale, theme, setTheme, motion, setMotion } = usePrefs()
  const { user } = useSession()

  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(() => typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches)

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setInstallEvent(e as InstallPromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setInstallEvent(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  async function install() {
    if (!installEvent) return
    await installEvent.prompt()
    const { outcome } = await installEvent.userChoice
    if (outcome === 'accepted') setInstalled(true)
    setInstallEvent(null)
  }

  const schoolRows: [string, string][] = [
    [t('common.name'), locale === 'ta' ? school.name_ta : school.name],
    [locale === 'ta' ? 'வாரியம்' : 'Board', ({ matriculation: locale === 'ta' ? 'மெட்ரிகுலேஷன்' : 'Matriculation', cbse: 'CBSE', state: locale === 'ta' ? 'மாநில வாரியம்' : 'State board', icse: 'ICSE' })[school.board]],
    [locale === 'ta' ? 'முகவரி' : 'Address', school.address],
    [t('common.phone'), school.phone],
    ['UDISE', school.udise_code],
    [t('rc.academicYear'), school.academic_year],
  ]

  return (
    <>
      <PageHeader
        eyebrow={user?.designation}
        title={t('set.title')}
        description={
          locale === 'ta'
            ? 'மொழி, தோற்றம், செயலி நிறுவல் மற்றும் பள்ளி விவரங்கள்.'
            : 'Language, appearance, app installation and school details.'
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {/* ── Language ────────────────────────────────── */}
        <Card>
          <CardHeader
            title={t('set.language')}
            hint={
              locale === 'ta'
                ? 'விருப்பமான மொழியைத் தேர்ந்தெடுக்கவும்'
                : 'Choose the language for this device'
            }
            action={<Languages size={16} className="text-ink-3" aria-hidden />}
          />
          <div className="grid grid-cols-2 gap-2 p-3.5">
            {LOCALES.map((l) => (
              <button
                key={l.code}
                onClick={() => setLocale(l.code)}
                className={`preference-sample items-center justify-between rounded-md border px-3.5 py-3 text-left ring-focus transition-colors duration-200 ease-soft ${
                  locale === l.code
                    ? 'border-forest/40 bg-forest-dim shadow-card'
                    : 'border-line bg-surface hover:border-line-strong hover:bg-surface-2'
                }`}
                aria-pressed={locale === l.code}
              >
                <span className="type-sample" lang={l.code} aria-hidden>{l.code === 'en' ? 'Aa' : 'அ'}</span>
                <div>
                  <div className="text-sm font-semibold text-ink">{l.native}</div>
                  <div className="font-mono text-2xs uppercase tracking-wider text-ink-3">{l.code}</div>
                </div>
                {locale === l.code && <Check size={16} className="text-forest" aria-hidden />}
              </button>
            ))}
          </div>
        </Card>

        {/* ── Appearance ──────────────────────────────── */}
        <Card>
          <CardHeader
            title={t('set.theme')}
            hint={
              locale === 'ta'
                ? 'இரவு நேரப் பயன்பாட்டிற்கு இருள் தோற்றம்'
                : 'Dark mode is easier on the eyes for evening work'
            }
            action={
              theme === 'dark' ? (
                <Moon size={16} className="text-ink-3" aria-hidden />
              ) : (
                <Sun size={16} className="text-ink-3" aria-hidden />
              )
            }
          />
          <div className="grid grid-cols-2 gap-2 p-3.5">
            {(['light', 'dark'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => setTheme(mode)}
                className={`preference-sample items-center justify-between rounded-md border px-3.5 py-3 text-left ring-focus transition-colors duration-200 ease-soft ${
                  theme === mode
                    ? 'border-forest/40 bg-forest-dim shadow-card'
                    : 'border-line bg-surface hover:border-line-strong hover:bg-surface-2'
                }`}
                aria-pressed={theme === mode}
              >
                <span className="theme-sample" data-sample={mode} aria-hidden />
                <div className="flex items-center gap-2">
                  {mode === 'light' ? <Sun size={15} aria-hidden /> : <Moon size={15} aria-hidden />}
                  <span className="text-sm font-semibold text-ink">
                    {mode === 'light' ? t('set.themeLight') : t('set.themeDark')}
                  </span>
                </div>
                {theme === mode && <Check size={16} className="text-forest" aria-hidden />}
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between border-t border-line p-4 text-sm font-medium">
            {locale==='ta'?'அசைவூட்டங்கள்':'Interface animations'}
            <input type="checkbox" checked={motion} onChange={e=>setMotion(e.target.checked)} className="motion-switch accent-forest" />
          </label>
        </Card>

        {/* ── Install ─────────────────────────────────── */}
        <Card>
          <CardHeader
            title={t('set.installApp')}
            hint={t('set.installHelp')}
            action={<Smartphone size={16} className="text-ink-3" aria-hidden />}
          />
          <div className="p-3.5">
            {installed ? (
              <div className="flex items-center gap-2 rounded-md border border-leaf/25 bg-leaf-dim px-3.5 py-3 text-sm font-medium text-leaf-ink">
                <Check size={16} aria-hidden />
                {locale === 'ta' ? 'செயலி நிறுவப்பட்டுள்ளது' : 'App is installed on this device'}
              </div>
            ) : installEvent ? (
              <Button onClick={install} className="w-full">
                <Download size={15} aria-hidden />
                {t('set.installApp')}
              </Button>
            ) : (
              <div className="space-y-2 text-xs leading-relaxed text-ink-2">
                <p className="font-medium text-ink">
                  {locale === 'ta' ? 'கைமுறையாக நிறுவ:' : 'To install manually:'}
                </p>
                <p>
                  <strong>Android (Chrome):</strong>{' '}
                  {locale === 'ta'
                    ? 'மேல் வலது ⋮ மெனு → "Add to Home screen"'
                    : 'tap the ⋮ menu → “Add to Home screen”'}
                </p>
                <p>
                  <strong>iPhone (Safari):</strong>{' '}
                  {locale === 'ta'
                    ? 'பகிர் பொத்தான் → "Add to Home Screen"'
                    : 'tap Share → “Add to Home Screen”'}
                </p>
                <p>
                  <strong>{locale === 'ta' ? 'கணினி' : 'Desktop'}:</strong>{' '}
                  {locale === 'ta'
                    ? 'முகவரிப் பட்டியில் நிறுவல் ⊕ சின்னத்தை அழுத்தவும்'
                    : 'click the install ⊕ icon in the address bar'}
                </p>
              </div>
            )}
          </div>
        </Card>

        {/* ── Data source ─────────────────────────────── */}
        <Card>
          <CardHeader
            title={t('set.dataMode')}
            action={<Database size={16} className="text-ink-3" aria-hidden />}
          />
          <div className="space-y-3 p-3.5">
            <div className="well flex items-center justify-between px-3.5 py-3">
              <span className="text-sm text-ink-2">
                {locale === 'ta' ? 'தற்போதைய முறை' : 'Current mode'}
              </span>
              <Badge tone={IS_DEMO ? 'clay' : 'leaf'} dot>
                {DATA_MODE}
              </Badge>
            </div>
            <p className="text-xs leading-relaxed text-ink-2">
              {IS_DEMO
                ? locale === 'ta'
                  ? 'இவை மாதிரிப் பதிவுகள். உண்மையான மாணவர் விவரங்களை உள்ளிட வேண்டாம்.'
                  : 'Use fictional details only. Changes to sample records may reset when you reload.'
                : locale === 'ta' ? 'பள்ளிக் கணக்கில் உள்நுழைந்துள்ளீர்கள்.' : 'Signed in to your school account.'}
            </p>
          </div>
        </Card>

        {/* ── School profile ──────────────────────────── */}
        <Card className="lg:col-span-2">
          <CardHeader
            title={t('set.schoolProfile')}
            action={<School size={16} className="text-ink-3" aria-hidden />}
          />
          <dl className="divide-y divide-line">
            {schoolRows.map(([k, v]) => (
              <div key={k} className="flex gap-4 px-4 py-3 text-sm sm:px-5">
                <dt className="w-1/3 shrink-0 text-ink-3">{k}</dt>
                <dd className="min-w-0 flex-1 break-words font-medium text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </>
  )
}
