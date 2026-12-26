import type { PersistedUIState } from '../../../../../shared/orca-profiles/persisted-ui-state-types'
import {
  isPairingLocalCollapsedGroup,
  sharedCollapsedGroups
} from '../../../../../shared/remote-runtime/pairing/pairing-local-ui-fields'

type BotUiKey =
  | 'hideBotCreatedWorkspaces'
  | 'botSidebarView'
  | 'botSidebarFolders'
  | 'botSidebarFolderMirror'
  | 'botsVisibleHostIds'
  | 'botChatFolds'
  | 'botGroupItemsEverywhere'
  | 'botItemActivityMarks'
  | 'activityMarkSeeds'
type BotUiState = { [K in BotUiKey]: PersistedUIState[K] }

/** The Bots section's view stays this device's own when a paired host's UI state merges in. */
export function pinnedBotUiState(local: PersistedUIState): BotUiState {
  return {
    hideBotCreatedWorkspaces: local.hideBotCreatedWorkspaces,
    botSidebarView: local.botSidebarView,
    botSidebarFolders: local.botSidebarFolders,
    botSidebarFolderMirror: local.botSidebarFolderMirror,
    botsVisibleHostIds: local.botsVisibleHostIds,
    botChatFolds: local.botChatFolds,
    botGroupItemsEverywhere: local.botGroupItemsEverywhere,
    botItemActivityMarks: local.botItemActivityMarks,
    activityMarkSeeds: local.activityMarkSeeds
  }
}

function onlyBotSidebarFoldsChanged(previous: readonly string[], next: readonly string[]): boolean {
  const previousKeys = new Set(previous)
  const nextKeys = new Set(next)
  const changed = [
    ...previous.filter((key) => !nextKeys.has(key)),
    ...next.filter((key) => !previousKeys.has(key))
  ]
  return changed.length > 0 && changed.every(isPairingLocalCollapsedGroup)
}

type SidebarFoldsUpdate = Partial<Pick<PersistedUIState, 'collapsedGroups' | 'groupBy'>>

export function preparePairedBotSidebarFolds(
  updates: SidebarFoldsUpdate,
  hostUpdates: SidebarFoldsUpdate,
  previousFolds?: readonly string[]
): void {
  if (!updates.collapsedGroups) {
    return
  }
  if (
    previousFolds &&
    updates.groupBy === undefined &&
    onlyBotSidebarFoldsChanged(previousFolds, updates.collapsedGroups)
  ) {
    delete hostUpdates.collapsedGroups
  } else {
    hostUpdates.collapsedGroups = sharedCollapsedGroups(updates.collapsedGroups)
  }
}
