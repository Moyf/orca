export type BotFolderOperation =
  | { kind: 'list' }
  | { kind: 'forget'; groupKey: string }
  | { kind: 'create'; id: string; name: string; parentId: string | null }
  | { kind: 'rename'; folderId: string; name: string }
  | { kind: 'move'; folderId: string; parentId: string | null }
  | { kind: 'delete'; folderId: string }
  | { kind: 'place'; entryKey: string; folderId?: string | null }
  | { kind: 'group'; groupKey: string; parentKey: string | null }

export type BotFolderRequest = {
  requestId: string
  expiresAt: number
  operation: BotFolderOperation
}
type LegacyFolder = { id: string; name: string; parentId: string | null }
export type BotFolderResult = {
  botSidebarFolders: {
    folders: LegacyFolder[]
    placements: Record<string, string | null>
    groupParents: Readonly<Record<string, string>>
  }
  folder?: LegacyFolder
  deleted?: boolean
  entryKey?: string
  folderId?: string | null
  groupKey?: string
  parentKey?: string | null
}
export type BotFolderReply = { requestId: string } & (
  | { result: BotFolderResult }
  | { error: string }
)
