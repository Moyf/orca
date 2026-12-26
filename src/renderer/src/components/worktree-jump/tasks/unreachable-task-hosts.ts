import { toRuntimeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { isRuntimeHostKnownUnreachable } from '../../../runtime/hosts/connections/runtime-host-connection-state'
import type { WorktreeJumpPaletteStoreState } from '../state/use-worktree-jump-palette-store-state'

// As on the Tasks page, a host still on its first check should receive a request.
export function unreachableTaskHosts(
  statuses: WorktreeJumpPaletteStoreState['runtimeStatusByEnvironmentId']
): Set<string> {
  const ids = new Set<string>()
  for (const [environmentId, status] of statuses) {
    if (isRuntimeHostKnownUnreachable(status.snapshot)) {
      ids.add(toRuntimeExecutionHostId(environmentId))
    }
  }
  return ids
}
