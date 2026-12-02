import { useEffect, useState } from 'react'
import { z } from 'zod'
import { translate } from '@/i18n/i18n'
import { createNonSecureContextUuid } from '../../../../../../../shared/identifiers/non-secure-context-uuid'
import {
  sessionOptionDispatchUnconfirmed,
  type SessionOptionDescriptor,
  type SessionOptionsSurface
} from '../../../../../../../shared/native-chat/input/native-chat-session-options'

/* oxlint-disable max-lines */
export const MODEL_PRESET_SLOTS = [1, 2, 3] as const
export type ModelPresetSlot = (typeof MODEL_PRESET_SLOTS)[number]
const schema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  model: z.string().min(1),
  modelLabel: z.string(),
  effort: z.string().optional(),
  effortLabel: z.string().optional(),
  speed: z
    .discriminatedUnion('id', [
      z.object({ id: z.literal('fastMode'), value: z.boolean() }),
      z.object({ id: z.literal('serviceTier'), value: z.string().min(1), label: z.string() })
    ])
    .optional()
})
export type NativeChatModelPreset = z.infer<typeof schema>
const favoriteSchema = schema.extend({ id: z.string().min(1) })
export type NativeChatModelFavorite = z.infer<typeof favoriteSchema>
export function nativeChatModelPresetName(
  preset: NativeChatModelPreset,
  _slot: ModelPresetSlot
): string | undefined {
  return preset.name
}
export function sameNativeChatModelPreset(
  left: NativeChatModelPreset | null | undefined,
  right: NativeChatModelPreset | null | undefined
): boolean {
  return Boolean(
    left &&
    right &&
    left.model === right.model &&
    left.effort === right.effort &&
    left.speed?.id === right.speed?.id &&
    left.speed?.value === right.speed?.value
  )
}
const legacyPresetsSchema = z.array(schema.nullable()).length(3)
const favoritesSchema = z.array(favoriteSchema)
const favoriteStoreSchema = z.object({
  favorites: favoritesSchema,
  slots: z.array(z.string().nullable()).length(3)
})
const changedEvent = 'orca:model-presets-changed'
const favoriteListeners = new Set<() => void>()
const storageKey = (scope: string): string => `orca.chat.modelPresets.v2:${scope}`
const legacyStorageKey = (scope: string): string => `orca.chat.modelPresets.v1:${scope}`

function readStored(scope: string): string | null {
  try {
    return window.localStorage.getItem(storageKey(scope))
  } catch {
    return null
  }
}

type NativeChatModelFavorites = {
  favorites: NativeChatModelFavorite[]
  slots: (string | null)[]
}

function emptyFavorites(): NativeChatModelFavorites {
  return { favorites: [], slots: [null, null, null] }
}

