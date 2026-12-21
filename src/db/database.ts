import Dexie, { type EntityTable, type Table } from 'dexie'
import type { PortableRequest, Resources } from '../domain/request.ts'
import type { Decision, LocalRecord } from '../domain/review.ts'
import type { ReliefRequest } from '../types.ts'

/** A code arrived with a known ID but different contents. The original was kept. */
export interface IdConflict {
  key: string
  requestId: string
  incoming: PortableRequest
  receivedAt: string
}

export interface StockRow extends Resources {
  id: 'current'
  updatedAt: string
}

export interface PlanDraft {
  id: 'current'
  savedAt: string
  fingerprint: string
  stock: Resources
  /** Units per request, for each resource. */
  allocated: Record<keyof Resources, Record<string, number>>
}

export interface MetaRow {
  key: string
  value: unknown
}

export class ReliefDatabase extends Dexie {
  requests!: EntityTable<ReliefRequest, 'id'>
  records!: EntityTable<LocalRecord, 'requestId'>
  decisions!: Table<Decision, number>
  conflicts!: EntityTable<IdConflict, 'key'>
  stock!: EntityTable<StockRow, 'id'>
  plans!: EntityTable<PlanDraft, 'id'>
  meta!: EntityTable<MetaRow, 'key'>

  constructor(name: string) {
    super(name)
    this.version(1).stores({
      requests: 'id, shelterId, createdAt',
      records: 'requestId, archivedAt',
      decisions: '++seq, &pairKey',
      conflicts: 'key, requestId',
      stock: 'id',
      plans: 'id',
      meta: 'key',
    })
  }
}

/**
 * Two separate databases. The exercise can be loaded and wiped freely because it cannot
 * reach the records a person entered in their own register.
 */
export type Register = 'own' | 'exercise'

export const DATABASE_NAMES: Record<Register, string> = {
  own: 'reliefmesh',
  exercise: 'reliefmesh-exercise',
}

const open: Partial<Record<Register, ReliefDatabase>> = {}

export function getDatabase(register: Register): ReliefDatabase {
  return (open[register] ??= new ReliefDatabase(DATABASE_NAMES[register]))
}
