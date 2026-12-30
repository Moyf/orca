import type { LinkAction } from '@/components/link-actions/link-action-request'
import { translate } from '@/i18n/i18n'
import type { HttpLinkSourceOwner } from '@/lib/browser/navigation/http-link-routing'
import { openFloatingBrowserLink } from '@/lib/browser/workspace/floating-browser-link-open'
import { showBrowserOpenFailure } from '@/lib/browser/workspace/workspace-browser-open-failure-toast'
import { validateTarget } from '@/lib/browser/workspace/workspace-browser-tab-presentation'
import { beginLinkOpenRequest } from '@/lib/links/link-open-request'
import { isFloatingTerminalOwnedByThisWindow } from '@/lib/workspace/ownership/window-ownership-index'
import { useAppStore } from '@/store'
import { floatingWorkspaceUnavailableReason } from '@/components/floating-terminal/workspace/floating-workspace-availability'
import { selectFloatingWorkspaceEnabled } from '@/store/workspaces/floating/floating-workspace-panel-selector'
import { isLoopbackBrowserUrl } from '#shared/browser/navigation/loopback-browser-url'

function canOpenHere(): boolean {
  return (
    selectFloatingWorkspaceEnabled(useAppStore.getState()) &&
    floatingWorkspaceUnavailableReason() === null &&
    isFloatingTerminalOwnedByThisWindow()
  )
}

export function nativeChatFloatingLinkAction(
  url: string,
  owner: HttpLinkSourceOwner
): LinkAction | null {
  // A remote loopback needs its owner's port routing, even when forwarding is available.
  if (
    !canOpenHere() ||
    !validateTarget(url) ||
    (owner.kind !== 'local' && isLoopbackBrowserUrl(url))
  ) {
    return null
  }
  return {
    label: translate(
      'components.native-chat.openInFloatingWorkspace',
      'Open in Floating Workspace'
    ),
    run: async () => {
      if (!canOpenHere()) {
        showBrowserOpenFailure(null)
        return
      }
      const isCurrentRequest = beginLinkOpenRequest()
      try {
        const opened = await openFloatingBrowserLink(url, {
          linkIntent: null,
          isCurrentRequest,
          canReveal: canOpenHere
        })
        if (!opened && isCurrentRequest()) {
          showBrowserOpenFailure(null)
        }
      } catch (error) {
        if (isCurrentRequest()) {
          showBrowserOpenFailure(error)
        }
      }
    }
  }
}
