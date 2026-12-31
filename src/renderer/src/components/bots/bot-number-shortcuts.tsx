import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useLayoutEffect } from 'react'
import type { Bot } from '#shared/bot-types'
import type { BotSidebarSelectionEntry } from './sidebar/ordering/use-bot-sidebar-selection'
import { useBotWindowScopedLists } from './hosts/bot-window-scope'
import { useBotHomeWorkspaces } from '@/lib/bot-catalog'
import { useBotSidebarList } from './sidebar/use-bot-sidebar-list'
import { getHostKeyedBotSidebarEntries } from './hosts/bot-sidebar-entry-keys'
import { BOTS_GROUP_KEY } from '#shared/sidebar-list/sections/group-keys'
import { openBotFromSidebar } from './sidebar/rows/BotRow'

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

export function BotShortcutModel(): null {
  const { bots, groups } = useBotWindowScopedLists(false, undefined)
  const homes = useBotHomeWorkspaces(bots, groups)
  const saved = getHostKeyedBotSidebarEntries(bots, groups, homes)
  const { entries } = useBotSidebarList(saved, null, null, false, true)
  const collapsed = useAppStoreKey('collapsedGroups', (value) => value.has(BOTS_GROUP_KEY))
  useVisibleBotShortcuts(entries, collapsed, noop)
  return null
}

export function activateBotNumberShortcut(index: number): void {
  const bot = (searchBots ?? visibleBots)[index]
  if (bot) {
    openBotFromSidebar(bot, onOpenBot)
  }
}
