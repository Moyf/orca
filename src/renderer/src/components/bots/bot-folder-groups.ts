import {
  getBotSidebarGroupPath,
  moveBotSidebarGroup,
  normalizeBotSidebarGroupParents,
  removeBotSidebarGroup,
  type BotSidebarGroupParents
} from '../../../../shared/bots/bot-sidebar-group-parents'
import type { FolderLayout } from './bot-sidebar-folders'

export type GroupLinks = {
  migratedGroups?: true
  groupParents?: BotSidebarGroupParents
  foldedGroups?: string[]
}

export function readGroupLinks(raw: GroupLinks): GroupLinks {
  const groupParents = normalizeBotSidebarGroupParents(raw.groupParents)
  const foldedGroups = Array.isArray(raw.foldedGroups)
    ? raw.foldedGroups.filter((k) => typeof k === 'string' && k.includes('/'))
    : []
  return {
    migratedGroups: raw.migratedGroups === true ? true : undefined,
    groupParents: Object.keys(groupParents).length ? groupParents : undefined,
    foldedGroups: foldedGroups.length ? foldedGroups : undefined
  }
}

export function detachGroups(layout: FolderLayout, moving: Set<string>): FolderLayout {
  if (!layout.groupParents || ![...moving].some((k) => layout.groupParents?.[k])) {
    return layout
  }
  return {
    ...layout,
    groupParents: Object.fromEntries(
      Object.entries(layout.groupParents).filter(([key]) => !moving.has(key))
    )
  }
}

function clearPlacement(layout: FolderLayout, key: string): FolderLayout {
  if (
    !layout.explicitRoot?.includes(key) &&
    !layout.loose.includes(key) &&
    !layout.folders.some((f) => f.keys.includes(key))
  ) {
    return layout
  }
  return {
    ...layout,
    explicitRoot: layout.explicitRoot?.filter((k) => k !== key),
    loose: layout.loose.filter((k) => k !== key),
    folders: layout.folders.map((f) => ({ ...f, keys: f.keys.filter((k) => k !== key) }))
  }
}

export function placeGroup(layout: FolderLayout, key: string, parent: string | null): FolderLayout {
  const links = moveBotSidebarGroup(layout.groupParents ?? {}, key, parent)
  if ((links[key] ?? null) !== parent) {
    return layout
  }
  const path = new Set(parent ? getBotSidebarGroupPath(links, parent) : [])
  return {
    ...clearPlacement(layout, key),
    groupParents: links,
    foldedGroups: layout.foldedGroups?.filter((k) => !path.has(k))
  }
}

export function forgetGroup(layout: FolderLayout, key: string): FolderLayout {
  const next = clearPlacement(layout, key)
  const before = layout.groupParents ?? {}
  const groupParents = removeBotSidebarGroup(before, key)
  if (groupParents === before && !layout.foldedGroups?.includes(key)) {
    return next
  }
  return { ...next, groupParents, foldedGroups: layout.foldedGroups?.filter((k) => k !== key) }
}

export function groupPath(layout: FolderLayout, key: string) {
  const path = getBotSidebarGroupPath(layout.groupParents ?? {}, key)
  const placed = path.findIndex(
    (k) => layout.explicitRoot?.includes(k) || layout.folders.some((f) => f.keys.includes(k))
  )
  return placed === -1 ? path : path.slice(0, placed + 1)
}

export function toggleGroup(layout: FolderLayout, key: string) {
  const folded = new Set(layout.foldedGroups)
  if (folded.has(key)) {
    folded.delete(key)
  } else {
    folded.add(key)
  }
  return { ...layout, foldedGroups: [...folded] }
}

export function projectGroups<T extends { id: string; kind?: string }>(
  entries: readonly T[],
  layout: FolderLayout,
  memberships?: ReadonlyMap<string, readonly string[]>
) {
  const ids = new Set(entries.filter((e) => e.kind === 'group').map((e) => e.id))
  const children = new Map<string, T[]>()
  const roots: T[] = []
  const placed = new Set([...(layout.explicitRoot ?? []), ...layout.folders.flatMap((f) => f.keys)])
  for (const entry of entries) {
    const parent = placed.has(entry.id)
      ? undefined
      : entry.kind === 'group'
        ? layout.groupParents?.[entry.id]
        : memberships?.get(entry.id)?.find((key) => ids.has(key))
    if (parent && ids.has(parent)) {
      const list = children.get(parent) ?? []
      list.push(entry)
      children.set(parent, list)
    } else {
      roots.push(entry)
    }
  }
  const folded = new Set(layout.foldedGroups)
  const hidden = new Set<string>()
  const depths = new Map<string, number>()
  function expand(items: T[], base: number) {
    const result: T[] = []
    const stack = items.toReversed().map((entry) => ({ entry, depth: base, hide: false }))
    while (stack.length) {
      const { entry, depth, hide } = stack.pop()!
      result.push(entry)
      depths.set(entry.id, depth)
      if (hide) {
        hidden.add(entry.id)
      }
      for (const child of (children.get(entry.id) ?? []).toReversed()) {
        stack.push({ entry: child, depth: depth + 1, hide: hide || folded.has(entry.id) })
      }
    }
    return result
  }
  return { roots, children, depths, expand, shown: (e: T) => !hidden.has(e.id) }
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
