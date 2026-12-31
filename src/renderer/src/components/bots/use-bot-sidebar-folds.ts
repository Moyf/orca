import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import * as group from '#shared/sidebar-list/sections/group-keys'
import { folderWorkspaceKey } from '#shared/workspace/identity/workspace-scope'
import * as pending from '../sidebar/worktree-list/navigation/pending-reveal-inputs'
import { observeBotActiveLine } from './sidebar/bot-auto-unfold-memory'
import { useBotCollapseAll, type BotCollapseAll } from './sidebar/use-bot-collapse-all'
import type { useBotSidebarList } from './sidebar/use-bot-sidebar-list'
import type { BotSidebarSearchState } from './sidebar/use-bot-sidebar-search'
import type { BotSidebarSelectionEntry } from './sidebar/ordering/use-bot-sidebar-selection'

export function useBotSectionFold(
  standalone: boolean,
  tabScoped: boolean,
  search: Pick<BotSidebarSearchState, 'open' | 'endForFold'>
) {
  const savedCollapsed = useAppStoreKey('collapsedGroups', (s) => s.has(group.BOTS_GROUP_KEY))
  // Folds even while empty, so the onboarding card can be put away. A fold landing mid-search
  // (another writer) still leaves the results showing until the search ends.
  const collapsed = !standalone && !tabScoped && savedCollapsed && !search.open
  const toggleBots = (): void => {
    if (!collapsed) {
      pending.cancelBotsReveal()
    }
    if (!search.endForFold()) {
      appStoreActions.toggleCollapsedGroup(group.BOTS_GROUP_KEY)
    }
  }
  return { collapsed, toggleBots }
}

export function useBotSidebarCollapseAll(
  list: ReturnType<typeof useBotSidebarList>,
  savedEntries: readonly BotSidebarSelectionEntry[]
): BotCollapseAll | null {
  const collapseAll = useBotCollapseAll(list.arranged, savedEntries, list.homeWorkers)
  pending.useDropInactiveBotsReveal()
  // Remember the line at fold time, even if its row hasn't mounted yet.
  const toggleAll = (): void => {
    if (!collapseAll?.allCollapsed) {
      pending.cancelBotsReveal()
      for (const { homeId, lineId } of pending.readActiveBotWorkerLines(savedEntries)) {
        observeBotActiveLine(group.getLineageGroupKey(folderWorkspaceKey(homeId)), lineId, true)
      }
    }
    collapseAll?.toggle()
  }
  return collapseAll && { ...collapseAll, toggle: toggleAll }
}
