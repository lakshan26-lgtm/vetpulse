import { Dialog as D, AlertDialog as A } from 'radix-ui'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button, IconButton } from './button'
const overlay = 'fixed inset-0 z-40 bg-black/50'
const modal =
  'fixed left-1/2 top-1/2 z-50 w-[min(92%,28rem)] max-h-[90dvh] overflow-auto -translate-1/2 rounded-panel bg-card p-6 shadow-xl'
type Props = {
  trigger: ReactNode
  title: string
  description: string
  children?: ReactNode
}
export function Dialog({
  trigger,
  title,
  description,
  children,
  drawer = false,
  open,
  onOpenChange,
}: Props & {
  drawer?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Trigger asChild>{trigger}</D.Trigger>
      <D.Portal>
        <D.Overlay className={overlay} />
        <D.Content
          className={
            drawer
              ? 'fixed inset-y-0 left-0 z-50 w-[min(90%,22rem)] overflow-auto bg-card p-6 shadow-xl'
              : modal
          }
        >
          <D.Title className="pr-10">{title}</D.Title>
          <D.Description className="my-4 text-sm text-muted-foreground">
            {description}
          </D.Description>
          {children}
          <D.Close asChild>
            <IconButton
              label="Close panel"
              className="absolute right-2 top-2 size-11 p-0"
            >
              <X />
            </IconButton>
          </D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}
export function Drawer(
  props: Props & { open?: boolean; onOpenChange?: (open: boolean) => void },
) {
  return <Dialog {...props} drawer />
}
export function ConfirmDialog({
  trigger,
  title,
  description,
  onConfirm,
}: Props & { onConfirm: () => void }) {
  return (
    <A.Root>
      <A.Trigger asChild>{trigger}</A.Trigger>
      <A.Portal>
        <A.Overlay className={overlay} />
        <A.Content className={modal}>
          <A.Title className="text-xl font-bold">{title}</A.Title>
          <A.Description className="my-5">{description}</A.Description>
          <div className="flex flex-wrap justify-end gap-3">
            <A.Cancel asChild>
              <Button variant="outline">Cancel</Button>
            </A.Cancel>
            <A.Action asChild>
              <Button variant="danger" onClick={onConfirm}>
                Confirm
              </Button>
            </A.Action>
          </div>
        </A.Content>
      </A.Portal>
    </A.Root>
  )
}
