import { RESOURCES, type ResourceKey, type Resources } from './request.ts'

export interface Demand {
  id: string
  resources: Resources
}

export interface ResourcePlan {
  stock: number
  demand: number
  allocated: number
  shortage: number
  leftover: number
  /** Share of demand met, 0 to 1. Null when nobody has asked for this item. */
  coverage: number | null
  byRequest: Record<string, number>
}

export type Allocation = Record<ResourceKey, ResourcePlan>

/**
 * Largest-remainder split of min(stock, demand). BigInt keeps the products exact for
 * any safe integer; ties go to the lower ID so every device gets the same answer.
 */
export function allocateResource(stock: number, demands: readonly { id: string; amount: number }[]): ResourcePlan {
  for (const n of [stock, ...demands.map((d) => d.amount)]) {
    if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('Quantities must be whole and not negative.')
  }
  const demand = demands.reduce((sum, d) => sum + d.amount, 0)
  if (!Number.isSafeInteger(demand)) throw new RangeError('Total demand is too large.')
  const allocated = Math.min(stock, demand)
  const byRequest: Record<string, number> = {}

  if (demand > 0) {
    const shares = demands.map(({ id, amount }) => {
      const product = BigInt(allocated) * BigInt(amount)
      return { id, quota: Number(product / BigInt(demand)), remainder: product % BigInt(demand) }
    })
    let left = allocated - shares.reduce((sum, s) => sum + s.quota, 0)
    shares.sort((a, b) =>
      a.remainder !== b.remainder ? (a.remainder > b.remainder ? -1 : 1) : a.id < b.id ? -1 : 1,
    )
    for (const share of shares) {
      byRequest[share.id] = share.quota + (left > 0 ? 1 : 0)
      if (left > 0) left -= 1
    }
  } else {
    for (const { id } of demands) byRequest[id] = 0
  }

  return {
    stock,
    demand,
    allocated,
    shortage: demand - allocated,
    leftover: stock - allocated,
    coverage: demand > 0 ? allocated / demand : null,
    byRequest,
  }
}

export function allocate(stock: Resources, demands: readonly Demand[]): Allocation {
  return Object.fromEntries(
    RESOURCES.map(({ key }) => [
      key,
      allocateResource(stock[key], demands.map((d) => ({ id: d.id, amount: d.resources[key] }))),
    ]),
  ) as Allocation
}

/** Identifies the exact inputs of a plan, so a saved draft can be recognised as out of date. */
export function planFingerprint(stock: Resources, demands: readonly Demand[]): string {
  const amounts = (r: Resources) => RESOURCES.map(({ key }) => r[key])
  return JSON.stringify([
    amounts(stock),
    demands.map((d) => [d.id, ...amounts(d.resources)]).sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1)),
  ])
}
