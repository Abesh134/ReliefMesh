import { liveQuery } from 'dexie'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { getDatabase, type Register } from '../db/database.ts'
import { getInstallationId } from '../db/ids.ts'
import { loadSnapshot, type Snapshot } from '../db/repository.ts'
import { Button } from '../ui/Button.tsx'
import { describeStorageError } from '../ui/errors.ts'
import { Notice } from '../ui/Notice.tsx'
import { RegisterContext } from './registerContext.ts'

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; snapshot: Snapshot; deviceId: string }

interface Props {
  register: Register
  openRegister: (next: Register) => void
  children: ReactNode
}

/** Mounted with a key per register, so switching never shows one register's data in another. */
export function RegisterProvider({ register, openRegister, children }: Props) {
  const db = getDatabase(register)
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    let subscription: { unsubscribe: () => void } | undefined
    const fail = (error: unknown) => {
      if (live) setState({ status: 'error', message: describeStorageError(error) })
    }
    getInstallationId(getDatabase('own'))
      .then((deviceId) => {
        if (!live) return
        subscription = liveQuery(() => loadSnapshot(db)).subscribe({
          next: (snapshot) => setState({ status: 'ready', snapshot, deviceId }),
          error: fail,
        })
      })
      .catch(fail)
    return () => {
      live = false
      subscription?.unsubscribe()
    }
  }, [db, attempt])

  const value = useMemo(
    () =>
      state.status === 'ready'
        ? { register, openRegister, db, deviceId: state.deviceId, snapshot: state.snapshot }
        : null,
    [register, openRegister, db, state],
  )

  if (value) return <RegisterContext value={value}>{children}</RegisterContext>
  if (state.status === 'error') {
    return (
      <main className="mx-auto max-w-xl p-4 pt-16">
        <Notice tone="alert" title="The register on this phone could not be opened">
          <p>{state.message}</p>
          <p className="mt-2">Nothing has been deleted.</p>
          <Button
            className="mt-4"
            onClick={() => {
              db.close({ disableAutoOpen: false })
              setState({ status: 'loading' })
              setAttempt((n) => n + 1)
            }}
          >
            Try again
          </Button>
        </Notice>
      </main>
    )
  }
  return (
    <p role="status" className="p-6 pt-16 text-center text-muted">
      Opening the register on this phone…
    </p>
  )
}
