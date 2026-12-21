import { ClipboardList, Download, ScanLine, Scale, Settings2, Wifi, WifiOff } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '../ui/Button.tsx'
import { FlashRegion } from '../ui/flash.tsx'
import { Mark } from '../ui/Mark.tsx'
import { reopenIfCurrent, type Route } from './router.ts'
import { applyUpdate, useOnlineHint, useServiceWorker } from './serviceWorker.ts'

const NAV = [
  { to: '/', label: 'Requests', icon: ClipboardList, routes: ['home', 'new', 'detail', 'edit', 'share'] },
  { to: '/scan', label: 'Scan', icon: ScanLine, routes: ['scan'] },
  { to: '/plan', label: 'Plan', icon: Scale, routes: ['plan'] },
]
const SETUP = { to: '/setup', label: 'Setup', icon: Settings2, routes: ['setup'] }

export function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const coordinator = route.name === 'plan'
  const editing = route.name === 'new' || route.name === 'edit'

  return (
    <div className="min-h-dvh desk:grid desk:grid-cols-[5.5rem_minmax(0,1fr)]">
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-ink px-4 py-3 font-semibold text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        onClick={(e) => {
          // The hash belongs to the router, so move focus without changing it.
          e.preventDefault()
          document.getElementById('content')?.focus()
        }}
      >
        Skip to content
      </a>

      <nav
        aria-label="Main"
        className="sticky top-0 hidden h-dvh flex-col items-center gap-1 border-r border-rule bg-white py-4 desk:flex"
      >
        <span className="mb-4">
          <Mark size={36} />
        </span>
        {[...NAV, SETUP].map((item) => (
          <NavLink key={item.to} item={item} active={item.routes.includes(route.name)} className="w-18 rounded-md" />
        ))}
      </nav>

      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="sticky top-0 z-20 border-b border-rule bg-white pt-[env(safe-area-inset-top)]">
          <div className="flex min-h-15 items-center justify-between gap-3 px-4 desk:px-8">
            <a href="#/" className="flex min-h-11 items-center gap-2 text-lg font-semibold tracking-tight">
              <span className="desk:hidden">
                <Mark size={26} />
              </span>
              ReliefMesh
            </a>
            <div role="group" aria-label="View" className="flex rounded-md border border-edge p-0.5">
              <RoleLink to="/" active={!coordinator}>
                Volunteer
              </RoleLink>
              <RoleLink to="/plan" active={coordinator}>
                Coordinator
              </RoleLink>
            </div>
          </div>
        </header>
        <StatusStrip coordinator={coordinator} />
        <UpdateNotice editing={editing} />

        <main
          id="content"
          tabIndex={-1}
          className={`flex-1 px-4 pt-5 outline-none desk:px-8 desk:pt-7 desk:pb-12 ${editing ? '' : 'pb-[calc(env(safe-area-inset-bottom)+6.5rem)]'}`}
        >
          {children}
        </main>
      </div>

      {/* Hidden while a form is open, so Save is the only bar at the bottom. */}
      {!editing && (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-rule bg-white pb-[env(safe-area-inset-bottom)] desk:hidden"
        >
          {NAV.map((item) => (
            <NavLink key={item.to} item={item} active={item.routes.includes(route.name)} />
          ))}
        </nav>
      )}
      <FlashRegion />
    </div>
  )
}

function NavLink({ item, active, className = '' }: { item: (typeof NAV)[number]; active: boolean; className?: string }) {
  const Icon = item.icon
  return (
    <a
      href={`#${item.to}`}
      onClick={() => reopenIfCurrent(item.to)}
      aria-current={active ? 'page' : undefined}
      className={`flex min-h-15 flex-col items-center justify-center gap-0.5 text-sm font-medium text-muted hover:text-ink aria-[current=page]:font-semibold aria-[current=page]:text-action desk:aria-[current=page]:bg-action-wash ${className}`}
    >
      <Icon size={22} aria-hidden strokeWidth={active ? 2.4 : 1.9} />
      {item.label}
    </a>
  )
}

function RoleLink({ to, active, children }: { to: string; active: boolean; children: ReactNode }) {
  return (
    <a
      href={`#${to}`}
      aria-current={active ? 'true' : undefined}
      className="inline-flex min-h-11 items-center rounded-sm px-2.5 text-sm font-medium text-muted aria-[current=true]:bg-action aria-[current=true]:font-semibold aria-[current=true]:text-white sm:px-4"
    >
      {children}
    </a>
  )
}

/** Cache readiness and the browser's network hint are separate facts and never imply a server. */
function StatusStrip({ coordinator }: { coordinator: boolean }) {
  const { offline } = useServiceWorker()
  const online = useOnlineHint()
  const Network = online ? Wifi : WifiOff
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-5 gap-y-0.5 border-b border-rule bg-white px-4 py-1.5 text-sm text-muted desk:px-8"
    >
      {coordinator && <span className="font-semibold text-ink">Simulation · Local data only</span>}
      <span className="inline-flex items-center gap-1.5">
        <Download size={14} aria-hidden />
        {offline === 'ready' ? 'Offline ready' : offline === 'checking' ? 'Checking offline copy…' : 'Not offline ready yet'}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Network size={14} aria-hidden />
        {online ? 'Network present' : 'No network'}
      </span>
    </div>
  )
}

function UpdateNotice({ editing }: { editing: boolean }) {
  const { updateWaiting } = useServiceWorker()
  const [later, setLater] = useState(false)
  if (!updateWaiting || later) return null
  return (
    <div role="status" className="border-b border-rule bg-action-wash px-4 py-3 desk:px-8">
      <p className="text-[15px]">
        <strong className="font-semibold">A new version is ready.</strong>{' '}
        {editing ? 'Save or leave this form first, then refresh.' : 'Your saved requests are kept.'}
      </p>
      {!editing && (
        <div className="mt-2 flex gap-3">
          <Button onClick={applyUpdate}>Refresh now</Button>
          <Button kind="quiet" onClick={() => setLater(true)}>
            Later
          </Button>
        </div>
      )}
    </div>
  )
}
