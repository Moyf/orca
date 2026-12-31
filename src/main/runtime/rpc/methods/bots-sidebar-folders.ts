import { randomUUID } from 'node:crypto'
import { LOCAL_EXECUTION_HOST_ID } from '#shared/execution-host/execution-host'
import {
  BotSidebarFolderCreateParams,
  BotSidebarFolderDeleteParams,
  BotSidebarFolderMoveParams,
  BotSidebarFolderPlaceParams,
  BotSidebarFolderRenameParams,
  BotSidebarGroupMoveParams
} from '#shared/rpc-contract/bots-sidebar-folders-params'
import { discoverStoredBotGroups } from '../../../bots/groups/bot-group-runtime-registry'
import { defineMethod, InvalidArgumentError, notShared } from '../core'
import { requestBotFolders } from './request-bot-folders'

function entryKey(key: string) {
  return key.includes('/') ? key : `${LOCAL_EXECUTION_HOST_ID}/${key}`
}

export const BOT_SIDEBAR_FOLDER_METHODS = [
  defineMethod({
    name: 'bots.folders.list',
    ...notShared('workspace'),
    callers: { phone: 'execution-host', teammate: 'refused' },
    params: null,
    handler: () => requestBotFolders({ kind: 'list' })
  }),
  defineMethod({
    name: 'bots.folders.create',
    ...notShared('workspace'),
    callers: { phone: 'execution-host', teammate: 'refused' },
    params: BotSidebarFolderCreateParams,
    handler: ({ name, parentId }) =>
      requestBotFolders({
        kind: 'create',
        id: `folder-${randomUUID()}`,
        name,
        parentId: parentId ?? null
      })
  }),
  defineMethod({
    name: 'bots.folders.rename',
    ...notShared('workspace'),
    callers: { phone: 'execution-host', teammate: 'refused' },
    params: BotSidebarFolderRenameParams,
    handler: ({ folderId, name }) => requestBotFolders({ kind: 'rename', folderId, name })
  }),
  defineMethod({
    name: 'bots.folders.move',
    ...notShared('workspace'),
    callers: { phone: 'execution-host', teammate: 'refused' },
    params: BotSidebarFolderMoveParams,
    handler: ({ folderId, parentId }) => requestBotFolders({ kind: 'move', folderId, parentId })
  }),
  defineMethod({
    name: 'bots.folders.delete',
    ...notShared('workspace'),
    callers: { phone: 'execution-host', teammate: 'refused' },
    params: BotSidebarFolderDeleteParams,
    handler: ({ folderId }) => requestBotFolders({ kind: 'delete', folderId })
  }),
  defineMethod({
    name: 'bots.folders.place',
    ...notShared('workspace'),
    callers: { phone: 'execution-host', teammate: 'refused' },
    params: BotSidebarFolderPlaceParams,
    handler: (params) =>
      requestBotFolders({
        kind: 'place',
        entryKey: entryKey(params.entryKey),
        folderId: params.folderId
      })
  }),
  defineMethod({
    name: 'bots.groups.move',
    ...notShared('workspace'),
    callers: { phone: 'execution-host', teammate: 'refused' },
    params: BotSidebarGroupMoveParams,
    handler: async (params, { runtime }) => {
      const groupKey = entryKey(params.groupKey)
      const parentKey = params.parentKey === null ? null : entryKey(params.parentKey)
      const groups = runtime.parts.bots.records.enabled()
        ? await discoverStoredBotGroups(runtime)
        : null
      const keys = new Set(groups?.store.listing().map((g) => `${LOCAL_EXECUTION_HOST_ID}/${g.id}`))
      if (!keys.has(groupKey) || (parentKey !== null && !keys.has(parentKey))) {
        throw new InvalidArgumentError('Group not found')
      }
      return requestBotFolders({ kind: 'group', groupKey, parentKey })
    }
  })
] as const
