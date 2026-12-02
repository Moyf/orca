import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { nativeChatSessionChoiceLabel } from '../../../../../../../shared/native-chat/input/session-options/native-chat-session-option-labels'
import { sayNativeChatSessionOptionTranslated as say } from './native-chat-session-option-labels-text'
import {
  nativeChatModelPresetName,
  type NativeChatModelFavorite,
  type NativeChatModelPreset
} from './native-chat-model-presets'

export function NativeChatModelPresets(props: {
  favorites: readonly NativeChatModelFavorite[]
  currentPreset: NativeChatModelPreset | null
  busy: boolean
  onAdd: (name: string) => void
  onRename: (id: string, name: string) => void
  onRemove: (id: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [editing, setEditing] = useState<{ mode: 'add' } | { mode: 'rename'; id: string } | null>(
    null
  )
  const [managing, setManaging] = useState(false)
  const [name, setName] = useState('')
  const submit = () => {
    const nextName = name.trim()
    if (!nextName) {
      return
    }
    if (editing?.mode === 'add') {
      props.onAdd(nextName)
    }
    if (editing?.mode === 'rename') {
      props.onRename(editing.id, nextName)
    }
    setEditing(null)
  }
  return (
    <div className="flex min-h-7 items-center justify-end gap-1 px-3 pb-1 text-xs text-muted-foreground">
      <Button
        type="button"
        variant="ghost"
        size="xs"
        disabled={props.busy || !props.currentPreset}
        aria-label={t(
          'components.native-chat.modelPresets.saveFavorite',
          'Save current settings as favorite'
        )}
        onClick={() => {
          setName('')
          setEditing({ mode: 'add' })
        }}
      >
        <Plus className="size-3.5" />
        {t('components.native-chat.modelPresets.add', 'Add favorite')}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        disabled={props.busy || props.favorites.length === 0}
        aria-label={t('components.native-chat.modelPresets.manageFavorites', 'Manage favorites')}
        onClick={() => setManaging(true)}
      >
        {t('components.native-chat.modelPresets.manage', 'Manage')}
      </Button>
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent size="form" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>
              {editing?.mode === 'add'
                ? t('components.native-chat.modelPresets.saveFavoriteTitle', 'Save favorite')
                : t('components.native-chat.modelPresets.renameTitle', 'Rename favorite')}
            </DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            value={name}
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
            aria-label={t('components.native-chat.modelPresets.name', 'Preset name')}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditing(null)}>
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button type="button" disabled={props.busy || !name.trim()} onClick={submit}>
              {t('common.save', 'Save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={managing} onOpenChange={setManaging}>
        <DialogContent size="form">
          <DialogHeader>
            <DialogTitle>
              {t('components.native-chat.modelPresets.manageFavorites', 'Manage favorites')}
            </DialogTitle>
          </DialogHeader>
          <div className="scrollbar-sleek max-h-72 space-y-1 overflow-y-auto">
            {props.favorites.map((favorite) => {
              const favoriteName = nativeChatModelPresetName(favorite, 1) ?? favorite.modelLabel
              const effort = favorite.effort
                ? nativeChatSessionChoiceLabel(
                    { value: favorite.effort, label: favorite.effortLabel ?? favorite.effort },
                    say,
                    'effort'
                  )
                : null
              return (
                <div key={favorite.id} className="flex items-center gap-2 rounded-md px-2 py-1.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{favoriteName}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {favorite.modelLabel}
                      {effort ? ` · ${effort}` : ''}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t(
                      'components.native-chat.modelPresets.renameFavorite',
                      'Rename {{name}}',
                      { name: favoriteName }
                    )}
                    onClick={() => {
                      setName(favorite.name ?? '')
                      setEditing({ mode: 'rename', id: favorite.id })
                    }}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t(
                      'components.native-chat.modelPresets.deleteFavorite',
                      'Delete {{name}}',
                      { name: favoriteName }
                    )}
                    onClick={() => props.onRemove(favorite.id)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              )
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
