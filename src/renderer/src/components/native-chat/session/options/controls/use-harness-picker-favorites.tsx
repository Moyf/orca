import { useRef } from 'react'
import { Pencil, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CommandGroup, CommandItem } from '@/components/ui/command'
import { useTranslate } from '@/i18n/use-translate'
import { applyAgentPickerEdit } from '../../../../../../../shared/agent-launch/picker/agent-launch-picker-edits'
import type {
  AgentPickerDraft,
  AgentPickerEntry
} from '../../../../../../../shared/agent-launch/picker/agent-launch-picker'
import type { SessionOptionDescriptor } from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import { useAgentLaunchSetupState } from '../../../../agent/agent-launch-setup-state'
import { NativeChatSessionOptionChoiceBody } from './NativeChatSessionOptionChoiceBody'
import { useNativeChatFavoriteDialogs } from './use-native-chat-favorite-dialogs'
import { sameNativeChatModelPreset, type NativeChatModelPreset } from './native-chat-model-presets'

function scopeForAgent(scope: string | undefined, agent: string): string | undefined {
  if (!scope) {
    return undefined
  }
  try {
    const value: unknown = JSON.parse(scope)
    return Array.isArray(value) && value.length === 2 && typeof value[1] === 'string'
      ? JSON.stringify([agent, value[1]])
      : undefined
  } catch {
    return undefined
  }
}

export function useHarnessPickerFavorites({
  scope,
  entry,
  draft,
  disabled,
  onApply
}: {
  scope?: string
  entry: AgentPickerEntry
  draft: AgentPickerDraft
  disabled?: boolean
  onApply: (draft: AgentPickerDraft) => void
}) {
  const t = useTranslate()
  const returnFocus = useRef<HTMLElement | null>(null)
  const state = useAgentLaunchSetupState(entry, draft, disabled)
  const model: SessionOptionDescriptor = {
    id: 'model',
    label: t('components.native-chat.composer.model', 'Model'),
    category: 'model',
    transport: 'agent-session',
    settable: true,
    valueSource: 'applied',
    kind: {
      type: 'select',
      currentValue: state.currentModel,
      choices: state.models.map((item) => ({
        value: item.id,
        label: item.label,
        description: item.description,
        modelEffort: { choices: item.chatEfforts ?? item.efforts, defaultValue: item.defaultEffort }
      }))
    }
  }
  const apply = (preset: NativeChatModelPreset) => {
    const found = state.models.find((item) => item.id === preset.model)
    if (
      !found ||
      (preset.effort &&
        !(found.chatEfforts ?? found.efforts).some((level) => level.value === preset.effort))
    ) {
      return
    }
    const options = {
      ...(preset.effort === undefined ? {} : { effort: preset.effort }),
      ...(preset.speed ? { [preset.speed.id]: String(preset.speed.value) } : {})
    }
    onApply(
      applyAgentPickerEdit(entry, draft, {
        kind: 'choice',
        patch: { model: preset.model, options }
      })
    )
  }
  const dialogs = useNativeChatFavoriteDialogs(
    scopeForAgent(scope, entry.agent),
    model,
    state.optionRows,
    () => {
      returnFocus.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null
    },
    () => returnFocus.current?.focus({ preventScroll: true }),
    apply
  )
  const rows = (query: string) => {
    const normalized = query.trim().toLocaleLowerCase()
    const visible = dialogs.favorites.filter(
      (favorite) =>
        state.models.some((item) => item.id === favorite.model) &&
        (!normalized ||
          [favorite.name, favorite.modelLabel, favorite.effortLabel, favorite.effort].some(
            (value) => value?.toLocaleLowerCase().includes(normalized)
          ))
    )
    if (!visible.length) {
      return null
    }
    return (
      <div className="border-b border-border">
        <CommandGroup heading={t('components.native-chat.modelPresets.favorites', 'Favorites')}>
          {visible.map((favorite) => {
            const current = sameNativeChatModelPreset(favorite, dialogs.currentPreset)
            return (
              <div key={favorite.id} className="group/model relative flex items-center">
                <CommandItem
                  className="!h-auto min-h-9 min-w-0 flex-1"
                  value={`favorite:${favorite.id}`}
                  selection="palette"
                  disabled={disabled}
                  aria-current={current || undefined}
                  onSelect={() => apply(favorite)}
                >
                  <NativeChatSessionOptionChoiceBody
                    label={favorite.name ?? favorite.modelLabel}
                    description={[favorite.modelLabel, favorite.effortLabel ?? favorite.effort]
                      .filter(Boolean)
                      .join(' · ')}
                  />
                  <span className="ml-auto flex w-11 shrink-0 justify-end">
                    {current ? <Check className="size-3.5 text-muted-foreground" /> : null}
                  </span>
                </CommandItem>
                <Button
                  type="button"
                  variant="ghost-inset"
                  size="icon-xs"
                  className="absolute right-7"
                  aria-label={t(
                    'components.native-chat.modelPresets.editFavorite',
                    'Edit {{name}}',
                    {
                      name: favorite.name ?? favorite.modelLabel
                    }
                  )}
                  onKeyDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation()
                    dialogs.editFavorite(favorite)
                  }}
                >
                  <Pencil className="size-3.5" />
                </Button>
              </div>
            )
          })}
        </CommandGroup>
      </div>
    )
  }
  return {
    rows,
    footer: dialogs.manageButton,
    dialog: dialogs.dialog,
    create: scope
      ? (id: string) =>
          dialogs.openFavoriteDialog(
            model.kind.type === 'select'
              ? (model.kind.choices.find((choice) => choice.value === id) ?? null)
              : null
          )
      : undefined
  }
}

export type HarnessPickerFavorites = ReturnType<typeof useHarnessPickerFavorites>
