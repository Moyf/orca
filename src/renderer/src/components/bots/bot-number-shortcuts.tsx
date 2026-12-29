import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useLayoutEffect } from 'react'
import type { Bot } from '../../../../shared/bot-types'
import type { BotSidebarSelectionEntry } from './sidebar/ordering/use-bot-sidebar-selection'
import { useBotWindowScopedLists } from './hosts/bot-window-scope'
import { useBotSidebarList } from './sidebar/use-bot-sidebar-list'
import { BOTS_GROUP_KEY } from '../../../../shared/sidebar-list/sections/group-keys'
import { openBotFromSidebar } from './sidebar/rows/BotRow'
import type { BotWindowClaim } from '#shared/window-ownership/window-claims'

let visibleBots: readonly Bot[] = []
let searchBots: readonly Bot[] | null = null
let onOpenBot = (): void => {}

export function setBotSearchShortcutTargets(bots: readonly Bot[] | null): void {
  searchBots = bots
}

export function useBotShortcutTargets(bots: readonly Bot[], onOpen: () => void): void {
  useLayoutEffect(() => {
    visibleBots = bots
    onOpenBot = onOpen
    return () => {
      visibleBots = []
    }
  }, [bots, onOpen])
}

const noop = (): void => {}

export function useVisibleBotShortcuts(
  entries: readonly BotSidebarSelectionEntry[],
  collapsed: boolean,
  onOpen: () => void
): void {
  useBotShortcutTargets(
    collapsed ? [] : entries.flatMap((entry) => (entry.kind === 'bot' ? [entry.bot] : [])),
    onOpen
  )
}

export function BotShortcutModel({
  windowScoped = false,
  tabScoped = false,
  scopedClaims,
  onOpenBot = noop
}: {
  windowScoped?: boolean
  tabScoped?: boolean
  scopedClaims?: readonly BotWindowClaim[]
  onOpenBot?: () => void
}): null {
  const { savedEntries } = useBotWindowScopedLists(windowScoped, scopedClaims)
  const { entries } = useBotSidebarList(savedEntries, null, null, tabScoped, !tabScoped)
  const collapsed = useAppStoreKey('collapsedGroups', (value) => value.has(BOTS_GROUP_KEY))
  useVisibleBotShortcuts(entries, collapsed && !tabScoped, onOpenBot)
  return null
}

export function activateBotNumberShortcut(index: number): void {
  const bot = (searchBots ?? visibleBots)[index]
  if (bot) {
    openBotFromSidebar(bot, onOpenBot)
  }
}
