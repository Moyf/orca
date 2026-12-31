import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
export const BotShortcutModel = lazyWithRetry(() =>
  import('@/components/bots/bot-number-shortcuts').then((module) => ({
    default: module.BotShortcutModel
  }))
)
