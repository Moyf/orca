import type { BotSidebarEntryActivity } from '../../../src/shared/bots/sidebar/bot-sidebar-view'
import type { Section, WorkspaceListItem } from '../worktree/workspace-list/workspace-list-types'

/** One bot or group of one host, drawn, before the one list arranges them. */
export type DrawnBotEntry = {
  /** The host-qualified bot or room key. */
  hostKey: string
  entry:
    | { kind: 'bot'; id: string; bot: { name: string; paused: boolean } }
    | { kind: 'group'; id: string; group: { name: string } }
  items: WorkspaceListItem[]
  preview?: NonNullable<Section['botPreview']>[number]
  activity: BotSidebarEntryActivity
  /** Its agents or any workspace it lists are working or asking now, so a capped list keeps it. */
  live: boolean
}
