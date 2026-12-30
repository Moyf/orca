import { useContext, useState } from 'react'
import { MessageSquarePlus, MessagesSquare } from 'lucide-react'
import { toast } from 'sonner'
import {
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { BotGroup } from '#shared/bots/groups/bot-group'
import { getBotSidebarGroupPath } from '#shared/bots/bot-sidebar-group-parents'
import { botSidebarEntryKey } from './hosts/bot-sidebar-entry-keys'
import { FolderMenuContext } from './folders/BotFolderMenu'
import { moveBotGroupInSidebar } from './folders/bot-folder-storage'
import { groupPath } from './bot-folder-groups'

function BotGroupHierarchyMenu({
  entryKey,
  groups,
  onNew
}: {
  entryKey: string
  groups: readonly BotGroup[]
  onNew: () => void
}) {
  const menu = useContext(FolderMenuContext)
  const t = useTranslate()
  if (!menu) {
    return null
  }
  const current = groupPath(menu.layout, entryKey)[1]
  const choices = groups.filter(
    (group) =>
      !getBotSidebarGroupPath(menu.layout.groupParents ?? {}, botSidebarEntryKey(group)).includes(
        entryKey
      )
  )
  return (
    <>
      <ContextMenuItem onSelect={onNew}>
        <MessageSquarePlus className="size-3.5" />
        {t('bots.groups.newSubgroup', 'New nested group chat…')}
      </ContextMenuItem>
      {choices.length > 0 && (
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <MessagesSquare className="size-3.5" />
            {t('bots.groups.moveUnder', 'Move under group chat')}
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="w-56">
            <div className="scrollbar-sleek max-h-80 overflow-y-auto">
              {choices.map((group) => {
                const key = botSidebarEntryKey(group)
                return (
                  <ContextMenuItem
                    key={key}
                    disabled={current === key}
                    onSelect={() =>
                      void moveBotGroupInSidebar(entryKey, key).catch((error) =>
                        toast.error(error.message)
                      )
                    }
                  >
                    <span className="truncate">{group.name}</span>
                    <span className="ml-auto truncate text-xs text-muted-foreground">
                      {group.hostId}
                    </span>
                  </ContextMenuItem>
                )
              })}
            </div>
          </ContextMenuSubContent>
        </ContextMenuSub>
      )}
    </>
  )
}

type Subgroup = { parentName: string; onCreated: (group: BotGroup) => Promise<void> }
export function useBotGroupHierarchy(groups: readonly BotGroup[], enabled: boolean) {
  const t = useTranslate()
  const [editingGroup, setEditingGroup] = useState<BotGroup | 'new' | Subgroup | null>(null)
  function menuFor(group: BotGroup) {
    if (!enabled) {
      return null
    }
    const key = botSidebarEntryKey(group)
    return (
      <BotGroupHierarchyMenu
        groups={groups}
        entryKey={key}
        onNew={() =>
          setEditingGroup({
            parentName: group.name,
            onCreated: async (saved) => {
              try {
                await moveBotGroupInSidebar(botSidebarEntryKey(saved), key)
              } catch {
                toast.error(
                  t('bots.groups.subgroupFailed', 'Group created, but could not be nested.')
                )
              }
            }
          })
        }
      />
    )
  }
  const editorProps =
    !editingGroup || editingGroup === 'new'
      ? {}
      : 'onCreated' in editingGroup
        ? { subgroup: editingGroup }
        : { group: editingGroup }
  return { editingGroup, setEditingGroup, menuFor, editorProps }
}
