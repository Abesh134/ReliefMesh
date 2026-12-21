import type { Resources } from '../domain/request.ts'

const dateTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Dhaka',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const long = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Dhaka',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Always Dhaka time, whatever the phone is set to. */
export const formatTime = (iso: string) => dateTime.format(new Date(iso))
export const formatTimeLong = (iso: string) => `${long.format(new Date(iso))}, Dhaka time`

export const formatNumber = (n: number) => n.toLocaleString('en-US')

/** Rounded down, so "100%" only ever means everything was covered. */
export const formatPercent = (share: number) => `${Math.floor(share * 100 + 1e-9)}%`

export const plural = (n: number, one: string, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`

export function supplySummary(r: Resources): string {
  const parts = [
    r.foodPackets > 0 && `${formatNumber(r.foodPackets)} food`,
    r.waterBottles > 0 && `${formatNumber(r.waterBottles)} water`,
    r.shelterKits > 0 && plural(r.shelterKits, 'kit'),
  ]
  return parts.filter(Boolean).join(' · ')
}
