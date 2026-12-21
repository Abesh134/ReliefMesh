import { useEffect, useSyncExternalStore } from 'react'

/** Hash routes: any reload is a request for the one cached page, so every route works offline. */
export type Route =
  | { name: 'home' }
  | { name: 'new' }
  | { name: 'detail'; id: string }
  | { name: 'edit'; id: string }
  | { name: 'share'; id: string }
  | { name: 'scan' }
  | { name: 'plan' }
  | { name: 'setup' }
  | { name: 'missing' }

function parse(path: string): Route {
  const [head = '', id = '', action = ''] = path.split('/').filter(Boolean)
  if (!head) return { name: 'home' }
  if (head === 'new' || head === 'scan' || head === 'plan' || head === 'setup') return { name: head }
  if (head === 'request' && id) {
    if (!action) return { name: 'detail', id }
    if (action === 'edit' || action === 'share') return { name: action, id }
  }
  return { name: 'missing' }
}

const readHash = () => window.location.hash.replace(/^#/, '') || '/'

let path = readHash()
let route = parse(path)
/** Set while a form has unsaved work. Receives the path the person tried to open. */
let guard: ((target: string) => void) | null = null
const listeners = new Set<() => void>()

window.addEventListener('hashchange', () => {
  const next = readHash()
  if (next === path) return
  if (guard) {
    window.history.pushState(null, '', `#${path}`)
    guard(next)
    return
  }
  path = next
  route = parse(next)
  window.scrollTo(0, 0)
  listeners.forEach((l) => l())
})

/** Tapping the tab you are already on starts that screen again, as phone apps do. */
export function reopenIfCurrent(to: string) {
  if (to !== path || guard) return
  route = { ...route }
  window.scrollTo(0, 0)
  visit += 1
  listeners.forEach((l) => l())
}
let visit = 0
export const visitNumber = () => visit

export function useRoute(): Route {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => route,
  )
}

export function navigate(to: string, options: { replace?: boolean; force?: boolean } = {}) {
  if (options.force) guard = null
  if (options.replace) window.location.replace(`#${to}`)
  else window.location.hash = to
}

/** Asks before leaving, whether by link, back button, reload or closing the tab. */
export function useUnsavedGuard(active: boolean, onBlocked: (target: string) => void) {
  useEffect(() => {
    if (!active) return
    guard = onBlocked
    const beforeUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', beforeUnload)
    return () => {
      if (guard === onBlocked) guard = null
      window.removeEventListener('beforeunload', beforeUnload)
    }
  }, [active, onBlocked])
}
