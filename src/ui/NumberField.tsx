import type { Ref } from 'react'

interface Props {
  id: string
  label: string
  unit: string
  value: string
  onChange: (value: string) => void
  error?: string | undefined
  hint?: string
  inputRef?: Ref<HTMLInputElement>
}

export function NumberField({ id, label, unit, value, onChange, error, hint, inputRef }: Props) {
  const described = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ')
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <label htmlFor={id} className="text-[15px] font-medium">
          {label}
        </label>
        <div
          className={`flex w-44 shrink-0 items-center rounded-md border bg-white focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-action ${error ? 'border-alert' : 'border-edge'}`}
        >
          <input
            ref={inputRef}
            id={id}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={described || undefined}
            className="h-12 w-full min-w-0 bg-transparent pl-3 text-right text-xl font-semibold outline-none placeholder:text-edge"
          />
          <span className="w-18 shrink-0 pr-2 pl-2 text-sm whitespace-nowrap text-muted">{unit}</span>
        </div>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-right text-sm font-medium text-alert">
          {error}
        </p>
      )}
    </div>
  )
}
