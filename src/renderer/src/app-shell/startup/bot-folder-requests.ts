import type { BotFolderReply, BotFolderRequest } from '../../../../shared/bots/bot-folder-request'

type FolderBridge = {
  onBotFolderRequest?: (callback: (data: BotFolderRequest) => void) => () => void
  replyBotFolder?: (reply: BotFolderReply) => void
}

export function bindBotFolderRequests(
  ui: FolderBridge,
  legacy: unknown,
  collapsed: readonly string[],
  signal: AbortSignal
) {
  if (legacy && !signal.aborted) {
    void import('../../components/bots/bot-folder-storage')
      .then(({ migrateFolders }) => migrateFolders(legacy, collapsed))
      .catch(console.error)
  }
  const reply = ui.replyBotFolder
  if (!reply || signal.aborted) {
    return
  }
  const stop = ui.onBotFolderRequest?.((request) => {
    void import('../../components/bots/bot-folder-commands')
      .then(({ runFolderCommand }) => runFolderCommand(request, legacy, collapsed, signal))
      .then(
        (result) => reply({ requestId: request.requestId, result }),
        (error) =>
          reply({
            requestId: request.requestId,
            error: error instanceof Error ? error.message : 'Bot folder request failed'
          })
      )
  })
  if (stop) {
    signal.addEventListener('abort', stop, { once: true })
  }
}
