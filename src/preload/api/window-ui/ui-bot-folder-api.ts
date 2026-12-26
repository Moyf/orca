import type { BotFolderRequest, BotFolderReply } from '../../../shared/bots/bot-folder-request'

export type UiBotFolderApi = {
  onBotFolderRequest?: (callback: (data: BotFolderRequest) => void) => () => void
  notifyBotFoldersChanged?: () => void
  replyBotFolder?: (reply: BotFolderReply) => void
}
