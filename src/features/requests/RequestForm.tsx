import { Save } from 'lucide-react'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useRegister } from '../../app/registerContext.ts'
import { navigate, useUnsavedGuard } from '../../app/router.ts'
import { newId } from '../../db/ids.ts'
import { createRequest, updateDraft } from '../../db/repository.ts'
import { EMPTY_FORM, formFromRequest, validateForm, type FormErrors, type FormValues } from '../../domain/form.ts'
import { LIMITS, RESOURCES, SHELTER_PRESETS, URGENCIES } from '../../domain/request.ts'
import type { Entry } from '../../domain/review.ts'
import { Button } from '../../ui/Button.tsx'
import { Dialog } from '../../ui/Dialog.tsx'
import { describeStorageError } from '../../ui/errors.ts'
import { flash } from '../../ui/flash.tsx'
import { formatNumber, plural } from '../../ui/format.ts'
import { Notice } from '../../ui/Notice.tsx'
import { NumberField } from '../../ui/NumberField.tsx'
import { URGENCY_ICONS, URGENCY_LABELS } from '../../ui/Status.tsx'

const isPreset = (name: string) => SHELTER_PRESETS.some((p) => p.locationName === name)

const choice =
  'flex min-h-12 items-center justify-center gap-2 rounded-md border border-edge bg-white px-3 text-center text-[15px] leading-tight font-medium has-checked:border-action has-checked:bg-action has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-action'

