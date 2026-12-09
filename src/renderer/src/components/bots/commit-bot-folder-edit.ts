import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import type { BotSidebarFolderState } from '../../../../shared/bots/bot-sidebar-folders'

export function commitBotFolderEdit(next: BotSidebarFolderState): void {
  const { botSidebarFolders: before, setBotSidebarFolders } = useAppStore.getState()
  if (before === next) {
    return
  }
  setBotSidebarFolders(next)
  toast(translate('bots.folders.updated', 'Sidebar folders updated'), {
    action: {
      label: translate('bots.avatar.intake.undo', 'Undo'),
      onClick: () => {
        // Never revert more recent folder edits from this or another window.
        if (useAppStore.getState().botSidebarFolders === next) {
          setBotSidebarFolders(before)
        } else {
          toast.info(
            translate('bots.folders.changed', 'Folders changed again; nothing was undone.')
          )
        }
      }
    }
  })
}
