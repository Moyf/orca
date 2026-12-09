import { useAppStore } from '@/store'
import { reorderSiblingBotFolders } from '../../../../shared/bots/bot-sidebar-folder-edits'
import { botSidebarFolderRowId } from '../../../../shared/bots/bot-sidebar-folder-rows'
import { assignBotSidebarFolder } from './BotFolderDestinationMenu'
import { commitBotFolderEdit } from './commit-bot-folder-edit'

export function botFolderPointerDrop(
  list: HTMLElement | null,
  entries: readonly { id: string }[],
  id: string,
  x: number,
  y: number
) {
  const botSidebarFolders = useAppStore.getState().botSidebarFolders
  const element = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-bot-folder-target]')
  const folderId = element?.dataset.botFolderTarget
  if (!element || !folderId || !list?.contains(element)) {
    return null
  }
  const source = botSidebarFolders.folders.find((folder) => botSidebarFolderRowId(folder.id) === id)
  if (!source) {
    if (!entries.some((entry) => entry.id === id)) {
      return null
    }
    return {
      target: `in:${folderId}`,
      commit: () => assignBotSidebarFolder([id], folderId)
    }
  }
  const target = botSidebarFolders.folders.find((folder) => folder.id === folderId)
  if (!target || target.id === source.id || target.parentId !== source.parentId) {
    return null
  }
  const rect = element.getBoundingClientRect()
  const after = y >= rect.top + rect.height / 2
  return {
    target: (after ? 'after:' : 'before:') + folderId,
    commit: () => {
      const { botSidebarFolders: current } = useAppStore.getState()
      const folders = reorderSiblingBotFolders(current.folders, source.id, target.id, after)
      if (folders !== current.folders) {
        commitBotFolderEdit({ ...current, folders })
      }
    }
  }
}
