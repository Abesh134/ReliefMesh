import { Download, Maximize2, X } from 'lucide-react'
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react'
import { useEffect, useRef, useState } from 'react'
import { useRegister } from '../../app/registerContext.ts'
import { markShared } from '../../db/repository.ts'
import { encodeRequest, payloadBytes, QR_BYTE_BUDGET } from '../../domain/qr.ts'
import type { Entry } from '../../domain/review.ts'
import { Button } from '../../ui/Button.tsx'
import { describeStorageError } from '../../ui/errors.ts'
import { flash } from '../../ui/flash.tsx'
import { formatNumber, formatTime, supplySummary } from '../../ui/format.ts'
import { Notice } from '../../ui/Notice.tsx'

const QR = { level: 'M', marginSize: 4, bgColor: '#FFFFFF', fgColor: '#000000' } as const

export function ShareScreen({ entry }: { entry: Entry }) {
  const { request, local } = entry
  const { db } = useRegister()
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [full, setFull] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const locked = !!local.sharedAt
  const bytes = payloadBytes(request)
  const fits = bytes <= QR_BYTE_BUDGET

  // The code appears only once the lock is stored, so no copy can differ from the original.
  useEffect(() => {
    if (fits && !locked) markShared(db, request.id).catch((e: unknown) => setError(describeStorageError(e)))
  }, [db, request.id, fits, locked, attempt])

  const back = (
    <a
      href={`#/request/${request.id}`}
      className="inline-flex min-h-11 items-center font-medium text-action underline underline-offset-4"
    >
      Back to {local.label}
    </a>
  )

  if (!fits) {
    return (
      <div className="mx-auto max-w-xl">
        {back}
        <Notice tone="alert" title="This request is too long for one QR code">
          It is {bytes} bytes and the limit is {QR_BYTE_BUDGET}. Nothing was cut. Record it again with a shorter place
          name to share it.
        </Notice>
      </div>
    )
  }
  if (!locked) {
    return (
      <div className="mx-auto max-w-xl">
        {back}
        {error ? (
          <Notice tone="alert" title="The QR code is not ready">
            <p>{error}</p>
            <Button
              className="mt-3"
              onClick={() => {
                setError(null)
                setAttempt((n) => n + 1)
              }}
            >
              Try again
            </Button>
          </Notice>
        ) : (
          <p role="status" className="py-10 text-center text-muted">
            Preparing the QR code…
          </p>
        )}
      </div>
    )
  }

  const text = encodeRequest(request)
  const alt = `QR code for the request from ${request.locationName}`

  return (
    <div className="mx-auto max-w-xl">
      {back}
      <div className="rounded-lg border border-rule bg-white pb-5 text-center">
        <QRCodeSVG value={text} {...QR} role="img" aria-label={alt} className="mx-auto h-auto w-full max-w-[26rem]" />
        <h1 className="px-5 text-2xl leading-tight font-semibold">{request.locationName}</h1>
        <p className="mt-1 px-5">
          {formatNumber(request.affectedPeople)} people · {supplySummary(request.resources)}
        </p>
        <p className="mt-1 px-5 text-sm text-muted">Recorded {formatTime(request.createdAt)}, Dhaka time</p>
      </div>
      <p className="mt-4 text-[15px]">
        On the other phone, open <strong>Scan QR</strong> and point it here. This phone keeps its own copy.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button icon={Maximize2} onClick={() => setFull(true)}>
          Show full screen
        </Button>
        <Button
          kind="secondary"
          icon={Download}
          onClick={() => {
            if (canvas.current) downloadPng(canvas.current, entry)
          }}
        >
          Download PNG
        </Button>
      </div>
      <p className="mt-4 text-sm text-muted">
        Anyone who sees this code can read the request. Notes and review decisions are not in it.
      </p>
      <div className="hidden">
        <QRCodeCanvas ref={canvas} value={text} {...QR} size={960} />
      </div>
      {full && <FullScreen text={text} label={alt} title={request.locationName} onClose={() => setFull(false)} />}
    </div>
  )
}

interface FullScreenProps {
  text: string
  label: string
  title: string
  onClose: () => void
}

function FullScreen({ text, label, title, onClose }: FullScreenProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-white text-ink"
    >
      <div className="flex h-full flex-col items-center justify-center gap-3 pt-[env(safe-area-inset-top)] pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <QRCodeSVG
          value={text}
          {...QR}
          role="img"
          aria-label={label}
          className="h-auto w-[min(100%,calc(100dvh-9rem))]"
        />
        <p className="px-4 text-center text-lg font-semibold">{title}</p>
        <Button kind="secondary" icon={X} onClick={onClose}>
          Close
        </Button>
      </div>
    </dialog>
  )
}

/** Adds a caption below the quiet zone so a saved image can be told apart from others. */
function downloadPng(code: HTMLCanvasElement, { request, local }: Entry) {
  const out = document.createElement('canvas')
  out.width = code.width
  out.height = code.height + 130
  const ctx = out.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.drawImage(code, 0, 0)
  ctx.fillStyle = '#162621'
  ctx.textAlign = 'center'
  const family = getComputedStyle(document.body).fontFamily
  const width = out.width - 80
  ctx.font = `600 38px ${family}`
  ctx.fillText(request.locationName, out.width / 2, code.height + 30, width)
  ctx.font = `400 28px ${family}`
  const summary = `${formatNumber(request.affectedPeople)} people · ${supplySummary(request.resources)}`
  ctx.fillText(summary, out.width / 2, code.height + 80, width)
  out.toBlob((blob) => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `reliefmesh-${local.label.toLowerCase()}-${request.id.slice(0, 8)}.png`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
    flash('QR image sent to downloads')
  }, 'image/png')
}
