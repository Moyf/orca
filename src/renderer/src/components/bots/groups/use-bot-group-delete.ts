import { LOCAL_EXECUTION_HOST_ID } from '#shared/execution-host/execution-host'
import { botErrorText } from '../core/bot-presentation'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { useConfirmationDialog } from '@/lib/confirmation/confirmation-dialog-context'
import { deleteBotGroup } from '@/lib/bot-group-catalog'
import type { BotGroup } from '../../../../../shared/bots/groups/bot-group'

function forgetGroupFromSidebar(group: BotGroup) {
  void import('../folders/bot-folder-storage')
    .then(({ forgetDeletedGroup }) => forgetDeletedGroup(`${group.hostId}/${group.id}`))
    .catch(console.error)
}

/** Confirms, then deletes; true once the group is gone. */
export function useBotGroupDelete(): (group: BotGroup) => Promise<boolean> {
  const t = useTranslate()
  const confirm = useConfirmationDialog()
  return async (group) => {
    const confirmed = await confirm({
      title: t('bots.groups.deleteTitle', 'Delete {{name}}?', { name: group.name }),
      description: t('bots.groups.deleteDescription', 'Its bots are not deleted.'),
      confirmLabel: t('bots.groups.deleteConfirm', 'Delete group chat'),
      confirmVariant: 'destructive'
    })
    if (!confirmed) {
      return false
    }
    try {
      const result = await deleteBotGroup(group)
      if (group.hostId !== LOCAL_EXECUTION_HOST_ID || !result?.sidebarUpdated) {
        forgetGroupFromSidebar(group)
      }
      return true
    } catch (error) {
      toast.error(botErrorText(error))
      return false
    }
  }
}
