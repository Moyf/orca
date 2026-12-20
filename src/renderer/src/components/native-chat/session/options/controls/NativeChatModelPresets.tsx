import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { toast } from 'sonner'
import { sessionModelSpeed } from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import type {
  SessionOptionDescriptor,
  SessionOptionSelectChoice
} from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import {
  presetSpeedLabel,
  type NativeChatModelFavorite,
  type NativeChatModelPreset
} from './native-chat-model-presets'
import { NativeChatFavoriteEditor } from './NativeChatFavoriteEditor'

export function NativeChatModelPresets(props: {
  initialFavorite?: NativeChatModelFavorite
  choice: SessionOptionSelectChoice | null
  current: NativeChatModelPreset | null
  model: SessionOptionDescriptor
  options: readonly SessionOptionDescriptor[]
  favorites: readonly NativeChatModelFavorite[]
  add: (preset: NativeChatModelPreset, name: string) => boolean
  update: (id: string, preset: NativeChatModelPreset, name: string) => boolean
  remove: (id: string) => boolean
  onClose: () => void
  restoreFocus: () => void
}) {
  const t = useTranslate()
  const [selected, setSelected] = useState<NativeChatModelFavorite | null>(
    props.initialFavorite ?? null
  )
  const liveSpeed = sessionModelSpeed(
    props.options.find((row) => row.id === 'fastMode' || row.id === 'serviceTier')
  )
  const liveEffort = props.options.find((row) => row.id === 'effort')?.kind
  const currentId = props.model.kind.type === 'select' ? props.model.kind.currentValue : undefined
  const models =
    props.model.kind.type === 'select'
      ? props.model.kind.choices.map((choice) =>
          choice.value === currentId
            ? {
                ...choice,
                modelSpeed: liveSpeed,
                modelEffort:
                  liveEffort?.type === 'select'
                    ? {
                        choices: liveEffort.choices,
                        defaultValue: choice.modelEffort?.defaultValue
                      }
                    : choice.modelEffort
              }
            : choice
        )
      : []
  const initial =
    selected ??
    (props.choice
      ? {
          ...(props.current?.model === props.choice.value
            ? props.current
            : { effort: props.choice.modelEffort?.defaultValue }),
          model: props.choice.value,
          modelLabel: props.choice.label
        }
      : null)
  const failed = () =>
    toast.error(t('components.native-chat.modelPresets.saveFailed', 'Could not save model preset'))
  const leaveEditor = () => {
    if (selected && !props.initialFavorite) {
      setSelected(null)
    } else {
      props.onClose()
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          props.onClose()
        }
      }}
    >
      <DialogContent
        size="form"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          props.restoreFocus()
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {selected
              ? t('components.native-chat.modelPresets.editTitle', 'Edit favorite')
              : initial
                ? t('components.native-chat.modelPresets.saveFavoriteTitle', 'Save favorite')
                : t('components.native-chat.modelPresets.manageFavorites', 'Manage favorites')}
          </DialogTitle>
        </DialogHeader>
        {initial ? (
          <NativeChatFavoriteEditor
            key={selected?.id ?? initial.model}
            initial={initial}
            models={models}
            onCancel={leaveEditor}
            onSave={(preset, name) => {
              const saved = selected
                ? props.update(selected.id, preset, name)
                : props.add(preset, name)
              if (saved) {
                leaveEditor()
              } else {
                failed()
              }
            }}
          />
        ) : (
          <div className="scrollbar-sleek max-h-72 space-y-1 overflow-y-auto">
            {props.favorites.map((favorite) => (
              <div key={favorite.id} className="flex items-center gap-2 rounded-md px-2 py-1.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{favorite.name ?? favorite.modelLabel}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {[
                      favorite.modelLabel,
                      favorite.effortLabel ?? favorite.effort,
                      presetSpeedLabel(favorite.speed)
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label={t(
                    'components.native-chat.modelPresets.editFavorite',
                    'Edit {{name}}',
                    { name: favorite.name ?? favorite.modelLabel }
                  )}
                  onClick={() => setSelected(favorite)}
                >
                  <Pencil />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label={t(
                    'components.native-chat.modelPresets.deleteFavorite',
                    'Delete {{name}}',
                    { name: favorite.name ?? favorite.modelLabel }
                  )}
                  onClick={() => {
                    if (!props.remove(favorite.id)) {
                      failed()
                    }
                  }}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
