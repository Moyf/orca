import { type ReactNode, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { structuredAgentLabel } from '@/lib/agent-session/launch/structured-agent-session-launch-label'
import { useAgentDetectionTargetForWorktree } from '@/lib/agent-session/launch/inventory/useAgentDetectionTarget'
import { useAgentMenuObservation } from '../../../../agent/launch-menu/use-new-tab-agent-menu-rows'
import { useAgentLaunchPickerInventory } from '../../../../agent/use-agent-launch-picker-inventory'
import { AgentPickerAgentTabs } from '../../../../agent/AgentPickerAgentRail'
import { AgentLaunchSetupPanel } from '../../../../agent/AgentLaunchSetupPanel'
import {
  useAgentPickerDraftScope,
  useAgentPickerSetup
} from '../../../../agent/agent-launch-picker-drafts'
import { agentMenuRowSupportsChat } from '../../../../../../../shared/agent-launch/picker/agent-launch-picker-rows'
import { isTuiAgent } from '../../../../../../../shared/agent-launch/catalog/tui-agent-config'
import type { TuiAgent } from '../../../../../../../shared/agent-launch/catalog/tui-agent'
import type {
  AgentPickerDraft,
  AgentPickerDraftOwner,
  AgentPickerEntry
} from '../../../../../../../shared/agent-launch/picker/agent-launch-picker'
import { agentPickerEffectiveChoices } from '../../../../../../../shared/agent-launch/picker/agent-launch-picker-effective-choices'
import type { AgentSessionPendingProviderSwitchSummary } from '../../../../../../../shared/agent-session/agent-session-wire'
import type { NativeChatHarnessSwitchControl } from '../structured/use-native-chat-harness-switch'
import {
  buildHarnessSwitcherChatEntries,
  pendingDraftForEntry,
  switchOptionsFromChoices
} from './native-chat-harness-switcher-options'

type NativeChatHarnessSwitcherPopoverProps = {
  harnessSwitch: NativeChatHarnessSwitchControl
  activeModelPanel: ReactNode
  onClose: () => void
  onNotePick: () => void
}

function OtherAgentSetupPane({
  entry,
  draftScope,
  pendingSwitch,
  disabled,
  onCommit,
  onClose
}: {
  entry: AgentPickerEntry
  draftScope: AgentPickerDraftOwner
  pendingSwitch: AgentSessionPendingProviderSwitchSummary | undefined
  disabled: boolean
  onCommit: (agent: TuiAgent, options: Record<string, string> | undefined) => void
  onClose: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const seed = useMemo(() => pendingDraftForEntry(entry, pendingSwitch), [entry, pendingSwitch])
  const setup = useAgentPickerSetup({
    entry,
    initial: seed,
    seed,
    surface: 'chat',
    draftScope,
    mode: 'select',
    open: true
  })
  if (!setup.ready) {
    return null
  }
  const commitDraft = (draft: AgentPickerDraft, close: boolean): void => {
    const chatDraft: AgentPickerDraft = { ...draft, surface: 'chat' }
    if (!setup.accept(chatDraft, !close)) {
      return
    }
    const effective = agentPickerEffectiveChoices(entry, chatDraft)
    onCommit(entry.agent, switchOptionsFromChoices(effective))
    if (close) {
      onClose()
    }
  }
  return (
    <AgentLaunchSetupPanel
      entry={entry}
      mode="select"
      draft={setup.draft}
      getDraft={setup.getDraft}
      disabled={disabled}
      autoFocus
      onDraftChange={(next, edit) => {
        const previousEffort = setup.getDraft()?.choices.options?.effort
        setup.change(next)
        if (edit === 'choice' || edit === 'speed') {
          const effortPicked = edit === 'choice' && next.choices.options?.effort !== previousEffort
          commitDraft(next, effortPicked)
        }
      }}
      onPickModel={(next, close) => {
        setup.change(next)
        commitDraft(next, close)
      }}
      onUse={(next) => {
        commitDraft(next, true)
        return true
      }}
    >
      {entry.surfaces.includes('chat') ? (
        <div className="flex items-center justify-end border-t border-border px-2.5 py-2">
          <Button
            type="button"
            size="xs"
            disabled={disabled}
            onClick={() => {
              const current = setup.getDraft()
              if (current) {
                commitDraft(current, true)
              }
            }}
          >
            {t('components.native-chat.harnessSwitch.switchTo', 'Switch to {{agent}}', {
              agent: entry.label
            })}
          </Button>
        </div>
      ) : null}
    </AgentLaunchSetupPanel>
  )
}

function HarnessSwitcherBody({
  entries,
  harnessSwitch,
  paneAgent,
  onSelectPane,
  activeModelPanel,
  onClose,
  onNotePick
}: NativeChatHarnessSwitcherPopoverProps & {
  entries: AgentPickerEntry[]
  paneAgent: TuiAgent | null
  onSelectPane: (agent: TuiAgent) => void
}): React.JSX.Element {
  const t = useTranslate()
  const draftScope = useAgentPickerDraftScope()
  const chatEntries = useMemo(
    () =>
      buildHarnessSwitcherChatEntries(
        entries,
        harnessSwitch.activeAgent,
        harnessSwitch.selectedAgent
      ),
    [entries, harnessSwitch.activeAgent, harnessSwitch.selectedAgent]
  )

  const activeTuiAgent = isTuiAgent(harnessSwitch.activeAgent) ? harnessSwitch.activeAgent : null
  const currentPaneAgent =
    paneAgent ??
    (isTuiAgent(harnessSwitch.selectedAgent) ? harnessSwitch.selectedAgent : activeTuiAgent)
  const paneEntry = currentPaneAgent
    ? (chatEntries.find((entry) => entry.agent === currentPaneAgent) ?? null)
    : null
  const showingLiveActive = currentPaneAgent === harnessSwitch.activeAgent
  // Clicking a tab browses that agent's models without committing until the user picks a model,
  // effort, Enter, or Switch — matching the launch picker.
  const handleSelectTab = (next: TuiAgent): void => {
    onSelectPane(next)
  }

  return (
    <div
      className="scrollbar-sleek flex min-h-0 flex-col overflow-y-auto [&_[cmdk-list]]:min-h-18 [&_[cmdk-root]]:min-h-28"
      data-agent-launch-picker="true"
      onKeyDownCapture={(event) => {
        // Shift+Tab from search returns focus to the active agent tab.
        if (
          event.key === 'Tab' &&
          event.shiftKey &&
          event.target instanceof HTMLElement &&
          event.target.matches('[cmdk-input]')
        ) {
          event.preventDefault()
          event.stopPropagation()
          event.currentTarget
            .querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
            ?.focus()
        }
      }}
    >
      {chatEntries.length > 0 ? (
        <AgentPickerAgentTabs
          entries={chatEntries}
          pane={currentPaneAgent}
          onSelect={handleSelectTab}
        />
      ) : null}
      {showingLiveActive || !paneEntry ? (
        activeModelPanel
      ) : (
        <OtherAgentSetupPane
          key={paneEntry.agent}
          entry={paneEntry}
          draftScope={draftScope}
          pendingSwitch={
            harnessSwitch.pendingSwitch?.agent === paneEntry.agent
              ? harnessSwitch.pendingSwitch
              : undefined
          }
          disabled={harnessSwitch.switching}
          onCommit={(agent, nextOptions) => {
            onNotePick()
            void harnessSwitch.switchTo(agent, nextOptions)
          }}
          onClose={onClose}
        />
      )}
      {harnessSwitch.pendingSwitch ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2 border-t border-border px-2.5 py-1.5 text-xs text-muted-foreground"
        >
          <span>
            {t(
              'components.native-chat.harnessSwitch.pendingNextTurn',
              'Switches to {{agent}} for your next message',
              { agent: structuredAgentLabel(harnessSwitch.pendingSwitch.agent) }
            )}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={harnessSwitch.switching}
            onClick={() => {
              onNotePick()
              void harnessSwitch.switchTo(harnessSwitch.activeAgent)
            }}
          >
            {t('common.cancel', 'Cancel')}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function ObservedHarnessSwitcherPopover(
  props: NativeChatHarnessSwitcherPopoverProps & {
    paneAgent: TuiAgent | null
    onSelectPane: (agent: TuiAgent) => void
  }
): React.JSX.Element {
  const { harnessSwitch, paneAgent } = props
  const worktreeDetectionTarget = useAgentDetectionTargetForWorktree(
    harnessSwitch.worktreeId ?? null
  )
  const fallbackDetectionTarget = useMemo(() => {
    if (harnessSwitch.worktreeId) {
      return undefined
    }
    if (harnessSwitch.target?.kind === 'environment') {
      return { kind: 'runtime' as const, environmentId: harnessSwitch.target.environmentId }
    }
    return { kind: 'local' as const }
  }, [harnessSwitch.worktreeId, harnessSwitch.target])
  const detectionTarget = worktreeDetectionTarget ?? fallbackDetectionTarget
  const observation = useAgentMenuObservation(
    harnessSwitch.worktreeId ?? null,
    true,
    detectionTarget,
    { wakeOnOpen: true }
  )
  // Filter out terminal-only rows and the active agent (whose options come from the live session)
  // before inventory acquisition so neither starts unused model-catalog jobs.
  const chatModel = useMemo(
    () =>
      observation.model.state === 'settled'
        ? {
            ...observation.model,
            rows: observation.model.rows.filter(
              (row) =>
                row.agent !== harnessSwitch.activeAgent &&
                (agentMenuRowSupportsChat(row) || row.agent === harnessSwitch.selectedAgent)
            )
          }
        : observation.model,
    [observation.model, harnessSwitch.activeAgent, harnessSwitch.selectedAgent]
  )
  const observedEntries = useAgentLaunchPickerInventory(
    harnessSwitch.worktreeId,
    chatModel,
    true,
    paneAgent && paneAgent !== harnessSwitch.activeAgent ? paneAgent : undefined
  )
  return <HarnessSwitcherBody {...props} entries={observedEntries} />
}

/** Mounted only while the composer model/harness popover is open so closed chats add zero overhead. */
export function NativeChatHarnessSwitcherPopover(
  props: NativeChatHarnessSwitcherPopoverProps
): React.JSX.Element {
  const selectedTuiAgent = isTuiAgent(props.harnessSwitch.selectedAgent)
    ? props.harnessSwitch.selectedAgent
    : null
  const [paneAgent, setPaneAgent] = useState<TuiAgent | null>(selectedTuiAgent)
  const [seenSelected, setSeenSelected] = useState(selectedTuiAgent)
  if (selectedTuiAgent !== seenSelected) {
    setSeenSelected(selectedTuiAgent)
    setPaneAgent(selectedTuiAgent)
  }
  if (props.harnessSwitch.entries) {
    return (
      <HarnessSwitcherBody
        {...props}
        entries={props.harnessSwitch.entries}
        paneAgent={paneAgent}
        onSelectPane={setPaneAgent}
      />
    )
  }
  return (
    <ObservedHarnessSwitcherPopover {...props} paneAgent={paneAgent} onSelectPane={setPaneAgent} />
  )
}
