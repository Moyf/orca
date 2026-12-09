import { FolderInput, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { BotFolderDestinationMenu } from './BotFolderDestinationMenu'

export function BotSelectionToolbar({
  entryKeys,
  onCreate,
  onClear,
  portalContainer
}: {
  entryKeys: readonly string[]
  onCreate: (keys: readonly string[]) => void
  onClear: () => void
  portalContainer: HTMLElement | null
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex items-center gap-1 px-2 py-1 text-xs">
      <span className="mr-auto truncate text-muted-foreground" role="status">
        {t('auto.components.right.sidebar.BulkActionBar.selectedCount', '{{count}} selected', {
          count: entryKeys.length
        })}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="xs" variant="ghost">
            <FolderInput />
            {t('bots.folders.assignMenu', 'Move to folder')}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" portalContainer={portalContainer}>
          <BotFolderDestinationMenu entryKeys={entryKeys} onCreate={onCreate} onMoved={onClear} />
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        size="icon-xs"
        variant="ghost"
        onClick={onClear}
        aria-label={t(
          'auto.components.right.sidebar.BulkActionBar.clearSelection',
          'Clear selection'
        )}
      >
        <X />
      </Button>
    </div>
  )
}
