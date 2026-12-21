import { RefusedError } from '../db/repository.ts'

/** Plain guidance for a failed read or write. */
export function describeStorageError(error: unknown): string {
  if (error instanceof RefusedError) return error.message
  const name = error instanceof Error ? error.name : ''
  const inner = (error as { inner?: { name?: string } } | null)?.inner?.name ?? ''
  if (name === 'QuotaExceededError' || inner === 'QuotaExceededError') {
    return 'This phone is out of storage space. Free some space, then try again.'
  }
  if (name === 'MissingAPIError' || inner === 'SecurityError' || inner === 'InvalidStateError') {
    return 'This browser is blocking storage. Leave private browsing, or allow site data, then try again.'
  }
  return 'The browser could not reach storage on this phone. Close other ReliefMesh tabs, then try again.'
}
