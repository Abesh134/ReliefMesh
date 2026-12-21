import { createContext, useContext, useMemo } from 'react'
import type { Register, ReliefDatabase } from '../db/database.ts'
import type { Snapshot } from '../db/repository.ts'
import { deriveReview, recordState, type Entry, type RecordState } from '../domain/review.ts'

export interface RegisterValue {
  register: Register
  openRegister: (next: Register) => void
  db: ReliefDatabase
  deviceId: string
  snapshot: Snapshot
}

export const RegisterContext = createContext<RegisterValue | null>(null)

export function useRegister(): RegisterValue {
  const value = useContext(RegisterContext)
  if (!value) throw new Error('useRegister needs a RegisterProvider')
  return value
}

/** The review worked out from stored requests and decisions, plus each request's status. */
export function useReview() {
  const { snapshot } = useRegister()
  return useMemo(() => {
    const review = deriveReview(snapshot.entries, snapshot.decisions)
    const stateOf = (entry: Entry): RecordState => recordState(entry, review)
    const byId = new Map(snapshot.entries.map((e) => [e.request.id, e]))
    return { review, stateOf, byId }
  }, [snapshot])
}
