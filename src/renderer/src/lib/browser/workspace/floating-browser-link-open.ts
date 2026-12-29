import { revealFloatingWorkspacePanel } from '@/components/floating-terminal/workspace/floating-workspace-panel-reveal'
import { useAppStore } from '@/store'
import { FLOATING_TERMINAL_WORKTREE_ID } from '#shared/workspace/identity/floating-workspace-id'
import type {
  BrowserLinkOpenContext,
  BrowserOpenResult
} from '@/lib/browser/navigation/browser-link-destination'
import { activateBrowserWorkspaceTab } from './browser-workspace-tab-activation'

export async function openFloatingBrowserLink(
  url: string,
  linkContext: BrowserLinkOpenContext
): Promise<BrowserOpenResult | null> {
  const { openWorkspaceBrowserTabForLink } = await import('./workspace-browser-tab-open')
  const opened = await openWorkspaceBrowserTabForLink({
    workspaceId: FLOATING_TERMINAL_WORKTREE_ID,
    url,
    intent: { kind: 'url' },
    focusOnCreate: false,
    linkContext
  })
  if (
    opened.status !== 'opened' ||
    linkContext.isCurrentRequest?.() === false ||
    linkContext.canReveal?.() === false
  ) {
    return null
  }
  const state = useAppStore.getState()
  if (
    !revealFloatingWorkspacePanel(state, { openForWindow: state.openFloatingWorkspaceForWindow })
  ) {
    return null
  }
  const { worktreeId, browserWorkspaceId, browserPageId, executionHostId } = opened.result
  return activateBrowserWorkspaceTab({
    worktreeId,
    workspaceId: browserWorkspaceId,
    pageId: browserPageId,
    executionHostId
  })
    ? opened.result
    : null
}
