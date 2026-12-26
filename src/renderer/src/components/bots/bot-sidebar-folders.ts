import { movingKeys } from './bot-folder-drop-plan'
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
export type FolderPlacement = { folder: string | null; relativeTo?: string; after?: boolean }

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
  const clean = (keys: string[], root = false): string[] =>
    keys.filter((key) => {
      if (typeof key !== 'string' || !key || claimed.has(key)) {
        return false
      }
      if (isFolderKey(key) && (!root || !ids.has(key.slice(7)))) {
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
    ...withFolderSlots(folders, clean(value.loose ?? [], true)),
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
    loose: layout.loose.filter((key) => key !== `folder:${id}`),
    explicitRoot: dormant.length
      ? [...new Set([...(layout.explicitRoot ?? []), ...dormant])]
      : layout.explicitRoot,
    folders: layout.folders
      .filter((f) => f.id !== id)
      .map((f) => (f.parentId === id ? { ...f, parentId } : f))
  }
}

export function isFolderKey(key: string): boolean {
  return key.startsWith('folder:')
}

// The folder list owns relative folder order, including after a reorder in an older client.
export function withFolderSlots(folders: BotFolder[], order: string[], layout?: FolderLayout): FolderLayout {
  const roots = folders.filter((folder) => !folder.parentId)
  const slots = new Set(roots.map((folder) => `folder:${folder.id}`))
  order = order.filter((key) => !isFolderKey(key) || slots.delete(key))
  const first = order.findIndex((key) => !isFolderKey(key))
  if (first === -1) {
    return { ...layout, folders, loose: [] }
  }
  const suffix = order.slice(first)
  let index = roots.length - suffix.filter(isFolderKey).length
  const loose = suffix.map((key) => (isFolderKey(key) ? `folder:${roots[index++]!.id}` : key))
  return { ...layout, folders, loose }
}

export function rootOrder(layout: FolderLayout, unplaced: readonly string[]): string[] {
  const roots = layout.folders.filter((folder) => !folder.parentId)
  // AF profiles listed loose entries first until a manual root placement was saved.
  if (layout.migratedAF && !layout.loose.length) {
    return [...unplaced, ...roots.map((folder) => `folder:${folder.id}`)]
  }
  const leading = roots.length - layout.loose.filter(isFolderKey).length
  return [
    ...roots.slice(0, leading).map((folder) => `folder:${folder.id}`),
    ...unplaced,
    ...layout.loose
  ]
}

// Seed manual order from the current non-Manual display order before applying a positional drop.
export function snapshotVisibleOrder(
  layout: FolderLayout,
  visibleOrder: readonly string[]
): FolderLayout {
  const rank = new Map(visibleOrder.map((key, index) => [key, index]))
  const sortVisible = (keys: readonly string[]): string[] => {
    const visible: string[] = []
    const hidden: string[] = []
    for (const key of keys) {
      if (rank.has(key)) {
        visible.push(key)
      } else {
        hidden.push(key)
      }
    }
    visible.sort((left, right) => rank.get(left)! - rank.get(right)!)
    return [...visible, ...hidden]
  }
  const folders = layout.folders.map((folder) => ({
    ...folder,
    followHostOrder: undefined,
    keys: sortVisible(folder.keys)
  }))
  const filed = new Set(folders.flatMap((folder) => folder.keys))
  const visibleLoose = visibleOrder.filter((key) => !isFolderKey(key) && !filed.has(key) && !layout.groupParents?.[key])
  const hiddenLoose = layout.loose.filter(
    (key) => !isFolderKey(key) && !filed.has(key) && !rank.has(key)
  )
  return withFolderSlots(folders, [
    ...folders.map((folder) => `folder:${folder.id}`),
    ...visibleLoose,
    ...hiddenLoose
  ], layout)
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
  const moving = movingKeys(layout, keys, place)
  if (!dest && !anchor) {
    for (const key of keys) {
      if (layout.groupParents?.[key]) {
        moving.add(key)
      }
    }
  }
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
  const unplaced = looseOrder.filter((k) => !isFolderKey(k) && !known.has(k) && !filed.has(k) && !layout.groupParents?.[k])
  const before =
    dest?.followHostOrder && anchor
      ? [
          ...looseOrder.filter((k) => existing.has(k)),
          ...dest.keys.filter((k) => !looseOrder.includes(k))
        ]
      : (dest?.keys ?? rootOrder(layout, unplaced))
  const next = remove(before)
  const index = anchor ? next.indexOf(anchor) : -1
  if ((anchor && index === -1) || keys.some((k) => isFolderKey(k) && !before.includes(k))) {
    return layout
  }
  next.splice(index < 0 ? next.length : index + Number(!!place.after), 0, ...moving)
  if (before.length === next.length && before.every((key, i) => key === next[i])) {
    return layout
  }
  const folders = layout.folders.map((f) => ({
    ...f,
    followHostOrder: dest === f && anchor ? undefined : f.followHostOrder,
    keys: dest === f ? next : remove(f.keys)
  }))
  const state = { ...detached, explicitRoot }
  if (dest) {
    const order = layout.loose.some(isFolderKey) ? [...unplaced, ...layout.loose] : layout.loose
    return withFolderSlots(folders, remove(order), state)
  }
  if (keys.some(isFolderKey)) {
    const byId = new Map(folders.map((folder) => [`folder:${folder.id}`, folder]))
    const roots = next.filter(isFolderKey).map((key) => byId.get(key)!)
    let index = 0
    return withFolderSlots(folders.map((folder) => folder.parentId ? folder : roots[index++]!), next, state)
  }
  return withFolderSlots(folders, next, state)
}

export function reorderFolder(
  layout: FolderLayout,
  id: string,
  target: string,
  after?: boolean,
  manualOrder?: readonly string[]
): FolderLayout {
  if (manualOrder && (layout.loose.length || !isFolderKey(target))) {
    return moveToFolder(layout, [id], { folder: null, relativeTo: target, after }, manualOrder)
  }
  const folders = layout.folders.slice()
  const from = folders.findIndex((f) => (after === undefined ? f.id : `folder:${f.id}`) === id)
  const to = folders.findIndex((f) => (after === undefined ? f.id : `folder:${f.id}`) === target)
  if (from === -1 || to === -1 || from === to) {
    return layout
  }
  const targetParent = folders[to]!.parentId
  if (!canParent(folders, folders[from]!.id, targetParent)) {
    return layout
  }
  const index = after === undefined ? to : to - Number(from < to) + Number(after)
  if (index === from && folders[from]!.parentId === targetParent) {
    return layout
  }
  const [moving] = folders.splice(from, 1)
  folders.splice(index, 0, { ...moving!, parentId: targetParent })
  return withFolderSlots(folders, layout.loose, layout)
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
  const loose = new Map<string, T>()
  const groups = projectGroups(entries, layout, memberships)
  for (const entry of groups.roots) {
    const folder = byKey.get(entry.id)
    if (folder) {
      buckets.get(folder.id)?.push(entry)
    } else {
      loose.set(entry.id, entry)
    }
  }
  function ordered(items: T[], keys: string[]): T[] {
    if (!manual || !keys.length) {
      return items
    }
    const positions = new Map(keys.map((key, i) => [key, i]))
    return items.sort((a, b) => (positions.get(a.id) ?? -1) - (positions.get(b.id) ?? -1))
  }
  const all: T[] = []
  const visible: T[] = []
  const rows: (T | FolderRow<T>)[] = []
  const children = new Map<string | undefined, BotFolder[]>()
  for (const folder of layout.folders) {
    const siblings = children.get(folder.parentId) ?? []
    siblings.push(folder)
    children.set(folder.parentId, siblings)
  }

  type Step = { folder: BotFolder; depth: number; summary?: T[] }
  const roots = new Map((children.get(undefined) ?? []).map((folder) => [`folder:${folder.id}`, folder]))
  const known = new Set(layout.loose)
  const order = manual
    ? rootOrder(layout, [...loose.keys()].filter((key) => !known.has(key)))
    : [...roots.keys(), ...loose.keys()]
  const rootIds = order.filter((key) => roots.has(key) || loose.has(key))
  for (const key of rootIds) {
    const root = roots.get(key)
    if (!root) {
      const members = groups.expand([loose.get(key)!], 0)
      const shown = members.filter(groups.shown)
      all.push(...members)
      visible.push(...shown)
      rows.push(...shown)
      continue
    }
    const stack: Step[] = [{ folder: root, depth: 0 }]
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
  }
  return { rows, visible, all, byKey, rootIds, depths: groups.depths, groupChildren: groups.children }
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
