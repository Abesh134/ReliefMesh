import { RESOURCES, type ResourceKey } from '../../domain/request.ts'
import type { Entry } from '../../domain/review.ts'
import { formatNumber, formatTime } from '../../ui/format.ts'
import { StatusLabel, UrgencyLabel } from '../../ui/Status.tsx'
import type { Plan } from './usePlan.ts'

export function DemandLedger({ plan }: { plan: Plan }) {
  const counts = (e: Entry) => plan.review.counted.has(e.request.id)

  return (
    <section aria-labelledby="demand-title">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 border-b-2 border-ink">
        <h2 id="demand-title" className="text-lg font-semibold">
          Demand ledger
        </h2>
        <p className="text-sm text-muted">Allocated of requested</p>
      </div>
      {plan.active.length === 0 ? (
        <p className="border-b border-rule py-6 text-muted">No requests on this phone yet.</p>
      ) : (
        <>
          <table className="hidden w-full text-[15px] md:table">
            <thead>
              <tr className="border-b border-rule text-left text-sm text-muted">
                <th scope="col" className="py-2 pr-3 font-medium">
                  Request
                </th>
                <th scope="col" className="px-3 text-right font-medium">
                  People
                </th>
                {RESOURCES.map(({ key, label }) => (
                  <th key={key} scope="col" className="px-3 text-right font-medium whitespace-nowrap">
                    <span className="desk:hidden">{label.split(' ')[key === 'shelterKits' ? 1 : 0]?.replace(/^k/, 'K')}</span>
                    <span className="hidden desk:inline">{label}</span>
                  </th>
                ))}
                <th scope="col" className="px-3 font-medium">
                  Urgency
                </th>
                <th scope="col" className="hidden px-3 font-medium desk:table-cell">
                  Recorded
                </th>
                <th scope="col" className="pl-3 font-medium">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {plan.active.map((e) => (
                <tr key={e.request.id} className="border-b border-rule align-middle">
                  <th scope="row" className="min-w-32 py-1 pr-3 text-left font-semibold">
                    <a
                      href={`#/request/${e.request.id}`}
                      className="inline-flex min-h-11 items-center underline decoration-rule underline-offset-4 hover:decoration-ink"
                    >
                      <span>
                        {e.request.locationName}
                        <span className="ml-2 text-sm font-normal whitespace-nowrap text-muted">{e.local.label}</span>
                      </span>
                    </a>
                  </th>
                  <td className="px-3 text-right">{formatNumber(e.request.affectedPeople)}</td>
                  {RESOURCES.map(({ key }) => (
                    <td key={key} className="px-3 text-right whitespace-nowrap">
                      <Amount plan={plan} entry={e} resource={key} />
                    </td>
                  ))}
                  <td className="px-3">
                    <UrgencyLabel urgency={e.request.urgency} />
                  </td>
                  <td className="hidden px-3 whitespace-nowrap text-muted desk:table-cell">
                    {formatTime(e.request.createdAt)}
                  </td>
                  <td className="pl-3">
                    <StatusLabel state={plan.stateOf(e)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="md:hidden">
            {plan.active.map((e) => (
              <li key={e.request.id} className="border-b border-rule py-3">
                <a href={`#/request/${e.request.id}`} className="flex min-h-11 items-center justify-between gap-3">
                  <span className="font-semibold">
                    {e.request.locationName}
                    <span className="ml-2 text-sm font-normal whitespace-nowrap text-muted">{e.local.label}</span>
                  </span>
                  <StatusLabel state={plan.stateOf(e)} />
                </a>
                <dl className="mt-1 grid grid-cols-3 gap-2 text-[15px]">
                  {RESOURCES.map(({ key, label }) => (
                    <div key={key}>
                      <dt className="text-sm text-muted">{label}</dt>
                      <dd>
                        <Amount plan={plan} entry={e} resource={key} />
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-muted">
                  {formatNumber(e.request.affectedPeople)} people
                  <UrgencyLabel urgency={e.request.urgency} />
                  {formatTime(e.request.createdAt)}
                </p>
              </li>
            ))}
          </ul>
          {!plan.active.every(counts) && (
            <p className="mt-2 text-sm text-muted">
              Requests without an allocated figure are not counted. They are waiting for sync or review, or were
              confirmed as an overlap.
            </p>
          )}
        </>
      )}
    </section>
  )
}

function Amount({ plan, entry, resource }: { plan: Plan; entry: Entry; resource: ResourceKey }) {
  const asked = formatNumber(entry.request.resources[resource])
  const given = plan.allocation[resource].byRequest[entry.request.id]
  if (given === undefined) return <span className="text-muted">{asked}</span>
  return (
    <>
      <strong className="font-semibold">{formatNumber(given)}</strong>
      <span className="text-muted"> of {asked}</span>
    </>
  )
}
