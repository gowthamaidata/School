'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Brand } from '@/components/brand'
import './welcome.css'
import {
  Moon,
  Sun,
  Pause,
  Play,
  MapPin,
  CalendarDays,
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  GraduationCap,
  Languages,
  School,
  UsersRound,
} from 'lucide-react'
import { DemoRetry, useDemoUsers, useSession, homeRouteFor } from '@/lib/auth/session'
import { usePrefs } from '@/lib/i18n/provider'
import { IS_DEMO, SCHOOL } from '@/lib/data/repository'
import { SchoolLogin } from '@/components/school-login'
import { Skeleton } from '@/components/ui'

const roles = {
  principal: { icon: School, en: 'Attendance, academics and staff', ta: 'வருகை, கல்வி மற்றும் பணியாளர்கள்' },
  correspondent: {
    icon: Building2,
    en: 'School performance and finances',
    ta: 'பள்ளியின் செயல்பாடு மற்றும் நிதி',
  },
  admin: {
    icon: BriefcaseBusiness,
    en: 'Student records, fees and receipts',
    ta: 'மாணவர் பதிவுகள், கட்டணம், ரசீதுகள்',
  },
  teacher: {
    icon: BookOpen,
    en: 'Class register, homework and leave',
    ta: 'வருகைப் பதிவு, வீட்டுப்பாடம், விடுப்பு',
  },
  parent: { icon: UsersRound, en: 'Child updates and leave requests', ta: 'குழந்தையின் தகவல் மற்றும் விடுப்பு' },
  student: {
    icon: GraduationCap,
    en: 'My homework, attendance and results',
    ta: 'என் வீட்டுப்பாடம், வருகை, முடிவுகள்',
  },
}

export default function SignInPage() {
  const { t, locale, setLocale, theme, setTheme, motion, setMotion } = usePrefs()
  const { user, loading, signIn } = useSession()
  const { users, loading: demoLoading, failed } = useDemoUsers()
  const router = useRouter()
  const ta = locale === 'ta'
  useEffect(() => {
    if (!loading && user) router.replace(homeRouteFor(user.role))
  }, [user, loading, router])

  const dark = theme === 'dark'
  return (
    <main className="welcome">
      <section className="academy">
        <div className="campus" aria-hidden="true">
          <picture className="block w-full">
            <source media="(max-width: 960px)" srcSet="/campus-small.webp" />
            <img fetchPriority="high" src="/campus.webp" alt="" width="1254" height="1254" />
          </picture>
          <svg
            viewBox="0 0 100 50"
            className="flock"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.7"
          >
            <path d="M5 25q8 -1 12 6q1 -6 10 -9M38 9q10 0 15 7q2 -8 13 -10M72 31q5 0 9 5q1 -5 7 -7" />
          </svg>
        </div>
        <div className="academy-copy">
          <Brand />
          <h1>{IS_DEMO ? (ta ? SCHOOL.name_ta : SCHOOL.name) : ta ? 'பள்ளி அலுவலகம்' : 'School workspace'}</h1>
          {IS_DEMO && (
            <p>
              <MapPin size={16} />
              {SCHOOL.city}
              <span />
              <CalendarDays size={16} />
              {SCHOOL.academic_year}
            </p>
          )}
        </div>
      </section>
      <section className="entry">
        <div className="tools">
          <button onClick={() => setLocale(ta ? 'en' : 'ta')}>
            <Languages size={17} />
            {ta ? 'English' : 'தமிழ்'}
          </button>
          <button
            aria-label={ta ? (dark ? 'வெளிர் தோற்றம்' : 'இருண்ட தோற்றம்') : dark ? 'Light mode' : 'Dark mode'}
            onClick={() => setTheme(dark ? 'light' : 'dark')}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            aria-label={
              ta
                ? motion
                  ? 'அசைவை நிறுத்து'
                  : 'அசைவை இயக்கு'
                : motion
                  ? 'Pause animations'
                  : 'Enable animations'
            }
            onClick={() => setMotion(!motion)}
          >
            {motion ? <Pause size={16} /> : <Play size={16} />}
          </button>
        </div>
        <div className="workspaces">
          <div className="mode">
            {IS_DEMO ? (ta ? 'மாதிரிப் பள்ளி' : 'Demo school') : ta ? 'பள்ளிக் கணக்கு' : 'School account'}
          </div>
          <h2>
            {IS_DEMO ? (ta ? 'உங்கள் பணியிடத்தைத் தேர்ந்தெடுங்கள்' : 'Choose your workspace') : t('auth.signIn')}
          </h2>
          {IS_DEMO ? (
            <>
              <p className="text-ink-2">
                {ta
                  ? 'உங்கள் பொறுப்பைத் தேர்ந்தெடுத்து பள்ளியைச் சுற்றிப் பாருங்கள்.'
                  : 'Select a role to explore a day at school.'}
              </p>
              {failed ? (
                <DemoRetry />
              ) : (
                <div className="role-grid">
                  {demoLoading &&
                    Array.from({ length: 6 }, (_, i) => (
                      <Skeleton key={i} className="h-20 min-[621px]:h-[9.5rem]" />
                    ))}
                  {users.map((person) => {
                    const { icon: Icon, en, ta: tamil } = roles[person.role]
                    return (
                      <button
                        type="button"
                        key={person.id}
                        onClick={() => signIn(person)}
                        data-role={person.role}
                      >
                        <span className="role-icon">
                          <Icon size={23} strokeWidth={1.8} />
                        </span>
                        <span>
                          <strong>{t(`role.${person.role}`)}</strong>
                          <span className="role-detail">{ta ? tamil : en}</span>
                        </span>
                        <ArrowRight className="role-arrow" size={18} />
                      </button>
                    )
                  })}
                </div>
              )}
              <p className="text-sm text-ink-3">
                {ta
                  ? 'இவை மாதிரிப் பதிவுகள். உண்மையான மாணவர் தகவல்களை உள்ளிட வேண்டாம்.'
                  : 'All records are fictional. Use sample details only.'}
              </p>
            </>
          ) : (
            <SchoolLogin />
          )}
        </div>
      </section>
    </main>
  )
}
