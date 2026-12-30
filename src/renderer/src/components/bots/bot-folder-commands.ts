import { translate } from '@/i18n/i18n'
import type {
  BotFolderOperation,
  BotFolderResult,
  BotFolderRequest
} from '#shared/bots/bot-folder-request'
import {
  canParent,
  deleteBotFolder,
  moveToFolder,
  type FolderLayout
} from './folders/bot-sidebar-folders'
import { forgetGroup, placeGroup } from './bot-folder-groups'
import { transactFolders } from './folders/bot-folder-storage'
import { importFolders } from './import-af-bot-folders'

function snapshot(layout: FolderLayout): BotFolderResult['botSidebarFolders'] {
  const placements: Record<string, string | null> = Object.fromEntries(
    (layout.explicitRoot ?? []).map((key) => [key, null])
  )
  for (const folder of layout.folders) {
    for (const key of folder.keys) {
      if (key.includes('/')) {
        placements[key] = folder.id
      }
    }
  }
  return {
    folders: layout.folders.map(({ id, name, parentId }) => ({
      id,
      name,
      parentId: parentId ?? null
    })),
    placements,
    groupParents: layout.groupParents ?? {}
  }
}

function change(layout: FolderLayout, op: BotFolderOperation): FolderLayout {
  const find = (id: string) => layout.folders.find((f) => f.id === id)
  if (op.kind === 'list') {
    return layout
  }
  if (op.kind === 'forget') {
    return forgetGroup(layout, op.groupKey)
  }
  if (op.kind === 'group') {
    const next = placeGroup(layout, op.groupKey, op.parentKey)
    if (next === layout) {
      throw new Error(translate('bots.folders.cycleGroup', 'A group cannot move inside itself'))
    }
    return next
  }
  if (op.kind === 'create') {
    if (find(op.id)) {
      throw new Error(translate('bots.folders.duplicateId', 'Duplicate folder id'))
    }
    if (op.parentId !== null && !find(op.parentId)) {
      throw new Error(translate('bots.folders.notFound', 'Folder not found'))
    }
    return {
      ...layout,
      folders: [
        ...layout.folders,
        {
          id: op.id,
          name: op.name,
          parentId: op.parentId ?? undefined,
          icon: 'Layers',
          folded: false,
          keys: []
        }
      ]
    }
  }
  if (op.kind === 'place') {
    if (op.folderId != null && !find(op.folderId)) {
      throw new Error(translate('bots.folders.notFound', 'Folder not found'))
    }
    const moved = moveToFolder(layout, [op.entryKey], { folder: op.folderId ?? null })
    const roots = new Set(moved.explicitRoot)
    if (op.folderId === null) {
      roots.add(op.entryKey)
    } else {
      roots.delete(op.entryKey)
    }
    return { ...moved, groupParents: layout.groupParents, explicitRoot: [...roots] }
  }
  const folder = find(op.folderId)
  if (op.kind === 'delete') {
    if (!folder) {
      return layout
    }
    const lifted = folder.parentId
      ? moveToFolder(layout, folder.keys, { folder: folder.parentId })
      : layout
    const next = deleteBotFolder(lifted, folder.id)
    return folder.parentId
      ? { ...next, groupParents: layout.groupParents }
      : { ...next, explicitRoot: [...new Set([...(next.explicitRoot ?? []), ...folder.keys])] }
  }
  if (!folder) {
    throw new Error(translate('bots.folders.notFound', 'Folder not found'))
  }
  if (op.kind === 'move' && !canParent(layout.folders, folder.id, op.parentId ?? undefined)) {
    throw new Error(translate('bots.folders.cycleFolder', 'A folder cannot move inside itself'))
  }
  const patch = op.kind === 'rename' ? { name: op.name } : { parentId: op.parentId ?? undefined }
  return { ...layout, folders: layout.folders.map((f) => (f === folder ? { ...f, ...patch } : f)) }
}

export async function runFolderCommand(
  request: BotFolderRequest,
  legacy: unknown,
  collapsed: readonly string[],
  signal?: AbortSignal
): Promise<BotFolderResult> {
  const op = request.operation
  let result: BotFolderResult | undefined
  await transactFolders((layout) => {
    if (signal?.aborted) {
      throw new Error(translate('bots.folders.closed', 'Window closed'))
    }
    if (Date.now() >= request.expiresAt) {
      throw new Error(translate('bots.folders.expired', 'Bot folder request expired'))
    }
    const before = importFolders(layout, legacy, collapsed)
    const next = change(before, op)
    const state = snapshot(next)
    result = { botSidebarFolders: state }
    switch (op.kind) {
      case 'list':
      case 'forget':
        break
      case 'create':
      case 'move':
      case 'rename': {
        const id = op.kind === 'create' ? op.id : op.folderId
        result.folder = state.folders.find((f) => f.id === id)
        break
      }
      case 'delete':
        result.deleted = next !== before
        break
      case 'group':
        result.groupKey = op.groupKey
        result.parentKey = op.parentKey
        break
      case 'place':
        result.entryKey = op.entryKey
        result.folderId = state.placements[op.entryKey]
        break
    }
    if (Date.now() >= request.expiresAt) {
      throw new Error(translate('bots.folders.expired', 'Bot folder request expired'))
    }
    return next
  })
  if (!result) {
    throw new Error(translate('bots.folders.storageUnavailable', 'Bot folder storage unavailable'))
  }
  return result
}
