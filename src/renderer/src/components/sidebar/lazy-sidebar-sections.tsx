import { Suspense } from 'react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
export const SidebarBotsSection = lazyWithRetry(() =>
  import('@/components/bots/SidebarBotsSection').then((module) => ({
    default: module.SidebarBotsSection
  }))
)
export const BotShortcutModel = lazyWithRetry(() =>
  import('@/components/bots/BotShortcutModel').then((module) => ({
    default: module.BotShortcutModel
  }))
)

export const AgentDashboardSidebarHost = lazyWithRetry(
  () => import('../dashboard/sidebar/AgentDashboardSidebarHost')
)

export function SidebarBotShortcuts({
  onOpenBot,
  windowScoped
}: {
  onOpenBot: () => void
  windowScoped: boolean
}) {
  return (
    <Suspense fallback={null}>
      <BotShortcutModel onOpenBot={onOpenBot} windowScoped={windowScoped} />
    </Suspense>
  )
}
