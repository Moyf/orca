import { useMemo } from 'react'
import { useAppStore } from '@/store'
import { useBots, useBotHomeWorkspaces } from '@/lib/bot-catalog'
import { useBotGroups } from '@/lib/bot-group-list'
import { selectActiveBotGroupRoomId } from '@/lib/bot-group-catalog'
import { getActiveSidebarWorkspaceId } from '../../../../shared/workspace/identity/workspace-scope'
import { getHostKeyedBotSidebarEntries } from './bot-sidebar-entry-keys'
import { useArrangedBotSidebarEntries } from './use-bot-sidebar-arrangement'
import { useBotSidebarFolderRows } from './use-bot-sidebar-folder-rows'

export function useBotSidebarModel() {
  const bots = useBots()
  const groups = useBotGroups()
  const folderWorkspaces = useBotHomeWorkspaces(bots, groups)
  const activeWorkspaceId = useAppStore((s) =>
    s.activeView === 'tasks' ||
    s.activeView === 'activity' ||
    selectActiveBotGroupRoomId(s) !== null
      ? null
      : getActiveSidebarWorkspaceId(s.activeWorkspaceKey, s.activeWorktreeId)
  )
  const savedEntries = useMemo(
    () => getHostKeyedBotSidebarEntries(bots, groups, folderWorkspaces),
    [bots, groups, folderWorkspaces]
  )
  const arrangement = useArrangedBotSidebarEntries(savedEntries, activeWorkspaceId)
  const rows = useBotSidebarFolderRows(arrangement.entries, groups)
  return { bots, groups, activeWorkspaceId, savedEntries, ...arrangement, ...rows }
}
