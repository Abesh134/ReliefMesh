import { useLayoutEffect, useRef } from 'react'

/**
 * Opens a <dialog> while it is mounted. A layout effect is needed: its cleanup runs while the
 * element is still in the page, which is what lets the browser return focus to the opener.
 */
export function useModal() {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return ref
}
