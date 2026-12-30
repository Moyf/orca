import type {
  AgentPickerDraft,
  AgentPickerEntry,
  AgentPickerSurface
} from '#shared/agent-launch/picker/agent-launch-picker'
type Agent = AgentPickerEntry['agent']

export type AgentLaunchPickerDropdownPick = (
  agent: Agent,
  /** Absent when the user picked the agent itself, which keeps the form's own setup. */
  draft?: AgentPickerDraft,
  entry?: AgentPickerEntry,
  /** Set when the user named where the agent opens. */
  surface?: AgentPickerSurface,
  /** The user chose the draft's permission in this pane, even one it already showed. */
  permissionPicked?: boolean
) => void
