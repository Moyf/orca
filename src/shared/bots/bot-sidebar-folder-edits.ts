import type { BotSidebarFolderState, BotSidebarFolders } from './bot-sidebar-folders'

/** Only explicit sidebar placements change; group membership and host records are independent. */
export function placeBotSidebarEntries(
  current: BotSidebarFolderState,
  entryKeys: readonly string[],
  destination: string | null | undefined
): BotSidebarFolderState {
  if (typeof destination === 'string' && !current.folders.some(({ id }) => id === destination)) {
    return current
  }
  const placements = { ...current.placements }
  let changed = false
  for (const key of entryKeys) {
    if (!key.includes('/') || placements[key] === destination) {
      continue
    }
    if (destination === undefined) {
      delete placements[key]
    } else {
      placements[key] = destination
    }
    changed = true
  }
  return changed ? { ...current, placements } : current
}

/** Store order in the existing folder array; never change unrelated parents' relative order. */
export function reorderSiblingBotFolders(
  folders: BotSidebarFolders,
  source: string,
  target: string,
  after: boolean
): BotSidebarFolders {
  const from = folders.findIndex(({ id }) => id === source)
  const to = folders.findIndex(({ id }) => id === target)
  if (
    from === -1 ||
    to === -1 ||
    from === to ||
    folders[from]!.parentId !== folders[to]!.parentId
  ) {
    return folders
  }
  const next = [...folders]
  const [moving] = next.splice(from, 1)
  next.splice(next.findIndex(({ id }) => id === target) + Number(after), 0, moving!)
  return next
}
