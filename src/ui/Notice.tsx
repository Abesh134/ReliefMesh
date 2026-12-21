import { CircleAlert, CircleCheck, CircleHelp, Info } from 'lucide-react'
import type { ReactNode } from 'react'

const tones = {
  info: { icon: Info, box: 'border-rule bg-white', ink: 'text-muted' },
  good: { icon: CircleCheck, box: 'border-action/40 bg-action-wash', ink: 'text-action' },
  review: { icon: CircleHelp, box: 'border-review/40 bg-review-wash', ink: 'text-review' },
  alert: { icon: CircleAlert, box: 'border-alert/40 bg-alert-wash', ink: 'text-alert' },
}

interface Props {
  tone: keyof typeof tones
  title: string
  children?: ReactNode
}

export function Notice({ tone, title, children }: Props) {
  const { icon: Icon, box, ink } = tones[tone]
  return (
    <div role={tone === 'alert' ? 'alert' : 'status'} className={`flex gap-3 rounded-md border p-4 ${box}`}>
      <Icon size={20} aria-hidden className={`mt-0.5 shrink-0 ${ink}`} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-1 text-[15px]">{children}</div>}
      </div>
    </div>
  )
}
