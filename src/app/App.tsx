import { Component, lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Register } from '../db/database.ts'
import { isEditable } from '../domain/review.ts'
import { HomeScreen } from '../features/requests/HomeScreen.tsx'
import { RequestDetail } from '../features/requests/RequestDetail.tsx'
import { RequestForm } from '../features/requests/RequestForm.tsx'
import { SetupScreen } from '../features/setup/SetupScreen.tsx'
import { Button, ButtonLink } from '../ui/Button.tsx'
import { Notice } from '../ui/Notice.tsx'
import { useRegister } from './registerContext.ts'
import { RegisterProvider } from './RegisterProvider.tsx'
import { useRoute, visitNumber, type Route } from './router.ts'
import { Shell } from './Shell.tsx'

// Split out to keep the first screen light. All of these are precached for offline use.
const loadScan = () => import('../features/scan/ScanScreen.tsx')
const loadShare = () => import('../features/requests/ShareScreen.tsx')
const loadPlan = () => import('../features/plan/PlanScreen.tsx')
const ScanScreen = lazy(() => loadScan().then((m) => ({ default: m.ScanScreen })))
const ShareScreen = lazy(() => loadShare().then((m) => ({ default: m.ShareScreen })))
const PlanScreen = lazy(loadPlan)

const REGISTER_KEY = 'reliefmesh.register'

function readRegister(): Register {
  try {
    return localStorage.getItem(REGISTER_KEY) === 'exercise' ? 'exercise' : 'own'
  } catch {
    return 'own'
  }
}

export function App() {
  const route = useRoute()
  const [register, setRegister] = useState(readRegister)

  const openRegister = useCallback((next: Register) => {
    try {
      localStorage.setItem(REGISTER_KEY, next)
    } catch {
      // The choice still applies until the page is reloaded.
    }
    setRegister(next)
  }, [])

  // Held in memory early, so an update applied in another tab cannot strand this one.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      for (const load of [loadScan, loadShare, loadPlan]) load().catch(() => undefined)
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <Shell route={route}>
      <ScreenBoundary key={`${JSON.stringify(route)} ${visitNumber()}`}>
        <RegisterProvider key={register} register={register} openRegister={openRegister}>
          <Suspense
            fallback={
              <p role="status" className="py-10 text-center text-muted">
                Opening…
              </p>
            }
          >
            <Screen route={route} />
          </Suspense>
        </RegisterProvider>
      </ScreenBoundary>
    </Shell>
  )
}

function Screen({ route }: { route: Route }) {
  const { snapshot } = useRegister()
  switch (route.name) {
    case 'home':
      return <HomeScreen />
    case 'new':
      return <RequestForm />
    case 'scan':
      return <ScanScreen />
    case 'plan':
      return <PlanScreen />
    case 'setup':
      return <SetupScreen />
    case 'missing':
      return <Missing title="There is no page at this address" />
  }
  const entry = snapshot.entries.find((e) => e.request.id === route.id)
  if (!entry) return <Missing title="This request is not in the open register" />
  if (route.name === 'share') return <ShareScreen entry={entry} />
  if (route.name === 'detail') return <RequestDetail entry={entry} />
  if (!isEditable(entry)) return <Missing title="This request is locked and can no longer be edited" />
  return <RequestForm existing={entry} />
}

function Missing({ title }: { title: string }) {
  return (
    <div className="mx-auto max-w-xl">
      <Notice tone="info" title={title}>
        Nothing was changed.
      </Notice>
      <ButtonLink to="/" className="mt-4">
        All requests
      </ButtonLink>
    </div>
  )
}

class ScreenBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="mx-auto max-w-xl">
        <Notice tone="alert" title="This screen stopped working">
          <p>Requests already saved on this phone are not affected.</p>
          <Button className="mt-3" onClick={() => window.location.reload()}>
            Reload
          </Button>
        </Notice>
      </div>
    )
  }
}
