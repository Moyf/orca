import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import type { SessionOptionSelectChoice } from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import { nativeChatSessionChoiceLabel } from '../../../../../../../shared/native-chat/input/session-options/native-chat-session-option-labels'
import { sayNativeChatSessionOptionTranslated as say } from './native-chat-session-option-labels-text'
import { NativeChatEffortControl, NativeChatNoEffortSlider } from './NativeChatEffortControl'
import type { NativeChatModelPreset } from './native-chat-model-presets'

export function NativeChatFavoriteEditor(props: {
  initial: NativeChatModelPreset
  models: readonly SessionOptionSelectChoice[]
  onSave: (value: NativeChatModelPreset, name: string) => void
  onCancel: () => void
}) {
  const t = useTranslate()
  const id = useId()
  const [name, setName] = useState(props.initial.name ?? props.initial.modelLabel)
  const [modelId, setModelId] = useState(props.initial.model)
  const [effortId, setEffortId] = useState(props.initial.effort ?? '')
  const model = props.models.find((entry) => entry.value === modelId)
  const levels = model?.modelEffort?.choices ?? []
  const effort = levels.find((entry) => entry.value === effortId)
  const effortDescriptor = {
    id: 'effort',
    label: t('components.native-chat.modelPresets.effort', 'Thinking level'),
    category: 'thought_level' as const,
    transport: 'agent-session' as const,
    settable: true,
    valueSource: 'applied' as const,
    kind: { type: 'select' as const, currentValue: effortId || undefined, choices: [...levels] }
  }
  const canSave = Boolean(model && name.trim() && (!effortId || effort))
  const selectModel = (value: string) => {
    const next = props.models.find((entry) => entry.value === value)
    if (!next) {
      return
    }
    setModelId(value)
    const choices = next.modelEffort?.choices ?? []
    if (!choices.some((entry) => entry.value === effortId)) {
      setEffortId(next.modelEffort?.defaultValue ?? '')
    }
  }
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!canSave || !model) {
          return
        }
        props.onSave(
          {
            model: model.value,
            modelLabel: model.label,
            ...(effort ? { effort: effort.value, effortLabel: effort.label } : {}),
            ...(model.value === props.initial.model && props.initial.speed
              ? { speed: props.initial.speed }
              : {})
          },
          name.trim()
        )
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor={`${id}-name`}>
          {t('components.native-chat.modelPresets.name', 'Preset name')}
        </Label>
        <Input
          id={`${id}-name`}
          autoFocus
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-model`}>
          {t('components.native-chat.modelPresets.model', 'Model')}
        </Label>
        <Select value={modelId} onValueChange={selectModel}>
          <SelectTrigger id={`${id}-model`}>
            <SelectValue placeholder={props.initial.modelLabel} />
          </SelectTrigger>
          <SelectContent>
            {props.models.map((choice) => (
              <SelectItem key={choice.value} value={choice.value}>
                {nativeChatSessionChoiceLabel(choice, say)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {levels.length > 0 ? (
        <div className="grid gap-2">
          <Label>{t('components.native-chat.modelPresets.effort', 'Thinking level')}</Label>
          <NativeChatEffortControl
            descriptor={effortDescriptor}
            gone={false}
            busy={false}
            reason={null}
            part="slider"
            onSet={setEffortId}
          />
          <NativeChatEffortControl
            descriptor={effortDescriptor}
            gone={false}
            busy={false}
            reason={null}
            part="ultracode"
            onSet={setEffortId}
          />
          <Button
            type="button"
            size="xs"
            variant="outline"
            aria-pressed={!effortId}
            onClick={() => setEffortId('')}
          >
            {t('components.native-chat.modelPresets.keepEffort', 'Keep session setting')}
          </Button>
        </div>
      ) : (
        <NativeChatNoEffortSlider />
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={props.onCancel}>
          {t('common.cancel', 'Cancel')}
        </Button>
        <Button type="submit" disabled={!canSave}>
          {t('common.save', 'Save')}
        </Button>
      </DialogFooter>
    </form>
  )
}
