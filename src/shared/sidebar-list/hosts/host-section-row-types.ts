import type { HostSidebarAppearance } from '../../execution-host/appearance/host-sidebar-appearance'
import type { HostMarkAppearance } from '../../execution-host/appearance/host-mark-appearance'
import type { ExecutionHostId, ExecutionHostKind } from '../../execution-host/execution-host'
import type {
  ExecutionHostHealth,
  ExecutionHostVmState
} from '../../execution-host/execution-host-health'
import type { RuntimeCompatVerdict } from '../../remote-runtime/protocol/protocol-compat'
import type { RuntimeHostBlockedReason } from '../../remote-runtime/host-status/runtime-host-status'
import type { SshConnectionStatus } from '../../remote-runtime/ssh/ssh-types'
import type { Row } from '../row-types'

export type HostHeaderRow = {
  type: 'host-header'
  key: string
  hostId: ExecutionHostId
  kind: ExecutionHostKind
  label: string
  sidebarAppearance?: HostSidebarAppearance
  isDefaultLocalLabel?: boolean
  detail: string
  health: ExecutionHostHealth
  compatibility?: RuntimeCompatVerdict
  blockedReason?: RuntimeHostBlockedReason
  vmState?: ExecutionHostVmState
  connectionStatus?: SshConnectionStatus
  mark?: HostMarkAppearance
  collapsed: boolean
  collapsedHeaderKeys?: readonly string[]
  count: number
}

export type HostSectionRow = Row | HostHeaderRow

export type HostSectionOption = {
  id: ExecutionHostId
  kind: ExecutionHostKind
  label: string
  sidebarAppearance?: HostSidebarAppearance
  isDefaultLocalLabel?: boolean
  detail: string
  health: ExecutionHostHealth
  compatibility?: RuntimeCompatVerdict
  blockedReason?: RuntimeHostBlockedReason
  vmState?: ExecutionHostVmState
  connectionStatus?: SshConnectionStatus
  mark?: HostMarkAppearance
}
