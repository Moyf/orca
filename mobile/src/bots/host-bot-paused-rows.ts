import type { WorkspaceListItem } from '../worktree/workspace-list/workspace-list-types'
import type { DrawnBotEntry } from './drawn-bot-entry'

export function pausedBotItems(
  paused: readonly DrawnBotEntry[],
  open: boolean
): WorkspaceListItem[] {
  if (paused.length === 0) {
    return []
  }
  return [
    pausedHeader(paused, open),
    ...(open ? withBotDividers(paused).flatMap(({ items }) => items) : [])
  ]
}

/** Each bot or group after the first draws the divider above it. */
function withBotDividers(
  entries: readonly DrawnBotEntry[]
): { entry: DrawnBotEntry; items: WorkspaceListItem[] }[] {
  return entries.map((entry, index) => ({
    entry,
    items: entry.items.map((item, at) =>
      index > 0 && at === 0
        ? { row: item.row, view: { ...item.view, botDivider: true as const } }
        : item
    )
  }))
}

/** The Paused section's header: how many, the first few faces, and what they need. */
function pausedHeader(paused: readonly DrawnBotEntry[], open: boolean): WorkspaceListItem {
  const first = paused[0].items[0]
  return {
    // The row it borrows is never drawn; not active, so the list's scroll never targets it.
    row: { ...first.row, isActive: false },
    view: {
      sectionListKey: 'bots-paused',
      botsPaused: {
        count: paused.length,
        open,
        faces: paused.slice(0, 3).flatMap(({ items }) => {
          const facts = items[0]?.view.botFacts
          return facts ? [{ id: facts.botId, avatar: facts.avatar }] : []
        }),
        needs: paused.flatMap(({ preview }) => (preview ? [preview.needs] : []))
      }
    }
  }
}
