import { toRuntimeExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { HostMarkDialog } from '@/components/sidebar/host-mark/HostMarkDialog'

export function RuntimeServerRowAppearanceDialog({
  open,
  onOpenChange,
  environmentId,
  label
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  environmentId: string
  label: string
}): React.JSX.Element {
  return (
    <HostMarkDialog
      open={open}
      onOpenChange={onOpenChange}
      hostId={toRuntimeExecutionHostId(environmentId)}
      label={label}
    />
  )
}
