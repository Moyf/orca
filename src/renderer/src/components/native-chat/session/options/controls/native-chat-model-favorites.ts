import { useEffect, useState } from 'react'
import { z } from 'zod'
import { createNonSecureContextUuid } from '../../../../../../../shared/identifiers/non-secure-context-uuid'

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
const favoriteStoreSchema = z.object({
  favorites: z.array(favoriteSchema),
  slots: z.array(z.string().nullable()).length(3)
})
const changedEvent = 'orca:model-presets-changed'
const favoriteListeners = new Set<() => void>()
const storageKey = (scope: string): string => `orca.chat.modelPresets.v2:${scope}`
const legacyStorageKey = (scope: string): string => `orca.chat.modelPresets.v1:${scope}`

type NativeChatModelFavorites = {
  favorites: NativeChatModelFavorite[]
  slots: (string | null)[]
}

function emptyFavorites(): NativeChatModelFavorites {
  return { favorites: [], slots: [null, null, null] }
}

function readFavorites(scope: string): NativeChatModelFavorites {
  try {
    const raw = window.localStorage.getItem(storageKey(scope))
    const parsed = favoriteStoreSchema.safeParse(raw ? JSON.parse(raw) : null)
    if (parsed.success) {
      return parsed.data
    }
    const legacy = legacyPresetsSchema.safeParse(
      JSON.parse(window.localStorage.getItem(legacyStorageKey(scope)) ?? 'null')
    )
    if (!legacy.success) {
      return emptyFavorites()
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
    return emptyFavorites()
  }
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
  const add = (preset: NativeChatModelPreset, name: string): boolean => {
    if (!scope) {
      return false
    }
    try {
      const next = readFavorites(scope)
      next.favorites.push({ ...preset, id: createNonSecureContextUuid(), name })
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
  return { favorites: favoritesState.favorites, add, rename, remove }
}
