import { canShowRightSidebarForView } from '../../../store/slices/right-sidebar/right-sidebar-visibility'
import type { ActivePluginCommand } from '@/store/plugins/catalog/plugin-contribution-catalog'
import type { AppState } from '@/store/types'

export function isPluginCommandUnavailableRightSidebarAlias(
  command: Pick<ActivePluginCommand, 'handler'>,
  activeView: AppState['activeView']
): boolean {
  return (
    command.handler.type === 'built-in' &&
    command.handler.action === 'sidebar.right.toggle' &&
    !canShowRightSidebarForView(activeView)
  )
}
