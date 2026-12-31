import { botFolderFoldKey } from '../../../../../shared/bots/folders/bot-folder-mirror'
import {
  isFolderKey,
  rootOrder,
  withFolderSlots,
  type BotFolder,
  type FolderLayout
} from './bot-sidebar-folders'

/** The shared layout as a window with only some of the entries shows it. Never saved. */
export function folderLayoutHere(
  layout: FolderLayout,
  entries: readonly { id: string }[],
  collapsedGroups: ReadonlySet<string>
): FolderLayout {
  const here = new Set(entries.map(({ id }) => id))
  const folders = layout.folders.filter((folder) => folder.keys.some((key) => here.has(key)))
  const shown = withFoldersShown(layout, folders)
  return {
    ...shown,
    folders: shown.folders.map((folder) => ({
      ...folder,
      folded: collapsedGroups.has(botFolderFoldKey(folder.id))
    }))
  }
}

/** The layout without the folders whose every listed member is in another window. Never saved. */
export function withoutFoldersElsewhere(
  layout: FolderLayout,
  entries: readonly { id: string }[],
  elsewhere: ReadonlySet<string>
): FolderLayout {
  const listed = new Set(entries.map(({ id }) => id))
  const folders = layout.folders.filter(({ keys }) => {
    const members = keys.filter((key) => listed.has(key))
    return !members.length || members.some((key) => !elsewhere.has(key))
  })
  return withFoldersShown(layout, folders)
}

function withFoldersShown(layout: FolderLayout, folders: BotFolder[]): FolderLayout {
  // An ancestor may have no direct entries here, but still holds this window's subtree.
  const byId = new Map(layout.folders.map((folder) => [folder.id, folder]))
  const shown = new Set<string>()
  for (const folder of folders) {
    let id: string | undefined = folder.id
    while (id && !shown.has(id)) {
      shown.add(id)
      id = byId.get(id)?.parentId
    }
  }
  return {
    ...layout,
    folders: layout.folders.filter((folder) => shown.has(folder.id)),
    loose: layout.loose.filter((key) => !isFolderKey(key) || shown.has(key.slice(7)))
  }
}

/** `snapshotVisibleOrder` for a window that shows only some rows and folders: those are put in
 *  order among their own places, and the rest stay where they are. */
export function snapshotPartialOrder(
  layout: FolderLayout,
  visibleOrder: readonly string[],
  every: readonly string[]
): FolderLayout {
  const shown = new Set(visibleOrder)
  const inPlace = (keys: readonly string[]): string[] => {
    const here = new Set(keys)
    const seen = visibleOrder.filter((key) => here.has(key))
    let next = 0
    return keys.map((key) => (shown.has(key) ? seen[next++]! : key))
  }
  const placed = new Set([...layout.loose, ...layout.folders.flatMap((folder) => folder.keys)])
  const root = inPlace(
    rootOrder(
      layout,
      every.filter(
        (key) =>
          !isFolderKey(key) &&
          !placed.has(key) &&
          (!layout.groupParents?.[key] || layout.explicitRoot?.includes(key))
      )
    )
  )
  const byKey = new Map(layout.folders.map((folder) => [`folder:${folder.id}`, folder]))
  const roots = root.filter(isFolderKey).map((key) => byKey.get(key)!)
  // Root slots exclude nested folders. Keep every non-root record in its own slot, including
  // offline descendants and folders excluded from this window's projection.
  let index = 0
  const folders = layout.folders.map((slot) => {
    const folder = slot.parentId ? slot : roots[index++]!
    const keys = inPlace(folder.keys)
    if (keys.every((key, i) => key === folder.keys[i])) {
      return folder
    }
    return { ...folder, followHostOrder: undefined, keys }
  })
  return withFolderSlots(folders, root, layout)
}
