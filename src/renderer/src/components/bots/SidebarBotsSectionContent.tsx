import { useAppStoreKey } from '@/store/use-app-store-keys'
import { BotWindowSidebarRows } from './BotWindowSidebarRows'
import { useBotSidebarModel } from './use-bot-sidebar-model'
import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { WorktreeSidebarDropIndicator } from '@/components/sidebar/worktree-list/drag/WorktreeSidebarDropIndicator'
import { useTranslate } from '@/i18n/use-translate'
import { useKnownNoBot } from '@/lib/bot-known-no-bot'
import { cn } from '@/lib/class-names'
import { BOTS_GROUP_KEY } from '../../../../shared/sidebar-list/sections/group-keys'
import type { BotWindowClaim } from '../../../../shared/window-ownership/window-claims'
import { botSidebarEntryKey } from './bot-sidebar-entry-keys'
import { BotSidebarTreeEntry } from './BotSidebarTreeEntry'
import { SharedBotRequestRows } from './sharing/SharedBotRequestRows'
import { useSharedBotRequests } from '@/runtime/hosts/shared-bot-hosts/shared-bot-host-catalog'
import { useBotGroupDelete } from './use-bot-group-delete'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import { BotSidebarSectionHeader } from './BotSidebarSectionHeader'

import { useBotShortcutTargets, visibleTreeBots } from './bot-number-shortcuts'
import { LazyBotGroupMembersDialog, LazyBotCreationDialog } from './lazy-bot-dialogs'
import { BotSidebarSearchHost } from './BotSidebarSearch'
import { useBotCollapseAll } from './use-bot-collapse-all'
import { useBotSidebarSearch } from './use-bot-sidebar-search'
import { useBotsSidebarReveal } from './bots-sidebar-reveal'
import { BotsRevealProvider } from './bots-sidebar-reveal-context'
import { SidebarBotsEmptyState } from './SidebarBotsEmptyState'
import { BotSidebarVirtualRows } from './BotSidebarVirtualRows'
import { botSidebarVirtualScrollers } from './bot-sidebar-virtual-scroll'
import { BotWindowOfflineStrip } from './BotWindowOfflineRows'
import { useBotWindowShortcutTargetsSync } from './bot-window-scope'
import { BotFolderDialogs, type BotFolderDialogState } from './BotFolderDialogs'
import { BotGroupMoveDialog } from './BotGroupMoveDialog'
import { getBotSidebarGroupFoldKey } from '../../../../shared/bots/bot-sidebar-group-parents'
import { getBotSidebarFolderGroupKey } from '../../../../shared/bots/bot-sidebar-folders'
import { moveBotGroupInSidebar, unfoldBotSidebarEntry } from './unfold-bot-sidebar-folders'
import {
  useBotSidebarDragging,
  useBotSidebarSelection as useTreeSelection
} from './use-bot-sidebar-interactions'
import { appStoreActions } from '@/store/actions'
import {
  useBotsActiveHome,
  useBotsKeyboardCyclePublication
} from './bots-keyboard-cycle-publication'

