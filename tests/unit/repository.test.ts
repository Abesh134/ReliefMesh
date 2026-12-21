import { describe, expect, it } from 'vitest'
import type { ReliefDatabase } from '../../src/db/database.ts'
import { getInstallationId } from '../../src/db/ids.ts'
import {
  archiveRequest,
  createRequest,
  decidePair,
  importRequest,
  loadSnapshot,
  markShared,
  restoreRequest,
  savePlanDraft,
  saveStock,
  simulateSync,
  undoDecision,
  updateDraft,
} from '../../src/db/repository.ts'
import { EXERCISE_REPORTS, loadExercise } from '../../src/demo/exercise.ts'
import { planFingerprint } from '../../src/domain/allocation.ts'
import { normalizeLocation, toPortable } from '../../src/domain/request.ts'
import { deriveReview, isPossibleOverlap, recordState } from '../../src/domain/review.ts'
import type { ReliefRequest } from '../../src/types.ts'
import { freshDb, portable, uuid } from './helpers.ts'

const content = {
  shelterId: 'FENI-A',
  locationName: 'Feni Shelter A',
  affectedPeople: 500,
  resources: { foodPackets: 500, waterBottles: 1000, shelterKits: 50 },
  urgency: 'critical' as const,
}

async function view(db: ReliefDatabase) {
  const snap = await loadSnapshot(db)
  const review = deriveReview(snap.entries, snap.decisions)
  const states = Object.fromEntries(snap.entries.map((e) => [e.request.id, recordState(e, review)]))
  const counted = snap.entries.filter((e) => review.counted.has(e.request.id)).map((e) => e.request)
  const food = counted.reduce((sum, r) => sum + r.resources.foodPackets, 0)
  return { ...snap, review, states, counted, food }
}

describe('saving', () => {
  it('ignores a repeated submit', async () => {
    const db = freshDb()
    await Promise.all([1, 2, 3].map(() => createRequest(db, uuid(1), uuid(99), content)))
    const { entries } = await view(db)
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ local: { label: 'RM-001' }, request: { status: 'pending', schemaVersion: 1 } })
  })

  it('writes nothing when any part of a save fails', async () => {
    const db = freshDb()
    await db.records.add({ requestId: uuid(1), label: 'RM-X', origin: 'created', savedAt: '' })
    await expect(createRequest(db, uuid(1), uuid(99), content)).rejects.toThrow()
    expect(await db.requests.count()).toBe(0)
    expect(await db.meta.get('nextLabel')).toBeUndefined()
  })

  it('edits drafts until they are shared, then keeps the original', async () => {
    const db = freshDb()
    await createRequest(db, uuid(1), uuid(99), { ...content, notes: 'gate' })
    await updateDraft(db, uuid(1), { ...content, affectedPeople: 510 })
    expect(await db.requests.get(uuid(1))).toMatchObject({ affectedPeople: 510 })
    expect((await db.requests.get(uuid(1)))?.notes).toBeUndefined()
    await markShared(db, uuid(1))
    await expect(updateDraft(db, uuid(1), content)).rejects.toThrow(/no longer be edited/)
    expect(await db.requests.get(uuid(1))).toMatchObject({ affectedPeople: 510 })
  })

  it('keeps one installation ID', async () => {
    const db = freshDb()
    const ids = await Promise.all([getInstallationId(db), getInstallationId(db)])
    expect(ids[0]).toBe(ids[1])
  })
})

describe('importing', () => {
  it('adds a record once, even for simultaneous scans', async () => {
    const db = freshDb()
    const results = await Promise.all([1, 2, 3].map(() => importRequest(db, portable(1))))
    expect(results.map((r) => r.outcome).sort()).toEqual(['duplicate', 'duplicate', 'imported'])
    expect(await db.requests.count()).toBe(1)
    expect((await db.requests.get(uuid(1)))?.status).toBe('imported')
  })

  it('keeps the original when the same ID carries different data', async () => {
    const db = freshDb()
    await importRequest(db, portable(1))
    const before = await db.requests.toArray()
    expect((await importRequest(db, portable(1, { affectedPeople: 900 }))).outcome).toBe('conflict')
    expect(await db.requests.toArray()).toEqual(before)
    expect(await db.conflicts.count()).toBe(1)
  })

  it('returns a request to its author as already present', async () => {
    const db = freshDb()
    const { request } = await createRequest(db, uuid(1), uuid(99), { ...content, notes: 'local only' })
    expect((await importRequest(db, toPortable(request))).outcome).toBe('duplicate')
    expect((await db.requests.get(uuid(1)))?.notes).toBe('local only')
  })
})

