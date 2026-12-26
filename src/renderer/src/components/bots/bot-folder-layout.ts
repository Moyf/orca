import { readGroupLinks, type GroupLinks } from './bot-folder-groups'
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
export function withFolderSlots(
  folders: BotFolder[],
  order: string[],
  layout?: FolderLayout
): FolderLayout {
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
