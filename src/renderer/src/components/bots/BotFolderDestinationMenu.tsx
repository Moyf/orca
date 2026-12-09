import { placeBotSidebarEntries } from '../../../../shared/bots/bot-sidebar-folder-edits'
import { commitBotFolderEdit } from './commit-bot-folder-edit'
import { CircleX, FolderInput, FolderPlus, RotateCcw } from 'lucide-react'
import {
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent
} from '@/components/ui/context-menu'
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator
} from '@/components/ui/dropdown-menu'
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
  const { folders, placements } = useAppStore((s) => s.botSidebarFolders)
  const context = variant === 'context'
  const Item = context ? ContextMenuItem : DropdownMenuItem
  const Label = context ? ContextMenuLabel : DropdownMenuLabel
  const Separator = context ? ContextMenuSeparator : DropdownMenuSeparator
  const move = (id: string | null | undefined) => {
    assignBotSidebarFolder(entryKeys, id)
    onMoved?.()
  }
  const locations = new Set(entryKeys.map((key) => placements[key]))
  const commonFolder = locations.size === 1 ? locations.values().next().value : undefined
  const anyInFolder = folders.some(({ id }) => locations.has(id))
  const path: string[] = []
  const destinations = listBotSidebarFolders(folders).flatMap(({ folder, depth }) => {
    path.length = depth
    path.push(folder.name)
    // Omit the row, not its subtree: its descendants are still valid moves.
    return folder.id === commonFolder ? [] : [{ id: folder.id, name: path.join(' / ') }]
  })
  return (
    <>
      <Item onSelect={() => onCreate(entryKeys)}>
        <FolderPlus className="size-3.5" />
        {t('bots.folders.newFromSelection', 'New folder from selection')}
      </Item>
      {commonFolder !== null ? (
        <Item onSelect={() => move(null)}>
          {anyInFolder ? (
            <>
              <CircleX className="size-3.5" />
              {t('bots.folders.removeFromFolder', 'Remove from folder')}
            </>
          ) : (
            <>
              <FolderInput className="size-3.5" />
              {t('bots.folders.root', 'Top level')}
            </>
          )}
        </Item>
      ) : null}
      {locations.size > Number(locations.has(undefined)) ? (
        <Item onSelect={() => move(undefined)}>
          <RotateCcw className="size-3.5" />
          {t('bots.folders.defaultLocation', 'Default location')}
        </Item>
      ) : null}
      {destinations.length > 0 ? (
        <>
          <Separator />
          <Label>{t('bots.folders.assignMenu', 'Move to folder')}</Label>
          {destinations.map(({ id, name }) => (
            <Item key={id} inset textValue={name} onSelect={() => move(id)}>
              <span className="truncate" title={name}>
                {name}
              </span>
            </Item>
          ))}
        </>
      ) : null}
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
