import {
  LOCAL_EXECUTION_HOST_ID,
  getRepoExecutionHostIdOrDefault,
  getWorktreeExecutionHostId,
  type ExecutionHostId,
  type ExecutionHostScope
} from '../../execution-host/execution-host'
import type { Row } from '../row-types'
import type { HostSectionOption, HostSectionRow } from './host-section-row-types'
import { getFolderWorkspaceHostId } from './folder-workspace-host-id'
import { getVisibleSidebarHostIds } from './host-filtering'
import { countWorkspaceRows } from './host-section-workspace-count'
import {
  localizeProjectHeaderToShownHosts,
  localizeRowsToHost
} from './project-header-localization'

export type { HostHeaderRow, HostSectionOption, HostSectionRow } from './host-section-row-types'

function getRowHostId(row: Row, defaultHostId: ExecutionHostId): ExecutionHostId | null {
  switch (row.type) {
    case 'item':
      return getWorktreeExecutionHostId(row.worktree, row.repo, defaultHostId)
    case 'imported-worktrees-card':
      return row.placement === 'all-projects'
        ? row.hostId
        : getRepoExecutionHostIdOrDefault(row.repo, defaultHostId)
    case 'pending-creation':
    case 'new-external-worktrees-inbox':
      return getRepoExecutionHostIdOrDefault(row.repo, defaultHostId)
    case 'folder-workspace':
      return getFolderWorkspaceHostId(row.folderWorkspace, row.projectGroup, defaultHostId)
    case 'header':
      return row.repo ? getRepoExecutionHostIdOrDefault(row.repo, defaultHostId) : null
  }
}

function getFallbackHost(hostId: ExecutionHostId, localHostLabel: string): HostSectionOption {
  const isLocal = hostId === LOCAL_EXECUTION_HOST_ID
  return {
    id: hostId,
    kind: isLocal ? 'local' : hostId.startsWith('ssh:') ? 'ssh' : 'runtime',
    label: isLocal ? localHostLabel : hostId,
    isDefaultLocalLabel: isLocal,
    detail: isLocal ? 'This computer' : 'Host',
    health: isLocal ? 'local' : 'available'
  }
}

export function addHostSectionRows(args: {
  rows: readonly Row[]
  hostOptions: readonly HostSectionOption[]
  workspaceHostScope: ExecutionHostScope
  visibleWorkspaceHostIds?: readonly ExecutionHostId[] | null
  defaultHostId: ExecutionHostId
  /** The listed host's own name for itself; a phone reader must not derive it from its own platform. */
  localHostLabel: string
  // Reuse persisted host:<hostId> collapsed-group keys across restarts.
  collapsedHostKeys?: ReadonlySet<string>
  forceCollapseHosts?: boolean
  /** Group by Host: rows planned flat; the Hosts filter alone never draws host sections. */
  groupByHost: boolean
  /** Each host's workspace count from the plan, which builds no rows for a collapsed host. */
  hostWorkspaceCounts?: ReadonlyMap<ExecutionHostId, number>
}): HostSectionRow[] {
  if (!args.groupByHost) {
    const visibleHostIds = getVisibleSidebarHostIds(
      args.visibleWorkspaceHostIds,
      args.workspaceHostScope
    )
    if (!visibleHostIds) {
      return [...args.rows]
    }
    if (visibleHostIds.length === 1) {
      return localizeRowsToHost(args.rows, visibleHostIds[0])
    }
    return args.rows.map((row) =>
      row.type === 'header' && row.hostRepos
        ? localizeProjectHeaderToShownHosts(row, visibleHostIds, args.defaultHostId)
        : row
    )
  }

  const hostOptionsById = new Map(args.hostOptions.map((host) => [host.id, host]))
  const rowsByHostId = new Map<ExecutionHostId, Row[]>()
  const globalRows: Row[] = []
  // A nested child stays in its lineage root's section, even when it runs on another machine.
  let lineageRootHostId: ExecutionHostId | null = null
  for (const row of args.rows) {
    // The host header replaces the flat plan's Pinned/All lane headers.
    if (row.type === 'header') {
      continue
    }
    const ownHostId = getRowHostId(row, args.defaultHostId)
    if ((row.type === 'item' || row.type === 'folder-workspace') && row.depth === 0) {
      lineageRootHostId = ownHostId
    }
    const rowHostId =
      row.type === 'item' && row.depth > 0 && lineageRootHostId ? lineageRootHostId : ownHostId
    if (!rowHostId) {
      globalRows.push(row)
      continue
    }
    const hostRows = rowsByHostId.get(rowHostId) ?? []
    hostRows.push(row)
    rowsByHostId.set(rowHostId, hostRows)
  }

  const counts = args.hostWorkspaceCounts
  const hasSection = (hostId: ExecutionHostId) =>
    rowsByHostId.has(hostId) || (counts?.get(hostId) ?? 0) > 0
  const hostOrder: ExecutionHostId[] = []
  for (const host of args.hostOptions) {
    if (hasSection(host.id)) {
      hostOrder.push(host.id)
    }
  }
  for (const hostId of new Set([...rowsByHostId.keys(), ...(counts?.keys() ?? [])])) {
    if (!hostOptionsById.has(hostId) && hasSection(hostId)) {
      hostOrder.push(hostId)
    }
  }

  const result: HostSectionRow[] = [...globalRows]
  for (const hostId of hostOrder) {
    const hostRows = rowsByHostId.get(hostId) ?? []
    const host = hostOptionsById.get(hostId) ?? getFallbackHost(hostId, args.localHostLabel)
    const collapsed =
      args.forceCollapseHosts || (args.collapsedHostKeys?.has(`host:${host.id}`) ?? false)
    result.push({
      type: 'host-header',
      key: `host:${host.id}`,
      hostId: host.id,
      kind: host.kind,
      label: host.label,
      sidebarAppearance: host.sidebarAppearance,
      isDefaultLocalLabel: host.isDefaultLocalLabel,
      detail: host.detail,
      health: host.health,
      compatibility: host.compatibility,
      ...(host.blockedReason ? { blockedReason: host.blockedReason } : {}),
      ...(host.vmState ? { vmState: host.vmState } : {}),
      connectionStatus: host.connectionStatus,
      ...(host.mark ? { mark: host.mark } : {}),
      collapsed,
      count: counts?.get(hostId) ?? countWorkspaceRows(hostRows)
    })
    if (!collapsed) {
      result.push(
        ...hostRows.map((row): Row =>
          // The enclosing host header already names the owner, unless a nested child runs elsewhere.
          'hostContextLabel' in row &&
          row.hostContextLabel &&
          getRowHostId(row, args.defaultHostId) === hostId
            ? { ...row, hostContextLabel: undefined }
            : row
        )
      )
    }
  }

  return result
}
