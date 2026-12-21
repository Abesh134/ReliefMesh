import {
  Archive,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  CircleCheck,
  CircleDashed,
  CircleHelp,
  CopyX,
  Minus,
  TriangleAlert,
} from 'lucide-react'
import type { Urgency } from '../domain/request.ts'
import type { RecordState } from '../domain/review.ts'

const states = {
  pending: { icon: CircleDashed, label: 'Pending', ink: 'text-muted' },
  imported: { icon: ArrowDownToLine, label: 'Imported', ink: 'text-ink' },
  review: { icon: CircleHelp, label: 'Needs review', ink: 'text-review' },
  confirmed: { icon: CircleCheck, label: 'Confirmed', ink: 'text-action' },
  excluded: { icon: CopyX, label: 'Overlap, not counted', ink: 'text-muted' },
  archived: { icon: Archive, label: 'Archived', ink: 'text-muted' },
} satisfies Record<RecordState, unknown>

export function StatusLabel({ state }: { state: RecordState }) {
  const { icon: Icon, label, ink } = states[state]
  return (
    <span className={`inline-flex items-center gap-1.5 align-middle text-sm font-medium ${ink}`}>
      <Icon size={16} aria-hidden className="shrink-0" />
      {label}
    </span>
  )
}

export const URGENCY_LABELS: Record<Urgency, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
}

export const URGENCY_ICONS = { low: ArrowDown, medium: Minus, high: ArrowUp, critical: TriangleAlert }

export function UrgencyLabel({ urgency }: { urgency: Urgency }) {
  const Icon = URGENCY_ICONS[urgency]
  return (
    <span
      className={`inline-flex items-center gap-1.5 align-middle text-sm font-medium whitespace-nowrap ${urgency === 'critical' ? 'text-alert' : 'text-ink'}`}
    >
      <Icon size={16} aria-hidden className="shrink-0" />
      {URGENCY_LABELS[urgency]}
    </span>
  )
}
