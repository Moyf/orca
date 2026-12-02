import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { NewWorkspaceLabelDialog } from '../../sidebar/workspace-labels/NewWorkspaceLabelDialog'
import { REPO_COLORS } from '../../../../../shared/repository/appearance/repo-badge-color'
import {
  validateWorkspaceLabelName,
  type WorkspaceLabel
} from '../../../../../shared/workspace/labels/workspace-labels'
import { SettingsGroup } from '../section-layout/SettingsGroup'

function WorkspaceLabelRow({ label }: { label: WorkspaceLabel }): React.JSX.Element {
  const t = useTranslate()
  const labels = useAppStore((state) => state.workspaceLabels)
  const setLabels = useAppStore((state) => state.setWorkspaceLabels)
  const updateWorktreeMeta = useAppStore((state) => state.updateWorktreeMeta)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(label.name)
  const [color, setColor] = useState(label.color)
  const invalid =
    validateWorkspaceLabelName(
      name,
      labels.filter((item) => item.id !== label.id)
    ) !== null
  const save = (): void => {
    if (invalid) {
      return
    }
    setLabels(
      labels.map((item) => (item.id === label.id ? { ...item, name: name.trim(), color } : item))
    )
    setEditing(false)
  }
  const remove = (): void => {
    setLabels(labels.filter((item) => item.id !== label.id))
    for (const worktree of useAppStore.getState().allWorktrees()) {
      if (!worktree.labelIds?.includes(label.id)) {
        continue
      }
      void updateWorktreeMeta(
        worktree.id,
        { labelIds: worktree.labelIds.filter((id) => id !== label.id) },
        { executionHostId: worktree.hostId ?? 'local' }
      )
    }
  }
  return (
    <div data-settings-row className="flex min-h-11 items-center gap-3 py-2">
      {editing ? (
        <>
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-label={t('workspaceLabels.settings.name', 'Label name')}
            aria-invalid={invalid}
          />
          <div className="flex shrink-0 gap-1">
            {REPO_COLORS.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={t('workspaceLabels.dialog.useColor', 'Use {{value0}} label color', {
                  value0: swatch
                })}
                aria-pressed={color === swatch}
                onClick={() => setColor(swatch)}
                className="size-5 rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>
          <Button size="sm" onClick={save} disabled={invalid}>
            {t('workspaceLabels.settings.save', 'Save')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setName(label.name)
              setColor(label.color)
              setEditing(false)
            }}
          >
            {t('workspaceLabels.dialog.cancel', 'Cancel')}
          </Button>
        </>
      ) : (
        <>
          <span
            className="size-3 rounded-sm"
            style={{ backgroundColor: label.color }}
            aria-hidden
          />
          <span className="min-w-0 flex-1 truncate text-sm">{label.name}</span>
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={t('workspaceLabels.settings.rename', 'Rename {{name}}', {
              name: label.name
            })}
            onClick={() => setEditing(true)}
          >
            <Pencil />
          </Button>
          <Button
            size="icon-xs"
            variant="ghost"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            aria-label={t('workspaceLabels.settings.delete', 'Delete {{name}}', {
              name: label.name
            })}
            onClick={remove}
          >
            <Trash2 />
          </Button>
        </>
      )}
    </div>
  )
}

export function WorkspaceLabelsSettingsSection(): React.JSX.Element {
  const t = useTranslate()
  const labels = useAppStore((state) => state.workspaceLabels)
  const addLabel = useAppStore((state) => state.addWorkspaceLabel)
  const [creating, setCreating] = useState(false)
  return (
    <div data-settings-section="workspace-labels" className="scroll-mt-6">
      <SettingsGroup
        title={t('workspaceLabels.settings.title', 'Workspace labels')}
        description={t(
          'workspaceLabels.settings.description',
          'Labels are shared across projects on this device. Deleting a label removes it from every workspace.'
        )}
        action={
          <Button size="sm" onClick={() => setCreating(true)}>
            {t('workspaceLabels.settings.create', 'New label')}
          </Button>
        }
      >
        {labels.length ? (
          labels.map((label) => <WorkspaceLabelRow key={label.id} label={label} />)
        ) : (
          <div data-settings-row className="py-3 text-settings-detail">
            {t('workspaceLabels.settings.empty', 'Create a label from a workspace’s Labels menu.')}
          </div>
        )}
      </SettingsGroup>
      {creating ? (
        <NewWorkspaceLabelDialog
          existing={labels}
          description={t(
            'workspaceLabels.settings.createDescription',
            'Create a label that can be used in every project.'
          )}
          onOpenChange={setCreating}
          onSubmit={(name, color) => {
            if (addLabel(name, color)) {
              setCreating(false)
            }
          }}
        />
      ) : null}
    </div>
  )
}
