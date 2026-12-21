import type { RequestContent } from '../domain/form.ts'
import { allocate, planFingerprint } from '../domain/allocation.ts'
import {
  LIMITS,
  RESOURCES,
  samePortable,
  SCHEMA_VERSION,
  toPortable,
  type PortableRequest,
  type Resources,
} from '../domain/request.ts'
import { deriveReview, isEditable, pairKey, type Decision, type Entry, type LocalRecord } from '../domain/review.ts'
import type { ReliefRequest } from '../types.ts'
import type { IdConflict, PlanDraft, ReliefDatabase, StockRow } from './database.ts'

/** The action was refused because the stored data no longer allows it. Safe to show as is. */
export class RefusedError extends Error {
  override name = 'RefusedError'
}

export interface Snapshot {
  entries: Entry[]
  decisions: Decision[]
  conflicts: IdConflict[]
  stock: StockRow | null
  plan: PlanDraft | null
  lastSimulatedAt: string | null
  /** Which phone the exercise was set up as. Always null in a person's own register. */
  exercisePhone: 'A' | 'B' | null
}

const now = () => new Date().toISOString()

async function loadEntries(db: ReliefDatabase): Promise<Entry[]> {
  const [requests, records] = await Promise.all([
    db.requests.orderBy('createdAt').reverse().toArray(),
    db.records.toArray(),
  ])
  const byId = new Map(records.map((r) => [r.requestId, r]))
  return requests.flatMap((request) => {
    const local = byId.get(request.id)
    return local ? [{ request, local }] : []
  })
}

export function loadSnapshot(db: ReliefDatabase): Promise<Snapshot> {
  return db.transaction('r', db.tables, async () => {
    const [entries, decisions, conflicts, stock, plan, simulated, phone] = await Promise.all([
      loadEntries(db),
      db.decisions.orderBy('seq').toArray(),
      db.conflicts.toArray(),
      db.stock.get('current'),
      db.plans.get('current'),
      db.meta.get('lastSimulatedAt'),
      db.meta.get('phone'),
    ])
    return {
      entries,
      decisions,
      conflicts,
      stock: stock ?? null,
      plan: plan ?? null,
      lastSimulatedAt: typeof simulated?.value === 'string' ? simulated.value : null,
      exercisePhone: phone?.value === 'A' || phone?.value === 'B' ? phone.value : null,
    }
  })
}

async function getEntry(db: ReliefDatabase, id: string): Promise<Entry> {
  const [request, local] = await Promise.all([db.requests.get(id), db.records.get(id)])
  if (!request || !local) throw new RefusedError('This request is no longer on this phone.')
  return { request, local }
}

/** RM-001, RM-002… A label set aside by the exercise goes to the first imported request. */
async function takeLabel(db: ReliefDatabase, origin: LocalRecord['origin']): Promise<string> {
  if (origin === 'imported') {
    const reserved = await db.meta.get('reservedLabel')
    if (typeof reserved?.value === 'string') {
      await db.meta.delete('reservedLabel')
      return reserved.value
    }
  }
  const row = await db.meta.get('nextLabel')
  const n = typeof row?.value === 'number' ? row.value : 1
  await db.meta.put({ key: 'nextLabel', value: n + 1 })
  return `RM-${String(n).padStart(3, '0')}`
}

/**
 * The caller chooses the ID before the first attempt, so a double tap or a retry after an
 * unclear failure finds the existing row instead of adding a second one.
 */
export function createRequest(
  db: ReliefDatabase,
  id: string,
  deviceId: string,
  content: RequestContent,
): Promise<Entry> {
  return db.transaction('rw', db.requests, db.records, db.meta, async () => {
    if (await db.requests.get(id)) return getEntry(db, id)
    const at = now()
    const request: ReliefRequest = {
      id,
      schemaVersion: SCHEMA_VERSION,
      ...content,
      createdAt: at,
      sourceDeviceId: deviceId,
      status: 'pending',
    }
    const local: LocalRecord = {
      requestId: id,
      label: await takeLabel(db, 'created'),
      origin: 'created',
      savedAt: at,
    }
    await db.requests.add(request)
    await db.records.add(local)
    return { request, local }
  })
}

export function updateDraft(db: ReliefDatabase, id: string, content: RequestContent): Promise<void> {
  return db.transaction('rw', db.requests, db.records, async () => {
    const entry = await getEntry(db, id)
    if (!isEditable(entry)) {
      throw new RefusedError('This request has been shared or consolidated, so it can no longer be edited.')
    }
    const next: ReliefRequest = { ...entry.request, ...content }
    if (!content.notes) delete next.notes
    await db.requests.put(next)
    await db.records.update(id, { savedAt: now() })
  })
}

/** Showing the QR code may put a copy on another phone, so the original is fixed from here on. */
export function markShared(db: ReliefDatabase, id: string): Promise<void> {
  return db.transaction('rw', db.requests, db.records, async () => {
    const { local } = await getEntry(db, id)
    if (!local.sharedAt) await db.records.update(id, { sharedAt: now() })
  })
}

export function archiveRequest(db: ReliefDatabase, id: string): Promise<void> {
  return db.transaction('rw', db.requests, db.records, db.decisions, async () => {
    await getEntry(db, id)
    // Decisions are kept. They apply again if both requests come back.
    await db.records.update(id, { archivedAt: now(), consolidatedAt: undefined, approvedAt: undefined })
    await recordApprovals(db)
  })
}

export function restoreRequest(db: ReliefDatabase, id: string): Promise<void> {
  return db.transaction('rw', db.requests, db.records, async () => {
    await getEntry(db, id)
    await db.records.update(id, { archivedAt: undefined })
  })
}

