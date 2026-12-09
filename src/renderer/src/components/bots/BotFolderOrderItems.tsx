import { ArrowUp, ArrowDown } from 'lucide-react'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { reorderSiblingBotFolders } from '../../../../shared/bots/bot-sidebar-folder-edits'
import type { BotSidebarFolder } from '../../../../shared/bots/bot-sidebar-folders'
import { commitBotFolderEdit } from './commit-bot-folder-edit'

export function BotFolderOrderItems({ folder }: { folder: BotSidebarFolder }): React.JSX.Element {
  const t = useTranslate()
  const folders = useAppStore((s) => s.botSidebarFolders.folders)
  const siblings = folders.filter((f) => f.parentId === folder.parentId)
  const index = siblings.findIndex((f) => f.id === folder.id)
  const move = (direction: -1 | 1) => {
    const { botSidebarFolders: current } = useAppStore.getState()
    const target = siblings[index + direction]
    if (target) {
      const next = reorderSiblingBotFolders(current.folders, folder.id, target.id, direction === 1)
      if (next !== current.folders) {
        commitBotFolderEdit({ ...current, folders: next })
      }
    }
  }
  return (
    <>
      <DropdownMenuItem disabled={index <= 0} onSelect={() => move(-1)}>
        <ArrowUp className="size-3.5" />
        {t('bots.folders.orderUp', 'Move folder up')}
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={index === -1 || index >= siblings.length - 1}
        onSelect={() => move(1)}
      >
        <ArrowDown className="size-3.5" />
        {t('bots.folders.orderDown', 'Move folder down')}
      </DropdownMenuItem>
    </>
  )
}
