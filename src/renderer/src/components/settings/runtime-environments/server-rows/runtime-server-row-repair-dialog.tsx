import type React from 'react'
import { RuntimeRepairDialog } from '../../../runtime-access/RuntimeRepairDialog'

export function RuntimeServerRowRepairDialog({
  open,
  onOpenChange,
  environmentId,
  name,
  repairTriggerRef,
  menuTriggerRef
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  environmentId: string
  name: string
  repairTriggerRef: React.RefObject<HTMLButtonElement | null>
  menuTriggerRef: React.RefObject<HTMLButtonElement | null>
}): React.JSX.Element {
  return (
    <RuntimeRepairDialog
      open={open}
      onOpenChange={onOpenChange}
      environmentId={environmentId}
      name={name}
      onCloseAutoFocus={(event) => {
        const trigger = repairTriggerRef.current ?? menuTriggerRef.current
        if (trigger?.isConnected) {
          event.preventDefault()
          trigger.focus()
        }
      }}
    />
  )
}
