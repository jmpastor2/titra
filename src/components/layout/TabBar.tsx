import { clsx } from 'clsx'
import { BookOpen, FlaskConical, LineChart, ListChecks, MoreHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { NavLink, useLocation } from 'react-router-dom'
import { FROM_DOCK } from '@/app/navigation'
import { useTab } from './useTab'

const TABS = [
  { to: '/', label: 'nav.today', icon: FlaskConical },
  { to: '/log', label: 'nav.log', icon: ListChecks },
  { to: '/progress', label: 'nav.progress', icon: LineChart },
  { to: '/wiki', label: 'nav.wiki', icon: BookOpen },
  { to: '/more', label: 'nav.more', icon: MoreHorizontal },
] as const

/** The tab a screen belongs to: itself, or the one it hangs from ("/wiki/retatrutide"). */
const tabOf = (pathname: string) =>
  TABS.findIndex(({ to }) => pathname === to || (to !== '/' && pathname.startsWith(`${to}/`)))

/**
 * Floating dock. The active tab is the only filled element in it: one pill that slides from tab
 * to tab. Labels stay in sentence case so they read at a glance.
 */
export function TabBar() {
  const { t } = useTranslation()
  const active = useTab(tabOf(useLocation().pathname))

  return (
    <nav
      aria-label={t('nav.main')}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(env(safe-area-inset-bottom),10px)]"
    >
      {/* What scrolls under the dock fades out instead of showing through its edges. */}
      <span
        aria-hidden
        className="absolute inset-x-0 bottom-0 -z-10 h-[calc(100%+20px)] bg-linear-to-t from-canvas from-40% to-transparent"
      />
      <div className="dock pointer-events-auto mx-auto max-w-md rounded-[26px] border border-line bg-panel/80 p-1.5 shadow-2xl backdrop-blur-xl">
        <ul className="relative grid grid-cols-5">
          <li
            aria-hidden
            className="slide-thumb absolute inset-y-0 left-0 w-1/5 rounded-[20px] bg-panel-3"
            style={{
              transform: `translateX(${Math.max(0, active) * 100}%)`,
              opacity: active < 0 ? 0 : 1,
            }}
          />
          {TABS.map(({ to, label, icon: Icon }, i) => (
            <li key={to} className="relative">
              <NavLink
                to={to}
                end={to === '/'}
                state={FROM_DOCK}
                className={clsx(
                  'press flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-[20px] py-1.5 text-[11px] font-semibold tracking-[0.01em] outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-signal/60',
                  i === active ? 'text-ink' : 'text-muted hover:text-ink-2',
                )}
              >
                <Icon className="size-[20px]" strokeWidth={i === active ? 2.3 : 1.9} />
                {t(label)}
              </NavLink>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  )
}
