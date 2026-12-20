import { detachGroups, projectGroups, readGroupLinks, type GroupLinks } from './bot-folder-groups'
import { translate } from '@/i18n/i18n'
import { sanitizeRepoIcon, type RepoIcon } from '../../../../shared/repository/appearance/repo-icon'
import { normalizeRepoBadgeColor } from '../../../../shared/repository/appearance/repo-badge-color'

export type FolderIcon = string | Exclude<RepoIcon, { type: 'lucide' }>

function readIcon(raw: unknown): FolderIcon {
  if (typeof raw === 'string') {
    return raw
  }
  const icon = sanitizeRepoIcon(raw)
  if (!icon || (icon.type === 'image' && icon.source !== 'upload')) {
    return 'Layers'
  }
  return icon.type === 'lucide' ? icon.name : icon
}

export type BotFolder = {
  followHostOrder?: boolean
  parentId?: string
  id: string
  name: string
  icon: FolderIcon
  color?: string
  folded: boolean
  keys: string[]
}
export type FolderLayout = GroupLinks & {
  migratedRoots?: true
  explicitRoot?: string[]
  migratedAF?: true
  folders: BotFolder[]
  loose: string[]
}
type FolderPlacement = { folder: string | null; relativeTo?: string; after?: boolean }

export function folderNameKey(name: string): string {
  return name.trim().normalize('NFKC').toLowerCase()
}

export function readFolderLayout(raw: string | null): FolderLayout {
  if (!raw) {
    return { folders: [], loose: [] }
  }
  const value: FolderLayout = JSON.parse(raw)
  const claimed = new Set<string>()
  const ids = new Set<string>()
  const clean = (keys: string[]): string[] =>
    keys.filter((key) => {
      if (typeof key !== 'string' || !key || claimed.has(key)) {
        return false
      }
      claimed.add(key)
      return true
    })
  const folders = value.folders.map(
    ({ id, name, icon, color, folded, keys, parentId, followHostOrder }) => {
      if (
        typeof id !== 'string' ||
        !id ||
        ids.has(id) ||
        typeof name !== 'string' ||
        !name.trim()
      ) {
        throw new Error(translate('bots.folders.invalid', 'Invalid bot folder'))
      }
      ids.add(id)
      return {
        id,
        followHostOrder: followHostOrder === true || undefined,
        parentId: typeof parentId === 'string' && parentId ? parentId : undefined,
        name,
        icon: readIcon(icon),
        color: normalizeRepoBadgeColor(color) ?? undefined,
        folded: folded === true,
        keys: clean(keys)
      }
    }
  )
  for (const folder of folders) {
    if (!canParent(folders, folder.id, folder.parentId)) {
      folder.parentId = undefined
    }
  }
  const roots = Array.isArray(value.explicitRoot) ? value.explicitRoot : []
  const explicitRoot = roots.filter(
    (k) => typeof k === 'string' && k.includes('/') && !claimed.has(k)
  )
  return {
    folders,
    loose: clean(value.loose ?? []),
    migratedRoots: value.migratedRoots === true ? true : undefined,
    explicitRoot: explicitRoot.length ? explicitRoot : undefined,
    ...readGroupLinks(value),
    migratedAF: value.migratedAF === true ? true : undefined
  }
}

export function deleteBotFolder(layout: FolderLayout, id: string): FolderLayout {
  const folder = layout.folders.find((f) => f.id === id)
  if (!folder) {
    return layout
  }
  const { parentId } = folder
  const dormant = folder.keys.filter((key) => layout.groupParents?.[key])
  return {
    ...layout,
    explicitRoot: dormant.length
      ? [...new Set([...(layout.explicitRoot ?? []), ...dormant])]
      : layout.explicitRoot,
    folders: layout.folders
      .filter((f) => f.id !== id)
      .map((f) => (f.parentId === id ? { ...f, parentId } : f))
  }
}

// Only explicit moves remove keys. A missing entry may be filtered or on an offline host.
export function moveToFolder(
  layout: FolderLayout,
  keys: readonly string[],
  place: FolderPlacement,
  looseOrder: readonly string[] = []
): FolderLayout {
  const dest = place.folder === null ? null : layout.folders.find((f) => f.id === place.folder)
  if (
    dest === undefined ||
    (!layout.folders.length && !layout.loose.length && !layout.groupParents)
  ) {
    return layout
  }
  // Another window may have moved the drop target while this edit waited for the lock.
  const anchor = place.relativeTo
  if (
    anchor &&
    (layout.groupParents?.[anchor] ||
      (dest ? !dest.keys.includes(anchor) : layout.folders.some((f) => f.keys.includes(anchor))))
  ) {
    return layout
  }
  const existing = new Set(dest?.keys ?? [])
  const filed = new Set(layout.folders.flatMap((f) => f.keys))
  const moving = new Set(
    keys.filter(
      (key) =>
        place.relativeTo !== undefined ||
        (dest ? !existing.has(key) : filed.has(key) || layout.groupParents?.[key])
    )
  )
  if (!moving.size || (place.relativeTo && moving.has(place.relativeTo))) {
    return layout
  }
  const detached = detachGroups(layout, moving)
  const explicitRoot = layout.explicitRoot?.filter((k) => !moving.has(k))
  const remove = (items: string[]): string[] => items.filter((k) => !moving.has(k))
  // Removing membership alone must not switch future top-level drags from host to device order.
  if (!dest && !anchor && !layout.loose.length) {
    return {
      ...detached,
      explicitRoot,
      folders: layout.folders.map((f) => ({ ...f, keys: remove(f.keys) }))
    }
  }
  // Include hidden rows on the first manual drag, but don't pin host order for a no-op.
  const known = new Set(layout.loose)
  const before =
    dest?.followHostOrder && anchor
      ? [
          ...looseOrder.filter((k) => existing.has(k)),
          ...dest.keys.filter((k) => !looseOrder.includes(k))
        ]
      : (dest?.keys ?? [
          ...looseOrder.filter((k) => !known.has(k) && !filed.has(k) && !layout.groupParents?.[k]),
          ...layout.loose
        ])
  const next = remove(before)
  const index = anchor ? next.indexOf(anchor) : -1
  next.splice(index < 0 ? next.length : index + Number(!!place.after), 0, ...moving)
  if (before.length === next.length && before.every((key, i) => key === next[i])) {
    return layout
  }
  return {
    ...detached,
    explicitRoot,
    loose: dest ? remove(layout.loose) : next,
    folders: layout.folders.map((f) => ({
      ...f,
      followHostOrder: dest === f && anchor ? undefined : f.followHostOrder,
      keys: dest === f ? next : remove(f.keys)
    }))
  }
}

