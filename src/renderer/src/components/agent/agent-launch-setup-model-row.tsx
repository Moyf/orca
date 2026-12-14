import { AgentPickerFavoriteModelRow } from './AgentPickerFavoriteModelRow'
import type { agentLaunchSetupModelRows } from './agent-launch-setup-option-rows'
import type { HarnessPickerFavorites } from '../native-chat/session/options/controls/use-harness-picker-favorites'
import type { AgentPickerEdit } from '../../../../shared/agent-launch/picker/agent-launch-picker-edits'

type SetupModelRows = ReturnType<typeof agentLaunchSetupModelRows>

export function renderAgentLaunchSetupModelRow(
  model: SetupModelRows['rows'][number],
  opts: {
    currentModel?: string | null
    modelQuery: string
    modelInArguments: boolean
    modelRows: SetupModelRows
    browsing: boolean
    disabled: boolean
    create?: HarnessPickerFavorites['create']
    pickModel: (edit: AgentPickerEdit) => unknown
  }
): React.JSX.Element {
  const current =
    !opts.browsing && (model.unlisted || (opts.currentModel === model.id && !opts.modelInArguments))
  return (
    <AgentPickerFavoriteModelRow
      key={model.id}
      model={model}
      create={opts.create}
      detail={opts.modelRows.details.get(model.id)}
      legacy={Boolean(opts.modelQuery.trim() && model.legacy)}
      current={current}
      disabled={opts.disabled}
      onSelect={() =>
        (!opts.browsing && model.unlisted) ||
        opts.pickModel({ kind: 'choice', patch: { model: model.id } })
      }
    />
  )
}
