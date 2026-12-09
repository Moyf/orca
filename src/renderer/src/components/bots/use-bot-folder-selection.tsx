import { useCallback, useMemo, useState } from 'react'
import type { BotSidebarTreeRow } from '../../../../shared/bots/bot-sidebar-folder-rows'
import {
  BotSelectionContext,
  useBotSidebarSelection,
  type BotSidebarRowSelection,
  type BotSidebarSelectionEntry
} from './use-bot-sidebar-selection'
import { BotSelectionToolbar } from './BotSelectionToolbar'
import type { BotFolderDialogState } from './BotFolderDialogs'

type Row = BotSidebarTreeRow<BotSidebarSelectionEntry>

function SelectableRow({
  entry,
  forEntry,
  onCreateFolder,
  children
}: {
  entry: BotSidebarSelectionEntry
  forEntry: (entry: BotSidebarSelectionEntry) => BotSidebarRowSelection
  onCreateFolder: (keys: readonly string[]) => void
  children: React.JSX.Element
}) {
  const value = useMemo(
    () => ({ ...forEntry(entry), onCreateFolder }),
    [forEntry, entry, onCreateFolder]
  )
  return <BotSelectionContext.Provider value={value}>{children}</BotSelectionContext.Provider>
}

export function useBotFolderSelection(
  rows: readonly Row[],
  hidden: boolean,
  activeGroupId: string | null,
  activeWorkspaceId: string | null,
  setDialog: (state: BotFolderDialogState) => void
) {
  const [scope, scopeRef] = useState<HTMLDivElement | null>(null)
  const getScope = useCallback(() => scope, [scope])
  const entries = useMemo(
    () => (hidden ? [] : rows.flatMap((row) => (row.kind === 'entry' ? [row.entry] : []))),
    [rows, hidden]
  )
  const selection = useBotSidebarSelection({ entries, activeGroupId, activeWorkspaceId, getScope })
  const onCreateFolder = useCallback(
    (entryKeys: readonly string[]) => setDialog({ type: 'create', parentId: null, entryKeys }),
    [setDialog]
  )
  const wrap = (row: Row, element: React.JSX.Element) => {
    if (row.kind !== 'entry') {
      return element
    }
    return (
      <SelectableRow
        entry={row.entry}
        forEntry={selection.forEntry}
        onCreateFolder={onCreateFolder}
      >
        {element}
      </SelectableRow>
    )
  }
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      !(event.target instanceof Element) ||
      event.target.closest('input,textarea,[contenteditable=true],[role=menu],[role=dialog]')
    ) {
      return
    }
    if (event.key === 'Escape' && selection.selectedEntries.length) {
      event.preventDefault()
      event.stopPropagation()
      selection.clear()
    } else if (
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      event.key.toLowerCase() === 'a' &&
      event.target.closest('[data-worktree-card-surface]')
    ) {
      event.preventDefault()
      event.stopPropagation()
      selection.setAllSelected(true)
    }
  }
  const toolbar =
    selection.selectedEntries.length > 1 ? (
      <BotSelectionToolbar
        entryKeys={selection.selectedEntries.map((entry) => entry.id)}
        onCreate={onCreateFolder}
        onClear={selection.clear}
        portalContainer={scope}
      />
    ) : null
  return { scopeRef, wrap, onKeyDown, toolbar }
}