function parseFavorites(raw: string | null): NativeChatModelFavorites | null {
  try {
    const parsed = favoriteStoreSchema.safeParse(raw ? JSON.parse(raw) : null)
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

function readFavorites(scope: string): NativeChatModelFavorites {
  const stored = parseFavorites(readStored(scope))
  if (stored) {
    return stored
  }
  try {
    const legacy = legacyPresetsSchema.safeParse(
      JSON.parse(window.localStorage.getItem(legacyStorageKey(scope)) ?? 'null')
    )
    if (!legacy.success) {
      return { favorites: [], slots: [null, null, null] }
    }
    const favorites: NativeChatModelFavorite[] = []
    const slots = legacy.data.map((preset, index) => {
      if (!preset) {
        return null
      }
      const existing = favorites.find((candidate) => sameNativeChatModelPreset(candidate, preset))
      if (existing) {
        return null
      }
      const favorite = { ...preset, id: `legacy-slot-${index + 1}` }
      favorites.push(favorite)
      return favorite.id
    })
    return { favorites, slots }
  } catch {
    return { favorites: [], slots: [null, null, null] }
  }
}

function favoriteId(): string {
  return createNonSecureContextUuid()
}

function writeFavorites(scope: string, value: NativeChatModelFavorites): void {
  window.localStorage.setItem(storageKey(scope), JSON.stringify(value))
  for (const listener of favoriteListeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  favoriteListeners.add(listener)
  window.addEventListener(changedEvent, listener)
  window.addEventListener('storage', listener)
  return () => {
    favoriteListeners.delete(listener)
    window.removeEventListener(changedEvent, listener)
    window.removeEventListener('storage', listener)
  }
}

export function useNativeChatModelPresets(scope: string | undefined) {
  const [stored, setStored] = useState<NativeChatModelFavorites>(() =>
    scope ? readFavorites(scope) : emptyFavorites()
  )
  useEffect(() => {
    const refresh = () => setStored(scope ? readFavorites(scope) : emptyFavorites())
    refresh()
    return subscribe(refresh)
  }, [scope])
  const current = favoriteStoreSchema.safeParse(stored)
  const favoritesState = current.success
    ? current.data
    : scope
      ? readFavorites(scope)
      : emptyFavorites()
  const slotFavorites = favoritesState.slots.map(
    (id) => favoritesState.favorites.find((favorite) => favorite.id === id) ?? null
  )
  const saveSlot = (slot: ModelPresetSlot, preset: NativeChatModelPreset | null): boolean => {
    if (!scope) {
      return false
    }
    try {
      const next = readFavorites(scope)
      if (!preset) {
        next.slots[slot - 1] = null
        writeFavorites(scope, next)
        setStored(next)
        return true
      }
      const existing = next.favorites.find((favorite) =>
        sameNativeChatModelPreset(favorite, preset)
      )
      const replacedId = next.slots[slot - 1]
      const replaced = next.favorites.find((favorite) => favorite.id === replacedId)
      const favorite = existing ?? {
        ...preset,
        id: favoriteId(),
        ...(replaced?.name ? { name: replaced.name } : {})
      }
      if (!existing) {
        next.favorites.push(favorite)
      }
      next.slots = next.slots.map((id) => (id === favorite.id ? null : id))
      next.slots[slot - 1] = favorite.id
      writeFavorites(scope, next)
      setStored(next)
      return true
    } catch {
      return false
    }
  }
  const add = (preset: NativeChatModelPreset, name: string): boolean => {
    if (!scope) {
      return false
    }
    try {
      const next = readFavorites(scope)
      next.favorites.push({ ...preset, id: favoriteId(), name })
      writeFavorites(scope, next)
      setStored(next)
      return true
    } catch {
      return false
    }
  }
  const rename = (id: string, name: string): boolean => {
    if (!scope) {
      return false
    }
    try {
      const next = readFavorites(scope)
      const favorite = next.favorites.find((entry) => entry.id === id)
      if (!favorite) {
        return false
      }
      favorite.name = name
      writeFavorites(scope, next)
      setStored(next)
      return true
    } catch {
      return false
    }
  }
  const remove = (id: string): boolean => {
    if (!scope) {
      return false
    }
    try {
      const next = readFavorites(scope)
      next.favorites = next.favorites.filter((favorite) => favorite.id !== id)
      next.slots = next.slots.map((slot) => (slot === id ? null : slot))
      writeFavorites(scope, next)
      setStored(next)
      return true
    } catch {
      return false
    }
  }
  const favoriteForSlot = (slot: ModelPresetSlot): NativeChatModelFavorite | null => {
    if (!scope) {
      return null
    }
    const current = readFavorites(scope)
    const id = current.slots[slot - 1]
    return current.favorites.find((favorite) => favorite.id === id) ?? null
  }
  return {
    favorites: favoritesState.favorites,
    slotFavorites,
    favoriteForSlot,
    saveSlot,
    add,
    rename,
    remove
  }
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
    // The target model owns its effort choices; the previous model's list may differ.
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
