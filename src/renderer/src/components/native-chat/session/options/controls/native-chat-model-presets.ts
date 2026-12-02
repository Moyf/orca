import { translate } from '@/i18n/i18n'
import {
  sessionOptionDispatchUnconfirmed,
  type SessionOptionDescriptor,
  type SessionOptionsSurface
} from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import type { NativeChatModelPreset } from './native-chat-model-favorites'

export { sameNativeChatModelPreset, useNativeChatModelPresets } from './native-chat-model-favorites'
export type { NativeChatModelFavorite, NativeChatModelPreset } from './native-chat-model-favorites'

export const MODEL_PRESET_SLOTS = [1, 2, 3] as const
export type ModelPresetSlot = (typeof MODEL_PRESET_SLOTS)[number]

export function nativeChatModelPresetName(
  preset: NativeChatModelPreset,
  _slot: ModelPresetSlot
): string | undefined {
  return preset.name
}

export function currentNativeChatModelPreset(
  snapshot: readonly SessionOptionDescriptor[]
): NativeChatModelPreset | null {
  const selected = (id: string) => {
    const option = snapshot.find((entry) => entry.id === id)
    return option &&
      !option.action &&
      option.valueSource !== 'unknown' &&
      !sessionOptionDispatchUnconfirmed(option) &&
      option.kind.type === 'select'
      ? option.kind.choices.find((choice) => choice.value === option.kind.currentValue)
      : undefined
  }
  const model = selected('model')
  if (!model) {
    return null
  }
  const effort = selected('effort')
  if (snapshot.some((entry) => entry.id === 'effort') && !effort) {
    return null
  }
  const speedOption = snapshot.find(
    (entry) => entry.id === 'serviceTier' || entry.id === 'fastMode'
  )
  let speed: NativeChatModelPreset['speed']
  if (speedOption) {
    if (
      speedOption.action ||
      speedOption.valueSource === 'unknown' ||
      sessionOptionDispatchUnconfirmed(speedOption)
    ) {
      return null
    }
    if (speedOption.id === 'fastMode' && speedOption.kind.type === 'boolean') {
      speed = { id: 'fastMode', value: speedOption.kind.currentValue }
    } else if (speedOption.id === 'serviceTier') {
      const choice = selected('serviceTier')
      if (choice) {
        speed = { id: 'serviceTier', value: choice.value, label: choice.label }
      }
    }
    if (!speed) {
      return null
    }
  }
  return {
    model: model.value,
    modelLabel: model.label,
    ...(effort ? { effort: effort.value, effortLabel: effort.label } : {}),
    ...(speed ? { speed } : {})
  }
}

export async function applyNativeChatModelPreset(
  surface: SessionOptionsSurface,
  preset: NativeChatModelPreset,
  isWorking: boolean
): Promise<void> {
  const model = surface.getSnapshot().find((entry) => entry.id === 'model')
  if (
    !model?.settable ||
    model.action ||
    model.kind.type !== 'select' ||
    (isWorking && model.transport !== 'agent-session') ||
    !model.kind.choices.some((choice) => choice.value === preset.model)
  ) {
    throw new Error(
      translate(
        'components.native-chat.modelPresets.modelUnavailable',
        'This preset model is unavailable in the current session.'
      )
    )
  }
  let result = await surface.setOption('model', preset.model)
  if (preset.effort !== undefined) {
    const effort = result.snapshot.find((entry) => entry.id === 'effort')
    if (
      !effort?.settable ||
      effort.action ||
      effort.kind.type !== 'select' ||
      (isWorking && effort.transport !== 'agent-session') ||
      !effort.kind.choices.some((choice) => choice.value === preset.effort)
    ) {
      throw new Error(
        translate(
          'components.native-chat.modelPresets.effortUnavailable',
          'The model changed, but its saved effort is unavailable. Choose an effort in the model picker.'
        )
      )
    }
    result = await surface.setOption('effort', preset.effort)
  }
  if (preset.speed) {
    const speed = result.snapshot.find((entry) => entry.id === preset.speed?.id)
    if (
      !speed?.settable ||
      speed.action ||
      (isWorking && speed.transport !== 'agent-session') ||
      !(speed.kind.type === 'boolean'
        ? typeof preset.speed.value === 'boolean'
        : speed.kind.choices.some((choice) => choice.value === preset.speed?.value))
    ) {
      throw new Error(
        translate(
          'components.native-chat.modelPresets.speedUnavailable',
          'The model changed, but its saved speed is unavailable. Choose a speed in the model picker.'
        )
      )
    }
    await surface.setOption(preset.speed.id, preset.speed.value)
  }
}
