import type { ReactNode, Ref } from 'react'
import type { AgentPickerChoice } from './agent-picker-search-rows'
import type { AgentPickerRailVariant } from './AgentPickerAgentRail'
import type {
  AgentPickerDraft,
  AgentPickerDraftOwner,
  AgentPickerEntry,
  AgentPickerSurface
} from '../../../../shared/agent-launch/picker/agent-launch-picker'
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

export type AgentLaunchPickerDropdownProps = {
  entries: AgentPickerEntry[]
  /** The agent the form holds now. */
  agent: Agent | null
  value?: AgentPickerDraft
  draftForEntry?: (entry: AgentPickerEntry) => AgentPickerDraft
  draftScope: AgentPickerDraftOwner
  disabled?: boolean
  selectAgentOnTab?: boolean
  initialQuery?: string
  searchInputRef?: Ref<HTMLInputElement>
  defaultAgent?: Agent | 'blank' | null
  onSetDefault?: (agent: Agent) => void
  /** The agent whose pane is showing, so its catalog loads. */
  onPaneChange: (agent: Agent) => void
  onPick: AgentLaunchPickerDropdownPick
  onClose: () => void
  /** Rows under the card that are not agents; `leading` ones go over the agent rail instead. */
  choices?: readonly AgentPickerChoice[]
  /** A tile atop the agent rail, also listed by search; current when the form holds no agent. */
  blankTerminal?: AgentPickerChoice
  /** Visual variant; `switcher` matches the in-chat switcher mock with a fixed whole-row list. */
  variant?: AgentPickerRailVariant
  effortDefault?: boolean
  /** Returns why a rail agent is locked out, or null when selectable. */
  agentDisabledReason?: (entry: AgentPickerEntry) => string | null
  /** A row under the setup. */
  footer?: ReactNode
  presetScope?: string
}
