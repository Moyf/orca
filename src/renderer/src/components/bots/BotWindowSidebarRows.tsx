import type { BotSidebarSearchState } from './use-bot-sidebar-search'
import type { useBotSidebarModel } from './use-bot-sidebar-model'
import type React from 'react'
import { WorktreeSidebarDropIndicator } from '@/components/sidebar/worktree-list/drag/WorktreeSidebarDropIndicator'
import { botGroupMemberBots } from '../../../../shared/bots/bot-sidebar-entries'
import { botSidebarEntryKey } from './bot-sidebar-entry-keys'
import { BotSidebarDragFrame, BotSidebarEntry, type BotSidebarEntryDrag } from './BotSidebarEntry'
import { BotGroupRow } from './BotGroupRow'
import { useBotGroupDelete } from './use-bot-group-delete'
import type { BotGroup } from '../../../../shared/bots/bot-group'

import { BotSidebarVirtualRows } from './BotSidebarVirtualRows'
import { useBotSidebarReorder } from './use-bot-sidebar-reorder'
import { useBotSidebarSelection } from './use-bot-sidebar-selection'
import { BotWindowUnresolvedBotRow } from './BotWindowOfflineRows'
import type { useBotWindowShortcutTargetsSync } from './bot-window-scope'
import type { useBotsActiveHome } from './bots-keyboard-cycle-publication'

export function BotWindowSidebarRows({
  model,
  focusRequest,
  listRef,
  tabScoped,
  draggable,
  pendingRenameKey,
  setPendingRenameKey,
  revealId,
  keyboardPreview,
  isActiveHome,
  onOpenBot,
  setEditingGroup,
  onShortcutWorkersChange
}: {
  focusRequest: BotSidebarSearchState['focusRequest']
  model: ReturnType<typeof useBotSidebarModel>
  listRef: React.RefObject<HTMLDivElement | null>
  tabScoped: boolean
  draggable: boolean
  pendingRenameKey: string | null
  setPendingRenameKey: React.Dispatch<React.SetStateAction<string | null>>
  revealId?: string
  onOpenBot: () => void
  setEditingGroup: (group: BotGroup) => void
  onShortcutWorkersChange: ReturnType<typeof useBotWindowShortcutTargetsSync>
} & ReturnType<typeof useBotsActiveHome>): React.JSX.Element {
  const {
    entries,
    savedEntries,
    activeBotMatchWorkspaceId,
    activeGroupId,
    unresolvedClaims,
    bots,
    groups,
    allBots
  } = model
  const deleteGroup = useBotGroupDelete()
  const selectionForEntry = useBotSidebarSelection({
    entries,
    activeWorkspaceId: activeBotMatchWorkspaceId,
    activeGroupId: groups.find((group) => botSidebarEntryKey(group) === activeGroupId)?.id
  })
  const drag = useBotSidebarReorder(entries, listRef, draggable)
  const singleBotExpanded = savedEntries.length === 1 && unresolvedClaims.length === 0
  return (
    <>
      {entries.length > 0 ? (
        <BotSidebarVirtualRows
          entries={entries}
          draggingId={drag.state.draggingGroupId}
          revealId={pendingRenameKey ?? revealId}
          previewId={keyboardPreview?.botEntryKey}
          renderEntry={(entry, index, _fallback, _bottom, previewRef) => {
            const rowRef = focusRequest?.refFor(entry.id) ?? previewRef
            const entryDrag: BotSidebarEntryDrag | undefined = draggable
              ? {
                  index,
                  dragging: drag.state.draggingGroupId === entry.id,
                  settling: drag.state.draggingGroupId !== null,
                  offset: drag.state.previewOffsetsById?.get(entry.id) ?? 0,
                  onPointerDown: (event) => drag.onHandlePointerDown(event, entry.id)
                }
              : undefined
            const entrySelection = selectionForEntry(entry)
            const rename = {
              beginRename: pendingRenameKey === entry.id,
              onBeginRenameConsumed: () => setPendingRenameKey((c) => (c === entry.id ? null : c))
            }
            return entry.kind === 'group' ? (
              <BotSidebarDragFrame rowRef={rowRef} id={entry.id} drag={entryDrag}>
                <BotGroupRow
                  group={entry.group}
                  home={entry.home}
                  members={botGroupMemberBots(entry.group, tabScoped ? allBots : bots)}
                  isActive={!keyboardPreview && activeGroupId === entry.id}
                  onOpen={onOpenBot}
                  onManageMembers={() => setEditingGroup(entry.group)}
                  onDelete={() => void deleteGroup(entry.group)}
                  dragHandle={draggable}
                  {...rename}
                  selection={entrySelection}
                />
              </BotSidebarDragFrame>
            ) : (
              <BotSidebarEntry
                rowRef={rowRef}
                bot={entry.bot}
                home={entry.home}
                isActive={isActiveHome(entry.bot, entry.home.id)}
                onOpen={onOpenBot}
                drag={entryDrag}
                alwaysExpanded={singleBotExpanded}
                ignoreSleepingWorkers={tabScoped}
                onShortcutWorkersChange={onShortcutWorkersChange}
                {...rename}
                selection={entrySelection}
              />
            )
          }}
        />
      ) : null}
      {unresolvedClaims.map(({ claim, bot }) => (
        <BotWindowUnresolvedBotRow key={`${claim.hostId}|${claim.botId}`} claim={claim} bot={bot} />
      ))}
      {drag.state.draggingGroupId !== null && drag.state.dropIndicatorY !== null ? (
        <WorktreeSidebarDropIndicator y={drag.state.dropIndicatorY} />
      ) : null}
    </>
  )
}
