import { z } from 'zod'
import { LIMITS, SCHEMA_VERSION, UNSAFE_TEXT, type PortableRequest } from './request.ts'

/**
 * Largest payload shown as a single code. 480 UTF-8 bytes at error correction M is a
 * version 16 code (81 modules), which still leaves several pixels per module on a
 * 360px-wide phone. tests/unit/qr.test.tsx checks codes at this size decode.
 */
export const QR_BYTE_BUDGET = 480

/** Anything longer than this was not made by ReliefMesh, so it is never parsed. */
const MAX_SCAN_CHARS = 1024

const utf8 = new TextEncoder()

const count = (max: number) => z.number().int().min(0).max(max)

const isoUtc = z.string().max(24).refine((t) => {
  const ms = Date.parse(t)
  if (Number.isNaN(ms) || new Date(ms).toISOString() !== t) return false
  const year = new Date(ms).getUTCFullYear()
  return year >= 2020 && year < 2100
}, 'must be a UTC timestamp')

const wireSchema = z
  .strictObject({
    v: z.literal(SCHEMA_VERSION),
    i: z.uuid(),
    s: z.string().regex(/^[A-Z0-9][A-Z0-9-]{0,23}$/),
    l: z
      .string()
      .min(1)
      .refine((l) => l === l.trim() && [...l].length <= LIMITS.locationChars, 'has a bad length')
      .refine((l) => !UNSAFE_TEXT.test(l), 'has unsafe characters'),
    p: z.number().int().min(1).max(LIMITS.people),
    f: count(LIMITS.supply),
    w: count(LIMITS.supply),
    k: count(LIMITS.supply),
    u: z.enum(['low', 'medium', 'high', 'critical']),
    t: isoUtc,
    d: z.uuid(),
  })
  .refine((r) => r.f + r.w + r.k > 0, 'asks for nothing')

type Wire = z.infer<typeof wireSchema>

export function encodeRequest(r: PortableRequest): string {
  const wire: Wire = {
    v: SCHEMA_VERSION,
    i: r.id,
    s: r.shelterId,
    l: r.locationName,
    p: r.affectedPeople,
    f: r.resources.foodPackets,
    w: r.resources.waterBottles,
    k: r.resources.shelterKits,
    u: r.urgency,
    t: r.createdAt,
    d: r.sourceDeviceId,
  }
  return JSON.stringify(wire)
}

export function payloadBytes(r: PortableRequest): number {
  return utf8.encode(encodeRequest(r)).length
}

export type DecodeResult =
  | { ok: true; request: PortableRequest }
  | { ok: false; reason: 'too-long' | 'not-reliefmesh' | 'unsupported-version' | 'invalid'; message: string }

const FIELD_NAMES: Record<string, string> = {
  i: 'request ID',
  s: 'shelter ID',
  l: 'location',
  p: 'people count',
  f: 'food quantity',
  w: 'water quantity',
  k: 'kit quantity',
  u: 'urgency',
  t: 'time',
  d: 'device ID',
}

/** Scanned text is untrusted. It is only ever parsed as data, never opened or rendered as markup. */
export function decodeRequest(text: string): DecodeResult {
  if (text.length > MAX_SCAN_CHARS) {
    return { ok: false, reason: 'too-long', message: 'This code holds more data than a ReliefMesh request can.' }
  }
  const notOurs: DecodeResult = {
    ok: false,
    reason: 'not-reliefmesh',
    message: 'This is not a ReliefMesh request code.',
  }
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return notOurs
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data) || !Object.hasOwn(data, 'v')) return notOurs
  if ((data as { v: unknown }).v !== SCHEMA_VERSION) {
    return {
      ok: false,
      reason: 'unsupported-version',
      message: 'This code uses a request format this version of ReliefMesh cannot read.',
    }
  }
  // Zod drops an own "__proto__" key silently, so it has to be refused by hand.
  const parsed = Object.hasOwn(data, '__proto__') ? null : wireSchema.safeParse(data)
  if (!parsed?.success) {
    const issue = parsed?.error.issues[0]
    const field = issue && FIELD_NAMES[String(issue.path[0])]
    return {
      ok: false,
      reason: 'invalid',
      message: field
        ? `This request code has an invalid ${field}.`
        : 'This request code has missing, extra or impossible values.',
    }
  }
  const w = parsed.data
  return {
    ok: true,
    request: {
      id: w.i.toLowerCase(),
      schemaVersion: w.v,
      shelterId: w.s,
      locationName: w.l,
      affectedPeople: w.p,
      resources: { foodPackets: w.f, waterBottles: w.w, shelterKits: w.k },
      urgency: w.u,
      createdAt: w.t,
      sourceDeviceId: w.d.toLowerCase(),
    },
  }
}
