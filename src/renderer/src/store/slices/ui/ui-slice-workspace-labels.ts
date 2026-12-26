import type { UISlice } from './ui-slice-contract'
import type { AppStoreSet, AppStoreGet } from '../../types'
import {
  normalizeWorkspaceLabels,
  validateWorkspaceLabelName
} from '../../../../../shared/workspace/labels/workspace-labels'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'

export function createWorkspaceLabelActions(
  set: AppStoreSet,
  get: AppStoreGet
): Pick<UISlice, 'workspaceLabels' | 'setWorkspaceLabels' | 'addWorkspaceLabel'> {
  return {
    workspaceLabels: [],
    setWorkspaceLabels: (labels) => {
      const normalized = normalizeWorkspaceLabels(labels)
      window.api.ui.set({ workspaceLabels: normalized }).catch(console.error)
      set({ workspaceLabels: normalized })
    },
    addWorkspaceLabel: (name, color) => {
      const existing = get().workspaceLabels
      if (validateWorkspaceLabelName(name, existing) !== null) {
        return null
      }
      const label = { id: createNonSecureContextUuid(), name: name.trim(), color }
      const normalized = normalizeWorkspaceLabels([...existing, label])
      if (normalized.length === existing.length) {
        return null
      }
      get().setWorkspaceLabels(normalized)
      return normalized.at(-1) ?? null
    }
  }
}
