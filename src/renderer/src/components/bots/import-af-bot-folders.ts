import {
  normalizeBotSidebarGroupParents,
  BOT_SIDEBAR_GROUP_FOLD_PREFIX
} from '../../../../shared/bots/bot-sidebar-group-parents'
import { readFolderLayout, type BotFolder, type FolderLayout } from './bot-sidebar-folders'

function importDirectories(
  layout: FolderLayout,
  raw: unknown,
  collapsed: readonly string[]
): FolderLayout {
  if (
    layout.migratedAF ||
    !raw ||
    typeof raw !== 'object' ||
    !('folders' in raw) ||
    !Array.isArray(raw.folders) ||
    !raw.folders.length
  ) {
    return layout
  }
  const used = new Set(layout.folders.map((f) => f.id))
  const ids = new Map<string, string>()
  const added: BotFolder[] = []
  for (const f of raw.folders) {
    if (
      !f ||
      typeof f.id !== 'string' ||
      !f.id ||
      ids.has(f.id) ||
      typeof f.name !== 'string' ||
      !f.name.trim()
    ) {
      continue
    }
    let id = f.id
    while (used.has(id)) {
      id = `af-${id}`
    }
    used.add(id)
    ids.set(f.id, id)
    added.push({
      id,
      name: f.name.trim(),
      icon: 'Layers',
      followHostOrder: true,
      parentId: f.parentId,
      folded: collapsed.includes(`bot-folder:${f.id}`),
      keys: []
    })
  }
  if (!added.length) {
    return layout
  }
  for (const f of added) {
    f.parentId = ids.get(f.parentId ?? '')
  }
  const claimed = new Set([
    ...Object.keys(layout.groupParents ?? {}),
    ...layout.loose,
    ...layout.folders.flatMap((f) => f.keys)
  ])
  if ('placements' in raw && raw.placements && typeof raw.placements === 'object') {
    for (const [key, parent] of Object.entries(raw.placements)) {
      if (!claimed.has(key) && key.includes('/') && typeof parent === 'string') {
        added.find((f) => f.id === ids.get(parent))?.keys.push(key)
      }
    }
  }
  return readFolderLayout(
    JSON.stringify({ ...layout, folders: [...layout.folders, ...added], migratedAF: true })
  )
}

export function importFolders(
  layout: FolderLayout,
  raw: unknown,
  collapsed: readonly string[]
): FolderLayout {
  let next = importDirectories(layout, raw, collapsed)
  if (
    !layout.migratedRoots &&
    raw &&
    typeof raw === 'object' &&
    'placements' in raw &&
    raw.placements &&
    typeof raw.placements === 'object'
  ) {
    const assigned = new Set([
      ...next.folders.flatMap((f) => f.keys),
      ...Object.keys(next.groupParents ?? {})
    ])
    const roots = Object.entries(raw.placements)
      .filter(([k, v]) => v === null && k.includes('/') && !assigned.has(k))
      .map(([k]) => k)
    if (Object.values(raw.placements).includes(null)) {
      next = {
        ...next,
        migratedRoots: true,
        explicitRoot: [...new Set([...(next.explicitRoot ?? []), ...roots])]
      }
    }
  }
  if (next.migratedGroups || !raw || typeof raw !== 'object') {
    return next
  }
  const links = normalizeBotSidebarGroupParents('groupParents' in raw ? raw.groupParents : {})
  const claimed = new Set([...layout.loose, ...layout.folders.flatMap((f) => f.keys)])
  const imported = Object.entries(links).filter(([key]) => !claimed.has(key))
  const groupParents = normalizeBotSidebarGroupParents({
    ...Object.fromEntries(imported),
    ...next.groupParents
  })
  const foldedGroups = collapsed
    .filter((key) => key.startsWith(BOT_SIDEBAR_GROUP_FOLD_PREFIX))
    .map((key) => key.slice(BOT_SIDEBAR_GROUP_FOLD_PREFIX.length))
    .filter((key) => key.includes('/'))
  if (!Object.keys(links).length && !foldedGroups.length) {
    return next
  }
  return {
    ...next,
    migratedGroups: true,
    groupParents,
    foldedGroups: [...new Set([...(next.foldedGroups ?? []), ...foldedGroups])]
  }
}
