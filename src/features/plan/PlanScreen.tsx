import { RefreshCw, Save } from 'lucide-react'
import { useState } from 'react'
import { useRegister } from '../../app/registerContext.ts'
import { savePlanDraft, simulateSync } from '../../db/repository.ts'
import { RESOURCES, type ResourceKey } from '../../domain/request.ts'
import { Button } from '../../ui/Button.tsx'
import { describeStorageError } from '../../ui/errors.ts'
import { flash } from '../../ui/flash.tsx'
import { formatNumber, formatTime, plural } from '../../ui/format.ts'
import { Notice } from '../../ui/Notice.tsx'
import { AllocationChart } from './AllocationChart.tsx'
import { DemandLedger } from './DemandLedger.tsx'
import { ReviewQueue } from './ReviewQueue.tsx'
import { StockEditor } from './StockEditor.tsx'
import { usePlan } from './usePlan.ts'

export default function PlanScreen() {
  const { db, snapshot, register } = useRegister()
  const plan = usePlan()
  const [resource, setResource] = useState<ResourceKey>('foodPackets')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async (action: () => Promise<string>) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      flash(await action())
    } catch (e) {
      setError(describeStorageError(e))
    } finally {
      setBusy(false)
    }
  }

  const reviewing = plan.review.openPairs.length > 0
  const draft = snapshot.plan

  return (
    <div className="mx-auto max-w-[80rem]">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h1 className="text-[28px] leading-tight font-semibold">Supply plan</h1>
          <p className="mt-1 text-muted">
            Feni · Flood exercise
            {register === 'exercise' && ' · Fictional demo register'}
          </p>
          <p className="mt-2">
            <strong className="font-semibold">{plural(plan.shelters.length, 'shelter')}</strong>,{' '}
            {formatNumber(plan.people)} reported people counted
            {plan.review.withheld.size > 0 && `, ${plural(plan.review.withheld.size, 'request')} awaiting review`}
          </p>
        </div>
        <div className="w-full sm:w-auto sm:text-right">
          <Button
            kind={plan.waiting > 0 && !reviewing ? 'primary' : 'secondary'}
            icon={RefreshCw}
            disabled={busy}
            className="w-full sm:w-auto"
            onClick={() =>
              run(async () => {
                const r = await simulateSync(db)
                if (r.taken === 0) return 'Nothing new to consolidate on this phone'
                return `Simulated: ${plural(r.taken, 'request')} consolidated, ${formatNumber(r.withheld)} held for review`
              })
            }
          >
            Simulate sync
          </Button>
          <p className="mt-1.5 text-sm text-muted">
            Simulation · No server connected
            <br />
            {plan.waiting > 0
              ? `${plural(plan.waiting, 'request')} on this phone not consolidated yet`
              : snapshot.lastSimulatedAt
                ? `Last run ${formatTime(snapshot.lastSimulatedAt)}`
                : 'Not run yet'}
          </p>
        </div>
      </div>

      {error && (
        <div className="mt-4">
          <Notice tone="alert" title="That did not work">
            {error}
          </Notice>
        </div>
      )}

      <div className="mt-6">
        <ReviewQueue plan={plan} />
      </div>

      {/* Reading order on a phone is review, stock, chart, ledger. On a desk the chart leads. */}
      <div className="mt-8 grid gap-8 desk:grid-cols-[minmax(0,1fr)_22rem] desk:gap-10">
        <div className="desk:order-2">
          <StockEditor plan={plan} />
        </div>
        <section aria-labelledby="allocation-title" className="min-w-0 desk:order-1">
          <div className="flex min-h-11 items-center border-b-2 border-ink">
            <h2 id="allocation-title" className="text-lg font-semibold">
              Allocation by shelter
            </h2>
          </div>
          <div role="group" aria-label="Item shown in the chart" className="mt-3 mb-5 flex gap-2">
            {RESOURCES.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                aria-pressed={resource === key}
                onClick={() => setResource(key)}
                className="min-h-11 flex-1 rounded-md border border-edge bg-white px-2 text-[15px] leading-tight font-medium aria-pressed:border-action aria-pressed:bg-action-wash aria-pressed:font-semibold aria-pressed:text-action-deep sm:flex-none sm:px-4"
              >
                {label}
              </button>
            ))}
          </div>
          <AllocationChart shelters={plan.shelters} resource={resource} plan={plan.allocation[resource]} />

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule pt-4">
            <Button
              kind="secondary"
              icon={Save}
              disabled={busy || !plan.hasDemand || !snapshot.stock || (!!draft && plan.planIsCurrent)}
              onClick={() =>
                run(async () => {
                  await savePlanDraft(db)
                  return 'Plan draft saved locally'
                })
              }
            >
              Save plan draft
            </Button>
            <p role="status" className={`text-sm ${draft && !plan.planIsCurrent ? 'font-medium text-review' : 'text-muted'}`}>
              {!draft
                ? 'No draft saved.'
                : plan.planIsCurrent
                  ? `Draft saved locally ${formatTime(draft.savedAt)}. It matches these figures.`
                  : `The draft from ${formatTime(draft.savedAt)} is out of date. Requests or stock have changed.`}
            </p>
          </div>
          <p className="mt-3 max-w-prose text-sm text-muted">
            Each item is shared in proportion to confirmed requests, rounded to whole units. Urgency does not change the
            split. This is a demonstration, not humanitarian triage. People should review it before acting.
          </p>
        </section>
      </div>

      <div className="mt-8">
        <DemandLedger plan={plan} />
      </div>
    </div>
  )
}
