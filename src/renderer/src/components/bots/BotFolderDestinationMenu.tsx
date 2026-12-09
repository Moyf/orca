import { placeBotSidebarEntries } from '../../../../shared/bots/bot-sidebar-folder-edits'
import { commitBotFolderEdit } from './commit-bot-folder-edit'
import { FolderInput, FolderPlus } from 'lucide-react'
import {
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent
} from '@/components/ui/context-menu'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { listBotSidebarFolders } from '../../../../shared/bots/bot-sidebar-folders'
import { unfoldBotSidebarEntry, unfoldBotSidebarFolder } from './unfold-bot-sidebar-folders'

type DestinationProps = {
  entryKeys: readonly string[]
  onCreate: (keys: readonly string[]) => void
  onMoved?: () => void
}

export function assignBotSidebarFolder(
  entryKeys: readonly string[],
  destination: string | null | undefined
): void {
  const { botSidebarFolders } = useAppStore.getState()
  const next = placeBotSidebarEntries(botSidebarFolders, entryKeys, destination)
  if (next !== botSidebarFolders) {
    commitBotFolderEdit(next)
  }
  if (destination) {
    unfoldBotSidebarFolder(destination)
  } else if (entryKeys.length === 1) {
    unfoldBotSidebarEntry(entryKeys[0]!)
  }
}

export function BotFolderDestinationMenu({
  entryKeys,
  onCreate,
  onMoved,
  variant
}: DestinationProps & { variant?: 'context' | 'dropdown' }): React.JSX.Element {
  const t = useTranslate()
  const folders = useAppStore((s) => s.botSidebarFolders.folders)
  const Item = variant === 'context' ? ContextMenuItem : DropdownMenuItem
  const move = (id: string | null | undefined) => {
    assignBotSidebarFolder(entryKeys, id)
    onMoved?.()
  }
  const path: string[] = []
  return (
    <>
      <Item onSelect={() => move(undefined)}>
        {t('bots.folders.defaultLocation', 'Default location')}
      </Item>
      <Item onSelect={() => move(null)}>{t('bots.folders.root', 'Top level')}</Item>
      {listBotSidebarFolders(folders).map(({ folder, depth }) => {
        path.length = depth
        path.push(folder.name)
        return (
          <Item key={folder.id} onSelect={() => move(folder.id)}>
            <span className="truncate" title={path.join(' / ')}>
              {path.join(' / ')}
            </span>
          </Item>
        )
      })}
      <Item onSelect={() => onCreate(entryKeys)}>
        <FolderPlus className="size-3.5" />
        {t('bots.folders.createTitle', 'New folder')}
      </Item>
    </>
  )
}

export function BotFolderContextSubmenu(props: DestinationProps): React.JSX.Element {
  const t = useTranslate()
  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger>
        <FolderInput className="size-3.5" />
        {t('bots.folders.assignMenu', 'Move to folder')}
      </ContextMenuSubTrigger>
      <ContextMenuSubContent className="max-h-72 max-w-80 overflow-y-auto">
        <BotFolderDestinationMenu {...props} variant="context" />
      </ContextMenuSubContent>
    </ContextMenuSub>
  )
}
