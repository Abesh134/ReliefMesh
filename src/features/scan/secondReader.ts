import jsQR from 'jsqr'

/**
 * html5-qrcode's built-in reader misses some sharp, valid codes, and its camera loop only
 * sees the frame at the size it is shown on screen. This reads full-resolution pixels too.
 */
export function readCode(source: CanvasImageSource, x: number, y: number, width: number, height: number, side: number) {
  const scale = Math.min(1, side / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(source, x, y, width, height, 0, 0, canvas.width, canvas.height)
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return jsQR(data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' })?.data || null
}

/** Checks the middle square of the picture a few times a second until stopped. */
export function watchVideo(video: () => HTMLVideoElement | null, onText: (text: string) => void): () => void {
  let timer = 0
  const look = () => {
    const v = video()
    if (v && v.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && v.videoWidth > 0) {
      const side = Math.min(v.videoWidth, v.videoHeight)
      const text = readCode(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 720)
      if (text) {
        onText(text)
        return
      }
    }
    timer = window.setTimeout(look, 180)
  }
  timer = window.setTimeout(look, 180)
  return () => window.clearTimeout(timer)
}
