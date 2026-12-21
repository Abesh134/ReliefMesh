import type { ReliefRequest } from '../types.ts'
import { normalizeLocation } from './request.ts'

/** Everything this phone knows about a request that is not part of the request itself. */
export interface LocalRecord {
  requestId: string
  /** Short name on this phone only. The same request can have another label elsewhere. */
  label: string
  origin: 'created' | 'imported' | 'exercise'
  savedAt: string
  /** Set the first time its QR code is shown. The request can no longer be edited. */
  sharedAt?: string
  archivedAt?: string
  /** Set when "Simulate sync" has taken this record into the exercise's set. */
  consolidatedAt?: string
  /** Set once it has counted towards demand, so later arrivals cannot displace it. */
  approvedAt?: string
}

export interface Decision {
  seq?: number
  pairKey: string
  /** a and b are the two request IDs, in ascending order. */
  a: string
  b: string
  kind: 'overlap' | 'keepBoth'
  survivorId?: string
  decidedAt: string
  /** Requests that started counting because of this decision; undo takes that back. */
  approved: string[]
}

export interface Entry {
  request: ReliefRequest
  local: LocalRecord
}

export interface OpenPair {
  key: string
  a: string
  b: string
  /**
   * "match" is the location and population rule. "chain" means `a` was excluded in favour
   * of a request that has since been excluded in favour of `b`, so a person must look again.
   */
  kind: 'match' | 'chain'
  difference: number
}

export interface Review {
  /** Requests that count towards demand. */
  counted: Set<string>
  /** Requests held back until a person settles an open pair. */
  withheld: Set<string>
  /** Excluded request ID → the surviving request ID. */
  excluded: Map<string, string>
  openPairs: OpenPair[]
}

export const OVERLAP_THRESHOLD = 0.1

export const pairKey = (x: string, y: string) => (x < y ? `${x}|${y}` : `${y}|${x}`)

export function populationDifference(a: number, b: number): number {
  return Math.abs(a - b) / Math.max(a, b)
}

export function isPossibleOverlap(a: ReliefRequest, b: ReliefRequest): boolean {
  if (a.id === b.id || normalizeLocation(a.locationName) !== normalizeLocation(b.locationName)) return false
  const max = Math.max(a.affectedPeople, b.affectedPeople)
  // Integer form of |a-b| / max <= 0.10, so 500/450 is not decided by float rounding.
  return max > 0 && Math.abs(a.affectedPeople - b.affectedPeople) * 10 <= max
}

/** Replays decisions in order. Every surviving request is itself never excluded. */
function replay(ids: Set<string>, decisions: readonly Decision[]) {
  const relevant = decisions.filter((d) => ids.has(d.a) && ids.has(d.b))
  const byPair = new Map(relevant.map((d) => [d.pairKey, d]))
  /** Decisions replayed so far. A later one must not influence an earlier step. */
  const applied = new Map<string, Decision>()
  const excluded = new Map<string, string>()
  const chain = new Map<string, { a: string; b: string }>()

  const exclude = (id: string, survivor: string) => {
    const dependents = [...excluded].filter(([, s]) => s === id).map(([x]) => x)
    excluded.set(id, survivor)
    for (const x of dependents) settle(x, survivor)
  }
  /** `id` lost its survivor; decide where it stands against the request that replaced it. */
  const settle = (id: string, root: string) => {
    if (id === root) return
    excluded.delete(id)
    const key = pairKey(id, root)
    const prior = applied.get(key)
    if (prior?.kind === 'overlap') exclude(id, root)
    else if (!prior) chain.set(key, { a: id, b: root })
  }

  for (const d of relevant) {
    applied.set(d.pairKey, d)
    if (d.kind !== 'overlap' || !d.survivorId) continue
    const loser = d.survivorId === d.a ? d.b : d.a
    const root = excluded.get(d.survivorId) ?? d.survivorId
    if (root === loser) continue
    if (root === d.survivorId) exclude(loser, root)
    else settle(loser, root)
  }

  for (const [key, { a, b }] of chain) {
    if (byPair.has(key) || excluded.has(a) || excluded.has(b)) chain.delete(key)
  }
  return { byPair, excluded, chain }
}

export function deriveReview(entries: readonly Entry[], decisions: readonly Decision[]): Review {
  const active = entries.filter((e) => e.local.consolidatedAt && !e.local.archivedAt)
  const byId = new Map(active.map((e) => [e.request.id, e]))
  const { byPair, excluded, chain } = replay(new Set(byId.keys()), decisions)

  const openPairs: OpenPair[] = []
  const withheld = new Set<string>()
  const standing = active.filter((e) => !excluded.has(e.request.id))

  for (const [key, { a, b }] of chain) {
    const difference = populationDifference(byId.get(a)!.request.affectedPeople, byId.get(b)!.request.affectedPeople)
    openPairs.push({ key, a, b, kind: 'chain', difference })
    withheld.add(a)
  }

  // Only requests at the same place can match, so compare within each place.
  const places = new Map<string, Entry[]>()
  for (const e of standing) {
    const place = normalizeLocation(e.request.locationName)
    places.set(place, [...(places.get(place) ?? []), e])
  }
  for (const group of places.values()) {
    group.sort((x, y) => approvalOrder(x) - approvalOrder(y) || (x.request.id < y.request.id ? -1 : 1))
    group.forEach((first, i) => {
      for (const second of group.slice(i + 1)) {
        const key = pairKey(first.request.id, second.request.id)
        if (byPair.has(key) || chain.has(key) || !isPossibleOverlap(first.request, second.request)) continue
        openPairs.push({
          key,
          a: first.request.id,
          b: second.request.id,
          kind: 'match',
          difference: populationDifference(first.request.affectedPeople, second.request.affectedPeople),
        })
        // An already approved request keeps counting; the newcomer waits.
        withheld.add(second.request.id)
        if (!first.local.approvedAt) withheld.add(first.request.id)
      }
    })
  }

  openPairs.sort((x, y) => (x.key < y.key ? -1 : 1))
  const counted = new Set(standing.map((e) => e.request.id).filter((id) => !withheld.has(id)))
  return { counted, withheld, excluded, openPairs }
}

const approvalOrder = (e: Entry) =>
  e.local.approvedAt ? Date.parse(e.local.approvedAt) : Number.MAX_SAFE_INTEGER

export type RecordState = ReliefRequest['status'] | 'excluded' | 'archived'

export function recordState(entry: Entry, review: Review): RecordState {
  const id = entry.request.id
  if (entry.local.archivedAt) return 'archived'
  if (review.excluded.has(id)) return 'excluded'
  if (review.withheld.has(id)) return 'review'
  if (review.counted.has(id)) return 'confirmed'
  return entry.request.status === 'imported' ? 'imported' : 'pending'
}

/** Only drafts nobody else can have seen may change. */
export function isEditable({ local }: Entry): boolean {
  return local.origin === 'created' && !local.sharedAt && !local.archivedAt && !local.consolidatedAt
}
