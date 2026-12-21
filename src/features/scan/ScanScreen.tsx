import { Camera, ImageUp, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useRegister } from '../../app/registerContext.ts'
import { importRequest, type ImportResult } from '../../db/repository.ts'
import { decodeRequest } from '../../domain/qr.ts'
import type { PortableRequest } from '../../domain/request.ts'
import { Button, ButtonLink } from '../../ui/Button.tsx'
import { describeStorageError } from '../../ui/errors.ts'
import { formatNumber, supplySummary } from '../../ui/format.ts'
import { Notice } from '../../ui/Notice.tsx'
import { RequestFacts } from '../requests/RequestFacts.tsx'
import { openCamera, type CameraProblem } from './camera.ts'
import { decodeImage } from './decodeImage.ts'

type Stage =
  | { name: 'idle' }
  | { name: 'camera' }
  | { name: 'reading' }
  | { name: 'preview'; request: PortableRequest; saving: boolean; error: string | null }
  | { name: 'done'; result: ImportResult }
  | { name: 'problem'; title: string; message: string }

const CAMERA_PROBLEMS: Record<CameraProblem, { title: string; message: string }> = {
  denied: {
    title: 'Camera access is blocked',
    message: 'Allow the camera for this site in your browser settings, or choose a saved image of the code below.',
  },
  missing: {
    title: 'No camera found',
    message: 'Choose a saved image or screenshot of the code instead.',
  },
  insecure: {
    title: 'The camera needs a secure (HTTPS) address',
    message: 'Open ReliefMesh from its HTTPS address, or choose a saved image of the code.',
  },
  failed: {
    title: 'The camera could not start',
    message: 'Another app may be using it. Close that app and try again, or choose a saved image of the code.',
  },
}

const IMAGE_PROBLEMS = {
  'too-large': { title: 'That image is too large', message: 'Choose an image under 25 MB, such as a screenshot.' },
  'not-an-image': { title: 'That file could not be opened', message: 'Choose a PNG or JPEG image of the code.' },
  'no-code': {
    title: 'No QR code found in that image',
    message: 'Use a sharp image with the whole code and its white border in view.',
  },
}

export function ScanScreen() {
  const { db } = useRegister()
  const [stage, setStage] = useState<Stage>({ name: 'idle' })
  const busy = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const readText = useCallback((text: string) => {
    const decoded = decodeRequest(text)
    setStage(
      decoded.ok
        ? { name: 'preview', request: decoded.request, saving: false, error: null }
        : { name: 'problem', title: 'This code cannot be imported', message: `${decoded.message} Nothing was saved.` },
    )
  }, [])

  const cameraFailed = useCallback((p: CameraProblem) => setStage({ name: 'problem', ...CAMERA_PROBLEMS[p] }), [])

  const cameraHidden = useCallback(
    () =>
      setStage({
        name: 'problem',
        title: 'Camera turned off',
        message: 'It was released when you left this screen. Open it again when you are ready.',
      }),
    [],
  )

  async function readFile(file: File) {
    setStage({ name: 'reading' })
    const result = await decodeImage(file)
    if (!mounted.current) return
    if ('text' in result) readText(result.text)
    else setStage({ name: 'problem', ...IMAGE_PROBLEMS[result.problem] })
  }

  async function confirmImport(request: PortableRequest) {
    if (busy.current) return
    busy.current = true
    setStage({ name: 'preview', request, saving: true, error: null })
    try {
      const result = await importRequest(db, request)
      if (mounted.current) setStage({ name: 'done', result })
    } catch (error) {
      if (mounted.current) {
        setStage({ name: 'preview', request, saving: false, error: describeStorageError(error) })
      }
    } finally {
      busy.current = false
    }
  }

  if (stage.name === 'preview') {
    const { request, saving, error } = stage
    return (
      <div className="mx-auto max-w-xl">
        <h1 className="text-[28px] leading-tight font-semibold">Check this request</h1>
        <p className="mt-1 text-muted">Nothing is saved until you import it.</p>
        <article className="mt-4 rounded-lg border border-rule bg-white p-5">
          <h2 className="text-2xl leading-tight font-semibold">{request.locationName}</h2>
          <div className="mt-4 border-t-2 border-ink">
            <RequestFacts request={request} />
          </div>
          <p className="mt-3 text-sm text-muted">
            From device {request.sourceDeviceId.slice(0, 8)}. This is a random label, not a verified identity.
            <br />
            Request ID {request.id}
          </p>
        </article>
        {error && (
          <div className="mt-4">
            <Notice tone="alert" title="Not imported">
              {error}
            </Notice>
          </div>
        )}
        <div className="mt-5 flex gap-3">
          <Button className="min-h-13 flex-1 text-base" disabled={saving} onClick={() => confirmImport(request)}>
            {saving ? 'Importing…' : 'Import request'}
          </Button>
          <Button kind="secondary" className="min-h-13" disabled={saving} onClick={() => setStage({ name: 'idle' })}>
            Discard
          </Button>
        </div>
      </div>
    )
  }

  if (stage.name === 'done') return <ImportOutcome result={stage.result} onAgain={() => setStage({ name: 'camera' })} />

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-[28px] leading-tight font-semibold">Scan a request</h1>
      <p className="mt-1 text-muted">Point the camera at the code on the other phone. No internet is needed.</p>

      <div className="mt-5">
        {stage.name === 'camera' ? (
          <>
            <CameraView onText={readText} onError={cameraFailed} onHidden={cameraHidden} />
            <Button kind="secondary" className="mt-3 w-full" onClick={() => setStage({ name: 'idle' })}>
              Close camera
            </Button>
          </>
        ) : (
          <>
            {stage.name === 'problem' && (
              <div className="mb-4">
                <Notice tone="alert" title={stage.title}>
                  {stage.message}
                </Notice>
              </div>
            )}
            <Button
              icon={stage.name === 'problem' ? RotateCcw : Camera}
              className="min-h-13 w-full text-base"
              disabled={stage.name === 'reading'}
              onClick={() => setStage({ name: 'camera' })}
            >
              {stage.name === 'problem' ? 'Open camera again' : 'Open camera'}
            </Button>
          </>
        )}
      </div>

      <div className="mt-8 border-t border-rule pt-5">
        <h2 className="text-lg font-semibold">Use an image instead</h2>
        <p className="mt-1 text-[15px] text-muted">Choose a screenshot or a downloaded QR image from this phone.</p>
        <label className="mt-3 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-edge bg-white px-4 font-semibold hover:bg-action-wash has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-action">
          <ImageUp size={18} aria-hidden />
          Choose QR image
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0]
              // Cleared so the same file can be chosen twice in a row.
              e.target.value = ''
              if (file) void readFile(file)
            }}
          />
        </label>
        {stage.name === 'reading' && (
          <p role="status" className="mt-3 text-muted">
            Reading the image…
          </p>
        )}
      </div>
    </div>
  )
}

