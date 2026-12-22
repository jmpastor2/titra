import { useEffect, type ComponentType } from 'react'
import { createHashRouter, Navigate, RouterProvider, type RouteObject } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { ScreenError } from '@/components/layout/ScreenError'
import { Splash } from '@/components/layout/Splash'
import { LoginPage } from '@/features/auth/LoginPage'
import { OnboardingPage } from '@/features/auth/OnboardingPage'
import { SetupPage } from '@/features/auth/SetupPage'
import { TodayPage } from '@/features/today/TodayPage'
import { env } from '@/lib/env'
import { whenIdle } from './idle'
import { preloadScreens, withMotion } from './navigation'
import { Providers } from './providers'
import { UpdatePrompt } from './UpdatePrompt'

/** Code of every screen, to fetch ahead once the app is quiet. */
const loaders: (() => Promise<unknown>)[] = []

/**
 * A screen loaded on demand. The router fetches its code before leaving the current one, so
 * the first visit goes straight from screen to screen, with nothing blank in between.
 */
function screen<K extends string>(
  path: string,
  load: () => Promise<Record<K, ComponentType>>,
  name: K,
): RouteObject {
  loaders.push(load)
  return { path, lazy: async () => ({ Component: (await load())[name] }) }
}

/** The app's frame. Once it is up and quiet, the code of the other screens is fetched ahead. */
function Frame() {
  useEffect(
    () => whenIdle(() => void preloadScreens(loaders), { timeoutMs: 6000, fallbackMs: 1500 }),
    [],
  )
  return <AppShell />
}

/** The screens of the dock, in its order. */
const TABS = ['/', '/log', '/progress', '/wiki', '/more']

// HashRouter: GitHub Pages has no server-side rewrite, and a hash route also
// survives being installed to the iOS home screen from any deep link.
export const router = withMotion(
  createHashRouter([
    { path: '/auth', element: <LoginPage /> },
    { path: '/onboarding', element: <OnboardingPage /> },
    {
      path: '/',
      element: <Frame />,
      // Opening the app straight on a screen that loads on demand: the splash until it is here.
      HydrateFallback: Splash,
      children: [
        {
          // A screen that breaks says so in its place: the dock and the rest keep working.
          errorElement: <ScreenError />,
          children: [
            { index: true, element: <TodayPage /> },
            screen('log', () => import('@/features/doses/DosesPage'), 'DosesPage'),
            screen('progress', () => import('@/features/health/HealthPage'), 'HealthPage'),
            { path: 'health', element: <Navigate to="/progress" replace /> },
            screen('wiki', () => import('@/features/wiki/WikiPage'), 'WikiPage'),
            screen(
              'wiki/:compoundId',
              () => import('@/features/wiki/CompoundPage'),
              'CompoundPage',
            ),
            screen(
              'substance/:compoundId',
              () => import('@/features/substance/SubstancePage'),
              'SubstancePage',
            ),
            screen('more', () => import('@/features/more/MorePage'), 'MorePage'),
            screen(
              'protocols',
              () => import('@/features/protocols/ProtocolsPage'),
              'ProtocolsPage',
            ),
            screen(
              'protocols/new',
              () => import('@/features/protocols/ProtocolEditorPage'),
              'ProtocolEditorPage',
            ),
            screen(
              'protocols/:protocolId',
              () => import('@/features/protocols/ProtocolDetailPage'),
              'ProtocolDetailPage',
            ),
            screen(
              'protocols/:protocolId/edit',
              () => import('@/features/protocols/ProtocolEditorPage'),
              'ProtocolEditorPage',
            ),
            screen('cycles', () => import('@/features/cycles/CyclesPage'), 'CyclesPage'),
            screen(
              'inventory',
              () => import('@/features/inventory/InventoryPage'),
              'InventoryPage',
            ),
            screen(
              'calculator',
              () => import('@/features/calculator/CalculatorPage'),
              'CalculatorPage',
            ),
            screen('sites', () => import('@/features/sites/SitesPage'), 'SitesPage'),
            screen('day', () => import('@/features/day/DayPage'), 'DayPage'),
            screen(
              'supplements',
              () => import('@/features/supplements/SupplementsPage'),
              'SupplementsPage',
            ),
            screen(
              'suppliers',
              () => import('@/features/suppliers/SuppliersPage'),
              'SuppliersPage',
            ),
            screen(
              'simulator',
              () => import('@/features/simulator/SimulatorPage'),
              'SimulatorPage',
            ),
            screen('settings', () => import('@/features/settings/SettingsPage'), 'SettingsPage'),
            screen(
              'reminders',
              () => import('@/features/reminders/RemindersPage'),
              'RemindersPage',
            ),
            screen('outlook', () => import('@/features/outlook/OutlookPage'), 'OutlookPage'),
            screen('export', () => import('@/features/settings/ExportPage'), 'ExportPage'),
            screen('share', () => import('@/features/share/SharePage'), 'SharePage'),
            screen('access', () => import('@/features/access/AccessPage'), 'AccessPage'),
            screen(
              'shared/:patientId',
              () => import('@/features/clinic/PatientDetailPage'),
              'PatientDetailPage',
            ),
            { path: '*', element: <Navigate to="/" replace /> },
          ],
        },
      ],
    },
  ]),
  TABS,
)

export function App() {
  if (!env.isSupabaseConfigured) return <SetupPage />
  return (
    <Providers>
      <RouterProvider router={router} />
      <UpdatePrompt />
    </Providers>
  )
}
