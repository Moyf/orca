import { useAppStoreKey } from '@/store/use-app-store-keys'
import React from 'react'
import {
  AppWindow,
  Check,
  FolderInput,
  FolderPlus,
  LogIn,
  SquareArrowOutUpRight
} from 'lucide-react'
import { toast } from 'sonner'
import {
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import {
  claimWindowItem,
  focusWindowByKey,
  isMainWindow,
  releaseWindowItem
} from '@/lib/workspace/ownership/window-ownership-client'
import type { Bot } from '../../../../shared/bot-types'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import {
  getBotSidebarFolderPlacement,
  indexBotSidebarFolders,
  listBotSidebarFolders
} from '../../../../shared/bots/bot-sidebar-folders'
import type { BotWindowClaim } from '../../../../shared/window-ownership/window-claims'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { formatBotClaimRefusal } from '@/runtime/window-ownership/window-ownership-toast-labels'
import { botErrorMessage } from './bot-presentation'
import { moveBotSidebarEntriesToFolder } from './unfold-bot-sidebar-folders'

export function BotRowWindowMenuItems({
  bot,
  home,
  windowKey,
  offline,
  allowPopOut = true
}: {
  bot: Pick<Bot, 'id' | 'hostId'>
  home: FolderWorkspace
  windowKey: string | null
  offline: boolean
  allowPopOut?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const supportsWindows =
    typeof window !== 'undefined' &&
    Boolean(window.api?.ownership) &&
    typeof window.api?.runtime?.call === 'function'
  if (!supportsWindows) {
    return null
  }
  const homeWorkspaceKey = folderWorkspaceKey(home.id)

  if (windowKey) {
    const handleShowWindow = (): void => {
      void focusWindowByKey(windowKey).catch((error: unknown) => {
        console.warn('[ownership] Focus bot window failed:', error)
      })
    }
    const handleMoveBack = (): void => {
      void releaseWindowItem(windowKey).catch((error: unknown) => {
        toast.error(
          error instanceof Error
            ? error.message
            : t('bots.windowMenu.moveBackFailed', 'Could not move bot back to main window.')
        )
      })
    }
    return (
      <>
        <ContextMenuItem onSelect={handleShowWindow}>
          <AppWindow className="size-3.5" />
          {t('sidebar.windowMenu.showWindow', 'Show Window')}
        </ContextMenuItem>
        <ContextMenuItem onSelect={handleMoveBack}>
          <LogIn className="size-3.5 rotate-180" />
          {t('bots.windowMenu.moveBackToMainWindow', 'Move back to main window')}
        </ContextMenuItem>
        <ContextMenuSeparator />
      </>
    )
  }

  if (!allowPopOut || !isMainWindow()) {
    return null
  }

  const handleOpenInNewWindow = (): void => {
    const claim: BotWindowClaim = {
      kind: 'bot',
      hostId: bot.hostId,
      homeWorkspaceKey,
      botId: bot.id
    }
    void claimWindowItem(claim, 'new-window')
      .then((result) => {
        // commit_failed already raised ownership:moveFailed and its error toast.
        if (!result.ok && result.code !== 'commit_failed') {
          toast.error(formatBotClaimRefusal(result.code, t))
        }
      })
      .catch((error: unknown) => {
        toast.error(
          error instanceof Error
            ? error.message
            : t('bots.windowMenu.failed', 'Could not open bot in a new window.')
        )
      })
  }

  return (
    <>
      <ContextMenuItem disabled={offline} onSelect={handleOpenInNewWindow}>
        <SquareArrowOutUpRight className="size-3.5" />
        {t('sidebar.windowMenu.openInNewWindow', 'Open in New Window')}
      </ContextMenuItem>
      <ContextMenuSeparator />
    </>
  )
}

export function BotMoveToFolderSubMenu({
  entryKeys,
  currentEntryKey,
  onNewFolder,
  isGroup = false,
  disabled = false
}: {
  entryKeys: readonly string[]
  currentEntryKey?: string
  onNewFolder?: (entryKeys: readonly string[]) => void
  isGroup?: boolean
  disabled?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const { folders, placements } = useAppStoreKey('botSidebarFolders')
  const foldersById = indexBotSidebarFolders(folders)
  const current =
    currentEntryKey === undefined
      ? undefined
      : getBotSidebarFolderPlacement(placements[currentEntryKey], foldersById)
  const destinations = listBotSidebarFolders(folders).filter(
    ({ folder }) =>
      !entryKeys.length ||
      entryKeys.some(
        (entryKey) => getBotSidebarFolderPlacement(placements[entryKey], foldersById) !== folder.id
      )
  )
  const move = (folderId: string | null | undefined): void => {
    void moveBotSidebarEntriesToFolder(entryKeys, folderId).catch((error: unknown) =>
      toast.error(botErrorMessage(error))
    )
  }
  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger disabled={disabled}>
        <FolderInput className="size-3.5" />
        {entryKeys.length > 1
          ? t('bots.folders.moveBotsToFolder', 'Move {{count}} bots to folder', {
              count: entryKeys.length
            })
          : t('bots.folders.moveToFolder', 'Move to folder')}
      </ContextMenuSubTrigger>
      <ContextMenuSubContent className="w-52">
        <ContextMenuLabel>{t('bots.folders.moveToFolder', 'Move to folder')}</ContextMenuLabel>
        {isGroup ? (
          <ContextMenuItem onSelect={() => move(null)}>
            {current === null ? <Check className="size-3.5" /> : <span className="size-3.5" />}
            {t('bots.folders.root', 'Top level')}
          </ContextMenuItem>
        ) : (
          <>
            <ContextMenuItem onSelect={() => move(undefined)}>
              {current === undefined ? (
                <Check className="size-3.5" />
              ) : (
                <span className="size-3.5" />
              )}
              {t('bots.folders.defaultLocation', 'Default location')}
            </ContextMenuItem>
            <ContextMenuItem onSelect={() => move(null)}>
              {current === null ? <Check className="size-3.5" /> : <span className="size-3.5" />}
              {t('bots.folders.root', 'Top level')}
            </ContextMenuItem>
          </>
        )}
        {destinations.map(({ folder, depth }) => (
          <ContextMenuItem key={folder.id} onSelect={() => move(folder.id)} textValue={folder.name}>
            <span className="size-3.5" />
            <span className="truncate" style={{ paddingInlineStart: `min(${depth * 10}px, 40%)` }}>
              {folder.name}
            </span>
          </ContextMenuItem>
        ))}
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => onNewFolder?.(entryKeys)} disabled={!onNewFolder}>
          <FolderPlus className="size-3.5" />
          {t('bots.folders.newFolder', 'New folder…')}
        </ContextMenuItem>
      </ContextMenuSubContent>
    </ContextMenuSub>
  )
}
