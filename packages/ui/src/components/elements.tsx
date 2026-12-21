import type { ComponentProps, ReactNode } from 'react'
import { useId } from 'react'
import { CircleAlert, Inbox, ChevronLeft, ChevronRight } from 'lucide-react'
import { Tabs as Base, Tooltip as Tip } from 'radix-ui'
import { cn } from '../lib/utils'
import { IconButton } from './button'
export { toast, Toaster } from 'sonner'
export function Card({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'rounded-panel border border-line bg-card p-5 shadow-panel sm:p-6',
        className,
      )}
      {...props}
    />
  )
}
export function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-xs font-semibold text-foreground">
      {children}
    </span>
  )
}
const field =
  'w-full min-w-0 rounded-xl border border-border bg-card px-3 py-3 text-sm placeholder:text-muted-foreground disabled:opacity-60 aria-invalid:border-destructive'
export function Input({
  label,
  error,
  ...props
}: ComponentProps<'input'> & { label: string; error?: string }) {
  const id = useId()
  return (
    <div className="min-w-0">
      <label className="grid gap-2 text-sm font-medium">
        {label}
        <input
          {...props}
          className={cn(field, props.className)}
          aria-invalid={!!error}
          aria-describedby={error ? id : props['aria-describedby']}
        />
      </label>
      {error && (
        <p id={id} className="mt-1 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
export function DatePicker(props: ComponentProps<typeof Input>) {
  return <Input {...props} type="date" />
}
export function Select({
  label,
  ...props
}: ComponentProps<'select'> & { label: string }) {
  return (
    <label className="grid gap-2 text-sm font-medium">
      {label}
      <select {...props} className={cn(field, props.className)} />
    </label>
  )
}
export function Tabs({
  label,
  items,
}: {
  label: string
  items: Record<string, ReactNode>
}) {
  const keys = Object.keys(items)
  return (
    <Base.Root defaultValue={keys[0]}>
      <Base.List
        aria-label={label}
        className="flex flex-wrap gap-2 border-b border-line"
      >
        {keys.map((k) => (
          <Base.Trigger
            key={k}
            value={k}
            className="border-b-2 border-transparent px-3 py-3 text-sm font-semibold data-[state=active]:border-primary data-[state=active]:text-primary"
          >
            {k}
          </Base.Trigger>
        ))}
      </Base.List>
      {keys.map((k) => (
        <Base.Content className="pt-5" key={k} value={k}>
          {items[k]}
        </Base.Content>
      ))}
    </Base.Root>
  )
}
export function Tooltip({
  text,
  children,
}: {
  text: string
  children: ReactNode
}) {
  return (
    <Tip.Provider delayDuration={300}>
      <Tip.Root>
        <Tip.Trigger asChild>{children}</Tip.Trigger>
        <Tip.Portal>
          <Tip.Content
            sideOffset={5}
            className="z-50 rounded-lg bg-foreground px-3 py-2 text-sm text-background"
          >
            {text}
          </Tip.Content>
        </Tip.Portal>
      </Tip.Root>
    </Tip.Provider>
  )
}
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        'h-5 rounded-lg bg-muted motion-safe:animate-pulse',
        className,
      )}
    />
  )
}
export function State({
  error = false,
  title,
  children,
}: {
  error?: boolean
  title: string
  children?: ReactNode
}) {
  const Icon = error ? CircleAlert : Inbox
  return (
    <div
      role={error ? 'alert' : 'status'}
      className="grid justify-items-center gap-3 py-5 text-center"
    >
      <Icon
        aria-hidden
        className={error ? 'text-destructive' : 'text-primary'}
      />
      <strong>{title}</strong>
      {children}
    </div>
  )
}
export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
}: {
  caption: string
  columns: Record<string, (row: T) => ReactNode>
  rows: T[]
  rowKey: (row: T) => string
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted">
          <tr>
            {Object.keys(columns).map((k) => (
              <th scope="col" className="p-3" key={k}>
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr className="border-b border-line" key={rowKey(row)}>
              {Object.entries(columns).map(([k, render]) => (
                <td key={k} className="p-3">
                  {render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
export function Pagination({
  page,
  total,
  onChange,
}: {
  page: number
  total: number
  onChange: (n: number) => void
}) {
  return (
    <nav
      aria-label="Pagination"
      className="mt-3 flex items-center justify-end gap-3 text-sm"
    >
      <IconButton
        label="Previous page"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft />
      </IconButton>
      <span aria-live="polite">
        Page {page} of {total}
      </span>
      <IconButton
        label="Next page"
        disabled={page >= total}
        onClick={() => onChange(page + 1)}
      >
        <ChevronRight />
      </IconButton>
    </nav>
  )
}
