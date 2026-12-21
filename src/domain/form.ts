import { payloadBytes, QR_BYTE_BUDGET } from './qr.ts'
import {
  LIMITS,
  RESOURCES,
  SCHEMA_VERSION,
  shelterIdFor,
  UNSAFE_TEXT,
  URGENCIES,
  type ResourceKey,
  type Urgency,
} from './request.ts'
import type { ReliefRequest } from '../types.ts'

export interface FormValues {
  locationName: string
  affectedPeople: string
  foodPackets: string
  waterBottles: string
  shelterKits: string
  urgency: Urgency | ''
  notes: string
}

export type FormField = keyof FormValues | 'resources'
export type FormErrors = Partial<Record<FormField, string>>
export type RequestContent = Pick<
  ReliefRequest,
  'shelterId' | 'locationName' | 'affectedPeople' | 'resources' | 'urgency' | 'notes'
>

export const EMPTY_FORM: FormValues = {
  locationName: '',
  affectedPeople: '',
  foodPackets: '',
  waterBottles: '',
  shelterKits: '',
  urgency: '',
  notes: '',
}

export function formFromRequest(r: ReliefRequest): FormValues {
  return {
    locationName: r.locationName,
    affectedPeople: String(r.affectedPeople),
    foodPackets: String(r.resources.foodPackets),
    waterBottles: String(r.resources.waterBottles),
    shelterKits: String(r.resources.shelterKits),
    urgency: r.urgency,
    notes: r.notes ?? '',
  }
}

/** Whole, nonnegative numbers only. Bangla digits are accepted; commas are not guessed at. */
export function parseWholeNumber(text: string, max: number): { value: number } | { error: string } {
  const ascii = text.trim().replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
  if (!/^\d+$/.test(ascii)) return { error: 'Use digits only, no commas, signs or decimals.' }
  const value = Number(ascii)
  if (!Number.isSafeInteger(value) || value > max) {
    return { error: `The limit is ${max.toLocaleString('en-US')}.` }
  }
  return { value }
}

export function validateForm(v: FormValues): { content: RequestContent } | { errors: FormErrors } {
  const errors: FormErrors = {}

  const locationName = v.locationName.trim().replace(/\s+/gu, ' ')
  if (!locationName) errors.locationName = 'Choose a shelter or enter a location.'
  else if ([...locationName].length > LIMITS.locationChars) {
    errors.locationName = `Keep the location under ${LIMITS.locationChars} characters.`
  } else if (UNSAFE_TEXT.test(locationName)) {
    errors.locationName = 'Remove hidden or control characters from the location.'
  }

  let affectedPeople = 0
  if (!v.affectedPeople.trim()) errors.affectedPeople = 'Enter how many people need help.'
  else {
    const people = parseWholeNumber(v.affectedPeople, LIMITS.people)
    if ('error' in people) errors.affectedPeople = people.error
    else if (people.value < 1) errors.affectedPeople = 'Enter at least 1 person.'
    else affectedPeople = people.value
  }

  const resources: Record<ResourceKey, number> = { foodPackets: 0, waterBottles: 0, shelterKits: 0 }
  for (const { key } of RESOURCES) {
    if (!v[key].trim()) continue
    const parsed = parseWholeNumber(v[key], LIMITS.supply)
    if ('error' in parsed) errors[key] = parsed.error
    else resources[key] = parsed.value
  }
  const suppliesValid = RESOURCES.every(({ key }) => !errors[key])
  if (suppliesValid && RESOURCES.every(({ key }) => resources[key] === 0)) {
    errors.resources = 'Ask for at least one item.'
  }

  if (!v.urgency || !URGENCIES.includes(v.urgency)) errors.urgency = 'Choose how urgent this is.'

  const notes = v.notes.trim()
  if (notes.length > LIMITS.notesChars) errors.notes = `Keep notes under ${LIMITS.notesChars} characters.`

  if (Object.keys(errors).length > 0) return { errors }

  const content: RequestContent = {
    shelterId: shelterIdFor(locationName),
    locationName,
    affectedPeople,
    resources,
    urgency: v.urgency as Urgency,
    ...(notes ? { notes } : {}),
  }
  const bytes = payloadBytes({
    ...content,
    id: '00000000-0000-4000-8000-000000000000',
    sourceDeviceId: '00000000-0000-4000-8000-000000000000',
    schemaVersion: SCHEMA_VERSION,
    createdAt: '2026-01-01T00:00:00.000Z',
  })
  if (bytes > QR_BYTE_BUDGET) {
    return {
      errors: {
        locationName: `This location is ${bytes - QR_BYTE_BUDGET} bytes too long to fit in one QR code. Shorten it.`,
      },
    }
  }
  return { content }
}