export function reorderFolder(layout: FolderLayout, id: string, target: string): FolderLayout {
  const folders = layout.folders.slice()
  const from = folders.findIndex((f) => f.id === id)
  const to = folders.findIndex((f) => f.id === target)
  if (from === -1 || to === -1 || from === to) {
    return layout
  }
  const targetParent = folders[to]!.parentId
  if (!canParent(folders, id, targetParent)) {
    return layout
  }
  const [moving] = folders.splice(from, 1)
  folders.splice(to, 0, { ...moving!, parentId: targetParent })
  return { ...layout, folders }
}

export type FolderRow<T> = {
  kind: 'folder'
  id: string
  folder: BotFolder
  depth?: number
  members: T[]
}
export function arrangeFolders<T extends { id: string; kind?: string }>(
  entries: readonly T[],
  layout: FolderLayout,
  manual: boolean,
  memberships?: ReadonlyMap<string, readonly string[]>
) {
  const byKey = new Map<string, BotFolder>()
  const buckets = new Map<string, T[]>()
  for (const folder of layout.folders) {
    buckets.set(folder.id, [])
    for (const key of folder.keys) {
      byKey.set(key, folder)
    }
  }
  const loose: T[] = []
  const groups = projectGroups(entries, layout, memberships)
  for (const entry of groups.roots) {
    const folder = byKey.get(entry.id)
    if (folder) {
      buckets.get(folder.id)?.push(entry)
    } else {
      loose.push(entry)
    }
  }
  function ordered(items: T[], keys: string[]): T[] {
    if (!manual || !keys.length) {
      return items
    }
    const positions = new Map(keys.map((key, i) => [key, i]))
    return items.sort((a, b) => (positions.get(a.id) ?? -1) - (positions.get(b.id) ?? -1))
  }
  const all = groups.expand(ordered(loose, layout.loose), 0)
  const visible = all.filter(groups.shown)
  const rows: (T | FolderRow<T>)[] = [...visible]
  const children = new Map<string | undefined, BotFolder[]>()
  for (const folder of layout.folders) {
    const siblings = children.get(folder.parentId) ?? []
    siblings.push(folder)
    children.set(folder.parentId, siblings)
  }

  type Step = { folder: BotFolder; depth: number; summary?: T[] }
  const stack: Step[] = (children.get(undefined) ?? [])
    .toReversed()
    .map((folder) => ({ folder, depth: 0 }))
  while (stack.length) {
    const { folder, depth, summary } = stack.pop()!
    const members = groups.expand(
      ordered(buckets.get(folder.id) ?? [], folder.followHostOrder ? [] : folder.keys),
      depth + 1
    )
    all.push(...members)
    const aggregate = summary ?? (folder.folded ? [...members] : undefined)
    if (summary) {
      summary.push(...members)
    } else {
      rows.push({
        kind: 'folder',
        id: `folder:${folder.id}`,
        folder,
        depth,
        members: aggregate ?? members
      })
      if (!folder.folded) {
        const shown = members.filter(groups.shown)
        visible.push(...shown)
        rows.push(...shown)
      }
    }
    for (const child of (children.get(folder.id) ?? []).toReversed()) {
      stack.push({ folder: child, depth: depth + 1, summary: aggregate })
    }
  }
  return { rows, visible, all, byKey, depths: groups.depths, groupChildren: groups.children }
}

export function canParent(folders: BotFolder[], id: string, parent?: string): boolean {
  const seen = new Set([id])
  while (parent) {
    const next = folders.find((f) => f.id === parent)
    if (!next || seen.has(parent)) {
      return false
    }
    seen.add(parent)
    parent = next.parentId
  }
  return true
}

export function foldedPath(layout: FolderLayout, key: string): Set<string> {
  const ids = new Set<string>()
  let current = layout.folders.find((f) => f.keys.includes(key))
  while (current) {
    if (current.folded) {
      ids.add(current.id)
    }
    const parent: string | undefined = current.parentId
    current = parent ? layout.folders.find((f) => f.id === parent) : undefined
  }
  return ids
}
