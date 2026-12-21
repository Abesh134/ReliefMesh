import type { ButtonHTMLAttributes, ComponentType, ReactNode } from 'react'

type Kind = 'primary' | 'secondary' | 'quiet' | 'danger'

const base =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-center text-[15px] leading-tight font-semibold transition-colors'

const kinds: Record<Kind, string> = {
  primary: 'bg-action text-white hover:bg-action-deep disabled:bg-edge',
  secondary: 'border border-edge bg-white text-ink hover:bg-action-wash disabled:text-muted disabled:hover:bg-white',
  quiet: 'text-action underline decoration-1 underline-offset-4 hover:decoration-2',
  danger: 'bg-alert text-white hover:brightness-90',
}

type Icon = ComponentType<{ size?: number; 'aria-hidden'?: boolean }>

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  kind?: Kind
  icon?: Icon
}

export function Button({ kind = 'primary', icon: Icon, className = '', children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={`${base} ${kinds[kind]} ${className}`} {...rest}>
      {Icon && <Icon size={18} aria-hidden />}
      {children}
    </button>
  )
}

interface LinkProps {
  to: string
  kind?: Kind
  icon?: Icon
  className?: string
  children: ReactNode
}

export function ButtonLink({ to, kind = 'primary', icon: Icon, className = '', children }: LinkProps) {
  return (
    <a href={`#${to}`} className={`${base} ${kinds[kind]} ${className}`}>
      {Icon && <Icon size={18} aria-hidden />}
      {children}
    </a>
  )
}
