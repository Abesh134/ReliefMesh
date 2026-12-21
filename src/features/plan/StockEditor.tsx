import { useRef, useState, type FormEvent } from 'react'
import { useRegister } from '../../app/registerContext.ts'
import { saveStock } from '../../db/repository.ts'
import { parseWholeNumber } from '../../domain/form.ts'
import { LIMITS, RESOURCES, type ResourceKey, type Resources } from '../../domain/request.ts'
import { Button } from '../../ui/Button.tsx'
import { describeStorageError } from '../../ui/errors.ts'
import { flash } from '../../ui/flash.tsx'
import { formatNumber, formatPercent, formatTime } from '../../ui/format.ts'
import { NumberField } from '../../ui/NumberField.tsx'
import type { Plan } from './usePlan.ts'

export function StockEditor({ plan }: { plan: Plan }) {
  const { db, snapshot } = useRegister()
  /** Only what has been typed since the last save; everything else shows the stored stock. */
  const [edits, setEdits] = useState<Partial<Record<ResourceKey, string>>>({})
  const [errors, setErrors] = useState<Partial<Record<ResourceKey, string>>>({})
  const [storageError, setStorageError] = useState<string | null>(null)
  const form = useRef<HTMLFormElement>(null)

  const changed = RESOURCES.some(({ key }) => edits[key] !== undefined && edits[key] !== String(plan.stock[key]))

  async function save(event: FormEvent) {
    event.preventDefault()
    const next: Resources = { ...plan.stock }
    const found: Partial<Record<ResourceKey, string>> = {}
    for (const { key } of RESOURCES) {
      const text = edits[key]
      if (text === undefined) continue
      const parsed = parseWholeNumber(text, LIMITS.stock)
      if ('error' in parsed) found[key] = parsed.error
      else next[key] = parsed.value
    }
    setErrors(found)
    setStorageError(null)
    if (Object.keys(found).length > 0) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    try {
      await saveStock(db, next)
      setEdits({})
      flash('Stock saved locally. The plan is recalculated.')
    } catch (e) {
      setStorageError(describeStorageError(e))
    }
  }

  return (
    <section aria-labelledby="stock-title">
      <h2 id="stock-title" className="flex min-h-11 items-center border-b-2 border-ink text-lg font-semibold">
        Available stock
      </h2>
      <form ref={form} onSubmit={save} noValidate>
        {RESOURCES.map(({ key, label, unit }) => {
          const { demand, shortage, leftover, coverage } = plan.allocation[key]
          return (
            <div key={key} className="border-b border-rule py-3">
              <NumberField
                id={`stock-${key}`}
                label={label}
                unit={unit}
                value={edits[key] ?? String(plan.stock[key])}
                onChange={(value) => {
                  setEdits((e) => ({ ...e, [key]: value }))
                  setErrors((e) => ({ ...e, [key]: undefined }))
                }}
                error={errors[key]}
              />
              <p className="mt-1.5 text-sm text-muted">
                {coverage === null ? (
                  `No confirmed demand · ${formatNumber(leftover)} unused`
                ) : (
                  <>
                    Demand {formatNumber(demand)} ·{' '}
                    <span className="font-medium text-ink">
                      {shortage > 0 ? `${formatNumber(shortage)} short` : `${formatNumber(leftover)} unused`}
                    </span>{' '}
                    · {formatPercent(coverage)} covered
                  </>
                )}
              </p>
            </div>
          )
        })}
        {storageError && (
          <p role="alert" className="mt-3 text-[15px] font-medium text-alert">
            Not saved. {storageError}
          </p>
        )}
        <Button type="submit" kind="secondary" className="mt-3 w-full" disabled={!changed}>
          Update stock
        </Button>
        <p className="mt-2 text-sm text-muted" role="status">
          {changed
            ? 'Not saved yet. The plan still uses the last saved stock.'
            : snapshot.stock
              ? `Saved locally ${formatTime(snapshot.stock.updatedAt)}`
              : 'No stock entered yet.'}
        </p>
      </form>
    </section>
  )
}
