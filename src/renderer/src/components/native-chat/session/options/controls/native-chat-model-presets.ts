import { translate } from '@/i18n/i18n'
import {
  sessionModelSpeed,
  sessionOptionDispatchUnconfirmed,
  type SessionModelSpeed,
  type SessionOptionDescriptor,
  type SessionOptionsSurface
} from '#shared/native-chat/input/native-chat-session-options'
import type { NativeChatModelPreset } from './native-chat-model-favorites'

export { sameNativeChatModelPreset, useNativeChatModelPresets } from './native-chat-model-favorites'
export type { NativeChatModelFavorite, NativeChatModelPreset } from './native-chat-model-favorites'

export const MODEL_PRESET_SLOTS = [1, 2, 3] as const
export type ModelPresetSlot = (typeof MODEL_PRESET_SLOTS)[number]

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

export function presetSpeedChoices(
  capability?: SessionModelSpeed
): NonNullable<NativeChatModelPreset['speed']>[] {
  if (!capability) {
    return []
  }
  if (capability.id === 'fastMode') {
    return [
      { id: 'fastMode', value: false },
      { id: 'fastMode', value: true }
    ]
  }
  return capability.choices.map(({ value, label }) => ({ id: 'serviceTier', value, label }))
}

export function presetSpeedLabel(speed: NativeChatModelPreset['speed']): string | undefined {
  if (!speed) {
    return undefined
  }
  if (speed.id === 'serviceTier' && speed.value !== 'default') {
    return speed.label
  }
  return speed.value === true
    ? translate('components.native-chat.composer.optionValue.fast', 'Fast')
    : translate('components.native-chat.composer.optionValue.standard', 'Standard')
}

function unavailablePreset(): Error {
  return new Error(
    translate(
      'components.native-chat.modelPresets.modelUnavailable',
      'This preset model is unavailable in the current session.'
    )
  )
}

function validateNativeChatModelPreset(
  surface: SessionOptionsSurface,
  preset: NativeChatModelPreset,
  isWorking: boolean
) {
  const snapshot = surface.getSnapshot()
  const model = snapshot.find((entry) => entry.id === 'model')
  const target =
    model?.kind.type === 'select'
      ? model.kind.choices.find((choice) => choice.value === preset.model)
      : undefined
  const current = model?.kind.currentValue === preset.model
  const savedSpeed = preset.speed
  const live = snapshot.find((entry) => entry.id === savedSpeed?.id)
  const capability = current ? sessionModelSpeed(live) : target?.modelSpeed
  const liveEffort = snapshot.find((entry) => entry.id === 'effort')
  const effortChoices =
    current && liveEffort?.kind.type === 'select'
      ? liveEffort.kind.choices
      : target?.modelEffort?.choices
  const available = (option?: SessionOptionDescriptor) =>
    option?.settable && !option.action && (!isWorking || option.transport === 'agent-session')
  if (!target || !available(model) || surface.admits?.('model', preset.model) === false) {
    throw unavailablePreset()
  }
  if (
    savedSpeed &&
    ((current && !available(live)) ||
      surface.admits?.(savedSpeed.id, savedSpeed.value) === false ||
      !presetSpeedChoices(capability).some(
        (choice) => choice.id === savedSpeed.id && choice.value === savedSpeed.value
      ))
  ) {
    throw unavailablePreset()
  }
  if (
    preset.effort !== undefined &&
    ((current && !available(liveEffort)) ||
      surface.admits?.('effort', preset.effort) === false ||
      (effortChoices && !effortChoices.some((choice) => choice.value === preset.effort)))
  ) {
    throw unavailablePreset()
  }
  return { snapshot, model }
}

export async function applyNativeChatModelPreset(
  surface: SessionOptionsSurface,
  preset: NativeChatModelPreset,
  isWorking: boolean
): Promise<void> {
  const { snapshot, model } = validateNativeChatModelPreset(surface, preset, isWorking)
  const set = async (id: string, value: string | boolean) => {
    const result = await surface.setOption(id, value)
    if (result.accepted === false) {
      throw unavailablePreset()
    }
    return result
  }
  let result = await set('model', preset.model)
  try {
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
      result = await set('effort', preset.effort)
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
      await set(preset.speed.id, preset.speed.value)
    }
  } catch (error) {
    // A provider can withdraw a choice after the model write. Restore only confirmed prior values.
    const previous = currentNativeChatModelPreset(snapshot)
    if (previous && model?.transport === 'agent-session') {
      await restorePreviousPreset(surface, previous, result.snapshot)
    }
    throw error
  }
}

async function restorePreviousPreset(
  surface: SessionOptionsSurface,
  previous: NativeChatModelPreset,
  snapshot: SessionOptionDescriptor[]
): Promise<void> {
  let rows = snapshot
  const restore = async (id: string, value: string | boolean) => {
    const option = rows.find((row) => row.id === id)
    if (!option?.settable || option.action || option.kind.currentValue === value) {
      return
    }
    if (
      option.kind.type === 'select'
        ? !option.kind.choices.some((choice) => choice.value === value)
        : typeof value !== 'boolean'
    ) {
      return
    }
    const result = await surface.setOption(id, value)
    if (result.accepted === false) {
      throw unavailablePreset()
    }
    rows = result.snapshot
  }
  await restore('model', previous.model)
  if (rows.find((row) => row.id === 'model')?.kind.currentValue !== previous.model) {
    return
  }
  if (previous.effort !== undefined) {
    await restore('effort', previous.effort)
  }
  if (previous.speed) {
    await restore(previous.speed.id, previous.speed.value)
  }
}
