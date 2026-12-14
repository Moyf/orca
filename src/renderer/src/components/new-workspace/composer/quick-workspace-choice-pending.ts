import { agentChoicePending } from '@/lib/agent-session/launch/inventory/host-chat-program'
import { useAppStore } from '@/store/index'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'

export function makeQuickWorkspaceChoicePending(
  workspace: Parameters<typeof agentChoicePending>[2],
  detected: ReadonlySet<TuiAgent> | null
): (agent: TuiAgent) => boolean {
  const detectedIds = detected ? [...detected] : null
  return (agent) => agentChoicePending(useAppStore.getState(), agent, workspace, detectedIds)
}
