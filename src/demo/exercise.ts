import type { ReliefDatabase } from '../db/database.ts'
import type { Resources, Urgency } from '../domain/request.ts'
import { SCHEMA_VERSION } from '../domain/request.ts'
import type { ReliefRequest } from '../types.ts'

/**
 * Fictional exercise data. IDs and times are fixed so every rehearsal behaves the same.
 * RM-001 is not here: it is entered by hand on Phone A and arrives by QR code.
 */
const seed = (
  id: string,
  device: string,
  shelter: 'A' | 'B' | 'C',
  createdAt: string,
  affectedPeople: number,
  [foodPackets, waterBottles, shelterKits]: [number, number, number],
  urgency: Urgency,
): ReliefRequest => ({
  id,
  schemaVersion: SCHEMA_VERSION,
  shelterId: `FENI-${shelter}`,
  locationName: `Feni Shelter ${shelter}`,
  affectedPeople,
  resources: { foodPackets, waterBottles, shelterKits },
  urgency,
  createdAt,
  sourceDeviceId: device,
  status: 'pending',
})

export const EXERCISE_REPORTS: readonly { label: string; request: ReliefRequest }[] = [
  {
    label: 'RM-002',
    request: seed(
      '5d0c1f3e-7a42-4c19-9b6e-2f8a1c7d4e02',
      'c1a7e9b0-3f54-4d28-8e61-90b2d4f6a802',
      'B',
      '2026-12-21T03:10:00.000Z',
      300,
      [300, 600, 30],
      'high',
    ),
  },
  {
    label: 'RM-003',
    request: seed(
      '8e4b2a96-1c7d-4f35-a0e8-6b9d3c5f1a03',
      'd2b8f0c1-4a65-4e39-9f72-a1c3e5a7b903',
      'C',
      '2026-12-21T03:25:00.000Z',
      200,
      [200, 400, 20],
      'medium',
    ),
  },
  {
    label: 'RM-004',
    request: seed(
      'b7f3d5c8-2e90-4a61-8d4f-1e6c9b0a7d04',
      'e3c9a1d2-5b76-4f4a-8a83-b2d4f6b8ca04',
      'A',
      '2026-12-21T03:40:00.000Z',
      500,
      [500, 1000, 50],
      'critical',
    ),
  },
]

export const EXERCISE_STOCK: Resources = { foodPackets: 600, waterBottles: 1200, shelterKits: 60 }

export type ExercisePhone = 'A' | 'B'

/** Clears the exercise database and sets it up for one phone. Never runs on its own. */
export function loadExercise(exerciseDb: ReliefDatabase, phone: ExercisePhone): Promise<void> {
  return exerciseDb.transaction('rw', exerciseDb.tables, async () => {
    await Promise.all(exerciseDb.tables.map((t) => t.clear()))
    const at = new Date().toISOString()
    await exerciseDb.meta.put({ key: 'phone', value: phone })
    if (phone === 'A') return
    for (const { label, request } of EXERCISE_REPORTS) {
      await exerciseDb.requests.add(request)
      await exerciseDb.records.add({ requestId: request.id, label, origin: 'exercise', savedAt: at })
    }
    await exerciseDb.stock.put({ id: 'current', ...EXERCISE_STOCK, updatedAt: at })
    await exerciseDb.meta.bulkPut([
      { key: 'reservedLabel', value: 'RM-001' },
      { key: 'nextLabel', value: 5 },
    ])
  })
}
