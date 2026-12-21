import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis, type BarShapeProps } from 'recharts'
import type { ResourcePlan } from '../../domain/allocation.ts'
import { RESOURCES, type ResourceKey } from '../../domain/request.ts'
import { formatNumber, formatPercent, plural } from '../../ui/format.ts'
import type { ShelterRow } from './usePlan.ts'

const BAND = 68
const AXIS = 28
const ALLOCATED = '#086353'
const HATCH = 'url(#unmet-hatch)'

interface Props {
  shelters: ShelterRow[]
  resource: ResourceKey
  plan: ResourcePlan
}

/** One bar per shelter, all on one scale. The whole bar is the demand; the solid part is met. */
export function AllocationChart({ shelters, resource, plan }: Props) {
  const { label, unit } = RESOURCES.find((r) => r.key === resource)!
  const rows = shelters
    .filter((s) => s.demand[resource] > 0)
    .map((s) => ({
      key: s.key,
      name: s.name,
      demand: s.demand[resource],
      allocated: s.allocated[resource],
      unmet: s.demand[resource] - s.allocated[resource],
    }))

  if (plan.coverage === null) {
    return (
      <div className="border-y border-rule py-8">
        <p className="font-medium">No confirmed demand</p>
        <p className="mt-1 text-[15px] text-muted">
          {shelters.length === 0
            ? 'Requests appear here after you simulate sync and settle any possible overlaps.'
            : `No confirmed request asks for ${label.toLowerCase()}.`}
        </p>
      </div>
    )
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const max = Math.max(...rows.map((r) => r.demand))
  const sentences = rows.map(
    (r) => `${r.name}: ${formatNumber(r.allocated)} of ${formatNumber(r.demand)} ${unit}, ${formatNumber(r.unmet)} unmet.`,
  )

  return (
    <figure>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <span className="text-[17px] font-semibold">
          {formatNumber(plan.allocated)} of {formatNumber(plan.demand)} {unit} covered
          <span className="font-normal text-muted"> · {formatPercent(plan.coverage)}</span>
        </span>
        <span className="flex gap-4 text-sm text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded-[2px] bg-action" />
            Allocated
          </span>
          <span className="inline-flex items-center gap-1.5">
            <svg width="12" height="12" aria-hidden="true">
              <rect width="12" height="12" rx="2" fill={HATCH} />
            </svg>
            Unmet
          </span>
        </span>
      </figcaption>

      <div className="relative mt-3" style={{ height: rows.length * BAND + AXIS }} aria-hidden="true">
        {/* Names and exact numbers sit above each bar, so long names never squeeze the scale. */}
        {rows.map((r, i) => (
          <p
            key={r.key}
            className="pointer-events-none absolute inset-x-0 z-10 flex justify-between gap-3 text-[15px]"
            style={{ top: i * BAND + 4 }}
          >
            <span className="truncate font-medium">{r.name}</span>
            <span className="shrink-0">
              <strong className="font-semibold">{formatNumber(r.allocated)}</strong>
              <span className="text-muted">
                {' '}
                of {formatNumber(r.demand)}
                {r.unmet > 0 && ` · ${formatNumber(r.unmet)} unmet`}
              </span>
            </span>
          </p>
        ))}
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 0, bottom: 0, left: 0 }} barSize={20}>
            <defs>
              <pattern id="unmet-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" fill="#E6ECE8" />
                <rect width="2" height="6" fill="#7A8C85" />
              </pattern>
            </defs>
            <XAxis
              type="number"
              domain={[0, max]}
              ticks={axisTicks(max)}
              interval={0}
              height={AXIS}
              tickLine={false}
              axisLine={{ stroke: '#DCE4DE' }}
              tick={<AxisTick max={max} />}
            />
            <YAxis type="category" dataKey="key" hide />
            <Tooltip cursor={{ fill: '#162621', fillOpacity: 0.04 }} content={<ChartTooltip unit={unit} />} />
            <Bar
              dataKey="allocated"
              stackId="demand"
              isAnimationActive={!reducedMotion}
              animationDuration={350}
              shape={(p: BarShapeProps) => <Segment {...p} fill={ALLOCATED} last={p.payload?.unmet === 0} />}
            />
            <Bar
              dataKey="unmet"
              stackId="demand"
              isAnimationActive={!reducedMotion}
              animationDuration={350}
              shape={(p: BarShapeProps) => <Segment {...p} fill={HATCH} last />}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <details className="mt-2 text-[15px]">
        <summary className="inline-flex min-h-11 items-center font-medium text-action underline underline-offset-4">
          Read this chart as text
        </summary>
        <p>
          {label}: {formatNumber(plan.allocated)} of {formatNumber(plan.demand)} {unit} allocated,{' '}
          {formatNumber(plan.shortage)} short, {formatNumber(plan.leftover)} left over, across{' '}
          {plural(rows.length, 'shelter')}.
        </p>
        <ul className="mt-1 list-disc pl-5">
          {sentences.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </details>
    </figure>
  )
}

type SegmentProps = Omit<BarShapeProps, 'fill'> & { fill: string; last: boolean }

/** Square at the baseline and at joins, rounded at the end, with a 2px gap between parts. */
function Segment({ x, y, width, height, fill, last }: SegmentProps) {
  const [left, top, w, h] = [Number(x), Number(y) + 7, Number(width) - (last ? 0 : 2), Number(height)]
  if (!(w > 0) || !(h > 0)) return null
  const r = last ? Math.min(4, w) : 0
  const d = `M${left},${top}h${w - r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${r - w}z`
  return <path d={d} fill={fill} />
}

interface TickProps {
  x?: number
  y?: number
  payload?: { value: number }
  max: number
}

/** Round steps from zero, three to five of them, never past the longest bar. */
function axisTicks(max: number): number[] {
  const magnitude = 10 ** Math.floor(Math.log10(max))
  const step = [0.1, 0.2, 0.25, 0.5, 1, 2].map((m) => m * magnitude).find((s) => max / s <= 5 && s >= 1) ?? 1
  return Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step)
}

/** Outer labels turn inward so neither end of the axis is cut off. */
function AxisTick({ x = 0, y = 0, payload, max }: TickProps) {
  const anchor = payload?.value === 0 ? 'start' : (payload?.value ?? 0) > max * 0.95 ? 'end' : 'middle'
  return (
    <text x={x} y={y + 12} textAnchor={anchor} fontSize={13} fill="#52645E">
      {formatNumber(payload?.value ?? 0)}
    </text>
  )
}

interface ChartTooltipProps {
  unit: string
  active?: boolean
  payload?: { payload: { name: string; allocated: number; demand: number; unmet: number } }[]
}

function ChartTooltip({ unit, active, payload }: ChartTooltipProps) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null
  return (
    <div className="max-w-64 rounded-md border border-rule bg-white px-3 py-2 text-sm shadow-lg">
      <p className="font-semibold">{row.name}</p>
      <p>
        {formatNumber(row.allocated)} {unit} allocated
      </p>
      <p>
        {formatNumber(row.unmet)} unmet of {formatNumber(row.demand)}
      </p>
      <p className="text-muted">{formatPercent(row.allocated / row.demand)} covered</p>
    </div>
  )
}