export type ImportResult =
  | { outcome: 'imported'; entry: Entry }
  | { outcome: 'duplicate'; entry: Entry }
  | { outcome: 'conflict'; entry: Entry }

/** One transaction for check and write, so two scans of the same code cannot both add it. */
export function importRequest(db: ReliefDatabase, incoming: PortableRequest): Promise<ImportResult> {
  const portable = toPortable(incoming)
  return db.transaction('rw', db.requests, db.records, db.meta, db.conflicts, async () => {
    if (await db.requests.get(portable.id)) {
      const entry = await getEntry(db, portable.id)
      if (samePortable(entry.request, portable)) return { outcome: 'duplicate', entry }
      await db.conflicts.put({
        key: JSON.stringify(portable),
        requestId: portable.id,
        incoming: portable,
        receivedAt: now(),
      })
      return { outcome: 'conflict', entry }
    }
    const request: ReliefRequest = { ...portable, status: 'imported' }
    const local: LocalRecord = {
      requestId: portable.id,
      label: await takeLabel(db, 'imported'),
      origin: 'imported',
      savedAt: now(),
    }
    await db.requests.add(request)
    await db.records.add(local)
    return { outcome: 'imported', entry: { request, local } }
  })
}

export function dismissConflicts(db: ReliefDatabase, requestId: string): Promise<number> {
  return db.conflicts.where('requestId').equals(requestId).delete()
}

/** Marks every request that now counts, so it keeps its place when new reports arrive. */
async function recordApprovals(db: ReliefDatabase): Promise<string[]> {
  const entries = await loadEntries(db)
  const { counted } = deriveReview(entries, await db.decisions.orderBy('seq').toArray())
  const fresh = entries.filter((e) => counted.has(e.request.id) && !e.local.approvedAt)
  const at = now()
  for (const { request } of fresh) await db.records.update(request.id, { approvedAt: at })
  return fresh.map((e) => e.request.id)
}

export interface SimulationResult {
  taken: number
  confirmed: number
  withheld: number
}

/** Consolidates reports already on this device. Nothing is sent anywhere. */
export function simulateSync(db: ReliefDatabase): Promise<SimulationResult> {
  return db.transaction('rw', db.requests, db.records, db.decisions, db.meta, async () => {
    const waiting = (await loadEntries(db)).filter((e) => !e.local.archivedAt && !e.local.consolidatedAt)
    const at = now()
    for (const { request } of waiting) await db.records.update(request.id, { consolidatedAt: at })
    const approved = await recordApprovals(db)
    const review = deriveReview(await loadEntries(db), await db.decisions.orderBy('seq').toArray())
    await db.meta.put({ key: 'lastSimulatedAt', value: at })
    return { taken: waiting.length, confirmed: approved.length, withheld: review.withheld.size }
  })
}

export function decidePair(
  db: ReliefDatabase,
  a: string,
  b: string,
  choice: { kind: 'keepBoth' } | { kind: 'overlap'; survivorId: string },
): Promise<void> {
  return db.transaction('rw', db.requests, db.records, db.decisions, async () => {
    const key = pairKey(a, b)
    const review = deriveReview(await loadEntries(db), await db.decisions.orderBy('seq').toArray())
    if (!review.openPairs.some((p) => p.key === key)) {
      throw new RefusedError('This pair has already been settled.')
    }
    if (choice.kind === 'overlap' && choice.survivorId !== a && choice.survivorId !== b) {
      throw new RefusedError('Choose which of the two requests to keep.')
    }
    const [low, high] = a < b ? [a, b] : [b, a]
    const seq = await db.decisions.add({ pairKey: key, a: low, b: high, ...choice, decidedAt: now(), approved: [] })
    const approved = await recordApprovals(db)
    await db.decisions.update(seq, { approved })
  })
}

export function undoDecision(db: ReliefDatabase, seq: number): Promise<void> {
  return db.transaction('rw', db.requests, db.records, db.decisions, async () => {
    const decision = await db.decisions.get(seq)
    if (!decision) return
    await db.decisions.delete(seq)
    for (const id of decision.approved) await db.records.update(id, { approvedAt: undefined })
    await recordApprovals(db)
  })
}

export async function saveStock(db: ReliefDatabase, stock: Resources): Promise<void> {
  for (const { key } of RESOURCES) {
    if (!Number.isSafeInteger(stock[key]) || stock[key] < 0 || stock[key] > LIMITS.stock) {
      throw new RefusedError('Stock must be whole numbers within the limit.')
    }
  }
  const { foodPackets, waterBottles, shelterKits } = stock
  await db.stock.put({ id: 'current', foodPackets, waterBottles, shelterKits, updatedAt: now() })
}

/** Works from stored data, not from what a screen happened to be showing. */
export function savePlanDraft(db: ReliefDatabase): Promise<void> {
  return db.transaction('rw', db.requests, db.records, db.decisions, db.stock, db.plans, async () => {
    const entries = await loadEntries(db)
    const { counted } = deriveReview(entries, await db.decisions.orderBy('seq').toArray())
    const demands = entries.map((e) => e.request).filter((r) => counted.has(r.id))
    const row = await db.stock.get('current')
    if (!row) throw new RefusedError('Enter the available stock first.')
    if (demands.length === 0) throw new RefusedError('There is no confirmed demand to plan for.')
    const stock = { foodPackets: row.foodPackets, waterBottles: row.waterBottles, shelterKits: row.shelterKits }
    const plan = allocate(stock, demands)
    await db.plans.put({
      id: 'current',
      savedAt: now(),
      fingerprint: planFingerprint(stock, demands),
      stock,
      allocated: {
        foodPackets: plan.foodPackets.byRequest,
        waterBottles: plan.waterBottles.byRequest,
        shelterKits: plan.shelterKits.byRequest,
      },
    })
  })
}
