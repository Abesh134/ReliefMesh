import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import { watchVideo } from './secondReader.ts'

export type CameraProblem = 'denied' | 'missing' | 'insecure' | 'failed'

export function classifyCameraError(error: unknown): CameraProblem {
  if (!window.isSecureContext || !navigator.mediaDevices) return 'insecure'
  // html5-qrcode rejects with plain strings that contain the browser's error name.
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error)
  if (/NotAllowed|Permission|denied/i.test(text)) return 'denied'
  if (/NotFound|Overconstrained|not found|no camera/i.test(text)) return 'missing'
  return 'failed'
}

/**
 * Runs the rear camera inside `host` until the returned function is called. Each call gets
 * its own element, so React Strict Mode's mount, unmount, mount cannot mix two sessions.
 */
export function openCamera(host: HTMLElement, onText: (text: string) => void, onError: (p: CameraProblem) => void) {
  const element = document.createElement('div')
  element.id = `camera-${crypto.getRandomValues(new Uint32Array(1))[0]}`
  host.append(element)

  let closed = false
  const scanner = new Html5Qrcode(element.id, {
    formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
    useBarCodeDetectorIfSupported: true,
    verbose: false,
  })

  // Either reader can report the same code several times before the camera stops.
  const found = (text: string) => {
    if (closed) return
    close()
    onText(text)
  }
  const stopWatching = watchVideo(() => element.querySelector('video'), found)

  const release = async () => {
    const video = element.querySelector('video')
    const stream = video?.srcObject
    try {
      await video?.play().catch(() => undefined)
      if (scanner.isScanning) await scanner.stop()
    } catch {
      // Not playing or already stopping. The tracks are ended below either way.
    }
    if (stream instanceof MediaStream) stream.getTracks().forEach((t) => t.stop())
    element.remove()
  }

  const started = scanner
    .start(
      { facingMode: 'environment' },
      {
        fps: 5,
        qrbox: (w, h) => {
          // The library refuses anything under 50px.
          const side = Math.max(50, Math.floor(Math.min(w, h) * 0.85))
          return { width: side, height: side }
        },
        videoConstraints: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      },
      found,
      undefined,
    )
    .catch((error: unknown) => {
      if (closed) return
      close()
      onError(classifyCameraError(error))
    })

  function close() {
    if (closed) return
    closed = true
    stopWatching()
    // React is about to remove the host. A video that leaves the page while starting makes the
    // library's play() reject, so it waits out of sight in the body until it can be stopped.
    element.style.cssText = 'position:fixed;top:0;left:-200vw;width:320px;opacity:0;pointer-events:none'
    document.body.append(element)
    // Permission may still be pending. Wait for start to settle so its stream can be ended.
    void Promise.resolve(started).then(release)
  }
  return close
}
