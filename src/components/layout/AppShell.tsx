import { useQueryClient } from '@tanstack/react-query'
import { WifiOff } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useLocation, useNavigationType } from 'react-router-dom'
import { PatientScopeProvider } from '@/app/scope'
import { prefetchCore, useProfile } from '@/data/hooks'
import { AccessPending } from '@/features/access/AccessPending'
import { accessVerdict, useAccess } from '@/features/access/data'
import { useSession } from '@/features/auth/SessionProvider'
import { ReminderAgent } from '@/features/reminders/useReminders'
import { useOnline } from '@/lib/useOnline'
import { NavProgress } from './NavProgress'
import { Splash } from './Splash'
import { TabBar } from './TabBar'

/**
 * Authenticated frame: gates on session, approval and onboarding, scopes every screen to the
 * signed-in user's own control and renders the floating dock.
 */
export function AppShell() {
  useScrollMemory()
  const { status, user } = useSession()
  const qc = useQueryClient()
  const userId = user?.id
  // The home screen's data starts loading with the profile instead of after it.
  useEffect(() => {
    if (userId) void prefetchCore(qc, userId)
  }, [qc, userId])
  const access = useAccess(userId)
  const profile = useProfile(userId)
  const online = useOnline()
  const { t } = useTranslation()

  if (status === 'loading') return <Splash />
  if (status === 'signed_out') return <Navigate to="/auth" replace />
  const verdict = accessVerdict(access.data, access.isError)
  if (verdict === 'loading') return <Splash />
  if (verdict !== 'open') return <AccessPending verdict={verdict} />
  if (profile.isPending) return <Splash />
  if (profile.isError || !profile.data) return <Splash error={profile.error?.message} />
  if (!profile.data.onboarded) return <Navigate to="/onboarding" replace />

  const p = profile.data
  return (
    <PatientScopeProvider
      value={{ patientId: p.id, patient: p, isSelf: true, readOnly: false, canPrescribe: false }}
    >
      <div className="min-h-dvh">
        <NavProgress />
        {!online && (
          <div className="safe-top flex items-center justify-center gap-2 bg-warn-soft px-4 py-1.5 text-[12.5px] font-medium text-warn">
            <WifiOff className="size-3.5" /> {t('common.offline')}
          </div>
        )}
        <main className="mx-auto w-full max-w-2xl px-4 pb-32">
          <Outlet />
        </main>
        <TabBar />
        <ReminderAgent />
      </div>
    </PatientScopeProvider>
  )
}

/**
 * New screens start at the top; going back returns to where you were. HashRouter has no
 * data-router ScrollRestoration, so positions are kept per history entry here.
 */
function useScrollMemory() {
  const location = useLocation()
  const navType = useNavigationType()
  const positions = useRef(new Map<string, number>())

  // Before the paint, so the picture the transition takes of the new screen is of the right part.
  useLayoutEffect(() => {
    const key = location.key
    const saved = positions.current.get(key)
    window.scrollTo(0, navType === 'POP' && saved !== undefined ? saved : 0)
    const onScroll = () => positions.current.set(key, window.scrollY)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [location.key, navType])
}
