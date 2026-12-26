import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { appStoreActions } from '@/store/actions'
import { botWorkerLineRowKey } from '../../../../shared/sidebar-list/sidebar-reveal-target'
import type { BotsRevealRequest } from './bots-sidebar-reveal-context'

export function finishBotsRevealRename(
  finished: BotsRevealRequest,
  revealedDepth: 0 | 1 | 2 | 3
): void {
  if (!finished.beginRename) {
    return
  }
  if (finished.target.worker && revealedDepth === 3) {
    const { worker } = finished.target
    appStoreActions.setRenamingWorktreeId({
      worktreeId: worker.id,
      rowKey: botWorkerLineRowKey(worker.identity)
    })
  } else {
    toast.info(
      translate(
        'sidebar.revealCurrent.renameUnlisted',
        'This workspace isn’t listed in the sidebar right now, so it can’t be renamed there.'
      )
    )
  }
}