interface CameraViewProps {
  onText: (text: string) => void
  onError: (problem: CameraProblem) => void
  onHidden: () => void
}

/** The camera runs exactly as long as this is on screen. */
function CameraView({ onText, onError, onHidden }: CameraViewProps) {
  const host = useRef<HTMLDivElement>(null)

  // A layout effect, because closing has to begin before the video leaves the page.
  useLayoutEffect(() => {
    if (!host.current) return
    if (!window.isSecureContext || !navigator.mediaDevices) {
      onError('insecure')
      return
    }
    const close = openCamera(host.current, onText, onError)
    const hidden = () => {
      if (document.hidden) onHidden()
    }
    document.addEventListener('visibilitychange', hidden)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      close()
    }
  }, [onText, onError, onHidden])

  return (
    <div className="overflow-hidden rounded-lg bg-ink">
      <div
        ref={host}
        className="flex min-h-64 items-center justify-center [&_video]:max-h-[60dvh] [&_video]:object-contain [&>div]:w-full"
      />
      <p role="status" className="px-4 py-3 text-center text-[15px] text-white">
        Looking for a code. Hold steady, with the whole code in the frame.
      </p>
    </div>
  )
}

function ImportOutcome({ result, onAgain }: { result: ImportResult; onAgain: () => void }) {
  const { request, local } = result.entry
  const summary = `${request.locationName}, ${formatNumber(request.affectedPeople)} people, ${supplySummary(request.resources)}.`
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-4 text-[28px] leading-tight font-semibold">Scan result</h1>
      {result.outcome === 'imported' && (
        <Notice tone="good" title={`Saved locally as ${local.label}`}>
          {summary} The other phone keeps its own copy.
        </Notice>
      )}
      {result.outcome === 'duplicate' && (
        <Notice tone="info" title="Already on this phone">
          {local.label}: {summary} Nothing was added, so demand has not changed.
          {local.archivedAt && ' It is in your archive. Open it to restore it.'}
        </Notice>
      )}
      {result.outcome === 'conflict' && (
        <Notice tone="alert" title={`Conflict with ${local.label}`}>
          This code has the same request ID but different details. The original on this phone was kept: {summary}
        </Notice>
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        <ButtonLink to={`/request/${request.id}`}>Open {local.label}</ButtonLink>
        <Button kind="secondary" onClick={onAgain}>
          Scan another
        </Button>
        <ButtonLink to="/" kind="quiet">
          All requests
        </ButtonLink>
      </div>
    </div>
  )
}
