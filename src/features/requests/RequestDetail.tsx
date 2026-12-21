import { Archive, ArchiveRestore, Pencil, QrCode } from 'lucide-react'
import { useState } from 'react'
import { useRegister, useReview } from '../../app/registerContext.ts'
import { archiveRequest, dismissConflicts, restoreRequest } from '../../db/repository.ts'
import { isEditable, type Entry } from '../../domain/review.ts'
import { Button, ButtonLink } from '../../ui/Button.tsx'
import { describeStorageError } from '../../ui/errors.ts'
import { flash } from '../../ui/flash.tsx'
import { formatNumber, formatTime, supplySummary } from '../../ui/format.ts'
import { Notice } from '../../ui/Notice.tsx'
import { StatusLabel } from '../../ui/Status.tsx'
import { RequestFacts } from './RequestFacts.tsx'

const ORIGINS = {
  created: 'Recorded on this phone',
  imported: 'Imported from another phone by QR code',
  exercise: 'Loaded with the exercise (fictional)',
}

export function RequestDetail({ entry }: { entry: Entry }) {
  const { request, local } = entry
  const { db, snapshot } = useRegister()
  const { stateOf, review, byId } = useReview()
  const [error, setError] = useState<string | null>(null)
  const editable = isEditable(entry)
  const conflicts = snapshot.conflicts.filter((c) => c.requestId === request.id)
  const survivor = byId.get(review.excluded.get(request.id) ?? '')

  const run = async (action: () => Promise<unknown>, done: string) => {
    setError(null)
    try {
      await action()
      flash(done)
    } catch (e) {
      setError(describeStorageError(e))
    }
  }

  return (
    <div className="mx-auto max-w-xl">
      <a href="#/" className="inline-flex min-h-11 items-center font-medium text-action underline underline-offset-4">
        All requests
      </a>

      {conflicts.length > 0 && (
        <div className="my-3">
          <Notice tone="alert" title="Conflict: a different copy of this request was scanned">
            <p>The original below was kept unchanged. The other copy said:</p>
            <ul className="mt-1 list-disc pl-5">
              {conflicts.map((c) => (
                <li key={c.key}>
                  {c.incoming.locationName}: {formatNumber(c.incoming.affectedPeople)} people,{' '}
                  {supplySummary(c.incoming.resources)} (scanned {formatTime(c.receivedAt)})
                </li>
              ))}
            </ul>
            <Button
              kind="quiet"
              className="mt-1 -ml-4"
              onClick={() => run(() => dismissConflicts(db, request.id), 'Conflict notice cleared')}
            >
              Clear this notice
            </Button>
          </Notice>
        </div>
      )}
      {error && (
        <div className="my-3">
          <Notice tone="alert" title="That did not work">
            {error}
          </Notice>
        </div>
      )}

      <article className="mt-1 rounded-lg border border-rule bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[15px] text-muted">
            {local.label} <span className="text-sm">on this phone</span>
          </p>
          <StatusLabel state={stateOf(entry)} />
        </div>
        <h1 className="mt-2 text-2xl leading-tight font-semibold">{request.locationName}</h1>
        {survivor && (
          <p className="mt-1 text-[15px] text-muted">
            Marked as the same need as {survivor.local.label}, which is the one counted.
          </p>
        )}
        <div className="mt-4 border-t-2 border-ink">
          <RequestFacts request={request} />
        </div>
        {request.notes && (
          <div className="border-b border-rule py-3 text-[15px]">
            <p className="text-muted">Notes, only on this phone</p>
            <p className="mt-1 whitespace-pre-wrap">{request.notes}</p>
          </div>
        )}
        <p className="mt-3 text-sm text-muted">
          {ORIGINS[local.origin]}. Saved locally {formatTime(local.savedAt)}.
          <br />
          Request ID {request.id}
        </p>
      </article>

      {local.archivedAt ? (
        <Button
          icon={ArchiveRestore}
          className="mt-5 w-full"
          onClick={() => run(() => restoreRequest(db, request.id), 'Request restored')}
        >
          Restore request
        </Button>
      ) : (
        <>
          <ButtonLink to={`/request/${request.id}/share`} icon={QrCode} className="mt-5 min-h-13 w-full text-base">
            Share request
          </ButtonLink>
          <p className="mt-2 text-sm text-muted">
            {editable
              ? 'Showing the QR code locks this request, so every copy stays the same. Edit it first if anything is wrong.'
              : 'This request is locked so every copy stays the same. Record a new one if the need has changed.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            {editable && (
              <ButtonLink to={`/request/${request.id}/edit`} kind="secondary" icon={Pencil}>
                Edit
              </ButtonLink>
            )}
            <Button
              kind="secondary"
              icon={Archive}
              onClick={() => run(() => archiveRequest(db, request.id), 'Archived. You can restore it from the list.')}
            >
              Archive
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
