import { describe, expect, it } from 'vitest'
import { allocate, allocateResource, planFingerprint } from '../../src/domain/allocation.ts'

const abc = [
  { id: 'a', amount: 500 },
  { id: 'b', amount: 300 },
  { id: 'c', amount: 200 },
]

describe('allocateResource', () => {
  it.each([
    [600, { a: 300, b: 180, c: 120 }, 400, 0],
    [800, { a: 400, b: 240, c: 160 }, 200, 0],
    [0, { a: 0, b: 0, c: 0 }, 1000, 0],
    [1500, { a: 500, b: 300, c: 200 }, 0, 500],
  ])('stock %i', (stock, byRequest, shortage, leftover) => {
    expect(allocateResource(stock, abc)).toMatchObject({ byRequest, shortage, leftover })
  })

  it('gives spare units to the largest remainders, then the lowest ID', () => {
    const equal = ['c', 'a', 'b'].map((id) => ({ id, amount: 1 }))
    expect(allocateResource(2, equal).byRequest).toEqual({ a: 1, b: 1, c: 0 })
    // Quotas 1.5, 0.9 and 0.6: b then c hold the largest remainders.
    expect(
      allocateResource(3, [
        { id: 'a', amount: 5 },
        { id: 'b', amount: 3 },
        { id: 'c', amount: 2 },
      ]).byRequest,
    ).toEqual({ a: 1, b: 1, c: 1 })
  })

  it('has no coverage figure without demand', () => {
    expect(allocateResource(10, [])).toMatchObject({ coverage: null, leftover: 10, shortage: 0 })
    expect(allocateResource(10, [{ id: 'a', amount: 0 }])).toMatchObject({ coverage: null, byRequest: { a: 0 } })
  })

  it.each([-1, 1.5, NaN, Infinity])('refuses stock of %s', (n) => {
    expect(() => allocateResource(n, abc)).toThrow(RangeError)
  })

  it('conserves stock and never over-allocates, for 2,000 random cases', () => {
    let seed = 7
    const rand = (max: number) => (seed = (seed * 48271) % 2147483647) % max
    for (let i = 0; i < 2000; i++) {
      const demands = Array.from({ length: 1 + rand(8) }, (_, j) => ({ id: `r${j}`, amount: rand(1_000_001) }))
      const stock = rand(4_000_000)
      const plan = allocateResource(stock, demands)
      const given = Object.values(plan.byRequest)
      expect(given.reduce((a, b) => a + b, 0)).toBe(Math.min(stock, plan.demand))
      expect(plan.allocated + plan.leftover).toBe(stock)
      for (const d of demands) {
        const got = plan.byRequest[d.id]!
        expect(Number.isInteger(got) && got >= 0 && got <= d.amount).toBe(true)
        if (plan.demand) expect(Math.abs(got - (plan.allocated * d.amount) / plan.demand)).toBeLessThan(1)
      }
      expect(allocateResource(stock, [...demands].reverse()).byRequest).toEqual(plan.byRequest)
    }
  })
})

it('treats resources separately and fingerprints exact inputs', () => {
  const demands = [{ id: 'a', resources: { foodPackets: 10, waterBottles: 0, shelterKits: 4 } }]
  const stock = { foodPackets: 5, waterBottles: 9, shelterKits: 4 }
  const plan = allocate(stock, demands)
  expect([plan.foodPackets.shortage, plan.waterBottles.leftover, plan.shelterKits.coverage]).toEqual([5, 9, 1])
  expect(planFingerprint(stock, demands)).not.toBe(planFingerprint({ ...stock, foodPackets: 6 }, demands))
})