describe('overlap rule', () => {
  const at = (affectedPeople: number, locationName = 'Feni Shelter A') =>
    ({ ...portable(affectedPeople), affectedPeople, locationName }) as ReliefRequest
  it.each([
    [500, 450, true],
    [500, 449, false],
    [450, 500, true],
    [10, 9, true],
    [1, 2, false],
  ])('%i and %i people → %s', (a, b, expected) => expect(isPossibleOverlap(at(a), at(b))).toBe(expected))

  it('ignores case, width and spacing but not meaning', () => {
    expect(normalizeLocation('  ＦＥＮＩ   shelter\tA ')).toBe('feni shelter a')
    expect(normalizeLocation('ফেনী  কেন্দ্র ১')).toBe('ফেনী কেন্দ্র ১')
    expect(isPossibleOverlap(at(500), at(501, 'Feni Shelter B'))).toBe(false)
    expect(normalizeLocation('কলা')).not.toBe(normalizeLocation('কল'))
  })
})

describe('review', () => {
  const setup = async (...people: number[]) => {
    const db = freshDb()
    for (const [i, p] of people.entries()) await importRequest(db, portable(i + 1, { affectedPeople: p }))
    await simulateSync(db)
    return db
  }

  it('withholds both sides of a new pair, then counts one or both', async () => {
    const db = await setup(500, 500)
    expect((await view(db)).food).toBe(0)
    await decidePair(db, uuid(1), uuid(2), { kind: 'overlap', survivorId: uuid(2) })
    let v = await view(db)
    expect(v.states).toEqual({ [uuid(1)]: 'excluded', [uuid(2)]: 'confirmed' })
    expect(v.entries).toHaveLength(2)

    await undoDecision(db, v.decisions[0]!.seq!)
    v = await view(db)
    expect([v.food, v.review.openPairs.length]).toEqual([0, 1])

    await decidePair(db, uuid(1), uuid(2), { kind: 'keepBoth' })
    expect((await view(db)).food).toBe(1000)
    await simulateSync(db)
    v = await view(db)
    expect([v.food, v.review.openPairs.length]).toEqual([1000, 0])
    await expect(decidePair(db, uuid(1), uuid(2), { kind: 'keepBoth' })).rejects.toThrow(/settled/)
  })

  it('keeps an approved request counting when a new candidate arrives', async () => {
    const db = await setup(500)
    await importRequest(db, portable(2, { affectedPeople: 480 }))
    expect((await view(db)).states[uuid(2)]).toBe('imported')
    await simulateSync(db)
    expect((await view(db)).states).toEqual({ [uuid(1)]: 'confirmed', [uuid(2)]: 'review' })
    await decidePair(db, uuid(1), uuid(2), { kind: 'overlap', survivorId: uuid(2) })
    await undoDecision(db, 1)
    expect((await view(db)).states).toEqual({ [uuid(1)]: 'confirmed', [uuid(2)]: 'review' })
  })

  it('asks again instead of collapsing a chain: 440 ~ 480 ~ 520 but not 440 ~ 520', async () => {
    const db = await setup(440, 480, 520)
    expect((await view(db)).review.openPairs).toHaveLength(2)
    await decidePair(db, uuid(1), uuid(2), { kind: 'overlap', survivorId: uuid(2) })
    await decidePair(db, uuid(2), uuid(3), { kind: 'overlap', survivorId: uuid(3) })
    let v = await view(db)
    expect(v.states).toEqual({ [uuid(1)]: 'review', [uuid(2)]: 'excluded', [uuid(3)]: 'confirmed' })
    expect(v.review.openPairs).toMatchObject([{ kind: 'chain', a: uuid(1), b: uuid(3) }])
    // The person may prefer the released request over the one that replaced its survivor.
    await decidePair(db, uuid(1), uuid(3), { kind: 'overlap', survivorId: uuid(1) })
    v = await view(db)
    expect(v.states).toEqual({ [uuid(1)]: 'confirmed', [uuid(2)]: 'excluded', [uuid(3)]: 'excluded' })
    expect(v.review.openPairs).toEqual([])
  })

  it('counts the excluded request again when its survivor is archived', async () => {
    const db = await setup(500, 500)
    await decidePair(db, uuid(1), uuid(2), { kind: 'overlap', survivorId: uuid(1) })
    await archiveRequest(db, uuid(1))
    expect((await view(db)).states).toEqual({ [uuid(1)]: 'archived', [uuid(2)]: 'confirmed' })
    await restoreRequest(db, uuid(1))
    expect((await view(db)).states[uuid(1)]).toBe('imported')
    await simulateSync(db)
    expect((await view(db)).states).toEqual({ [uuid(1)]: 'confirmed', [uuid(2)]: 'excluded' })
  })

  it('holds its invariants through random decisions and undos', async () => {
    let seed = 11
    const rand = (max: number) => (seed = (seed * 48271) % 2147483647) % max
    for (let round = 0; round < 12; round++) {
      const db = await setup(...Array.from({ length: 6 }, () => 400 + rand(140)))
      for (let step = 0; step < 14; step++) {
        const v = await view(db)
        const pair = v.review.openPairs[rand(Math.max(1, v.review.openPairs.length))]
        if (pair && rand(4) > 0) {
          await decidePair(db, pair.a, pair.b, rand(3) === 0 ? { kind: 'keepBoth' } : { kind: 'overlap', survivorId: rand(2) ? pair.a : pair.b })
        } else if (v.decisions.length) await undoDecision(db, v.decisions[rand(v.decisions.length)]!.seq!)

        const { review, entries } = await view(db)
        for (const [loser, survivor] of review.excluded) {
          expect(loser).not.toBe(survivor)
          expect(review.excluded.has(survivor)).toBe(false)
        }
        for (const p of review.openPairs) {
          expect(review.counted.has(p.a) && review.counted.has(p.b)).toBe(false)
        }
        expect(review.counted.size + review.withheld.size + review.excluded.size).toBe(entries.length)
        expect(review.excluded.size).toBeLessThan(entries.length)
        if (review.openPairs.length === 0) expect(review.withheld.size).toBe(0)
      }
    }
  })
})

