import { useSyncExternalStore } from 'react'

interface WorkerState {
  /** The worker is active and the app page is really in its cache. */
  offline: 'checking' | 'ready' | 'unavailable'
  updateWaiting: boolean
}

let state: WorkerState = { offline: 'checking', updateWaiting: false }
let registration: ServiceWorkerRegistration | undefined
const listeners = new Set<() => void>()

function set(next: Partial<WorkerState>) {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}

async function checkCache() {
  const page = await caches.match('/index.html', { ignoreSearch: true })
  set({ offline: page ? 'ready' : 'unavailable' })
}

export function startServiceWorker() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) {
    set({ offline: 'unavailable' })
    return
  }
  const watch = (worker: ServiceWorker | null) => {
    worker?.addEventListener('statechange', () => {
      // With no controller this is the first install, not an update.
      if (worker.state === 'installed' && navigator.serviceWorker.controller) set({ updateWaiting: true })
    })
  }
  navigator.serviceWorker
    .register('/sw.js')
    .then((reg) => {
      registration = reg
      if (reg.waiting && navigator.serviceWorker.controller) set({ updateWaiting: true })
      watch(reg.installing)
      reg.addEventListener('updatefound', () => watch(reg.installing))
    })
    .catch(() => {
      // Offline starts land here when the update check fails; the cache check below decides.
    })
  if (!navigator.serviceWorker.controller) {
    // A first visit has nothing cached until the install finishes.
    window.setTimeout(() => state.offline === 'checking' && set({ offline: 'unavailable' }), 20_000)
  }
  navigator.serviceWorker.ready.then(checkCache).catch(() => set({ offline: 'unavailable' }))
}

/** Only this tab reloads. Other tabs keep running so a half-filled form is never lost. */
export function applyUpdate() {
  const waiting = registration?.waiting
  if (!waiting) {
    window.location.reload()
    return
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
  waiting.postMessage({ type: 'SKIP_WAITING' })
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useServiceWorker = () => useSyncExternalStore(subscribe, () => state)

const subscribeOnline = (l: () => void) => {
  window.addEventListener('online', l)
  window.addEventListener('offline', l)
  return () => {
    window.removeEventListener('online', l)
    window.removeEventListener('offline', l)
  }
}

/** What the browser reports. It says nothing about whether any server can be reached. */
export const useOnlineHint = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine)
