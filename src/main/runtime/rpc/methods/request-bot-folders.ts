import type {
  BotFolderOperation,
  BotFolderReply,
  BotFolderResult
} from '../../../../shared/bots/bot-folder-request'
import { MAIN_WINDOW_KEY } from '../../../../shared/window-ownership/window-claims'
import { getRuntimeDesktopSurface } from '../../construction/runtime-desktop-surface'

export async function requestBotFolders(
  operation: BotFolderOperation,
  timeoutMs = 5000
): Promise<BotFolderResult> {
  const desktop = getRuntimeDesktopSurface()
  const windowId = desktop.windowIdOfKey?.(MAIN_WINDOW_KEY)
  if (windowId == null || !desktop.hasLiveRenderer(windowId)) {
    throw new Error('Bot folders require an open Orca desktop window')
  }
  const reply = await desktop.requestRenderer<BotFolderReply>(windowId, {
    channel: 'bots:folderRequest',
    replyChannel: 'bots:folderReply',
    payload: { operation, expiresAt: Date.now() + timeoutMs },
    timeoutMs,
    timeoutMessage: 'Bot folder request timed out. Check the layout before retrying.'
  })
  if ('error' in reply) {
    throw new Error(reply.error)
  }
  if (!reply.result?.botSidebarFolders) {
    throw new Error('Bot folder request was not acknowledged')
  }
  return reply.result
}
