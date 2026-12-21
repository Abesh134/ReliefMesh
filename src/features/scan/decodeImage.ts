import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import { readCode } from './secondReader.ts'

const MAX_FILE_BYTES = 25 * 1024 * 1024

export type ImageResult = { text: string } | { problem: 'too-large' | 'not-an-image' | 'no-code' }

/** Large photos often fail at full size but decode once reduced, so a few sizes are tried. */
const SIZES = [1600, 1000, 2400, 640]

export async function decodeImage(file: File): Promise<ImageResult> {
  if (file.size > MAX_FILE_BYTES) return { problem: 'too-large' }
  let image: ImageBitmap
  try {
    image = await createImageBitmap(file)
  } catch {
    return { problem: 'not-an-image' }
  }

  const host = document.createElement('div')
  host.id = 'image-decoder'
  host.hidden = true
  document.body.append(host)
  const decoder = new Html5Qrcode(host.id, {
    formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
    useBarCodeDetectorIfSupported: true,
    verbose: false,
  })
  try {
    const longest = Math.max(image.width, image.height)
    const sizes = [...new Set(SIZES.map((s) => Math.min(s, longest)))]
    for (const size of sizes) {
      const scaled = await resize(image, size / longest)
      if (!scaled) continue
      try {
        return { text: await decoder.scanFile(scaled, false) }
      } catch {
        // Not found by the first reader at this size.
      }
      const text = readCode(image, 0, 0, image.width, image.height, size)
      if (text) return { text }
    }
    return { problem: 'no-code' }
  } finally {
    image.close()
    host.remove()
  }
}

async function resize(image: ImageBitmap, scale: number): Promise<File | null> {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  // Transparent images would otherwise turn black.
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  return blob && new File([blob], 'scan.png', { type: 'image/png' })
}
