import { useMemo } from 'react'
import { useRegister, useReview } from '../../app/registerContext.ts'
import { allocate, planFingerprint } from '../../domain/allocation.ts'
import { normalizeLocation, type ResourceKey, type Resources } from '../../domain/request.ts'
import type { Entry } from '../../domain/review.ts'

export const NO_STOCK: Resources = { foodPackets: 0, waterBottles: 0, shelterKits: 0 }

export interface ShelterRow {
  key: string
  name: string
  demand: Record<ResourceKey, number>
  allocated: Record<ResourceKey, number>
}

/** Everything the coordinator sees, worked out from stored requests, decisions and stock. */
export function usePlan() {
  const { snapshot } = useRegister()
  const { review, stateOf, byId } = useReview()

  return useMemo(() => {
    const stock: Resources = snapshot.stock ?? NO_STOCK
    const active = snapshot.entries.filter((e) => !e.local.archivedAt)
    const counted = active.filter((e) => review.counted.has(e.request.id)).map((e) => e.request)
    const allocation = allocate(stock, counted)

    const shelters = new Map<string, ShelterRow>()
    for (const r of counted) {
      const key = normalizeLocation(r.locationName)
      const row = shelters.get(key) ?? {
        key,
        name: r.locationName,
        demand: { ...NO_STOCK },
        allocated: { ...NO_STOCK },
      }
      for (const k of ['foodPackets', 'waterBottles', 'shelterKits'] as const) {
        row.demand[k] += r.resources[k]
        row.allocated[k] += allocation[k].byRequest[r.id] ?? 0
      }
      shelters.set(key, row)
    }

    const byLabel = (a: Entry, b: Entry) => a.local.label.localeCompare(b.local.label, 'en', { numeric: true })

    return {
      review,
      stateOf,
      byId,
      stock,
      allocation,
      active: [...active].sort(byLabel),
      waiting: active.filter((e) => !e.local.consolidatedAt).length,
      shelters: [...shelters.values()].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })),
      people: counted.reduce((sum, r) => sum + r.affectedPeople, 0),
      hasDemand: counted.length > 0,
      planIsCurrent: snapshot.plan?.fingerprint === planFingerprint(stock, counted),
    }
  }, [snapshot, review, stateOf, byId])
}

export type Plan = ReturnType<typeof usePlan>