/** Lists bots from this computer and paired servers in the sidebar. */
export function SidebarBotsSectionContent({
  sidebarOpen = true,
  onOpenBot,
  reorderable = false,
  windowScoped = false,
  tabScoped = false,
  scopedClaims
}: {
  sidebarOpen?: boolean
  onOpenBot: () => void
  reorderable?: boolean
  /** True inside a popped-out bot or bot-tab window: scopes rows, search, options, and + to this window. */
  windowScoped?: boolean
  /** True inside a popped-out bot chat tab window: omits the Bots section header and ignores inherited filters. */
  tabScoped?: boolean
  /** Explicit bot claims for a bot-tab window whose primary window claim is a group claim. */
  scopedClaims?: readonly BotWindowClaim[]
}): React.JSX.Element {
  const t = useTranslate()
  const hasRequests = useSharedBotRequests(!windowScoped).length > 0 && !windowScoped
  const savedCollapsed = useAppStoreKey('collapsedGroups', (value) => value.has(BOTS_GROUP_KEY))
  const toggleCollapsedGroup = appStoreActions.toggleCollapsedGroup
  const model = useBotSidebarModel(windowScoped, tabScoped, scopedClaims)
  const {
    rows,
    treeRows,
    activeWorkspaceId,
    activeBotMatchWorkspaceId,
    activeGroupId,
    bots,
    groups,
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
  } = model
  const deleteGroup = useBotGroupDelete()
  const [creation, setCreation] = useState<'new' | 'import' | null>(null)
  const [newMenuOpen, setNewMenuOpen] = useState(false)
  const openNewBot = (): void => {
    setNewMenuOpen(false)
    setCreation('new')
  }
  const [editingGroup, setEditingGroup] = useState<BotGroup | { parentKey: string | null } | null>(
    null
  )
  const subgroupParent =
    editingGroup && 'parentKey' in editingGroup
      ? groups.find((group) => botSidebarEntryKey(group) === editingGroup.parentKey)
      : undefined
  const [movingGroup, setMovingGroup] = useState<BotGroup | null>(null)
  const [folderDialog, setFolderDialog] = useState<BotFolderDialogState | null>(null)
  const [pendingRenameKey, setPendingRenameKey] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const hasEntries = savedEntries.length > 0
  const showSectionBar = !tabScoped
  const showSearch =
    !sidebarOpen || tabScoped ? false : windowScoped ? savedEntries.length >= 2 : hasEntries
  // Search shows the list in place and nothing drags while it is open. Its toggle lives only in the
  // unfolded header, so a search always starts unfolded.
  const search = useBotSidebarSearch({ listRef, savedEntries, onOpenBot, enabled: showSearch })
  const { open: searchOpen, endForReveal } = search
  // Only the saved order can be dragged, as for workspaces.
  const draggable =
    useAppStoreKey('botSidebarView', (value) => value.sortBy === 'manual') && !searchOpen

  const getListScope = useCallback(() => listRef.current, [])
  const { selectedEntryKeys, multiselectable, handleSelectionGesture, handleSelectionContextMenu } =
    useTreeSelection(treeRows, getListScope, searchOpen)
  const manualOrder = useAppStoreKey('botSidebarView', (value) => value.sortBy === 'manual')
  const { entryDrag, folderDrag, folderDropTargetId, entryDragProps, folderDragProps } =
    useBotSidebarDragging({
      entries,
      rows,
      manualOrder,
      searchOpen,
      selectedEntryKeys,
      getListScope
    })
  // The first-bot card (whose Skip turns bots off) waits until every host has answered this session
  // with no bot: a list loading or kept from before, a failed read or a homeless bot never offers it.
  const knownNoBot = useKnownNoBot(!windowScoped && !hasEntries)
  // Folds even while empty, so the onboarding card can be put away. A fold landing mid-search
  // (another writer) still leaves the results showing until the search ends.
  const collapsed = showSectionBar ? savedCollapsed && !searchOpen : false
  const onShortcutWorkersChange = useBotWindowShortcutTargetsSync(windowScoped, entries, collapsed)
  const shortcutBots = useMemo(() => visibleTreeBots(treeRows, collapsed), [treeRows, collapsed])
  useBotShortcutTargets(shortcutBots, onOpenBot)
  // The + menu unmounts with the folded header's controls; a fold it didn't see must not reopen it on unfold.
  if (collapsed && newMenuOpen) {
    setNewMenuOpen(false)
  }
  const collapseAll = useBotCollapseAll(entries, savedEntries, savedHomeWorkers)
  const listShown = !collapsed && (windowScoped ? entries : treeRows).length > 0
  const reveal = useBotsSidebarReveal(listRef, listShown, savedEntries, savedHomeWorkers, () => {
    endForReveal()
    setPendingRenameKey(null)
  })
  const keyboardEntries = useMemo(
    () =>
      windowScoped ? entries : treeRows.flatMap((row) => (row.kind === 'entry' ? [row.entry] : [])),
    [windowScoped, entries, treeRows]
  )
  useBotsKeyboardCyclePublication({ entries: keyboardEntries, listRef, listShown, onOpenBot })
  const { keyboardPreview, isActiveHome } = useBotsActiveHome(
    activeBotMatchWorkspaceId,
    keyboardEntries
  )
  const handleRenameEntry = useCallback(
    (entryKey: string) => {
      endForReveal()
      setPendingRenameKey(entryKey)
      unfoldBotSidebarEntry(entryKey)
    },
    [endForReveal]
  )
  const handleNewFolder = useCallback((entryKeys: readonly string[]) => {
    setFolderDialog({ type: 'moveEntriesToNewFolder', entryKeys })
  }, [])
  const cancelRename =
    !sidebarOpen ||
    collapsed ||
    search.showingResults ||
    newMenuOpen ||
    creation ||
    editingGroup ||
    folderDialog ||
    movingGroup ||
    search.focusRequest ||
    keyboardPreview
  if (
    pendingRenameKey !== null &&
    (cancelRename || !entries.some((entry) => entry.id === pendingRenameKey))
  ) {
    setPendingRenameKey(null)
  }
  useLayoutEffect(() => {
    if (pendingRenameKey && !collapsed && listRef.current) {
      botSidebarVirtualScrollers.get(listRef.current)?.(pendingRenameKey)
    }
  }, [pendingRenameKey, collapsed])
  const toggleBots = (): void => {
    if (!search.endForFold()) {
      toggleCollapsedGroup(BOTS_GROUP_KEY)
    }
  }
  const collapseLabel = collapsed
    ? t('bots.section.expand', 'Expand Bots')
    : t('bots.section.collapse', 'Collapse Bots')

  return (
    // The sidebar's SidebarBotsSplit owns this section's height cap.
    // While searching it fills the held split, so the search area can center an empty result.
    <div
      data-bot-window-sidebar={windowScoped ? '' : undefined}
      data-bot-window-bot-id={primaryBotId}
      data-bot-window-host-id={windowScoped ? primaryHostId : undefined}
      className={cn(
        'flex min-h-0 flex-col',
        windowScoped && 'flex-1',
        !showSectionBar && 'pt-1',
        searchOpen && 'grow'
      )}
    >
      {/* Each folded face is a button of its own above the shared fold button. */}
      {showSectionBar ? (
        <BotSidebarSectionHeader
          windowScoped={windowScoped}
          reorderable={reorderable}
          collapsed={collapsed}
          collapseLabel={collapseLabel}
          preview={preview}
          toggleBots={toggleBots}
          collapseAll={collapseAll}
          searchOpen={searchOpen}
          facts={facts}
          onOpenBot={onOpenBot}
          onRenameBot={handleRenameEntry}
          hasEntries={hasEntries}
          savedEntries={savedEntries}
          searchButtonRef={search.buttonRef}
          onToggleSearch={search.toggleOpen}
          showSearch={showSearch}
          newMenuOpen={newMenuOpen}
          onNewMenuOpenChange={setNewMenuOpen}
          canCreateGroup={bots.length >= 2}
          onNewBot={openNewBot}
          onImport={() => setCreation('import')}
          onNewFolder={
            windowScoped ? undefined : () => setFolderDialog({ type: 'create', parentId: null })
          }
          onNewGroup={() => setEditingGroup({ parentKey: null })}
        />
      ) : null}
      {!collapsed && offlineStripDown ? <BotWindowOfflineStrip down={offlineStripDown} /> : null}
      <BotSidebarSearchHost
        search={search}
        fillHeight={windowScoped}
        panel={{
          entries,
          allEntries: savedEntries,
          bots,
          onRenameEntry: handleRenameEntry,
          onManageGroupMembers: setEditingGroup
        }}
      >
        <BotsRevealProvider value={reveal}>
          <div
            ref={listRef}
            data-bot-sidebar-list=""
            aria-multiselectable={multiselectable || undefined}
            data-bot-window-chat-list={windowScoped ? '' : undefined}
            className={cn(
              'bot-sidebar-scrollbar relative flex min-h-0 flex-col overflow-y-auto overscroll-y-contain [overflow-anchor:none]',
              windowScoped && 'flex-1',
              (entries.length > 0 || hasRequests || unresolvedClaims.length > 0) && 'pb-1 px-1',
              collapsed && 'hidden'
            )}
          >
            {/* Shares offered to this account sit first, where each agent will join the list. */}
            {collapsed || windowScoped ? null : <SharedBotRequestRows />}
            {/* A room kept after its last bot went still lists, so it can be opened or deleted. */}
            {!windowScoped && savedEntries.length > 0 && treeRows.length === 0 ? (
              collapsed ? null : (
                <div className="px-4 text-xs text-muted-foreground">
                  {t('bots.options.noneMatch', 'No bots match these filters.')}
                </div>
              )
            ) : (windowScoped ? entries : treeRows).length === 0 &&
              unresolvedClaims.length === 0 ? (
              collapsed || hasRequests || windowScoped || !knownNoBot ? null : (
                <SidebarBotsEmptyState onNewBot={openNewBot} />
              )
            ) : collapsed ? null : (
              <>
                {windowScoped ? (
                  <BotWindowSidebarRows
                    focusRequest={search.focusRequest}
                    model={model}
                    listRef={listRef}
                    tabScoped={tabScoped}
                    draggable={draggable}
                    pendingRenameKey={pendingRenameKey}
                    setPendingRenameKey={setPendingRenameKey}
                    revealId={search.focusRequest?.entryId ?? reveal.request?.target.entryKey}
                    keyboardPreview={keyboardPreview}
                    isActiveHome={isActiveHome}
                    onOpenBot={onOpenBot}
                    setEditingGroup={setEditingGroup}
                    onShortcutWorkersChange={onShortcutWorkersChange}
                  />
                ) : (
                  <>
                    <BotSidebarVirtualRows
                      entries={treeRows}
                      draggingId={
                        entryDrag.state.draggingGroupId ?? folderDrag.state.draggingGroupId
                      }
                      revealId={
                        pendingRenameKey ??
                        search.focusRequest?.entryId ??
                        reveal.request?.target.entryKey
                      }
                      previewId={keyboardPreview?.botEntryKey}
                      groupEndIndices={manualOrder ? groupEndIndices : undefined}
                      renderEntry={(row, _index, _fallback, sectionBottom, previewRef) => (
                        <BotSidebarTreeEntry
                          row={row}
                          rowRef={search.focusRequest?.refFor(row.id) ?? previewRef}
                          drag={entryDragProps(row, sectionBottom)}
                          onOpen={onOpenBot}
                          onFolderAction={setFolderDialog}
                          onToggleFolder={(id) =>
                            toggleCollapsedGroup(getBotSidebarFolderGroupKey(id))
                          }
                          onToggleGroup={(id) =>
                            toggleCollapsedGroup(getBotSidebarGroupFoldKey(id))
                          }
                          onCreateSubgroup={
                            bots.length >= 2
                              ? (parentKey) => setEditingGroup({ parentKey })
                              : undefined
                          }
                          onManageMembers={setEditingGroup}
                          onMoveGroup={setMovingGroup}
                          onDeleteGroup={(group) => void deleteGroup(group)}
                          membersByGroup={membersByGroup}
                          activeGroupId={keyboardPreview ? null : activeGroupId}
                          activeWorkspaceId={activeWorkspaceId}
                          isActiveHome={isActiveHome}
                          pendingRenameKey={pendingRenameKey}
                          onRenameConsumed={(id) =>
                            setPendingRenameKey((current) => (current === id ? null : current))
                          }
                          folderSummaries={folderSummaries}
                          selectedEntryKeys={selectedEntryKeys}
                          onSelectionGesture={handleSelectionGesture}
                          onSelectionContextMenu={handleSelectionContextMenu}
                          onNewFolder={handleNewFolder}
                          folderDrag={folderDragProps(row)}
                          folderDropTarget={
                            row.kind === 'folder' && folderDropTargetId === row.folder.id
                          }
                        />
                      )}
                    />
                    {entryDrag.state.draggingGroupId !== null &&
                    entryDrag.state.dropIndicatorY !== null &&
                    folderDropTargetId === null ? (
                      <WorktreeSidebarDropIndicator y={entryDrag.state.dropIndicatorY} />
                    ) : null}
                    {folderDrag.state.draggingGroupId !== null &&
                    folderDrag.state.dropIndicatorY !== null ? (
                      <WorktreeSidebarDropIndicator y={folderDrag.state.dropIndicatorY} />
                    ) : null}
                  </>
                )}
              </>
            )}
          </div>
        </BotsRevealProvider>
      </BotSidebarSearchHost>
      {creation ? (
        <LazyBotCreationDialog
          mode={creation}
          onClose={() => setCreation(null)}
          onCreated={onOpenBot}
          onImport={() => setCreation('import')}
        />
      ) : null}
      {folderDialog ? (
        <BotFolderDialogs state={folderDialog} onClose={() => setFolderDialog(null)} />
      ) : null}
      {movingGroup ? (
        <BotGroupMoveDialog
          group={movingGroup}
          groups={groups}
          onClose={() => setMovingGroup(null)}
        />
      ) : null}
      {editingGroup ? (
        <LazyBotGroupMembersDialog
          group={'parentKey' in editingGroup ? undefined : editingGroup}
          subgroup={
            subgroupParent && {
              parentName: subgroupParent.name,
              onCreated: (group) =>
                moveBotGroupInSidebar(botSidebarEntryKey(group), botSidebarEntryKey(subgroupParent))
            }
          }
          availableBots={windowScoped ? bots : undefined}
          onClose={() => setEditingGroup(null)}
        />
      ) : null}
    </div>
  )
}
