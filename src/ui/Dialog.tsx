import { useId, type ReactNode } from 'react'
import { useModal } from './useModal.ts'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  actions: ReactNode
}

/** The native element traps focus, closes on Escape and gives focus back when it closes. */
export function Dialog({ title, onClose, children, actions }: Props) {
  const ref = useModal()
  const titleId = useId()

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg bg-white p-5 text-ink shadow-xl"
    >
      <h2 id={titleId} className="text-xl font-semibold">
        {title}
      </h2>
      <div className="mt-2 text-[15px] text-muted">{children}</div>
      <div className="mt-6 flex flex-wrap justify-end gap-3">{actions}</div>
    </dialog>
  )
}
