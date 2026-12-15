import { useLayoutEffect, useMemo } from 'react'
import { useAppStore } from '@/store'
import type { Bot } from '../../../../shared/bot-types'
import type { BotSidebarTreeRow } from '../../../../shared/bots/bot-sidebar-folder-rows'
import { BOTS_GROUP_KEY } from '../../../../shared/sidebar-list/sections/group-keys'
import type { BotWindowClaim } from '../../../../shared/window-ownership/window-claims'
import { useBotSidebarModel } from './use-bot-sidebar-model'
import { openBotFromSidebar } from './BotRow'
import { setBotNumberShortcutTarget } from './bot-number-shortcuts'
import type { BotSearchEntry } from './BotSearchResultRow'

export function useBotSearchShortcutTargets(
  hasQuery: boolean,
  matches: readonly { entry: BotSearchEntry }[],
  onSelect: (entry: BotSearchEntry) => void
): void {
  useLayoutEffect(() => {
    if (!hasQuery) {
      return
    }
    const bots = matches.flatMap(({ entry }) => (entry.kind === 'bot' ? [entry] : []))
    return setBotNumberShortcutTarget('search', (index) => {
      const entry = bots[index]
      if (entry) {
        onSelect(entry)
      }
    })
  }, [hasQuery, matches, onSelect])
}

export function useBotShortcutTargets(bots: readonly Bot[], onOpen: () => void): void {
  useLayoutEffect(
    () =>
      setBotNumberShortcutTarget('list', (index) => {
        const bot = bots[index]
        if (bot) {
          openBotFromSidebar(bot, onOpen)
        }
      }),
    [bots, onOpen]
  )
}

type BotShortcutEntry = { kind: 'bot'; id: string; bot: Bot } | { kind: 'group'; id: string }

export function visibleShortcutBots(
  entries: readonly BotShortcutEntry[],
  treeRows: readonly BotSidebarTreeRow<BotShortcutEntry>[],
  { collapsed, windowScoped }: { collapsed: boolean; windowScoped: boolean }
): Bot[] {
  if (collapsed) {
    return []
  }
  const shown = windowScoped
    ? entries
    : treeRows.flatMap((row) => (row.kind === 'folder' ? [] : [row.entry]))
  // Main-window groups can show links to a Bot that already has its own visible row.
  const botsByKey = new Map<string, Bot>()
  for (const entry of shown) {
    if (entry.kind === 'bot') {
      botsByKey.set(entry.id, entry.bot)
    }
  }
  return [...botsByKey.values()]
}

export function BotShortcutModel({
  onOpenBot,
  windowScoped = false,
  tabScoped = false,
  scopedClaims
}: {
  onOpenBot: () => void
  windowScoped?: boolean
  tabScoped?: boolean
  scopedClaims?: readonly BotWindowClaim[]
}): null {
  const { entries, treeRows } = useBotSidebarModel(windowScoped, tabScoped, scopedClaims)
  const collapsed = useAppStore((s) => !tabScoped && s.collapsedGroups.has(BOTS_GROUP_KEY))
  const bots = useMemo(
    () => visibleShortcutBots(entries, treeRows, { collapsed, windowScoped }),
    [entries, treeRows, collapsed, windowScoped]
  )
  useBotShortcutTargets(bots, onOpenBot)
  return null
}
