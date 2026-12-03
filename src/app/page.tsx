'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, BookOpen, BriefcaseBusiness, Building2, GraduationCap, Languages, School, UsersRound } from 'lucide-react'
import { useDemoUsers, useSession, homeRouteFor } from '@/lib/auth/session'
import { usePrefs } from '@/lib/i18n/provider'
import { IS_DEMO, SCHOOL } from '@/lib/data/repository'
import { SchoolLogin } from '@/components/school-login'
import { Skeleton } from '@/components/ui'

const roles = {
  principal: { icon: School, en: 'Attendance, academics and staff', ta: 'வருகை, கல்வி மற்றும் பணியாளர்கள்' },
  correspondent: { icon: Building2, en: 'School performance and finances', ta: 'பள்ளியின் செயல்பாடு மற்றும் நிதி' },
  admin: { icon: BriefcaseBusiness, en: 'Student records, fees and receipts', ta: 'மாணவர் பதிவுகள், கட்டணம், ரசீதுகள்' },
  teacher: { icon: BookOpen, en: 'Class register, homework and leave', ta: 'வருகைப் பதிவு, வீட்டுப்பாடம், விடுப்பு' },
  parent: { icon: UsersRound, en: 'Child updates and leave requests', ta: 'குழந்தையின் தகவல் மற்றும் விடுப்பு' },
  student: { icon: GraduationCap, en: 'My homework, attendance and results', ta: 'என் வீட்டுப்பாடம், வருகை, முடிவுகள்' },
}

export default function SignInPage() {
  const { t, locale, setLocale } = usePrefs()
  const { user, loading, signIn } = useSession()
  const { users, loading: demoLoading } = useDemoUsers()
  const router = useRouter()
  const ta = locale === 'ta'
  useEffect(() => {
    if (!loading && user) router.replace(homeRouteFor(user.role))
  }, [user, loading, router])

  return <main className="mx-auto flex min-h-screen max-w-5xl flex-col px-5 py-5 sm:px-8 sm:py-8">
    <header className="flex items-center justify-between border-b border-line pb-4">
      <div className="flex items-center gap-2.5">
        <span className="grid h-10 w-10 place-items-center rounded-lg bg-forest-2 text-white"><School size={22} /></span>
        <span className="font-display text-xl font-semibold text-ink">{t('app.name')}</span>
      </div>
      <button className="flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-2 text-sm font-medium ring-focus" onClick={() => setLocale(ta ? 'en' : 'ta')}>
        <Languages size={16} />{ta ? 'English' : 'தமிழ்'}
      </button>
    </header>
    <div className="my-auto grid gap-6 py-7 lg:grid-cols-[0.8fr_1.3fr] lg:items-start lg:gap-12 lg:py-14">
      <section className="border-l-4 border-forest pl-4">
        <p className="label">{IS_DEMO ? (ta ? 'மாதிரிப் பள்ளி' : 'Demonstration school') : t('auth.signIn')}</p>
        <h1 className="mt-2 max-w-md font-display text-[24px] font-semibold leading-tight text-ink sm:text-[30px]">
          {IS_DEMO ? (ta ? SCHOOL.name_ta : SCHOOL.name) : (ta ? 'பள்ளி அலுவலகம்' : 'School workspace')}
        </h1>
        {IS_DEMO && <p className="mt-2 text-sm text-ink-2">{SCHOOL.city} · {SCHOOL.academic_year}</p>}
      </section>
      <section>
        <h2 className="text-xl font-semibold text-ink">{IS_DEMO ? (ta ? 'ஒரு பொறுப்பைத் தேர்வுசெய்க' : 'Choose your workspace') : t('auth.signIn')}</h2>
        {IS_DEMO ? <>
          <p className="mt-1 text-sm text-ink-2">{ta ? 'அனைத்து பதிவுகளும் கற்பனையானவை. உண்மையான மாணவர் தகவல்களை உள்ளிட வேண்டாம்.' : 'Explore with fictional records. Use sample details for anything you enter.'}</p>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {demoLoading && <Skeleton className="h-20" />}
            {users.map(person => {
              const { icon: Icon, en, ta: tamil } = roles[person.role]
              return <button key={person.id} onClick={() => signIn(person)} className="group flex items-start gap-2.5 rounded-lg border border-line bg-surface p-3.5 text-left ring-focus hover:border-forest hover:bg-forest-dim">
                <Icon size={18} className="mt-0.5 shrink-0 text-forest-ink" />
                <span className="flex-1"><strong className="block text-sm text-ink">{t(`role.${person.role}`)}</strong>
                  <span className="mt-1 block text-xs leading-normal text-ink-2">{ta ? tamil : en}</span></span>
                <ArrowUpRight size={14} className="shrink-0 text-ink-3" />
              </button>
            })}
          </div>
        </> : <SchoolLogin />}
      </section>
    </div>
  </main>
}
