'use client'

import './app-shell.css'
import { AnimatePresence, motion, MotionConfig, useIsPresent } from 'motion/react'
import { Highlight, ViewportContext, useMovement, selection, surface, instant, exit } from './movement'
import { Brand } from '@/components/brand'
import { useSchoolData } from '@/components/school-workspace'

import React, { useCallback, useEffect, useMemo, useRef, useState, useLayoutEffect } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  CalendarDays, BadgeIndianRupee, BookOpenCheck, CalendarCheck2, GraduationCap, LayoutDashboard,
  LogOut, Megaphone, Menu, Moon, MoreHorizontal, NotebookPen, Search, Settings, Sun,
  Users, X, Languages, PanelLeftClose, PanelLeftOpen, UserRoundCog, School, UserRound, type LucideIcon,
} from 'lucide-react'

import { cn } from '@/lib/utils'
import { usePrefs } from '@/lib/i18n/provider'
import type { TranslationKey } from '@/lib/i18n/dictionary'
import { useSession, homeRouteFor, type Capability } from '@/lib/auth/session'
import { IS_DEMO } from '@/lib/data/repository'
import { Avatar } from '@/components/ui'
import { CommandPalette, useCommandPalette, type CommandItem } from '@/components/command-palette'

type NavGroup = 'daily' | 'academics' | 'office' | 'people'

interface NavItem {
  href: string
  labelKey: TranslationKey
  icon: LucideIcon
  capability: Capability
  group: NavGroup
}

/**
 * Navigation is grouped by *when* a person reaches for it, not by data model:
 * the things touched every single morning sit at the top and never move, and
 * the reference sections sit below them. On a phone the first four of a role's
 * permitted items become the tab bar; everything else lives behind "More".
 */
const LEAVE: NavItem = { href: '/leave', labelKey: 'nav.leave', icon: CalendarDays, capability: 'leave_requests', group: 'daily' }
const NAV: NavItem[] = [
  { href: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard, capability: 'view_dashboard', group: 'daily' },
  { href: '/attendance', labelKey: 'nav.attendance', icon: CalendarCheck2, capability: 'mark_attendance', group: 'daily' },
  { href: '/homework', labelKey: 'nav.homework', icon: NotebookPen, capability: 'assign_homework', group: 'daily' },
  { href: '/communication', labelKey: 'nav.communication', icon: Megaphone, capability: 'send_announcements', group: 'daily' },
  LEAVE,
  { href: '/exams', labelKey: 'nav.exams', icon: BookOpenCheck, capability: 'enter_marks', group: 'academics' },
  { href: '/students', labelKey: 'nav.students', icon: Users, capability: 'view_all_students', group: 'people' },
  { href: '/staff', labelKey: 'nav.staff', icon: GraduationCap, capability: 'view_staff', group: 'people' },
  { href: '/accounts', labelKey: 'nav.accounts', icon: UserRoundCog, capability: 'manage_accounts', group: 'office' },
  { href: '/fees', labelKey: 'nav.fees', icon: BadgeIndianRupee, capability: 'manage_fees', group: 'office' },
]

const PARENT_NAV: NavItem[] = [
  { href: '/parent', labelKey: 'nav.myChild', icon: UserRound, capability: 'view_own_child', group: 'daily' },
  LEAVE,
]

const STUDENT_NAV: NavItem[] = [{ ...PARENT_NAV[0], labelKey: 'nav.myLearning', icon: GraduationCap }]

const GROUP_LABEL: Record<NavGroup, TranslationKey> = {
  daily: 'nav.groupDaily',
  academics: 'nav.groupAcademics',
  people: 'nav.groupPeople',
  office: 'nav.groupOffice',
}

const GROUP_ORDER: NavGroup[] = ['daily', 'academics', 'people', 'office']

/**
 * Every capability-gated route in the app, regardless of which sidebar shows
 * it. The route guard in AppShell checks a visited path against this full
 * list — not just the current role's own nav — so a parent typing /dashboard
 * or a teacher typing /fees is caught even though their sidebar never links
 * there in the first place.
 */
