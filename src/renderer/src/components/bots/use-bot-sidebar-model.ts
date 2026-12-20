import { useAppStoreKey, useAppStoreFields } from '@/store/use-app-store-keys'
import { useMemo } from 'react'
import { selectActiveBotGroupRoomId } from '@/lib/bot-group-catalog'
import { useBotHomeWorkspaces } from '@/lib/bot-catalog'
import { useWindowOwnershipIndex } from '@/lib/workspace/ownership/window-ownership-index'
import { physicalWorkspaceOf } from '../../../../shared/workspace/identity/person-workspace-key'
import type { BotWindowClaim } from '../../../../shared/window-ownership/window-claims'
import {
  folderWorkspaceKey,
  getActiveSidebarWorkspaceId
} from '../../../../shared/workspace/identity/workspace-scope'
import {
  botSidebarEntryKey,
  getHostKeyedBotSidebarEntries,
  poppedOutBotEntryKeys
} from './bot-sidebar-entry-keys'
import { findBotGroupRoom } from '../../../../shared/bots/bot-group'
import { getFolderWorkspaceHostIdentity } from '../../../../shared/folder-workspaces/folder-workspace-worktree'
import { useBotHomeWorkers, useBotSidebarArrangement } from './use-bot-sidebar-arrangement'

import { useBotSidebarFolderRows } from './use-bot-sidebar-folder-rows'
import { useBotPreviewFacts } from './BotCollapsedPreview'
import {
  botPreviewSignal,
  summarizeBotPreview
} from '../../../../shared/bots/bot-collapsed-preview'
import { getBotSidebarGroupEndIndices } from '../../../../shared/bots/bot-sidebar-folder-rows'

import { collectUnresolvedBotWindowClaims, useBotWindowScopedLists } from './bot-window-scope'
import { summarizeBotSidebarFolders } from './bot-sidebar-folder-summary'

