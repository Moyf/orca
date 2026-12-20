import { useAppStore } from '@/store'
import { unfoldBotFolder } from './bot-folder-storage'
import { recordCollapsedGroupChanges } from '@/store/slices/ui/collapsed-group-toggle'
import { BOTS_GROUP_KEY } from '../../../../shared/sidebar-list/sections/group-keys'

function unfoldKeys(keys: readonly string[]): void {
  const { collapsedGroups, setCollapsedGroups } = useAppStore.getState()
  const folded = keys.filter((key) => collapsedGroups.has(key))
  if (folded.length > 0) {
    const next = new Set(collapsedGroups)
    for (const key of folded) {
      next.delete(key)
    }
    setCollapsedGroups(recordCollapsedGroupChanges(collapsedGroups, next, folded))
  }
}

export function unfoldBotSidebarEntry(
  entryKey: string,
  additionalKeys: Iterable<string> = [BOTS_GROUP_KEY]
): void {
  unfoldKeys([...additionalKeys])
  unfoldBotFolder(entryKey, () => true)
}