export function RequestForm({ existing }: { existing?: Entry }) {
  const { db, deviceId } = useRegister()
  const [initial] = useState<FormValues>(() => (existing ? formFromRequest(existing.request) : EMPTY_FORM))
  const [values, setValues] = useState(initial)
  const [custom, setCustom] = useState(() => initial.locationName !== '' && !isPreset(initial.locationName))
  const [errors, setErrors] = useState<FormErrors>({})
  const [storageError, setStorageError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [leaveTo, setLeaveTo] = useState<string | null>(null)
  // Fixed before the first attempt, so a second tap or a retry cannot create a second request.
  const [id] = useState(() => existing?.request.id ?? newId())
  const busy = useRef(false)
  const form = useRef<HTMLFormElement>(null)

  const dirty = (Object.keys(values) as (keyof FormValues)[]).some((k) => values[k] !== initial[k])
  useUnsavedGuard(dirty, setLeaveTo)

  const set = (key: keyof FormValues, value: string) => {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => {
      const next = { ...e, [key]: undefined }
      if (key === 'foodPackets' || key === 'waterBottles' || key === 'shelterKits') next.resources = undefined
      return next
    })
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy.current) return
    const result = validateForm(values)
    if ('errors' in result) {
      setErrors(result.errors)
      requestAnimationFrame(() => {
        form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"] input')?.focus()
      })
      return
    }
    busy.current = true
    setSaving(true)
    setStorageError(null)
    try {
      if (existing) await updateDraft(db, id, result.content)
      else await createRequest(db, id, deviceId, result.content)
      flash('Saved locally on this phone')
      navigate(`/request/${id}`, { replace: true, force: true })
      // Asks the browser not to clear this data under storage pressure. Refusal is harmless.
      void navigator.storage?.persist?.().catch(() => false)
    } catch (error) {
      setStorageError(describeStorageError(error))
      setSaving(false)
    } finally {
      busy.current = false
    }
  }

  const errorCount = Object.values(errors).filter(Boolean).length

  return (
    <form ref={form} onSubmit={save} noValidate className="mx-auto max-w-2xl">
      <h1 className="text-[28px] leading-tight font-semibold">
        {existing ? `Edit ${existing.local.label}` : 'New request'}
      </h1>
      <p className="mt-1 text-muted">Do not enter names, phone numbers or home addresses.</p>

      <Group title="Location" invalid={!!errors.locationName} error={errors.locationName} errorId="location-error">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SHELTER_PRESETS.map((p) => (
            <label key={p.shelterId} className={choice}>
              <input
                type="radio"
                name="shelter"
                className="sr-only"
                checked={!custom && values.locationName === p.locationName}
                onChange={() => {
                  setCustom(false)
                  set('locationName', p.locationName)
                }}
              />
              {p.locationName}
            </label>
          ))}
          <label className={choice}>
            <input
              type="radio"
              name="shelter"
              className="sr-only"
              checked={custom}
              onChange={() => {
                setCustom(true)
                set('locationName', '')
              }}
            />
            Another place
          </label>
        </div>
        {custom && (
          <div className="mt-3">
            <label htmlFor="location" className="text-[15px] font-medium">
              Place name
            </label>
            <input
              id="location"
              type="text"
              autoComplete="off"
              autoFocus={!existing}
              value={values.locationName}
              onChange={(e) => set('locationName', e.target.value)}
              aria-invalid={errors.locationName ? true : undefined}
              aria-describedby={errors.locationName ? 'location-error' : 'location-hint'}
              className="mt-1 h-12 w-full rounded-md border border-edge bg-white px-3 text-base aria-invalid:border-alert"
            />
            <p id="location-hint" className="mt-1 text-sm text-muted">
              Use the shelter’s public name, in Bangla or English. Up to {LIMITS.locationChars} characters.
            </p>
          </div>
        )}
      </Group>

      <Group title="People">
        <NumberField
          id="affectedPeople"
          label="People needing help"
          unit="people"
          value={values.affectedPeople}
          onChange={(v) => set('affectedPeople', v)}
          error={errors.affectedPeople}
        />
      </Group>

      <Group title="Supplies needed" invalid={!!errors.resources} error={errors.resources} errorId="resources-error">
        <div className="space-y-3">
          {RESOURCES.map(({ key, label, unit }) => (
            <NumberField
              key={key}
              id={key}
              label={label}
              unit={unit}
              value={values[key]}
              onChange={(v) => set(key, v)}
              error={errors[key]}
            />
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">
          Up to {formatNumber(LIMITS.people)} people and {formatNumber(LIMITS.supply)} of each item. Leave blank for
          none.
        </p>
      </Group>

      <Group title="Urgency" invalid={!!errors.urgency} error={errors.urgency} errorId="urgency-error">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {URGENCIES.map((u) => {
            const Icon = URGENCY_ICONS[u]
            return (
              <label key={u} className={choice}>
                <input
                  type="radio"
                  name="urgency"
                  className="sr-only"
                  checked={values.urgency === u}
                  onChange={() => set('urgency', u)}
                />
                <Icon size={16} aria-hidden />
                {URGENCY_LABELS[u]}
              </label>
            )
          })}
        </div>
      </Group>

      <Group title="Notes (optional)" error={errors.notes} errorId="notes-error">
        <textarea
          id="notes"
          aria-label="Notes"
          rows={3}
          value={values.notes}
          onChange={(e) => set('notes', e.target.value)}
          aria-invalid={errors.notes ? true : undefined}
          aria-describedby="notes-hint"
          className="w-full rounded-md border border-edge bg-white p-3 text-base aria-invalid:border-alert"
        />
        <p id="notes-hint" className="text-sm text-muted">
          Notes stay on this phone. They are not put in the QR code.
        </p>
      </Group>

      <div className="sticky bottom-0 z-10 -mx-4 mt-8 border-t border-rule bg-paper px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        {storageError && (
          <div className="mb-3">
            <Notice tone="alert" title="Not saved">
              {storageError} What you entered is still here.
            </Notice>
          </div>
        )}
        {errorCount > 0 && (
          <p role="alert" className="mb-2 text-[15px] font-medium text-alert">
            Not saved. {plural(errorCount, 'answer needs', 'answers need')} attention.
          </p>
        )}
        <div className="flex gap-3">
          <Button type="submit" icon={Save} disabled={saving} className="min-h-13 flex-1 text-base">
            {saving ? 'Saving…' : 'Save on this phone'}
          </Button>
          <Button kind="secondary" className="min-h-13" onClick={() => navigate(existing ? `/request/${id}` : '/')}>
            Cancel
          </Button>
        </div>
      </div>

      {leaveTo !== null && (
        <Dialog
          title="Leave without saving?"
          onClose={() => setLeaveTo(null)}
          actions={
            <>
              <Button kind="secondary" onClick={() => navigate(leaveTo, { force: true })}>
                Discard changes
              </Button>
              <Button onClick={() => setLeaveTo(null)}>Keep editing</Button>
            </>
          }
        >
          What you entered has not been saved on this phone.
        </Dialog>
      )}
    </form>
  )
}

interface GroupProps {
  title: string
  invalid?: boolean
  error?: string | undefined
  errorId?: string
  children: ReactNode
}

function Group({ title, invalid, error, errorId, children }: GroupProps) {
  return (
    <fieldset
      data-invalid={invalid || undefined}
      aria-describedby={error ? errorId : undefined}
      className="mt-6 min-w-0 border-t border-rule pt-4"
    >
      <legend className="float-left mb-3 w-full text-lg font-semibold">{title}</legend>
      <div className="clear-both">
        {children}
        {error && (
          <p id={errorId} className="mt-2 text-sm font-medium text-alert">
            {error}
          </p>
        )}
      </div>
    </fieldset>
  )
}
