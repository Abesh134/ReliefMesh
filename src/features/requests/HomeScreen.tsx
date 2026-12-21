import { Plus, ScanLine } from 'lucide-react'
import { useState } from 'react'
import { useRegister, useReview } from '../../app/registerContext.ts'
import type { Entry, RecordState } from '../../domain/review.ts'
import { ButtonLink } from '../../ui/Button.tsx'
import { formatNumber, formatTime, supplySummary } from '../../ui/format.ts'
import { StatusLabel } from '../../ui/Status.tsx'

export function HomeScreen() {
  const { snapshot, register } = useRegister()
  const { stateOf } = useReview()
  const [showArchived, setShowArchived] = useState(false)

  const archived = snapshot.entries.filter((e) => e.local.archivedAt)
  const active = snapshot.entries.filter((e) => !e.local.archivedAt)
  const shown = showArchived && archived.length > 0 ? archived : active

  return (
    <div className="mx-auto max-w-5xl">
      <div className="desk:flex desk:items-end desk:justify-between desk:gap-8">
        <div>
          <h1 className="text-[28px] leading-tight font-semibold">Field requests</h1>
          <p className="mt-1 text-muted">
            Feni · Flood exercise
            {register === 'exercise' && ' · Fictional demo register'}
          </p>
        </div>
        <div className="mt-5 flex gap-3 desk:mt-0">
          <ButtonLink to="/new" icon={Plus} className="min-h-13 flex-[3] text-base desk:min-h-11 desk:flex-none">
            New request
          </ButtonLink>
          <ButtonLink
            to="/scan"
            kind="secondary"
            icon={ScanLine}
            className="min-h-13 flex-[2] text-base desk:min-h-11 desk:flex-none"
          >
            Scan QR
          </ButtonLink>
        </div>
      </div>

      <section aria-labelledby="ledger-title" className="mt-8">
        <div className="flex min-h-11 items-center justify-between gap-4 border-b-2 border-ink">
          <h2 id="ledger-title" className="font-semibold">
            {shown === archived ? 'Archived' : 'On this phone'}
            <span className="ml-2 font-normal text-muted">{formatNumber(shown.length)}</span>
          </h2>
          {archived.length > 0 && (
            <button
              type="button"
              className="min-h-11 text-[15px] font-medium text-action underline underline-offset-4"
              onClick={() => setShowArchived((v) => !v)}
            >
              {shown === archived ? 'Show active' : `Show archived (${archived.length})`}
            </button>
          )}
        </div>
        {shown.length === 0 ? (
          <div className="border-b border-rule py-10">
            <p className="font-medium">No requests on this phone yet.</p>
            <p className="mt-1 max-w-prose text-muted">
              Record a shelter’s needs, or scan a request from another volunteer’s phone. Both work without internet.
            </p>
          </div>
        ) : (
          <ul>
            {shown.map((entry) => (
              <LedgerRow key={entry.request.id} entry={entry} state={stateOf(entry)} />
            ))}
          </ul>
        )}
      </section>

      <p className="mt-6">
        <a
          href="#/setup"
          className="inline-flex min-h-11 items-center font-medium text-action underline underline-offset-4"
        >
          Exercise setup and this phone
        </a>
      </p>
    </div>
  )
}

function LedgerRow({ entry: { request, local }, state }: { entry: Entry; state: RecordState }) {
  return (
    <li className="border-b border-rule">
      <a
        href={`#/request/${request.id}`}
        className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 py-3.5 hover:bg-white md:grid-cols-[5rem_minmax(0,1.4fr)_minmax(0,1.6fr)_7.5rem_11rem] md:items-center md:px-2"
      >
        <span className="order-1 text-sm text-muted md:text-[15px]">{local.label}</span>
        <span className="order-2 text-right text-sm text-muted md:order-4 md:text-left">
          {formatTime(request.createdAt)}
        </span>
        <span className="order-3 col-span-2 text-[17px] leading-snug font-semibold md:order-2 md:col-span-1 md:text-base">
          {request.locationName}
        </span>
        <span className="order-4 col-span-2 text-[15px] md:order-3 md:col-span-1">
          {formatNumber(request.affectedPeople)} people
          <span className="text-muted"> · {supplySummary(request.resources)}</span>
        </span>
        <span className="order-5 col-span-2 md:col-span-1">
          <StatusLabel state={state} />
        </span>
      </a>
    </li>
  )
}
