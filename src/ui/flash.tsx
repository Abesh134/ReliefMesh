import { CircleCheck } from 'lucide-react'
import { useSyncExternalStore } from 'react'

let message: { text: string; id: number } | null = null
let timer = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** One short confirmation, spoken by screen readers and shown for a few seconds. */
export function flash(text: string) {
  message = { text, id: Date.now() }
  window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    message = null
    emit()
  }, 6000)
  emit()
}

export function FlashRegion() {
  const current = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => message,
  )
  return (
    <div
      role="status"
      data-flash
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4.25rem)] z-40 flex justify-center px-4"
    >
      {current && (
        <p
          key={current.id}
          className="flex items-center gap-2 rounded-md bg-ink px-4 py-3 text-[15px] font-medium text-white shadow-lg"
        >
          <CircleCheck size={18} aria-hidden className="shrink-0" />
          {current.text}
        </p>
      )}
    </div>
  )
}
