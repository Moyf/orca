import { useMemo, useRef, useState } from 'react'
import { Check, Pencil, Plus } from 'lucide-react'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { Button } from '@/components/ui/button'
import { nativeChatModelDescription } from './native-chat-model-description'
import { useTranslate } from '@/i18n/use-translate'
import type {
  SessionOptionsCliUpdate,
  SessionOptionSelectChoice
} from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import { nativeChatSessionChoiceLabel } from '../../../../../../../shared/native-chat/input/session-options/native-chat-session-option-labels'
import { nativeChatModelDuplicateNameDetails } from '../../../../../../../shared/native-chat/input/session-options/native-chat-model-duplicate-names'
import {
  nativeChatModelSearchIndex,
  nativeChatModelSearchMatcher,
  nativeChatModelSearchText
} from '../../../../../../../shared/native-chat/input/session-options/native-chat-model-search'
import { sayNativeChatSessionOptionTranslated as say } from './native-chat-session-option-labels-text'
import { NativeChatSessionOptionChoiceBody } from './NativeChatSessionOptionChoiceBody'
import { NativeChatSessionOptionWriteGroup } from './NativeChatSessionOptionWriteGroup'
import { AgentPickerLegacyModelsToggle } from '../../../../agent/AgentPickerLegacyModelsToggle'
import { useLegacyModelsExpanded } from '../../../../agent/use-legacy-models-expanded'
import { NativeChatModelNeedsCliUpdateRow } from './NativeChatModelNeedsCliUpdateRow'
import type { NativeChatModelFavorite, NativeChatModelPreset } from './native-chat-model-presets'

const noFavorites: readonly NativeChatModelFavorite[] = []

type NativeChatModelComboboxProps = {
  choices: readonly SessionOptionSelectChoice[]
  currentValue: string | undefined
  /** Choices stay listed and searchable, but cannot be picked. */
  readOnly: boolean
  readOnlyReason: string | null
  /** A write is in flight; the rows take no pick until it settles, and the search stays usable. */
  busy: boolean
  /** Called for a model other than the current one; the list stays as it is. */
  onSelect: (value: string) => void
  onCreateFavorite?: (model: SessionOptionSelectChoice) => void
  favorites?: readonly NativeChatModelFavorite[]
  currentPreset?: NativeChatModelPreset | null
  onSelectFavorite?: (favorite: NativeChatModelFavorite) => void
  onEditFavorite?: (favorite: NativeChatModelFavorite) => void
  /** The chat host's own CLI, too old for models on Orca's list. */
  cliUpdate?: SessionOptionsCliUpdate
  /** Override search placeholder, e.g. within the many-harness switcher. */
  placeholder?: string
}