const ALL_GATED_ROUTES: NavItem[] = [...NAV, ...PARENT_NAV]

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + '/')
}

/**
 * Declared at module scope, not inside AppShell. A component defined in a
 * render body is a new component type every render, which remounts the whole
 * nav subtree and loses focus state.
 */
function NavLinks({
  items,
  pathname,
  label,
  onNavigate,
}: {
  items: NavItem[]
  pathname: string
  label: (key: TranslationKey) => string
  onNavigate?: () => void
}) {
  const scope = React.useId()
  const enabled = useMovement()
  const groups = GROUP_ORDER.map((g) => ({
    group: g,
    items: items.filter((i) => i.group === g),
  })).filter((g) => g.items.length > 0)

  return (
    <nav className="flex flex-col gap-4 px-3" aria-label={label('nav.menu')}>
      {groups.map(({ group, items: groupItems }) => (
        <div key={group}>
          {/* A single-group nav (parents) needs no heading. */}
          {groups.length > 1 && <div className="rail-section mb-1 px-3 text-xs font-semibold">{label(GROUP_LABEL[group])}</div>}
          <ul className="flex flex-col gap-0.5">
            {groupItems.map((item) => {
              const active = isActive(pathname, item.href)
              const Icon = item.icon
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    aria-label={label(item.labelKey)}
                    title={label(item.labelKey)}
                    className="rail-item"
                  >
                    {active && <Highlight id={scope} className="rail-fill" />}
                    <motion.span className="shrink-0" layout={enabled && 'position'} transition={enabled ? selection : instant}>
                      <Icon size={18} aria-hidden />
                    </motion.span>
                    <span className="rail-label">{label(item.labelKey)}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function MobileDrawer({ children, close }: { children: React.ReactNode; close: () => void }) {
  const { t } = usePrefs()
  const enabled = useMovement()
  const present = useIsPresent()
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const drawer = ref.current!
    drawer.showModal()
    const desktop = window.matchMedia('(min-width: 1024px)')
    desktop.addEventListener('change', close)
    return () => {
      desktop.removeEventListener('change', close)
      drawer.close()
    }
  }, [close])
  return (
    <motion.dialog ref={ref} className="rail rail-drawer"
      initial={enabled ? { x: '-100%' } : false} animate={{ x: 0 }}
      exit={{ x: '-100%', transition: enabled ? exit : instant }}
      transition={enabled ? surface : instant}
      drag={enabled && present ? 'x' : false} dragConstraints={{ right: 0 }}
      dragElastic={{ right: 0.05 }} dragSnapToOrigin dragMomentum={false}
      dragTransition={{ bounceStiffness: surface.stiffness, bounceDamping: surface.damping }}
      onDragEnd={(_, { offset, velocity }) => {
        const width = ref.current?.offsetWidth ?? 300
        if (offset.x < -width * 0.4 || (offset.x < -12 && velocity.x < -520)) close()
      }}
      data-leaving={!present || undefined} aria-label={t('nav.menu')}
      onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.clientX > event.currentTarget.getBoundingClientRect().right) close() }}>
      <button className="rail-control absolute right-3 top-3" aria-label={t('common.close')} onClick={close}>
        <X size={20} />
      </button>
      {children}
    </motion.dialog>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { school } = useSchoolData()
  const { user, loading, signOut, can } = useSession()
  const { t, locale, setLocale, theme, setTheme } = usePrefs()
  const pathname = usePathname()
  const router = useRouter()
  const [mobileOpen, setMobileOpen] = useState(false)
  const closeDrawer = useCallback(() => setMobileOpen(false), [])
  const [compact, setCompact] = useState(false)
  const ta = locale === 'ta'
  const palette = useCommandPalette()
  const enabled = useMovement()
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null)
  const layout = enabled ? selection : instant

  const navList = user?.role === 'parent' ? PARENT_NAV : user?.role === 'student' ? STUDENT_NAV : NAV

  // The nav item (if any) that owns the current route — checked against
  // every gated route in the app, not just the ones this role's sidebar
  // shows. That distinction matters: NAV alone would never catch a parent
  // typing /dashboard, because /dashboard isn't in PARENT_NAV at all, it's
  // simply a route their sidebar never mentions. Most of the app —
  // /settings, /report-card/*, a student's own profile — has no entry here
  // and is open to anyone signed in.
  const currentNavItem = ALL_GATED_ROUTES.find((i) => isActive(pathname, i.href))
  const family = user?.role === 'parent' || user?.role === 'student'
  const ownReport = !family || !pathname.startsWith('/report-card/') ||
    pathname === '/report-card/' + user?.student_id ||
    (user?.role === 'parent' && user.student_ids?.some(id => pathname === '/report-card/' + id))
  const authorized = ownReport && (!currentNavItem || (!!user && can(currentNavItem.capability)))

  // Route guard — bounce anyone without a session back to sign-in, and bounce
  // a signed-in user away from a section their role can't reach. This is what
  // actually stops an Accountant from marking attendance by typing the URL or
  // tapping the PWA's "Mark attendance" shortcut; hiding the nav link alone
  // only stops someone who never tries.
  useEffect(() => {
    if (loading) return
    if (!user) {
      router.replace('/')
      return
    }
    if (!authorized) {
      const fallback = navList.find((i) => can(i.capability))
      router.replace(fallback?.href ?? homeRouteFor(user.role))
    }
  }, [loading, user, authorized, navList, can, router])


  useEffect(() => {
    const label = navList.find(item => isActive(pathname, item.href))?.labelKey
      ?? (pathname.startsWith('/report-card/') ? 'nav.reportCards' : 'set.title')
    document.title = t(label) + ' · Palli'
  }, [navList, pathname, t])

  const items = useMemo(() => navList.filter((i) => can(i.capability)), [navList, can])

  const toggleTheme = useCallback(
    () => setTheme(theme === 'dark' ? 'light' : 'dark'),
    [theme, setTheme],
  )
  const toggleLocale = useCallback(
    () => setLocale(locale === 'en' ? 'ta' : 'en'),
    [locale, setLocale],
  )

  const commands: CommandItem[] = useMemo(() => {
    const nav: CommandItem[] = items.map((i) => ({
      id: i.href,
      label: t(i.labelKey),
      group: t('nav.menu'),
      icon: <i.icon size={15} />,
      keywords: i.href,
      run: () => router.push(i.href),
    }))
    return [
      ...nav,
      {
        id: '/settings',
        label: t('set.title'),
        group: t('nav.menu'),
        icon: <Settings size={15} />,
        keywords: 'settings preferences',
        run: () => router.push('/settings'),
      },
      {
        id: 'theme',
        label: theme === 'dark' ? t('set.themeLight') : t('set.themeDark'),
        group: t('set.theme'),
        icon: theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />,
        keywords: 'theme dark light appearance',
        run: toggleTheme,
      },
      {
        id: 'locale',
        label: locale === 'en' ? 'தமிழ்' : 'English',
        group: t('set.language'),
        icon: <Languages size={15} />,
        keywords: 'language tamil english mozhi',
        run: toggleLocale,
      },
      {
        id: 'signout',
        label: t('nav.signOut'),
        group: t('set.title'),
        icon: <LogOut size={15} />,
        keywords: 'sign out logout exit',
        run: signOut,
      },
    ]
  }, [items, t, router, theme, locale, toggleTheme, toggleLocale, signOut])

  if (loading || !user || !authorized) {
    return (
      <div className="flex min-h-screen items-center justify-center" role="status" aria-live="polite">
        <span className="sr-only">{t('common.loading')}</span>
        <span className="h-7 w-7 animate-spin rounded-full border-2 border-line border-t-forest" aria-hidden />
      </div>
    )
  }

  const sidebar = (
    <>
      <div className="rail-home flex min-h-[4.5rem] items-center gap-3 px-6">
        <Link href={homeRouteFor(user.role)} onClick={closeDrawer} aria-label={t('app.name')} className="rounded-md">
          <Brand compact={compact && !mobileOpen} />
        </Link>
        {IS_DEMO && (
          <span className="rail-demo">
            {ta ? 'மாதிரி' : 'Demo'}
          </span>
        )}
      </div>

      <div className="thin-scroll flex-1 overflow-y-auto py-4">
        <NavLinks items={items} pathname={pathname} label={t} onNavigate={closeDrawer} />
      </div>

      <div className="rail-profile flex items-center gap-2.5 border-t border-white/15 p-4">
        <Avatar name={user.name} size={34} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold" title={user.name}>{user.name}</div>
          <div className="text-xs leading-relaxed text-[#afc9d8]" title={user.designation}>{t(`role.${user.role}`)}</div>
        </div>
        <button onClick={signOut} className="rail-control" title={t('nav.signOut')} aria-label={t('nav.signOut')}>
          <LogOut size={18} />
        </button>
      </div>
    </>
  )

  // Reserve room for Tamil on small screens. Office staff need fees in one tap.
  const quickRoutes = user.role === 'admin' || user.role === 'correspondent'
    ? ['/dashboard', '/fees', '/students', '/communication']
    : ['/dashboard', '/attendance', '/homework', '/exams', '/leave']
  const tabItems = family ? items : items
    .filter(i => quickRoutes.includes(i.href))
    .sort((a, b) => quickRoutes.indexOf(a.href) - quickRoutes.indexOf(b.href))
    .slice(0, ta ? 3 : 4)
  const railLabel = compact ? (ta ? 'பட்டியை விரி' : 'Expand sidebar') : (ta ? 'பட்டியைச் சுருக்கு' : 'Collapse sidebar')
  const schoolName = ta && school.name_ta ? school.name_ta : school.name

  return (
    <MotionConfig reducedMotion={enabled ? 'never' : 'always'}>
      <ViewportContext.Provider value={viewport}>
        <div ref={setViewport} className="workspace relative z-10 flex min-h-screen" data-compact={compact}>
          <a href="#main" className="skip-link">{t('nav.skipToContent')}</a>
          <aside className="rail rail-desktop fixed inset-y-0 left-0 z-30 hidden flex-col lg:flex">
            <motion.div aria-hidden className="rail-surface" layout={enabled} layoutDependency={compact} transition={layout} />
            {sidebar}
          </aside>

          <AnimatePresence>
            {mobileOpen && <MobileDrawer key="drawer" close={closeDrawer}>{sidebar}</MobileDrawer>}
          </AnimatePresence>
          <div className="workspace-column flex min-w-0 flex-1 flex-col">
            <motion.header layout={enabled && 'position'} layoutDependency={compact} transition={layout}
              className="app-header sticky top-0 z-20 flex h-14 items-center border-b border-line bg-surface px-2 sm:px-5 lg:gap-2">
              <button onClick={() => setMobileOpen(true)} className="utility flex lg:hidden" aria-label={t('nav.openMenu')} aria-expanded={mobileOpen} aria-haspopup="dialog">
                <Menu size={21} />
              </button>
              <span className="lg:hidden max-[374px]:hidden"><Brand /></span>
              <span className="min-[375px]:hidden"><Brand compact /></span>
              <button className="utility hidden lg:flex" onClick={() => setCompact(value => !value)} aria-expanded={!compact}
                title={railLabel} aria-label={railLabel}>
                {compact ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
              </button>
              <div className="mr-4 hidden min-w-0 items-center gap-2 border-l border-line pl-4 lg:flex">
                <School size={17} className="shrink-0 text-forest" />
                <span title={schoolName} className="truncate text-sm font-semibold">{schoolName}</span>
              </div>
              <button onClick={() => palette.setOpen(true)} aria-haspopup="dialog" aria-label={t('common.search')}
                aria-keyshortcuts="Meta+k Control+k"
                className="utility flex finder ml-auto lg:mr-2">
                <Search size={18} aria-hidden />
                <span className="hidden flex-1 truncate text-left text-sm lg:block">{t('nav.searchHint')}</span>
                <kbd className="hidden rounded border border-line bg-surface px-1.5 py-0.5 text-xs lg:block">⌘K</kbd>
              </button>
              <button onClick={toggleLocale} className="utility flex px-1 text-xs font-semibold"
                title={t('set.language')} aria-label={ta ? 'Switch to English' : 'தமிழுக்கு மாற்று'}>
                <Languages className="hidden sm:block" size={17} />
                <span lang={ta ? 'en' : 'ta'}>{ta ? 'EN' : 'தமிழ்'}</span>
              </button>
              <button onClick={toggleTheme} className="utility flex" title={t('set.theme')}
                aria-label={theme === 'dark' ? (ta ? 'வெளிச்சத் தோற்றத்திற்கு மாற்று' : 'Switch to light mode') : (ta ? 'இருண்ட தோற்றத்திற்கு மாற்று' : 'Switch to dark mode')}>
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <Link href="/settings" className="utility flex" aria-current={isActive(pathname, '/settings') ? 'page' : undefined}
                title={t('set.title')} aria-label={t('set.title')}>
                <Settings size={18} />
              </Link>
            </motion.header>

            <main
              id="main"
              tabIndex={-1}
              className="mx-auto w-full max-w-[86rem] flex-1 px-4 py-6 pb-[calc(var(--tabbar)+2rem)] outline-none sm:px-6 lg:px-8 lg:py-8 lg:pb-12"
            >
              <motion.div layout={enabled && 'position'} layoutDependency={compact} transition={layout}>
                <div key={pathname} className="page-content">
                  {children}
                </div>
              </motion.div>
            </main>

            {/* ── Mobile tab bar — thumb-reachable, the way teachers hold a phone ── */}
            <nav
              className="quick-tabs no-print fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface/90 pb-safe backdrop-blur-md lg:hidden"
              aria-label={t('nav.menu')}
            >
              {tabItems.map((item) => {
                const active = isActive(pathname, item.href)
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    aria-label={t(item.labelKey)} className="relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-center text-2xs font-medium"
                  >
                    <span
                      className={cn(
                        'relative isolate flex h-8 w-full max-w-[3.5rem] items-center justify-center rounded-pill transition-colors',
                        active ? 'text-forest' : 'text-ink-3',
                      )}
                    >
                      {active && <Highlight id="quick-tab" className="bg-forest-dim" />}
                      <Icon size={19} />
                    </span>
                    <span className={cn('max-w-full leading-tight', active ? 'text-forest' : 'text-ink-3')}>
                      {ta && item.href === '/students' ? 'பட்டியல்' :
                       ta && item.href === '/homework' ? 'பாடம்' :
                       ta && item.href === '/attendance' ? 'வருகை' :
                       item.href === '/exams' ? (ta ? 'தேர்வு' : 'Exams') : t(item.labelKey)}
                    </span>
                  </Link>
                )
              })}
              {items.length > tabItems.length && (
                <button
                  onClick={() => setMobileOpen(true)}
                  className="relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-center text-2xs font-medium text-ink-3"
                >
                  <span className="flex h-8 w-full max-w-[3.5rem] items-center justify-center rounded-pill">
                    <MoreHorizontal size={19} />
                  </span>
                  <span>{t('nav.more')}</span>
                </button>
              )}
            </nav>
          </div>

          <AnimatePresence>
            {palette.open && <CommandPalette key="commands" keyboard={palette.keyboard}
              onClose={() => palette.setOpen(false)}
              commands={commands}
              canSeeStudents={can('view_all_students')}
              placeholder={t('nav.searchHint')}
            />}
          </AnimatePresence>
        </div>
      </ViewportContext.Provider>
    </MotionConfig>
  )
}
