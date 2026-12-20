import { ipcMain } from 'electron'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { windowOfSender } from '../window/app-window-registry'

export function registerBotFolderChanges(
  runtime: Pick<OrcaRuntimeService, 'notifyBotFoldersChanged'>
): void {
  ipcMain.on('bots:foldersChanged', (event) => {
    if (windowOfSender(event.sender)) {
      runtime.notifyBotFoldersChanged()
    }
  })
}
