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
import {
  presetSpeedChoices,
  presetSpeedLabel,
  type NativeChatModelPreset
} from './native-chat-model-presets'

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
  const [speed, setSpeed] = useState(props.initial.speed)
  const speeds = presetSpeedChoices(model?.modelSpeed)
  const selectedSpeed = speeds.find(
    (choice) => choice.id === speed?.id && choice.value === speed.value
  )
  const levels = model?.modelEffort?.choices ?? []
  const effort = levels.find((entry) => entry.value === effortId)
  const canSave = Boolean(model && name.trim() && (!effortId || effort))
  const selectModel = (value: string) => {
    const next = props.models.find((entry) => entry.value === value)
    if (!next) {
      return
    }
    setModelId(value)
    setSpeed(value === props.initial.model ? props.initial.speed : undefined)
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
            ...(selectedSpeed ? { speed: selectedSpeed } : {})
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
      {levels.length > 0 || effortId ? (
        <div className="grid gap-2">
          <Label htmlFor={`${id}-effort`}>
            {t('components.native-chat.modelPresets.effort', 'Thinking level')}
          </Label>
          <Select
            value={effortId || '__default__'}
            onValueChange={(value) => setEffortId(value === '__default__' ? '' : value)}
          >
            <SelectTrigger id={`${id}-effort`}>
              <SelectValue placeholder={props.initial.effortLabel ?? props.initial.effort} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__default__">
                {t('components.native-chat.modelPresets.keepEffort', 'Keep session setting')}
              </SelectItem>
              {levels.map((choice) => (
                <SelectItem key={choice.value} value={choice.value}>
                  {nativeChatSessionChoiceLabel(choice, say, 'effort')}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {speeds.length > 0 ? (
        <div className="grid gap-2">
          <Label htmlFor={`${id}-speed`}>{say('speed')}</Label>
          <Select
            value={selectedSpeed ? String(selectedSpeed.value) : '__default__'}
            onValueChange={(value) =>
              setSpeed(speeds.find((choice) => String(choice.value) === value))
            }
          >
            <SelectTrigger id={`${id}-speed`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__default__">
                {t('components.native-chat.modelPresets.keepEffort', 'Keep session setting')}
              </SelectItem>
              {speeds.map((choice) => (
                <SelectItem key={String(choice.value)} value={String(choice.value)}>
                  {presetSpeedLabel(choice)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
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
