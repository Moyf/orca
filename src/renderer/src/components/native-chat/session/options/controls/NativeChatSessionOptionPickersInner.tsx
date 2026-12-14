import { memo, useEffect } from 'react'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { sortNativeChatSessionOptions } from '../../../../../../../shared/native-chat/input/session-options/native-chat-session-option-snapshot'
import { applyNativeChatModelPreset } from './native-chat-model-presets'
import { runSessionOptionSurfaceCall } from './native-chat-session-option-surface-call'
import { type PendingPick, withPendingValue } from './NativeChatSessionOptionPickerTrigger'
import {
  SessionOptionPopover,
  type NativeChatSessionOptionPickersProps
} from './NativeChatSessionOptionPickers'
import { useNativeChatViewGuard } from '../../../pane/ownership/native-chat-view-memory'

const NO_PENDING_PICKS = new Map<string, PendingPick>()

function NativeChatSessionOptionPickersInner({
  surface,
  snapshot,
  isWorking,
  presetScope,
  pickerRequest,
  focusComposer,
  harnessSwitch,
  defaultOpen
}: NativeChatSessionOptionPickersProps): React.JSX.Element | null {
  useUiLanguageRevision()
  const [pending, setPending] = useNativeChatViewGuard('session-option-picks', NO_PENDING_PICKS)
  useEffect(() => pickerRequest?.consume(), [pickerRequest])
  const reportedModel = snapshot.find((descriptor) => descriptor.category === 'model')
  if (!surface || !reportedModel) {
    return null
  }
  const model = withPendingValue(reportedModel, pending.get(reportedModel.id) ?? null)
  const options = sortNativeChatSessionOptions(snapshot)
    .filter((descriptor) => descriptor.id !== 'interactionMode')
    .map((descriptor) => withPendingValue(descriptor, pending.get(descriptor.id) ?? null))
  const markPending = (id: string) => (pick: PendingPick | null) => {
    setPending((current) => {
      const next = new Map(current)
      if (pick === null) {
        next.delete(id)
      } else {
        next.set(id, pick)
      }
      return next.size === 0 ? NO_PENDING_PICKS : next
    })
  }
  return (
    <div className="flex min-w-0 items-center text-chat-foreground-faint">
      <SessionOptionPopover
        presetScope={presetScope}
        onApplyPreset={(preset) => applyNativeChatModelPreset(surface, preset, isWorking)}
        demandModelCatalog={surface.demandModelCatalog}
        checkCliUpdate={surface.checkCliUpdate}
        cliUpdate={surface.cliUpdate}
        model={model}
        options={options}
        isWorking={isWorking}
        pendingIds={new Set(pending.keys())}
        request={pickerRequest ?? null}
        harnessSwitch={harnessSwitch}
        defaultOpen={defaultOpen}
        onSet={(descriptor, value) =>
          runSessionOptionSurfaceCall(
            { id: descriptor.id, value },
            markPending(descriptor.id),
            () => surface.setOption(descriptor.id, value)
          )
        }
        onAction={(descriptor) =>
          runSessionOptionSurfaceCall({ id: descriptor.id }, markPending(descriptor.id), () =>
            surface.invokeAction(descriptor.id)
          )
        }
        focusComposer={focusComposer}
      />
    </div>
  )
}

export const NativeChatSessionOptionPickers = memo(NativeChatSessionOptionPickersInner)
