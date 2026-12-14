import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { AgentPickerModelRow } from './AgentPickerModelRow'

export function AgentPickerFavoriteModelRow({
  model,
  detail,
  current,
  legacy,
  disabled,
  create,
  onSelect
}: {
  model: { id: string; label: string; unlisted?: boolean }
  detail?: string
  current: boolean
  legacy?: boolean
  disabled?: boolean
  create?: (id: string) => void
  onSelect: () => void
}) {
  const t = useTranslate()
  if (!create) {
    return (
      <AgentPickerModelRow
        value={model.id}
        label={model.label}
        detail={detail}
        current={current}
        legacy={legacy}
        disabled={disabled}
        onSelect={onSelect}
      />
    )
  }
  return (
    <div className="group/model relative flex items-center [&_[cmdk-item]]:min-w-0 [&_[cmdk-item]]:flex-1">
      <AgentPickerModelRow
        value={model.id}
        label={model.label}
        detail={detail}
        current={current}
        legacy={legacy}
        disabled={disabled}
        onSelect={onSelect}
      />
      {!model.unlisted ? (
        <span className="absolute right-7 opacity-0 group-hover/model:opacity-100 group-focus-within/model:opacity-100">
          <Button
            type="button"
            variant="ghost-inset"
            size="icon-xs"
            disabled={disabled}
            aria-label={t(
              'components.native-chat.modelPresets.createFromModel',
              'Create favorite from {{model}}',
              { model: model.label }
            )}
            onKeyDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation()
              create(model.id)
            }}
          >
            <Plus className="size-3.5" />
          </Button>
        </span>
      ) : null}
    </div>
  )
}
