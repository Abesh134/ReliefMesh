import { useEffect, useState } from 'react'
import { useRegister } from '../../app/registerContext.ts'
import { navigate } from '../../app/router.ts'
import { useOnlineHint, useServiceWorker } from '../../app/serviceWorker.ts'
import { getDatabase, type Register } from '../../db/database.ts'
import { loadExercise, type ExercisePhone } from '../../demo/exercise.ts'
import { Button } from '../../ui/Button.tsx'
import { Dialog } from '../../ui/Dialog.tsx'
import { describeStorageError } from '../../ui/errors.ts'
import { flash } from '../../ui/flash.tsx'
import { Notice } from '../../ui/Notice.tsx'

const PHONES: { phone: ExercisePhone; title: string; detail: string }[] = [
  {
    phone: 'A',
    title: 'Phone A · Empty field register',
    detail: 'Starts with nothing. Enter the first shelter request by hand.',
  },
  {
    phone: 'B',
    title: 'Phone B · Load exercise',
    detail: 'Loads three fictional requests, RM-002 to RM-004, and exercise stock of 600 food, 1,200 water and 60 kits.',
  },
]

const REGISTERS: { register: Register; title: string; detail: string }[] = [
  { register: 'own', title: 'My register', detail: 'Requests you record yourself. The exercise never touches it.' },
  { register: 'exercise', title: 'Exercise register', detail: 'Fictional data for rehearsal. It can be reset freely.' },
]

export function SetupScreen() {
  const { register, openRegister, snapshot, deviceId } = useRegister()
  const [confirming, setConfirming] = useState<ExercisePhone | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { offline } = useServiceWorker()
  const online = useOnlineHint()
  const [persisted, setPersisted] = useState<boolean | null>(null)

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted, () => setPersisted(null))
  }, [])

  async function load(phone: ExercisePhone) {
    setBusy(true)
    setError(null)
    try {
      await loadExercise(getDatabase('exercise'), phone)
      flash(`Exercise ready as Phone ${phone}`)
      openRegister('exercise')
      navigate('/')
    } catch (e) {
      setError(describeStorageError(e))
      setBusy(false)
    }
    setConfirming(null)
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-[28px] leading-tight font-semibold">Exercise setup</h1>
      <p className="mt-1 text-muted">Everything in the exercise is fictional and stays on this phone.</p>

      {error && (
        <div className="mt-4">
          <Notice tone="alert" title="The exercise was not changed">
            {error}
          </Notice>
        </div>
      )}

      <section aria-labelledby="phones-title" className="mt-7">
        <h2 id="phones-title" className="border-b-2 border-ink pb-2 text-lg font-semibold">
          Set up this phone for the exercise
        </h2>
        <ul>
          {PHONES.map(({ phone, title, detail }) => {
            const current = register === 'exercise' && snapshot.exercisePhone === phone
            return (
              <li key={phone} className="flex flex-wrap items-center justify-between gap-3 border-b border-rule py-4">
                <div className="min-w-0 flex-1 basis-64">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-0.5 text-[15px] text-muted">{detail}</p>
                </div>
                <Button
                  kind="secondary"
                  aria-label={`${current ? 'Reset' : 'Set up'} ${title}`}
                  onClick={() => setConfirming(phone)}
                >
                  {current ? 'Reset' : 'Set up'}
                </Button>
              </li>
            )
          })}
        </ul>
      </section>

      <section aria-labelledby="register-title" className="mt-8">
        <h2 id="register-title" className="border-b-2 border-ink pb-2 text-lg font-semibold">
          Open register
        </h2>
        <div role="radiogroup" aria-labelledby="register-title">
          {REGISTERS.map((r) => (
            <label key={r.register} className="flex min-h-14 items-start gap-3 border-b border-rule py-3.5">
              <input
                type="radio"
                name="register"
                checked={register === r.register}
                onChange={() => openRegister(r.register)}
                className="mt-1 size-5 shrink-0 accent-action"
              />
              <span>
                <span className="font-semibold">{r.title}</span>
                <span className="block text-[15px] text-muted">{r.detail}</span>
              </span>
            </label>
          ))}
        </div>
      </section>

      <section aria-labelledby="phone-title" className="mt-8">
        <h2 id="phone-title" className="border-b-2 border-ink pb-2 text-lg font-semibold">
          This phone
        </h2>
        <dl className="text-[15px]">
          <Fact
            term="Works offline"
            value={
              offline === 'ready'
                ? 'Yes, the whole app is stored here'
                : offline === 'checking'
                  ? 'Checking…'
                  : 'Not yet. Keep this page open online for a moment, then reload it.'
            }
          />
          <Fact term="Browser connection hint" value={online ? 'A network is present' : 'No network'} />
          <Fact
            term="Storage protection"
            value={
              persisted
                ? 'The browser agreed to keep this data'
                : 'Not granted. The browser may clear data if space runs very low.'
            }
          />
          <Fact term="Random installation ID" value={deviceId} />
          <Fact term="App build" value={__BUILD_ID__} />
        </dl>
        <p className="mt-3 text-sm text-muted">
          Clearing this site’s data in the browser deletes every request on this phone. There is no copy on a server.
        </p>
      </section>

      {confirming && (
        <Dialog
          title={`Set up as Phone ${confirming}?`}
          onClose={() => setConfirming(null)}
          actions={
            <>
              <Button kind="secondary" onClick={() => setConfirming(null)}>
                Cancel
              </Button>
              <Button disabled={busy} onClick={() => load(confirming)}>
                Clear and set up
              </Button>
            </>
          }
        >
          This clears everything in the exercise register on this phone. Requests in My register are not affected.
        </Dialog>
      )}
    </div>
  )
}

function Fact({ term, value }: { term: string; value: string }) {
  return (
    <div className="grid gap-x-6 border-b border-rule py-2.5 sm:grid-cols-[14rem_1fr]">
      <dt className="text-muted">{term}</dt>
      <dd>{value}</dd>
    </div>
  )
}
