import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type {
  SessionOptionDescriptor,
  SessionOptionsCliUpdate,
  SessionOptionValue
} from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import { nativeChatSessionOptionActionLabel } from '../../../../../../../shared/native-chat/input/session-options/native-chat-session-option-labels'
import { sayNativeChatSessionOptionTranslated as say } from './native-chat-session-option-labels-text'
import { NativeChatModelCombobox } from './NativeChatModelCombobox'
import { NativeChatModelPresets } from './NativeChatModelPresets'
import { NativeChatSessionOptionRows } from './NativeChatSessionOptionRows'
import { NativeChatSessionOptionWriteGroup } from './NativeChatSessionOptionWriteGroup'
import type { NativeChatModelFavorite, NativeChatModelPreset } from './native-chat-model-presets'
import { toast } from 'sonner'

export function NativeChatModelOptionsPanel({
  model,
  modelReason,
  options,
  pendingIds,
  onSet,
  onAction,
  favorites,
  currentPreset,
  cliUpdate,
  presetScope,
  applyingPreset,
  canOpen,
  add,
  rename,
  remove,
  refreshFavorites,
  onSelectFavorite
}: {
  model: SessionOptionDescriptor
  modelReason: string | null
  options: readonly SessionOptionDescriptor[]
  pendingIds: ReadonlySet<string>
  onSet: (descriptor: SessionOptionDescriptor, value: SessionOptionValue) => void
  onAction: (descriptor: SessionOptionDescriptor) => void
  favorites: readonly NativeChatModelFavorite[]
  currentPreset: NativeChatModelPreset | null
  cliUpdate?: SessionOptionsCliUpdate
  presetScope?: string
  applyingPreset: boolean
  canOpen: boolean
  add: (preset: NativeChatModelPreset, name: string) => boolean
  rename: (id: string, name: string) => boolean
  remove: (id: string) => boolean
  refreshFavorites: (updater: (value: number) => number) => void
  onSelectFavorite: (preset: NativeChatModelFavorite) => void
}): React.JSX.Element {
  const t = useTranslate()
  const saveFailed = () =>
    toast.error(t('components.native-chat.modelPresets.saveFailed', 'Could not save model preset'))
  return (
    <>
      {model.kind.type === 'select' && !model.action ? (
        <NativeChatModelCombobox
          choices={model.kind.choices}
          currentValue={model.fallbackModel ?? model.kind.currentValue}
          readOnly={!model.settable}
          readOnlyReason={modelReason}
          busy={pendingIds.has(model.id)}
          onSelect={(value) => onSet(model, value)}
          favorites={favorites}
          currentPreset={currentPreset}
          onSelectFavorite={onSelectFavorite}
          cliUpdate={cliUpdate}
        />
      ) : (
        <NativeChatSessionOptionWriteGroup
          busy={pendingIds.has(model.id)}
          className="flex flex-col p-1"
        >
          {modelReason && !model.settable ? (
            <div className="px-2 py-1 text-xs text-muted-foreground">{modelReason}</div>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={!model.settable}
            className="w-full justify-start"
            onClick={() => onAction(model)}
          >
            {nativeChatSessionOptionActionLabel(model, say)}
          </Button>
        </NativeChatSessionOptionWriteGroup>
      )}
      <NativeChatSessionOptionRows
        options={options}
        shownReason={model.settable ? null : modelReason}
        pendingIds={pendingIds}
        onSet={onSet}
        onAction={onAction}
      />
      {presetScope ? (
        <NativeChatModelPresets
          favorites={favorites}
          currentPreset={currentPreset}
          busy={applyingPreset || pendingIds.size > 0 || !canOpen}
          onAdd={(name) => {
            if (currentPreset && !add(currentPreset, name)) {
              saveFailed()
            } else if (currentPreset) {
              refreshFavorites((value) => value + 1)
            }
          }}
          onRename={(id, name) => {
            if (!rename(id, name)) {
              saveFailed()
            } else {
              refreshFavorites((value) => value + 1)
            }
          }}
          onRemove={(id) => {
            if (!remove(id)) {
              saveFailed()
            } else {
              refreshFavorites((value) => value + 1)
            }
          }}
        />
      ) : null}
    </>
  )
}
