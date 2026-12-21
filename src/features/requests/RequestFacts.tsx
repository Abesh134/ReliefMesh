import { RESOURCES, type PortableRequest } from '../../domain/request.ts'
import { formatNumber, formatTimeLong } from '../../ui/format.ts'
import { UrgencyLabel } from '../../ui/Status.tsx'

/** The quantities of one request, set out like a receipt. */
export function RequestFacts({ request }: { request: PortableRequest }) {
  return (
    <dl className="text-[15px]">
      <Line term="People" value={formatNumber(request.affectedPeople)} strong />
      {RESOURCES.map(({ key, label }) => (
        <Line key={key} term={label} value={formatNumber(request.resources[key])} strong />
      ))}
      <div className="flex items-center justify-between gap-4 border-b border-rule py-2.5">
        <dt className="text-muted">Urgency</dt>
        <dd>
          <UrgencyLabel urgency={request.urgency} />
        </dd>
      </div>
      <Line term="Recorded" value={formatTimeLong(request.createdAt)} />
    </dl>
  )
}

function Line({ term, value, strong }: { term: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-rule py-2.5">
      <dt className="shrink-0 text-muted">{term}</dt>
      <dd className={`text-right ${strong ? 'text-lg font-semibold' : ''}`}>{value}</dd>
    </div>
  )
}
