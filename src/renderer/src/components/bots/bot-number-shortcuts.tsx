import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useLayoutEffect } from 'react'
import type { Bot } from '../../../../shared/bot-types'
import type { BotSidebarTreeRow } from '../../../../shared/bots/bot-sidebar-folder-rows'
import { BOTS_GROUP_KEY } from '../../../../shared/sidebar-list/sections/group-keys'
import { useBotSidebarModel } from './use-bot-sidebar-model'
import { openBotFromSidebar } from './BotRow'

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

export function visibleTreeBots<
  Entry extends { kind: 'bot'; id: string; bot: Bot } | { kind: 'group'; id: string }
>(rows: readonly BotSidebarTreeRow<Entry>[], collapsed: boolean): Bot[] {
  return collapsed
    ? []
    : rows.flatMap((row) =>
        row.kind !== 'folder' && row.entry.kind === 'bot' ? [row.entry.bot] : []
      )
}

export function BotShortcutModel(): null {
  const { treeRows } = useBotSidebarModel()
  const collapsed = useAppStoreKey('collapsedGroups', (value) => value.has(BOTS_GROUP_KEY))
  const bots = visibleTreeBots(treeRows, collapsed)
  useBotShortcutTargets(bots, noop)
  return null
}

export function activateBotNumberShortcut(index: number): void {
  const bot = (searchBots ?? visibleBots)[index]
  if (bot) {
    openBotFromSidebar(bot, onOpenBot)
  }
}
