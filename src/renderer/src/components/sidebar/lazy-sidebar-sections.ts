import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
export const SidebarBotsSection = lazyWithRetry(() =>
  import('@/components/bots/SidebarBotsSection').then((module) => ({
    default: module.SidebarBotsSection
  }))
)
export const BotShortcutModel = lazyWithRetry(() =>
  import('@/components/bots/bot-number-shortcuts').then((module) => ({
    default: module.BotShortcutModel
  }))
)

export const AgentDashboardSidebarHost = lazyWithRetry(
  () => import('../dashboard/sidebar/AgentDashboardSidebarHost')
)
