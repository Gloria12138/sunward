import { type ButtonHTMLAttributes, type ReactNode } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { twMerge } from 'tailwind-merge'
import { clsx } from 'clsx'
import * as Dialog from '@radix-ui/react-dialog'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import {
  BriefcaseBusiness,
  PanelsTopLeft,
  Leaf,
  Coffee,
  BookOpen,
  X,
  Ellipsis,
  LoaderCircle,
  Check,
} from 'lucide-react'
import { labels } from '../../shared/domain'
const styles = cva(
  'btn inline-flex items-center justify-center shrink-0 gap-2 font-medium disabled:opacity-50 transition-colors',
  {
    variants: {
      variant: {
        default: 'primary',
        outline: 'outlineBtn',
        ghost: 'ghost',
        quiet: 'quietBtn',
        danger: 'danger',
      },
      size: { sm: 'sm', md: 'md', icon: 'iconBtn' },
    },
    defaultVariants: { variant: 'outline', size: 'md' },
  },
)
type Props = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof styles> & { busy?: boolean }
export function Button({ className, variant, size, busy, children, ...p }: Props) {
  return (
    <button
      type="button"
      {...p}
      disabled={p.disabled || busy}
      className={twMerge(clsx(styles({ variant, size }), className))}
    >
      {busy ? <LoaderCircle className="animate-spin" /> : null}
      {children}
    </button>
  )
}
export function IconButton({ label, children, ...props }: Props & { label: string }) {
  return (
    <Button variant="ghost" size="icon" {...props} title={label} aria-label={label}>
      {children}
    </Button>
  )
}
export const icons = [BriefcaseBusiness, PanelsTopLeft, BookOpen, Leaf, Coffee]
export function Tag({ n }: { n: number }) {
  const Icon = icons[n]
  return (
    <span className={'tag cat' + n}>
      <Icon />
      {labels[n]}
    </span>
  )
}
export function Progress({ n, total }: { n: number; total: number }) {
  return (
    <div className="track">
      <div style={{ width: (total ? Math.min(n / total, 1) * 100 : 0) + '%' }} />
    </div>
  )
}
export function Sheet({
  title,
  close,
  children,
  cls = '',
}: {
  title: ReactNode
  close: () => void
  children: ReactNode
  cls?: string
}) {
  return (
    <Dialog.Root open onOpenChange={(v) => !v && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="veil" />
        <Dialog.Content className={'panel ' + cls} aria-describedby={undefined}>
          <div className="panelHead">
            <Dialog.Title>{title}</Dialog.Title>
            <IconButton label="关闭" onClick={close}>
              <X />
            </IconButton>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export function Menu({ label, items }: { label: string; items: [string, () => void][] }) {
  return (
    <Dropdown.Root>
      <Dropdown.Trigger aria-label={label} className="dotMenu">
        <Ellipsis />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content className="menu" align="end" sideOffset={6}>
          {items.map(([x, fn]) => (
            <Dropdown.Item key={x} onSelect={fn}>
              {x}
            </Dropdown.Item>
          ))}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  )
}
export function Checkbox({
  checked,
  label,
  onClick,
}: {
  checked: boolean
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={'check ' + (checked ? 'checked' : '')}
      aria-label={label}
      onClick={onClick}
    >
      {checked && <Check />}
    </button>
  )
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}
