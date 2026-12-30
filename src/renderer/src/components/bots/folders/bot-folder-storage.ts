import { readBotGroups } from '@/lib/bot-group-catalog-snapshot'
import { sidebarMemberships } from '../groups/bot-group-members-dialog-roster'
import { foldedPath, forgetGroup, groupPath, placeGroup } from '../bot-folder-groups'
import { importFolders } from '../import-af-bot-folders'
import { committedTransaction, indexedDbConnection } from '@/app-shell/storage/indexeddb-connection'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import {
  botFolderFoldKey,
  botFolderMirrorOf
} from '../../../../../shared/bots/folders/bot-folder-mirror'
import { useEffect, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { appStoreActions } from '@/store/actions'
import { useAppStore } from '@/store'
import { isSecondaryAppWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { readFolderLayout, type BotFolder, type FolderLayout } from './bot-sidebar-folders'
import { isBotPin, readBotPins, saveBotPins } from '../sidebar/ordering/bot-pins'
import {
  BOT_FOLDER_KEY as key,
  notifyBotFolders,
  subscribeBotFolders
} from './bot-folder-preference'
import { subscribeToNothing } from '#shared/collections/subscribe-to-nothing'

type Snapshot = { raw: string | null; layout: FolderLayout }
const empty: Snapshot = { raw: null, layout: readFolderLayout(null) }
const readEmpty = () => empty
// Mounted sidebars own the snapshot, including any embedded folder icons.
let cached: WeakRef<Snapshot> | undefined
function current(raw = localStorage.getItem(key)): Snapshot {
  if (raw === null) {
    return empty
  }
  const previous = cached?.deref()
  if (previous?.raw === raw) {
    return previous
  }
  const snapshot = { raw, layout: readFolderLayout(raw) }
  cached = new WeakRef(snapshot)
  return snapshot
}

const unavailable = { ...empty }
function read(): Snapshot {
  try {
    return current()
  } catch {
    return unavailable
  }
}

let requested: string | undefined
async function mirrorFolders(layout: FolderLayout): Promise<void> {
  const set = window.api?.ui?.set
  if (!set) {
    return
  }
  const botSidebarFolderMirror = botFolderMirrorOf(layout)
  const signature = JSON.stringify(botSidebarFolderMirror)
  if (signature === requested) {
    return
  }
  requested = signature
  try {
    await set({ botSidebarFolderMirror })
  } catch {
    if (requested === signature) {
      requested = undefined
    }
  }
}

export function useBotFolders(enabled: boolean): FolderLayout {
  const snapshot = useSyncExternalStore(
    enabled ? subscribeBotFolders : subscribeToNothing,
    enabled ? read : readEmpty,
    readEmpty
  )
  useEffect(() => {
    if (enabled && snapshot !== unavailable && !isWebClientLocation() && snapshot === read()) {
      void mirrorFolders(snapshot.layout)
    }
  }, [enabled, snapshot])
  return snapshot.layout
}

let lockDatabase: ReturnType<typeof indexedDbConnection> | undefined

// HTTP origins lack Web Locks. IndexedDB serializes readwrite callbacks on the same store across tabs.
async function commitWithDatabaseLock(commit: () => boolean): Promise<boolean> {
  lockDatabase ??= indexedDbConnection(indexedDB, key, 1, (db) => db.createObjectStore('lock'))
  const transaction = (await lockDatabase()).transaction('lock', 'readwrite')
  const done = committedTransaction(transaction)
  let failure: unknown
  let saved = false
  transaction.objectStore('lock').get(key).onsuccess = () => {
    try {
      saved = commit()
    } catch (error) {
      failure = error
      transaction.abort()
    }
  }
  await done.catch((error) => {
    throw failure ?? error
  })
  return saved
}

export async function transactFolders(
  edit: (layout: FolderLayout) => FolderLayout,
  recoverOnCreate = false
): Promise<boolean> {
  const commit = (): boolean => {
    const raw = localStorage.getItem(key)
    let before: FolderLayout
    try {
      before = current(raw).layout
    } catch (error) {
      if (!recoverOnCreate || !raw) {
        throw error
      }
      localStorage.setItem(`${key}.invalid`, raw)
      before = empty.layout
    }
    const next = edit(before)
    if (next === before) {
      return false
    }
    if (
      next.migratedRoots ||
      next.explicitRoot?.length ||
      next.groupParents ||
      next.migratedGroups ||
      next.migratedAF ||
      next.folders.length ||
      next.loose.length
    ) {
      localStorage.setItem(key, JSON.stringify(next))
    } else {
      localStorage.removeItem(key)
    }
    notifyBotFolders(raw)
    try {
      window.api?.ui?.notifyBotFoldersChanged?.()
    } catch {
      // A renderer closing after commit must not turn a saved mutation into a failed RPC.
    }
    return true
  }
  return navigator.locks
    ? await navigator.locks.request(key, commit)
    : await commitWithDatabaseLock(commit)
}

export async function saveFolders(
  edit: (layout: FolderLayout) => FolderLayout,
  options: boolean | { recoverOnCreate?: boolean; offerRetry?: boolean } = {}
): Promise<boolean> {
  const { recoverOnCreate, offerRetry } =
    typeof options === 'boolean' ? { recoverOnCreate: options, offerRetry: false } : options
  for (;;) {
    try {
      return await transactFolders(edit, recoverOnCreate)
    } catch {
      const message = translate(
        'bots.folders.saveFailed',
        'Could not save bot folders on this device.'
      )
      if (!offerRetry) {
        toast.error(message)
        return false
      }
      const retry = await new Promise<boolean>((resolve) => {
        toast.error(message, {
          action: {
            label: translate('settings.bots.retry', 'Retry'),
            onClick: () => resolve(true)
          },
          onDismiss: () => resolve(false),
          onAutoClose: () => resolve(false)
        })
      })
      if (!retry) {
        return false
      }
    }
  }
}

export const readBotFolders = (): readonly BotFolder[] => read().layout.folders

/** Main's fold is part of the shared layout; every other window folds for itself. */
export function toggleBotFolder({ id, folded }: BotFolder): void {
  if (isSecondaryAppWindow()) {
    appStoreActions.toggleCollapsedGroup(botFolderFoldKey(id))
    return
  }
  const edit = (layout: FolderLayout): FolderLayout => ({
    ...layout,
    folders: layout.folders.map((f) => (f.id === id ? { ...f, folded: !folded } : f))
  })
  // Saving waits for a lock; a move started right after this click must already find the fold.
  const mirror = (layout: FolderLayout) => !isWebClientLocation() && void mirrorFolders(layout)
  mirror(edit(read().layout))
  void saveFolders(edit).then((saved) => saved || mirror(read().layout))
}

function revealPath(layout: FolderLayout, entryId: string) {
  const path = groupPath(layout, entryId)
  if (
    path.length > 1 ||
    layout.explicitRoot?.includes(entryId) ||
    layout.folders.some((folder) => folder.keys.includes(entryId))
  ) {
    return path
  }
  const group = sidebarMemberships(readBotGroups()).get(entryId)?.[0]
  return group ? [entryId, ...groupPath(layout, group)] : path
}

export function unfoldBotFolder(entryId: string, current: () => boolean): boolean {
  if (!current()) {
    return false
  }
  const before = read().layout
  const original = revealPath(before, entryId)
  const root = original.at(-1)!
  const folder = before.folders.find((f) => f.keys.includes(root))
  const parents = new Set(original.slice(1))
  const ancestors = new Set<string>()
  let ancestor = folder
  while (ancestor && !ancestors.has(ancestor.id)) {
    ancestors.add(ancestor.id)
    const parentId: string | undefined = ancestor.parentId
    ancestor = before.folders.find((f) => f.id === parentId)
  }
  const secondary = isSecondaryAppWindow()
  const direct = !secondary && isBotPin(entryId)
  const pinned = direct || [...ancestors].some((id) => isBotPin(`folder:${id}`))
  let opened = false
  if (!secondary && pinned && readBotPins().folded) {
    saveBotPins(() => ({ folded: false }))
    opened = true
  }
  if (direct) {
    return opened
  }
  if (secondary) {
    const { collapsedGroups } = useAppStore.getState()
    for (const id of ancestors) {
      const key = botFolderFoldKey(id)
      if (collapsedGroups.has(key)) {
        appStoreActions.toggleCollapsedGroup(key)
        opened = true
      }
    }
  }
  if (
    (secondary || !foldedPath(before, root).size) &&
    !before.foldedGroups?.some((k) => parents.has(k))
  ) {
    return opened
  }
  void saveFolders((layout) => {
    const latest = revealPath(layout, entryId)
    if (
      !current() ||
      latest.length !== original.length ||
      latest.some((k, i) => k !== original[i]) ||
      layout.folders.find((f) => f.keys.includes(root))?.id !== folder?.id
    ) {
      return layout
    }
    const path = secondary ? new Set<string>() : foldedPath(layout, root)
    return {
      ...layout,
      foldedGroups: layout.foldedGroups?.filter((k) => !parents.has(k)),
      folders: layout.folders.map((f) => (path.has(f.id) ? { ...f, folded: false } : f))
    }
  })
  return true
}

export function migrateFolders(raw: unknown, collapsed: readonly string[]) {
  return saveFolders((layout) => importFolders(layout, raw, collapsed))
}

export function forgetDeletedGroup(key: string) {
  return saveFolders((layout) => forgetGroup(layout, key))
}

export async function moveBotGroupInSidebar(key: string, parent: string | null): Promise<void> {
  const saved = await saveFolders((layout) => placeGroup(layout, key, parent))
  if (!saved) {
    throw new Error(translate('bots.folders.invalidGroupParent', 'Invalid parent group'))
  }
  if (parent) {
    unfoldBotFolder(key, () => true)
  }
}
