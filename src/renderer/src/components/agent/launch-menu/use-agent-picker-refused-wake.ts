import { useAppStoreFieldsWhen } from '@/store/use-app-store-keys'
import { workspaceOwnerKeys } from '@/lib/workspace/ownership/worktree-runtime-owner-state'
import { useEffect, useRef } from 'react'
import { useAppStore } from '@/store/index'
import type { AgentDetectionTarget } from '@/lib/agent-session/launch/inventory/useDetectedAgents'

/**
 * A local agent list refused while its WSL distro was stopped stays failed. The user opening a
 * launch picker is a user act, so it retries that list once as a wake (E9). Any other failure,
 * native or WSL, is left to the normal retry so an open picker never loops probes.
 */
export function useAgentPickerRefusedWake(
  userOpened: boolean,
  detectionTarget: AgentDetectionTarget | undefined
): void {
  const worktreeId =
    userOpened && detectionTarget?.kind === 'local'
      ? (detectionTarget.worktreeId ?? null)
      : undefined
  // The target this open already woke; cleared on close so the next open may wake again.
  const wokenFor = useRef<{ worktreeId: string | null } | null>(null)
  const inventory = useAppStoreFieldsWhen(
    worktreeId !== undefined,
    [
      ...workspaceOwnerKeys,
      'projects',
      'activeRepoId',
      'localDetectedAgentIdsByContext',
      'isDetectingLocalAgentsByContext',
      'isRefreshingLocalAgentsByContext'
    ],
    (state) => state,
    null
  )
  useEffect(() => {
    if (worktreeId === undefined || !inventory) {
      wokenFor.current = null
      return
    }
    if (wokenFor.current?.worktreeId === worktreeId) {
      return
    }
    const state = useAppStore.getState()
    if (
      state.readLocalAgentInventory(worktreeId).state !== 'failed' ||
      !state.readLocalAgentInventoryRefusal(worktreeId)
    ) {
      return
    }
    wokenFor.current = { worktreeId }
    void state.ensureDetectedAgents(worktreeId)
  }, [inventory, worktreeId])
}
