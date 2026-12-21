import jsQR from 'jsqr'
import { QRCodeSVG } from 'qrcode.react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { validateForm, EMPTY_FORM } from '../../src/domain/form.ts'
import { decodeRequest, encodeRequest, payloadBytes, QR_BYTE_BUDGET } from '../../src/domain/qr.ts'
import { portable } from './helpers.ts'

/** Rasterises the real component's SVG path, then decodes the pixels. */
function scan(text: string, scale = 4): string | null {
  const svg = renderToStaticMarkup(<QRCodeSVG value={text} level="M" marginSize={4} />)
  const size = Number(/viewBox="0 0 (\d+)/.exec(svg)![1])
  const path = [...svg.matchAll(/ d="([^"]+)"/g)].at(-1)![1]!
  const px = size * scale
  const image = new Uint8ClampedArray(px * px * 4).fill(255)
  for (const m of path.matchAll(/M(\d+)[ ,](\d+)\s*(?:h(\d+)v1H\d+z|l(\d+),0 0,1 -\d+,0 Z)/g)) {
    const [x, y, w] = [Number(m[1]), Number(m[2]), Number(m[3] ?? m[4])]
    for (let j = y * scale; j < (y + 1) * scale; j++)
      for (let i = x * scale; i < (x + w) * scale; i++) image.fill(0, (j * px + i) * 4, (j * px + i) * 4 + 3)
  }
  return jsQR(image, px, px)?.data ?? null
}

const wire = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ ...(JSON.parse(encodeRequest(portable(1))) as object), ...over })

describe('QR round trip', () => {
  it.each(['Feni Shelter A', 'ফেনী আশ্রয়কেন্দ্র ক', 'ছাগলনাইয়া উচ্চ বিদ্যালয় (২য় তলা)', 'Quote " and \\ slash'])(
    'keeps %s intact through a rendered code',
    (locationName) => {
      const request = portable(1, { locationName })
      const decoded = decodeRequest(scan(encodeRequest(request)) ?? '')
      expect(decoded).toEqual({ ok: true, request })
    },
  )

  it('decodes a code filled to the byte budget', () => {
    const base = portable(1, { locationName: 'x' })
    const padding = QR_BYTE_BUDGET - payloadBytes(base)
    const text = encodeRequest(base) + ' '.repeat(padding)
    expect(new TextEncoder().encode(text)).toHaveLength(QR_BYTE_BUDGET)
    expect(scan(text)).toBe(text)
  })

  it('never carries notes or status', () => {
    const text = encodeRequest({ ...portable(1), notes: 'private', status: 'confirmed' } as never)
    expect(text).not.toContain('private')
    expect(text).not.toContain('confirmed')
    expect(Object.keys(JSON.parse(text) as object).sort().join('')).toBe('dfiklpstuvw')
  })

  it('fits the longest Bangla location the form accepts', () => {
    const r = portable(1, {
      locationName: 'ক'.repeat(80),
      affectedPeople: 100_000,
      resources: { foodPackets: 1e6, waterBottles: 1e6, shelterKits: 1e6 },
    })
    expect(payloadBytes(r)).toBeLessThanOrEqual(QR_BYTE_BUDGET)
  })
})

describe('rejected codes', () => {
  const reason = (text: string) => {
    const r = decodeRequest(text)
    return r.ok ? 'accepted' : r.reason
  }
  it.each([
    ['plain text', 'hello', 'not-reliefmesh'],
    ['a link', 'https://example.com', 'not-reliefmesh'],
    ['an array', '[1]', 'not-reliefmesh'],
    ['null', 'null', 'not-reliefmesh'],
    ['version 2', wire({ v: 2 }), 'unsupported-version'],
    ['text version', wire({ v: '1' }), 'unsupported-version'],
    ['oversized', wire({ l: 'x'.repeat(2000) }), 'too-long'],
    ['bad id', wire({ i: 'abc' }), 'invalid'],
    ['bad device', wire({ d: '1' }), 'invalid'],
    ['negative food', wire({ f: -1 }), 'invalid'],
    ['fractional water', wire({ w: 1.5 }), 'invalid'],
    ['text quantity', wire({ k: '5' }), 'invalid'],
    ['zero people', wire({ p: 0 }), 'invalid'],
    ['too many people', wire({ p: 100_001 }), 'invalid'],
    ['nothing requested', wire({ f: 0, w: 0, k: 0 }), 'invalid'],
    ['impossible date', wire({ t: '2026-02-30T00:00:00.000Z' }), 'invalid'],
    ['local time', wire({ t: '2026-12-21T10:00:00+06:00' }), 'invalid'],
    ['bad urgency', wire({ u: 'urgent' }), 'invalid'],
    ['a status field', wire({ status: 'confirmed' }), 'invalid'],
    ['a prototype key', wire().replace('{', '{"__proto__":{"x":1},'), 'invalid'],
    ['hidden direction change', wire({ l: 'A\u202eB' }), 'invalid'],
    ['broken character', wire({ l: 'A\ud800' }), 'invalid'],
    ['padded location', wire({ l: ' A ' }), 'invalid'],
    ['missing field', wire({ u: undefined }), 'invalid'],
  ])('%s', (_name, text, expected) => expect(reason(text)).toBe(expected))
})

describe('form validation', () => {
  const good = { ...EMPTY_FORM, locationName: ' Feni  Shelter A ', affectedPeople: '500', foodPackets: '500', urgency: 'high' as const }
  const errorsOf = (over: object) => {
    const r = validateForm({ ...good, ...over })
    return 'errors' in r ? Object.keys(r.errors) : []
  }
  it('cleans the location and keeps preset IDs', () => {
    const r = validateForm({ ...good, affectedPeople: '৫০০' })
    expect(r).toMatchObject({ content: { locationName: 'Feni Shelter A', shelterId: 'FENI-A', affectedPeople: 500 } })
  })
  it.each([
    [{ locationName: '   ' }, 'locationName'],
    [{ locationName: '😀'.repeat(80) }, 'locationName'],
    [{ affectedPeople: '' }, 'affectedPeople'],
    [{ affectedPeople: '0' }, 'affectedPeople'],
    [{ affectedPeople: '1e3' }, 'affectedPeople'],
    [{ affectedPeople: '99999999999999999999' }, 'affectedPeople'],
    [{ waterBottles: '-1' }, 'waterBottles'],
    [{ waterBottles: '1,000' }, 'waterBottles'],
    [{ foodPackets: '0' }, 'resources'],
    [{ urgency: '' }, 'urgency'],
  ])('rejects %j', (over, field) => expect(errorsOf(over)).toEqual([field]))
})
