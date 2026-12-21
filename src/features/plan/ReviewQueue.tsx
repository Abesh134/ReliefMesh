import { ChevronLeft, ChevronRight, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { useRegister } from '../../app/registerContext.ts'
import { decidePair, undoDecision } from '../../db/repository.ts'
import { RESOURCES } from '../../domain/request.ts'
import { OVERLAP_THRESHOLD, type Entry, type OpenPair } from '../../domain/review.ts'
import { Button } from '../../ui/Button.tsx'
import { describeStorageError } from '../../ui/errors.ts'
import { flash } from '../../ui/flash.tsx'
import { formatNumber, formatTime, plural } from '../../ui/format.ts'
import { Notice } from '../../ui/Notice.tsx'
import { UrgencyLabel } from '../../ui/Status.tsx'
import type { Plan } from './usePlan.ts'

const ORIGINS = { created: 'This phone', imported: 'QR import', exercise: 'Exercise' }

export function ReviewQueue({ plan }: { plan: Plan }) {
  const { db, snapshot } = useRegister()
  const [index, setIndex] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const { openPairs, withheld } = plan.review
  const position = Math.min(index, Math.max(0, openPairs.length - 1))
  const pair = openPairs[position]

  const undo = async (seq: number, text: string) => {
    setError(null)
    try {
      await undoDecision(db, seq)
      flash(text)
    } catch (e) {
      setError(describeStorageError(e))
    }
  }

  const settled = [...snapshot.decisions].reverse().flatMap((d) => {
    const [a, b] = [plan.byId.get(d.a), plan.byId.get(d.b)]
    return a && b && d.seq !== undefined ? [{ ...d, seq: d.seq, first: a, second: b }] : []
  })

  return (
    <section aria-labelledby="review-title">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 border-b-2 border-ink">
        <h2 id="review-title" className="text-lg font-semibold">
          Review queue
          <span className="block pb-1 text-base font-normal text-muted sm:ml-2 sm:inline">
            {openPairs.length === 0
              ? 'Nothing to review'
              : `${plural(openPairs.length, 'pair')}, ${plural(withheld.size, 'request')} held back from totals`}
          </span>
        </h2>
        {openPairs.length > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous pair"
              className="grid size-11 place-items-center rounded-md hover:bg-action-wash disabled:text-edge"
              disabled={position === 0}
              onClick={() => setIndex(position - 1)}
            >
              <ChevronLeft size={20} aria-hidden />
            </button>
            <span className="text-sm">
              {position + 1} of {openPairs.length}
            </span>
            <button
              type="button"
              aria-label="Next pair"
              className="grid size-11 place-items-center rounded-md hover:bg-action-wash disabled:text-edge"
              disabled={position === openPairs.length - 1}
              onClick={() => setIndex(position + 1)}
            >
              <ChevronRight size={20} aria-hidden />
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="mt-3">
          <Notice tone="alert" title="That did not work">
            {error}
          </Notice>
        </div>
      )}

      {pair && <PairReview key={pair.key} pair={pair} plan={plan} />}

      {settled.length > 0 && (
        <ul aria-label="Settled pairs">
          {settled.map((d) => {
            const survivor = d.survivorId === d.a ? d.first : d.second
            const loser = d.survivorId === d.a ? d.second : d.first
            const text =
              d.kind === 'keepBoth'
                ? `Kept both ${d.first.local.label} and ${d.second.local.label} as separate needs`
                : `Kept ${survivor.local.label}. ${loser.local.label} is the same need and is not counted`
            return (
              <li
                key={d.seq}
                className="flex min-h-13 items-center justify-between gap-4 border-b border-rule py-1 text-[15px]"
              >
                <span>
                  {text}
                  <span className="text-muted"> · {formatTime(d.decidedAt)}</span>
                </span>
                <button
                  type="button"
                  aria-label={`Undo: ${text}`}
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 font-medium text-action underline underline-offset-4"
                  onClick={() => undo(d.seq, 'Decision undone. The pair is back in review.')}
                >
                  <Undo2 size={16} aria-hidden />
                  Undo
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function PairReview({ pair, plan }: { pair: OpenPair; plan: Plan }) {
  const { db } = useRegister()
  const [keep, setKeep] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const sides = [pair.a, pair.b]
    .map((id) => plan.byId.get(id))
    .filter((e): e is Entry => !!e)
    .sort((a, b) => a.local.label.localeCompare(b.local.label, 'en', { numeric: true }))
  const [left, right] = sides
  if (!left || !right) return null

  const settle = async (choice: { kind: 'keepBoth' } | { kind: 'overlap'; survivorId: string }) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await decidePair(db, pair.a, pair.b, choice)
      flash(choice.kind === 'keepBoth' ? 'Both requests now count' : 'Overlap confirmed. One request counts.')
    } catch (e) {
      setError(describeStorageError(e))
      setBusy(false)
    }
  }

  const percent = `${(pair.difference * 100).toFixed(1).replace(/\.0$/, '')}%`
  const people =
    pair.difference === 0 ? 'both report the same number of people' : `the people counts differ by ${percent}`
  const replaced = plan.byId.get(pair.a)
  const replacement = plan.byId.get(pair.b)
  const rows: { term: string; cell: (e: Entry) => React.ReactNode; strong?: boolean }[] = [
    { term: 'Location', cell: (e) => e.request.locationName },
    { term: 'People', cell: (e) => formatNumber(e.request.affectedPeople), strong: true },
    ...RESOURCES.map(({ key, label }) => ({
      term: label,
      cell: (e: Entry) => formatNumber(e.request.resources[key]),
      strong: true,
    })),
    { term: 'Urgency', cell: (e) => <UrgencyLabel urgency={e.request.urgency} /> },
    { term: 'Recorded', cell: (e) => formatTime(e.request.createdAt) },
    { term: 'Came from', cell: (e) => ORIGINS[e.local.origin] },
  ]

  return (
    <div className="mt-4 rounded-lg border border-review/40 bg-review-wash p-4 desk:grid desk:grid-cols-[minmax(0,1fr)_20rem] desk:gap-8 desk:p-5">
      <div className="min-w-0">
        <table className="w-full table-fixed text-[15px]">
          <caption className="sr-only">Two requests that may describe the same need</caption>
          <colgroup>
            <col className="w-[31%]" />
            <col />
            <col />
          </colgroup>
          <thead>
            <tr>
              <td className="pr-2 align-bottom text-sm text-muted">Keep which one?</td>
              {sides.map((e) => (
                <th key={e.request.id} scope="col" className="px-1 pb-2 text-left font-normal">
                  <label className="flex min-h-12 items-center gap-2 rounded-md border border-edge bg-white px-2 font-semibold whitespace-nowrap sm:px-3 has-checked:border-action has-checked:bg-action has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-action">
                    <input
                      type="radio"
                      name={`keep-${pair.key}`}
                      className="size-4 shrink-0 accent-white"
                      checked={keep === e.request.id}
                      onChange={() => setKeep(e.request.id)}
                    />
                    {e.local.label}
                  </label>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ term, cell, strong }) => (
              <tr key={term} className="border-t border-review/20">
                <th scope="row" className="py-1.5 pr-2 text-left align-top font-normal text-muted">
                  {term}
                </th>
                {sides.map((e) => (
                  <td key={e.request.id} className={`px-1 py-1.5 pl-4 align-top ${strong ? 'font-semibold' : ''}`}>
                    {cell(e)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-col desk:mt-0">
        <h3 className="font-semibold">
          {pair.kind === 'match' ? 'Could be the same need, reported twice' : 'Needs another look'}
        </h3>
        <p className="mt-1 text-[15px]">
          {pair.kind === 'match'
            ? `Same location, and ${people}. Counts within ${OVERLAP_THRESHOLD * 100}% are always checked by a person.`
            : `${replaced?.local.label} was set aside for a request that was itself replaced by ${replacement?.local.label}. Here ${people}. Decide whether these two are the same need.`}
        </p>
        <p className="mt-2 text-[15px]">
          {plan.review.withheld.has(pair.a) && plan.review.withheld.has(pair.b)
            ? 'Neither is counted until you decide.'
            : `${(plan.review.withheld.has(pair.a) ? replaced : replacement)?.local.label} is not counted until you decide.`}
        </p>
        {error && (
          <p role="alert" className="mt-3 text-[15px] font-medium text-alert">
            {error}
          </p>
        )}
        <div className="mt-auto flex flex-col gap-2 pt-4">
          <Button
            disabled={!keep || busy}
            onClick={() => {
              if (keep) void settle({ kind: 'overlap', survivorId: keep })
            }}
          >
            Confirm overlap
          </Button>
          <p className="text-sm text-muted">
            {keep
              ? `${plan.byId.get(keep)?.local.label} will count. The other stays on this phone but is not counted.`
              : 'Choose which request to keep first.'}
          </p>
          <Button kind="secondary" disabled={busy} onClick={() => settle({ kind: 'keepBoth' })}>
            Keep both
          </Button>
        </div>
      </div>
    </div>
  )
}