describe('exercise', () => {
  it('reproduces the agreed figures and resets without touching the other register', async () => {
    const own = freshDb()
    await createRequest(own, uuid(50), uuid(99), content)
    const phoneB = freshDb()

    for (let run = 0; run < 2; run++) {
      await loadExercise(phoneB, 'B')
      const incoming = await importRequest(phoneB, portable(1))
      expect(incoming.entry.local.label).toBe('RM-001')
      await simulateSync(phoneB)
      let v = await view(phoneB)
      expect([v.counted.length, v.review.withheld.size]).toEqual([2, 2])
      await decidePair(phoneB, uuid(1), EXERCISE_REPORTS[2]!.request.id, { kind: 'overlap', survivorId: uuid(1) })
      v = await view(phoneB)
      expect(v.counted.map((r) => r.affectedPeople).reduce((a, b) => a + b)).toBe(1000)

      await savePlanDraft(phoneB)
      let { plan } = await view(phoneB)
      expect(Object.values(plan!.allocated.foodPackets).sort()).toEqual([120, 180, 300])
      expect(Object.values(plan!.allocated.waterBottles).reduce((a, b) => a + b)).toBe(1200)
      const stock = { foodPackets: 800, waterBottles: 1200, shelterKits: 60 }
      await saveStock(phoneB, stock)
      expect(plan!.fingerprint).not.toBe(planFingerprint(stock, v.counted))
      await savePlanDraft(phoneB)
      plan = (await view(phoneB)).plan
      expect(Object.values(plan!.allocated.foodPackets).sort()).toEqual([160, 240, 400])
    }

    await loadExercise(phoneB, 'A')
    expect(await view(phoneB)).toMatchObject({ entries: [], decisions: [], stock: null, plan: null })
    expect(await own.requests.count()).toBe(1)
  })

  it('refuses unsafe stock', async () => {
    const bad = { foodPackets: -1, waterBottles: 0, shelterKits: 0 }
    await expect(saveStock(freshDb(), bad)).rejects.toThrow()
  })
})
