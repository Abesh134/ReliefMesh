import type { ReliefRequest } from '../types.ts'

export const SCHEMA_VERSION = 1

export type Urgency = ReliefRequest['urgency']
export type Resources = ReliefRequest['resources']
export type ResourceKey = keyof Resources

/** The part of a request that travels between phones. Notes and status stay behind. */
export type PortableRequest = Omit<ReliefRequest, 'status' | 'notes'>

export const URGENCIES: readonly Urgency[] = ['low', 'medium', 'high', 'critical']

export const RESOURCES: readonly { key: ResourceKey; label: string; unit: string; short: string }[] = [
  { key: 'foodPackets', label: 'Food packets', unit: 'packets', short: 'food' },
  { key: 'waterBottles', label: 'Water bottles', unit: 'bottles', short: 'water' },
  { key: 'shelterKits', label: 'Shelter kits', unit: 'kits', short: 'kits' },
]

export const LIMITS = {
  people: 100_000,
  supply: 1_000_000,
  stock: 10_000_000,
  locationChars: 80,
  notesChars: 500,
} as const

export const SHELTER_PRESETS = [
  { shelterId: 'FENI-A', locationName: 'Feni Shelter A' },
  { shelterId: 'FENI-B', locationName: 'Feni Shelter B' },
  { shelterId: 'FENI-C', locationName: 'Feni Shelter C' },
] as const

export function toPortable(r: PortableRequest): PortableRequest {
  return {
    id: r.id,
    schemaVersion: r.schemaVersion,
    shelterId: r.shelterId,
    locationName: r.locationName,
    affectedPeople: r.affectedPeople,
    resources: {
      foodPackets: r.resources.foodPackets,
      waterBottles: r.resources.waterBottles,
      shelterKits: r.resources.shelterKits,
    },
    urgency: r.urgency,
    createdAt: r.createdAt,
    sourceDeviceId: r.sourceDeviceId,
  }
}

export function samePortable(a: PortableRequest, b: PortableRequest): boolean {
  return JSON.stringify(toPortable(a)) === JSON.stringify(toPortable(b))
}

/**
 * Comparison key for a location. Case, width and spacing are ignored; letters,
 * numbers, punctuation and Bangla vowel signs are kept because they carry meaning.
 */
export function normalizeLocation(name: string): string {
  return name.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase()
}

/** Presets keep their known ID. Custom places get the same ID on every phone. */
export function shelterIdFor(locationName: string): string {
  const key = normalizeLocation(locationName)
  const preset = SHELTER_PRESETS.find((p) => normalizeLocation(p.locationName) === key)
  if (preset) return preset.shelterId
  let hash = 0x811c9dc5
  for (const byte of new TextEncoder().encode(key)) {
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0
  }
  return `LOC-${hash.toString(16).toUpperCase().padStart(8, '0')}`
}

/** Control, direction-override and broken (lone surrogate) characters could disguise a location name. */
// eslint-disable-next-line no-control-regex
export const UNSAFE_TEXT = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff\p{Cs}]/u