export function NativeChatModelCombobox({
  choices,
  currentValue,
  readOnly,
  readOnlyReason,
  busy,
  onSelect,
  onCreateFavorite,
  favorites = noFavorites,
  currentPreset,
  onSelectFavorite,
  onEditFavorite,
  cliUpdate,
  placeholder
}: NativeChatModelComboboxProps): React.JSX.Element {
  const t = useTranslate()
  const searchLabel =
    placeholder ?? t('components.native-chat.composer.searchModels', 'Search models…')
  const search = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [legacyExpanded, toggleLegacy] = useLegacyModelsExpanded(
    choices.some((choice) => choice.value === currentValue && choice.legacy)
  )
  const matcher = useMemo(() => nativeChatModelSearchMatcher(query), [query])
  // A query of only "/" or "-" filters nothing, so it browses rather than revealing search-only rows.
  const searching = matcher !== null
  // Built on a list's first search and reused after; cmdk asks for every row on every keystroke.
  const searchTexts = searching
    ? nativeChatModelSearchIndex(choices, (choice) => nativeChatSessionChoiceLabel(choice, say))
    : null
  // Why not cmdk's scorer: it matches scattered letters and reorders the host's list.
  const modelChoiceFilter = (value: string, search: string, keywords?: string[]): number => {
    const matches = search === query ? matcher : nativeChatModelSearchMatcher(search)
    if (!matches) {
      return 1
    }
    const text = searchTexts?.get(value) ?? nativeChatModelSearchText([value, ...(keywords ?? [])])
    return matches(text) ? 1 : 0
  }
  // Membership ignores the selection, so picking a model never moves rows in the open list.
  const folded = (choice: SessionOptionSelectChoice) => !searching && Boolean(choice.legacy)
  // The current value stays listed even while a pending pick still carries its hidden flag.
  const listed = choices.filter(
    (choice) => searching || !choice.hidden || choice.value === currentValue
  )
  const legacyChoices = listed.filter(folded)
  // A model the CLI already lists is pickable, whatever the list says it needs.
  const needsUpdate = cliUpdate
    ? cliUpdate.models.filter((model) => !choices.some((choice) => choice.value === model.id))
    : []
  const duplicateDetails = nativeChatModelDuplicateNameDetails(listed, (choice) =>
    nativeChatSessionChoiceLabel(choice, say)
  )
  const renderChoice = (choice: SessionOptionSelectChoice) => {
    const label = nativeChatSessionChoiceLabel(choice, say)
    const current = choice.value === currentValue
    return (
      <div
        className="group/model relative hidden items-center has-[[cmdk-item]]:flex"
        key={choice.value}
      >
        <CommandItem
          className="peer min-w-0 flex-1"
          value={choice.value}
          keywords={[label, choice.description ?? '']}
          selection="palette"
          disabled={readOnly}
          aria-current={current || undefined}
          onSelect={() => {
            if (!current) {
              onSelect(choice.value)
            }
          }}
        >
          <NativeChatSessionOptionChoiceBody
            label={label}
            description={[
              nativeChatModelDescription(choice.value, choice.description, t),
              duplicateDetails.get(choice.value)
            ]
              .filter(Boolean)
              .join(' · ')}
          />
          {/* Reserve the check slot so selecting a model cannot rewrap its label. */}
          <span
            className={
              onCreateFavorite
                ? 'ml-auto flex w-11 shrink-0 justify-end'
                : 'ml-auto flex w-3.5 shrink-0 justify-end'
            }
          >
            {current ? <Check className="size-3.5 text-muted-foreground" /> : null}
          </span>
        </CommandItem>
        {onCreateFavorite ? (
          <span className="absolute right-7 top-1/2 hidden -translate-y-1/2 text-muted-foreground peer-data-[slot=command-item]:inline-flex pointer-fine:opacity-0 group-hover/model:opacity-100 group-focus-within/model:opacity-100 peer-data-[selected=true]:opacity-100">
            <Button
              type="button"
              variant="ghost-inset"
              size="icon-xs"
              disabled={busy || readOnly}
              title={t(
                'components.native-chat.modelPresets.createFromModel',
                'Create favorite from {{model}}',
                { model: label }
              )}
              aria-label={t(
                'components.native-chat.modelPresets.createFromModel',
                'Create favorite from {{model}}',
                { model: label }
              )}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.stopPropagation()
                }
              }}
              onClick={() => onCreateFavorite(choice)}
            >
              <Plus className="size-3.5" />
            </Button>
          </span>
        ) : null}
      </div>
    )
  }
  const availableFavorites = favorites.filter((favorite) =>
    choices.some((choice) => choice.value === favorite.model)
  )
  const renderFavorite = (favorite: NativeChatModelFavorite) => {
    const current =
      favorite.model === currentPreset?.model &&
      favorite.effort === currentPreset.effort &&
      favorite.speed?.id === currentPreset.speed?.id &&
      favorite.speed?.value === currentPreset.speed?.value
    return (
      <div
        key={`favorite:${favorite.id}`}
        className="group/model relative hidden items-center has-[[cmdk-item]]:flex"
      >
        <CommandItem
          className="peer min-w-0 flex-1"
          value={`favorite:${favorite.id}`}
          keywords={[
            favorite.name ?? '',
            favorite.modelLabel,
            favorite.effortLabel ?? favorite.effort ?? ''
          ]}
          selection="palette"
          disabled={readOnly || busy}
          aria-current={current || undefined}
          onSelect={() => {
            if (!current) {
              onSelectFavorite?.(favorite)
            }
          }}
        >
          <NativeChatSessionOptionChoiceBody
            label={favorite.name ?? favorite.modelLabel}
            description={[favorite.modelLabel, favorite.effortLabel ?? favorite.effort]
              .filter(Boolean)
              .join(' · ')}
          />
          <span className="ml-auto flex w-11 shrink-0 items-center justify-end">
            {current ? <Check className="size-3.5 text-muted-foreground" /> : null}
          </span>
        </CommandItem>
        {onEditFavorite ? (
          <span className="absolute right-7 top-1/2 -translate-y-1/2 text-muted-foreground">
            <Button
              type="button"
              variant="ghost-inset"
              size="icon-xs"
              aria-label={t('components.native-chat.modelPresets.editFavorite', 'Edit {{name}}', {
                name: favorite.name ?? favorite.modelLabel
              })}
              onKeyDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation()
                onEditFavorite(favorite)
              }}
            >
              <Pencil className="size-3.5" />
            </Button>
          </span>
        ) : null}
      </div>
    )
  }
  return (
    <Command
      surface="inline"
      density="modelDetails"
      // The agent picker's flat surface, so this list matches every other agent's.
      data-agent-launch-setup=""
      label={searchLabel}
      filter={modelChoiceFilter}
      defaultValue={currentValue}
    >
      <CommandInput ref={search} placeholder={searchLabel} value={query} onValueChange={setQuery} />
      {readOnly && readOnlyReason ? (
        <div className="px-3 py-1.5 text-xs text-muted-foreground">{readOnlyReason}</div>
      ) : null}
      <CommandList
        animateHeight
        className="max-h-[min(233px,60vh)] h-[min(var(--cmdk-list-height),233px,60vh)]"
        // cmdk rows override inherited aria-disabled, so announce pending writes on the list too.
        aria-busy={busy}
        // Keep focus in search; model changes can remove or disable the clicked option.
        onMouseDown={(event) => {
          if (!(event.target instanceof Element) || !event.target.closest('button')) {
            event.preventDefault()
            search.current?.focus()
          }
        }}
      >
        <CommandEmpty>
          {t('components.native-chat.composer.noModelsMatch', 'No models match your search.')}
        </CommandEmpty>
        <NativeChatSessionOptionWriteGroup
          busy={busy}
          className={
            listed.length || needsUpdate.length
              ? '[&>[cmdk-group]:not([hidden])+[cmdk-group]]:border-t'
              : undefined
          }
        >
          {availableFavorites.length > 0 ? (
            <CommandGroup heading={t('components.native-chat.modelPresets.favorites', 'Favorites')}>
              {availableFavorites.map(renderFavorite)}
            </CommandGroup>
          ) : null}
          <CommandGroup>
            {/* One keyed array, so a row moving between sections keeps its highlight. */}
            {[
              ...(cliUpdate
                ? needsUpdate.map((model) => (
                    <NativeChatModelNeedsCliUpdateRow
                      key={`cli-update:${model.id}`}
                      model={model}
                      update={cliUpdate}
                    />
                  ))
                : []),
              ...listed.filter((choice) => !folded(choice)).map(renderChoice),
              ...(legacyExpanded ? legacyChoices.map(renderChoice) : []),
              <AgentPickerLegacyModelsToggle
                key="legacy-toggle"
                total={legacyChoices.length}
                expanded={legacyExpanded}
                selection="palette"
                onToggle={toggleLegacy}
              />
            ]}
          </CommandGroup>
        </NativeChatSessionOptionWriteGroup>
      </CommandList>
    </Command>
  )
}
