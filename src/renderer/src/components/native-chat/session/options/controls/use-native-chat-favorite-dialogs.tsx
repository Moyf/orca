import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type {
  SessionOptionDescriptor,
  SessionOptionSelectChoice
} from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import { NativeChatModelPresets } from './NativeChatModelPresets'
import {
  type NativeChatModelFavorite,
  type NativeChatModelPreset,
  currentNativeChatModelPreset,
  useNativeChatModelPresets
} from './native-chat-model-presets'

export function useNativeChatFavoriteDialogs(
  scope: string | undefined,
  model: SessionOptionDescriptor,
  options: readonly SessionOptionDescriptor[],
  closePicker: () => void,
  restoreFocus: () => void,
  onCreated: (preset: NativeChatModelPreset) => void
) {
  const t = useTranslate()
  const { favorites, favoriteForSlot, add, update, remove } = useNativeChatModelPresets(scope)
  const currentPreset = currentNativeChatModelPreset([model, ...options])
  const [screen, setScreen] = useState<{
    scope: string
    choice: SessionOptionSelectChoice | null
    favorite?: NativeChatModelFavorite
  } | null>(null)
  const openFavoriteDialog = (choice: SessionOptionSelectChoice | null) => {
    if (scope) {
      setScreen({ scope, choice })
      closePicker()
    }
  }
  const editFavorite = (favorite: NativeChatModelFavorite) => {
    if (scope) {
      setScreen({ scope, choice: null, favorite })
      closePicker()
    }
  }
  const manageButton =
    scope && favorites.length ? (
      <div className="shrink-0">
        <Button
          type="button"
          size="xs"
          variant="ghost"
          onClick={() => openFavoriteDialog(null)}
          aria-label={t('components.native-chat.modelPresets.manageFavorites', 'Manage favorites')}
        >
          {t('components.native-chat.modelPresets.presets', 'Presets')}
        </Button>
      </div>
    ) : null
  const dialog =
    screen && screen.scope === scope ? (
      <NativeChatModelPresets
        choice={screen.choice}
        initialFavorite={screen.favorite}
        model={model}
        options={options}
        current={currentPreset}
        favorites={favorites}
        add={(preset, name) => {
          const saved = add(preset, name)
          if (saved) {
            onCreated(preset)
          }
          return saved
        }}
        update={update}
        remove={remove}
        onClose={() => setScreen(null)}
        restoreFocus={restoreFocus}
      />
    ) : null
  return {
    currentPreset,
    favorites,
    favoriteForSlot,
    openFavoriteDialog,
    editFavorite,
    dialog,
    manageButton
  }
}
