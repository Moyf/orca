import { lazyWithPreload, lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'

export const BotShortcutModel = lazyWithRetry(() =>
  import('@/components/bots/bot-number-shortcuts').then((module) => ({
    default: module.BotShortcutModel
  }))
)

export const MainSidebarBotsSection = lazyWithPreload(() =>
  import('@/components/bots/sidebar/SidebarBotsSectionGate').then((module) => ({
    default: module.SidebarBotsSectionGate
  }))
)

export const SidebarBotsSection = lazyWithPreload(() =>
  import('@/components/bots/sidebar/SidebarBotsSection').then((module) => ({
    default: module.SidebarBotsSection
  }))
)

export const AgentDashboardSidebarHost = lazyWithPreload(
  () => import('../dashboard/sidebar/AgentDashboardSidebarHost')
)