export function useBotSidebarModel(
  windowScoped = false,
  tabScoped = false,
  scopedClaims?: readonly BotWindowClaim[]
) {
  const activeRoomId = useAppStoreFields(
    [
      'activeView',
      'activeWorkspaceKey',
      'activeWorktreeId',
      'activeGroupIdByWorktree',
      'groupsByWorktree',
      'unifiedTabsByWorktree'
    ],
    selectActiveBotGroupRoomId
  )
  const activeWorkspaceId = useAppStoreFields(
    ['activeView', 'activeWorkspaceKey', 'activeWorktreeId'],
    (s) =>
      s.activeView === 'tasks' || s.activeView === 'activity' || activeRoomId !== null
        ? null
        : getActiveSidebarWorkspaceId(s.activeWorkspaceKey, s.activeWorktreeId)
  )
  const activeBotMatchWorkspaceId =
    tabScoped && activeWorkspaceId ? physicalWorkspaceOf(activeWorkspaceId) : activeWorkspaceId
  const { windowClaims, allBots, bots, groups, primaryBotId, primaryHostId, offlineStripDown } =
    useBotWindowScopedLists(windowScoped, scopedClaims)
  const folderWorkspaces = useBotHomeWorkspaces(bots, groups)
  const botSidebarFolders = useAppStoreKey('botSidebarFolders')
  const activeGroup = activeRoomId ? findBotGroupRoom(groups, activeRoomId)?.group : undefined
  const activeGroupId = activeGroup ? botSidebarEntryKey(activeGroup) : null
  // Bots and groups share one list and one order; the folded header shows bots only.
  const savedEntries = useMemo(
    () => getHostKeyedBotSidebarEntries(bots, groups, folderWorkspaces),
    [bots, groups, folderWorkspaces]
  )
  const unresolvedClaims = useMemo(
    () => (windowScoped ? collectUnresolvedBotWindowClaims(windowClaims, bots, savedEntries) : []),
    [windowScoped, windowClaims, bots, savedEntries]
  )
  // Compute home & worker statuses once and share across sorting and folded preview.
  const ownershipIndex = useWindowOwnershipIndex()
  const poppedOutEntryKeys = useMemo(
    () => poppedOutBotEntryKeys(savedEntries, ownershipIndex),
    [savedEntries, ownershipIndex]
  )
  const savedHomeBots = useMemo(
    () =>
      savedEntries.map((entry) => ({
        home: entry.home,
        bot: entry.kind === 'bot' && !poppedOutEntryKeys.has(entry.id) ? entry.bot : null
      })),
    [savedEntries, poppedOutEntryKeys]
  )
  const savedHomeWorkers = useBotHomeWorkers(savedHomeBots)
  const homeWorkersByHostIdentity = useMemo(
    () =>
      new Map(
        savedEntries.map((entry, index) => [
          getFolderWorkspaceHostIdentity(entry.home),
          savedHomeWorkers[index]!
        ])
      ),
    [savedEntries, savedHomeWorkers]
  )
  const savedRows = useMemo(
    () => savedEntries.flatMap((entry) => (entry.kind === 'bot' ? [entry] : [])),
    [savedEntries]
  )
  const savedFacts = useBotPreviewFacts(savedRows, homeWorkersByHostIdentity)
  const sortSignals = useMemo(
    () => new Map(savedFacts.map((fact) => [botSidebarEntryKey(fact.bot), fact.sortSignal])),
    [savedFacts]
  )
  // Hide sleeping bots keeps the open bot and any popped-out bot (it is open in another window, §4.1).
  const asleepIds = useMemo(
    () =>
      new Set(
        savedFacts
          .filter(
            (fact) =>
              botPreviewSignal(fact) === null &&
              !poppedOutEntryKeys.has(botSidebarEntryKey(fact.bot)) &&
              activeBotMatchWorkspaceId !== folderWorkspaceKey(fact.home.id) &&
              !homeWorkersByHostIdentity
                .get(getFolderWorkspaceHostIdentity(fact.home))
                ?.workers.some((worker) => worker.id === activeWorkspaceId)
          )
          .map((fact) => botSidebarEntryKey(fact.bot))
      ),
    [
      savedFacts,
      poppedOutEntryKeys,
      activeWorkspaceId,
      activeBotMatchWorkspaceId,
      homeWorkersByHostIdentity
    ]
  )
  const entries = useBotSidebarArrangement(
    savedEntries,
    savedHomeWorkers,
    asleepIds,
    sortSignals,
    poppedOutEntryKeys,
    { ignoreFilters: tabScoped }
  )
  const factsByEntryKey = useMemo(
    () => new Map(savedFacts.map((fact) => [botSidebarEntryKey(fact.bot), fact])),
    [savedFacts]
  )
  const facts = useMemo(() => {
    const factById = new Map(savedFacts.map((fact) => [botSidebarEntryKey(fact.bot), fact]))
    return entries.flatMap((entry) => factById.get(entry.id) ?? [])
  }, [savedFacts, entries])
  const rows = useBotSidebarFolderRows(entries, groups)
  const { treeRows, memberKeysByGroup } = rows
  const membersByGroup = useMemo(() => {
    const byKey = new Map(bots.map((bot) => [botSidebarEntryKey(bot), bot]))
    return new Map(
      [...memberKeysByGroup].map(([groupId, keys]) => [
        groupId,
        keys.flatMap((key) => byKey.get(key) ?? [])
      ])
    )
  }, [bots, memberKeysByGroup])
  const folderSummaries = useMemo(
    () =>
      summarizeBotSidebarFolders(
        botSidebarFolders.folders,
        botSidebarFolders.placements,
        factsByEntryKey
      ),
    [botSidebarFolders.folders, botSidebarFolders.placements, factsByEntryKey]
  )
  const preview = summarizeBotPreview(facts)
  const groupEndIndices = useMemo(() => getBotSidebarGroupEndIndices(treeRows), [treeRows])

  return {
    rows,
    treeRows,
    activeWorkspaceId,
    activeBotMatchWorkspaceId,
    activeGroupId,
    bots,
    groups,
    allBots,
    primaryBotId,
    primaryHostId,
    offlineStripDown,
    savedEntries,
    entries,
    unresolvedClaims,
    savedHomeWorkers,
    membersByGroup,
    facts,
    folderSummaries,
    preview,
    groupEndIndices
  }
}
