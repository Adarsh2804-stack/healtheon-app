import * as RadixDialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from './Button'

interface ConfirmDialogProps {
  trigger: ReactNode
  title: string
  description: string
  confirmLabel?: string
  onConfirm: () => void
  variant?: 'primary' | 'danger'
}

export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel = 'Confirm',
  onConfirm,
  variant = 'primary',
}: ConfirmDialogProps) {
  return (
    <RadixDialog.Root>
      <RadixDialog.Trigger asChild>
        <span>{trigger}</span>
      </RadixDialog.Trigger>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-foreground/30 backdrop-blur-sm" />
        <RadixDialog.Content
          className="fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 bg-card border border-border rounded-lg shadow-lg p-6 focus:outline-none"
        >
          <div className="flex items-start justify-between mb-4">
            <RadixDialog.Title className="font-display text-base font-semibold text-foreground">
              {title}
            </RadixDialog.Title>
            <RadixDialog.Close asChild>
              <button
                className="ml-4 rounded-sm text-muted hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </RadixDialog.Close>
          </div>
          <RadixDialog.Description className="text-sm text-muted mb-6">
            {description}
          </RadixDialog.Description>
          <div className="flex justify-end gap-2">
            <RadixDialog.Close asChild>
              <Button variant="secondary" size="sm">
                Cancel
              </Button>
            </RadixDialog.Close>
            <RadixDialog.Close asChild>
              <Button variant={variant} size="sm" onClick={onConfirm}>
                {confirmLabel}
              </Button>
            </RadixDialog.Close>
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
