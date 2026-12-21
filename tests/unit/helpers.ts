import 'fake-indexeddb/auto'
import { ReliefDatabase } from '../../src/db/database.ts'
import type { PortableRequest } from '../../src/domain/request.ts'
import { shelterIdFor } from '../../src/domain/request.ts'

let n = 0
export const freshDb = () => new ReliefDatabase(`test-${Date.now()}-${n++}`)

/** Ordered, valid v4-shaped UUIDs, so tie-breaking by ID is predictable. */
export const uuid = (i: number) => `${i.toString(16).padStart(8, '0')}-0000-4000-8000-000000000000`

export function portable(i: number, over: Partial<PortableRequest> = {}): PortableRequest {
  const locationName = over.locationName ?? 'Feni Shelter A'
  return {
    id: uuid(i),
    schemaVersion: 1,
    shelterId: shelterIdFor(locationName),
    locationName,
    affectedPeople: 500,
    resources: { foodPackets: 500, waterBottles: 1000, shelterKits: 50 },
    urgency: 'critical',
    createdAt: '2026-12-21T04:00:00.000Z',
    sourceDeviceId: uuid(9000 + i),
    ...over,
  }
}
