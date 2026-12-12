import { useNativeChatFavoriteDialogs } from './use-native-chat-favorite-dialogs'
import { useEffect, useRef, useState } from 'react'
import { isAgentSessionProviderSwitchReleased } from '../../../../../../../shared/agent-session/lifecycle/provider-switch/agent-session-provider-switch-release'
import { Popover, PopoverContent } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import {
  sessionOptionDispatchUnconfirmed,
  type SessionOptionDescriptor,
  type SessionOptionsCliUpdate,
  type SessionOptionsSurface,
  type SessionOptionValue
} from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import {
  nativeChatModelPillLabel,
  nativeChatOptionValuesLabel,
  nativeChatOptionsPillTitle,
  nativeChatSessionChoiceLabel,
  selectedNativeChatChoice,
  nativeChatSessionOptionDisabledReason
} from '../../../../../../../shared/native-chat/input/session-options/native-chat-session-option-labels'
import { sayNativeChatSessionOptionTranslated as say } from './native-chat-session-option-labels-text'
import type { NativeChatOptionPickerRequest } from './native-chat-option-picker-request'
import { runSessionOptionSurfaceCall } from './native-chat-session-option-surface-call'
import { useNativeChatPickerFocusReturn } from '../../../composer/focus/native-chat-picker-focus-return'
import { structuredAgentLabel } from '@/lib/agent-session/launch/structured-agent-session-launch-label'
import { NativeChatHarnessSwitcherPopover } from './NativeChatHarnessSwitcherPopover'
import { harnessSwitchOptionsLabel } from './native-chat-harness-switcher-options'
import type { NativeChatHarnessSwitchControl } from '../structured/use-native-chat-harness-switch'
import { NativeChatModelOptionsPanel } from './NativeChatModelOptionsPanel'
import { useNativeChatModelShortcuts } from './use-native-chat-model-shortcuts'
import type { NativeChatModelPreset } from './native-chat-model-presets'
import { toast } from 'sonner'
import {
  NativeChatSessionOptionPickerTrigger,
  PickerTrigger,
  pillAccessibleName
} from './NativeChatSessionOptionPickerTrigger'

export type NativeChatSessionOptionPickersProps = {
  surface: SessionOptionsSurface | null
  snapshot: SessionOptionDescriptor[]
  isWorking: boolean
  presetScope?: string
  pickerRequest?: NativeChatOptionPickerRequest | null
  /** Where focus lands after a visit that changed something; see `useNativeChatPickerFocusReturn`. */
  focusComposer?: () => void
  /** Present on structured chats that can switch harnesses in place. */
  harnessSwitch?: NativeChatHarnessSwitchControl | null
  /** Fixtures only: open the popover on initial mount. */
  defaultOpen?: boolean
}

export function SessionOptionPopover(props: {
  presetScope?: string
  onApplyPreset: (preset: NativeChatModelPreset) => Promise<void>
  demandModelCatalog?: () => void
  cliUpdate?: SessionOptionsCliUpdate
  model: SessionOptionDescriptor
  options: readonly SessionOptionDescriptor[]
  isWorking: boolean
  /** Only the descriptor being saved holds its write controls. */
  pendingIds: ReadonlySet<string>
  request: NativeChatOptionPickerRequest | null
  onSet: (descriptor: SessionOptionDescriptor, value: SessionOptionValue) => void
  onAction: (descriptor: SessionOptionDescriptor) => void
  focusComposer?: () => void
  harnessSwitch?: NativeChatHarnessSwitchControl | null
  defaultOpen?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const { model, options, pendingIds, demandModelCatalog } = props
  const harnessSwitch = isAgentSessionProviderSwitchReleased() ? props.harnessSwitch : null
  const [applyingPreset, setApplyingPreset] = useState(false)
  const applyingRef = useRef(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const canOpen =
    Boolean(harnessSwitch) ||
    [model, ...options].some(
      (descriptor) =>
        descriptor.settable &&
        !applyingPreset &&
        !pendingIds.has(descriptor.id) &&
        (!props.isWorking || descriptor.transport === 'agent-session')
    )
  // Why here: this unmounts with the pill, so a picker that went away comes back closed.
  const [open, setOpen] = useState(Boolean(props.defaultOpen))
  const [seenRequest, setSeenRequest] = useState<NativeChatOptionPickerRequest | null>(null)
  // The option a slash command asked for, focused in place of the search by that opening only.
  const [requestedOptionId, setRequestedOptionId] = useState<string | null>(null)
  if (props.request !== seenRequest) {
    setSeenRequest(props.request)
    if (props.request && canOpen) {
      setOpen(true)
      setRequestedOptionId(props.request.id === model.id ? null : props.request.id)
    }
  }
  const wasOpen = useRef(false)
  useEffect(() => {
    if (open && !wasOpen.current) {
      demandModelCatalog?.()
    }
    wasOpen.current = open
  }, [open, demandModelCatalog])
  const focusReturn = useNativeChatPickerFocusReturn(props.focusComposer)
  const applyPreset = (preset: NativeChatModelPreset): void => {
    if (!canOpen || applyingRef.current || pendingIds.size > 0) {
      return
    }
    focusReturn.notePick()
    setOpen(false)
    runSessionOptionSurfaceCall(
      true,
      (pending) => {
        applyingRef.current = Boolean(pending)
        setApplyingPreset(Boolean(pending))
      },
      () => props.onApplyPreset(preset)
    )
  }
  const {
    currentPreset,
    favorites,
    favoriteForSlot,
    openFavoriteDialog,
    editFavorite,
    dialog,
    manageButton
  } = useNativeChatFavoriteDialogs(
    props.presetScope,
    model,
    options,
    () => setOpen(false),
    () =>
      rootRef.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true }),
    (preset) => applyPreset(preset)
  )
  useNativeChatModelShortcuts({
    enabled: Boolean(props.presetScope && !harnessSwitch),
    rootRef,
    contentRef,
    open: () => {
      if (canOpen) {
        setOpen(true)
      }
    },
    apply: (slot) => {
      const preset = favoriteForSlot(slot)
      if (!preset) {
        toast.info(
          t(
            'components.native-chat.modelPresets.unconfiguredSlot',
            'Preset {{slot}} has no model assigned',
            { slot }
          )
        )
        return
      }
      applyPreset(preset)
    }
  })
  const modelTitle = t('components.native-chat.composer.model', 'Model')
  const liveModelLabel = nativeChatModelPillLabel(model, say)
  const effort = options.find((option) => option.id === 'effort')
  const effortChoice =
    effort && effort.valueSource !== 'unknown' ? selectedNativeChatChoice(effort) : null
  const knownModel = model.valueSource !== 'unknown' && selectedNativeChatChoice(model)
  const pendingSwitch = harnessSwitch?.pendingSwitch ?? null
  const queuedSwitch = harnessSwitch?.queuedSwitch ?? null
  const targetSelection = harnessSwitch?.pickedTargetSelection
  const shownAgent = harnessSwitch ? harnessSwitch.selectedAgent : null
  const shownAgentLabel = shownAgent ? structuredAgentLabel(shownAgent) : null
  const modelLabel =
    harnessSwitch?.targetModelLabel ??
    targetSelection?.options?.model ??
    (pendingSwitch ? (pendingSwitch.model ?? shownAgentLabel ?? liveModelLabel) : liveModelLabel)
  const liveOptionsLabel = nativeChatOptionValuesLabel(options, say)
  const optionsLabel = harnessSwitch
    ? harnessSwitchOptionsLabel(pendingSwitch, liveOptionsLabel, say)
    : liveOptionsLabel
  const tooltipLabel = pendingSwitch
    ? [modelLabel, shownAgentLabel !== modelLabel ? shownAgentLabel : null, optionsLabel || null]
        .filter(Boolean)
        .join(' · ')
    : knownModel
      ? [
          modelLabel,
          shownAgentLabel && shownAgentLabel !== modelLabel ? shownAgentLabel : null,
          effortChoice ? nativeChatSessionChoiceLabel(effortChoice, say, 'effort') : null
        ]
          .filter(Boolean)
          .join(' · ')
      : (shownAgentLabel ?? t('components.native-chat.composer.modelAndEffort', 'Model and effort'))
  const modelName =
    knownModel || pendingSwitch ? pillAccessibleName(modelTitle, tooltipLabel, t) : tooltipLabel
  const optionsTitle = nativeChatOptionsPillTitle(options, say)
  // The switching pill names the target model first, then the agent taking over (the switcher's
  // row label); the plain pill keeps the AF composed form below.
  const switchAgentPart = shownAgentLabel && shownAgentLabel !== modelLabel ? shownAgentLabel : null
  const switchVisible = optionsLabel ? `${modelLabel} ${optionsLabel}` : modelLabel
  const switchAccessibleName = switchAgentPart
    ? `${switchVisible}, ${switchAgentPart}`
    : switchVisible
  const modelReason = nativeChatSessionOptionDisabledReason(model.disabledReason, say)
  const optionsReason =
    options.length > 0 && options.every((descriptor) => !descriptor.settable)
      ? nativeChatSessionOptionDisabledReason(options[0]?.disabledReason, say)
      : null

  const set = (descriptor: SessionOptionDescriptor, value: SessionOptionValue): void => {
    if (applyingRef.current || pendingIds.has(descriptor.id)) {
      return
    }
    focusReturn.notePick()
    if (
      descriptor.valueSource === 'unknown' ||
      descriptor.valueSource === 'default' ||
      (descriptor.fallbackModel ?? descriptor.kind.currentValue) !== value
    ) {
      props.onSet(descriptor, value)
    }
  }
  const act = (descriptor: SessionOptionDescriptor): void => {
    if (applyingRef.current || pendingIds.has(descriptor.id)) {
      return
    }
    if (descriptor.action?.type !== 'agent-picker') {
      focusReturn.notePick()
    }
    setOpen(false)
    props.onAction(descriptor)
  }

  const activeModelPanel = (
    <NativeChatModelOptionsPanel
      harnessSwitch={harnessSwitch}
      model={model}
      modelReason={modelReason}
      options={options}
      pendingIds={pendingIds}
      onSet={set}
      onAction={act}
      favorites={favorites}
      currentPreset={currentPreset}
      cliUpdate={props.cliUpdate}
      onCreateFavorite={
        props.presetScope && !harnessSwitch?.switching ? openFavoriteDialog : undefined
      }
      onEditFavorite={editFavorite}
      manageFavorites={manageButton}
      onSelectFavorite={applyPreset}
    />
  )
  return (
    <div ref={rootRef}>
      <Popover open={open} onOpenChange={(next) => setOpen(next && canOpen)}>
        {harnessSwitch ? (
          <NativeChatSessionOptionPickerTrigger
            agentIcon={shownAgent}
            modelLabel={modelLabel}
            optionsLabel={optionsLabel}
            tooltipLabel={tooltipLabel}
            pendingSwitchHint={
              pendingSwitch
                ? t(
                    'components.native-chat.harnessSwitch.pendingNextTurn',
                    'Switches to {{agent}} for your next message',
                    { agent: structuredAgentLabel(pendingSwitch.agent) }
                  )
                : queuedSwitch
                  ? t(
                      'components.native-chat.harnessSwitch.queuedMessageSwitchesTo',
                      'Queued message switches to {{agent}}',
                      { agent: structuredAgentLabel(queuedSwitch.agent) }
                    )
                  : null
            }
            accessibleName={switchAccessibleName}
            disabled={!canOpen}
            disabledReason={null}
            dispatched={false}
            triggerRef={focusReturn.triggerRef}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' && canOpen) {
                event.preventDefault()
                setOpen(true)
              }
            }}
          />
        ) : (
          <PickerTrigger
            modelLabel={modelLabel}
            optionsLabel={optionsLabel}
            tooltipLabel={tooltipLabel}
            accessibleName={
              optionsLabel
                ? `${modelName}, ${pillAccessibleName(optionsTitle, optionsLabel, t)}`
                : modelName
            }
            disabled={!canOpen}
            disabledReason={modelReason ?? optionsReason}
            dispatched={
              sessionOptionDispatchUnconfirmed(model) ||
              options.some(sessionOptionDispatchUnconfirmed)
            }
            triggerRef={focusReturn.triggerRef}
            // Why: a popover trigger opens on Enter and Space only; a menu also takes ArrowDown.
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' && canOpen) {
                event.preventDefault()
                setOpen(true)
              }
            }}
          />
        )}
        <PopoverContent
          ref={contentRef}
          align="end"
          side="top"
          collisionPadding={8}
          className={
            harnessSwitch
              ? 'flex w-[min(26rem,var(--radix-popover-content-available-width))] max-w-(--radix-popover-content-available-width) flex-col'
              : 'flex w-96 max-w-(--radix-popover-content-available-width) flex-col'
          }
          onOpenAutoFocus={(event) => {
            const content = event.currentTarget
            const optionId = requestedOptionId
            setRequestedOptionId(null)
            if (!(content instanceof HTMLElement)) {
              return
            }
            if (optionId) {
              const row = content.querySelector(`[data-option-id="${CSS.escape(optionId)}"]`)
              const control =
                row?.querySelector<HTMLElement>('[aria-checked="true"]:not(:disabled)') ??
                row?.querySelector<HTMLElement>('button:not(:disabled)')
              if (control) {
                event.preventDefault()
                control.focus()
                return
              }
            }
            if (harnessSwitch) {
              const search = content.querySelector<HTMLElement>('[cmdk-input]')
              if (search) {
                event.preventDefault()
                search.focus({ preventScroll: true })
              }
            }
          }}
          onInteractOutside={focusReturn.onInteractOutside}
          onCloseAutoFocus={(event) => {
            if (dialog) {
              event.preventDefault()
            } else {
              focusReturn.onCloseAutoFocus(event)
            }
          }}
          // Close through a level tooltip’s first Escape; let Radix handle search Escape after IME.
          // Escape from a portaled child (the speed list) closes only that child.
          onKeyDown={(event) => {
            if (
              event.key === 'Escape' &&
              !(event.target instanceof HTMLInputElement) &&
              event.target instanceof Node &&
              event.currentTarget.contains(event.target)
            ) {
              setOpen(false)
            }
          }}
        >
          {harnessSwitch ? (
            open ? (
              <NativeChatHarnessSwitcherPopover
                presetScope={props.presetScope}
                harnessSwitch={harnessSwitch}
                model={model}
                options={options}
                pendingIds={pendingIds}
                cliUpdate={props.cliUpdate}
                onSetOption={set}
                onClose={() => setOpen(false)}
                onNotePick={focusReturn.notePick}
              />
            ) : null
          ) : (
            activeModelPanel
          )}
        </PopoverContent>
      </Popover>
      {dialog}
    </div>
  )
}

export { NativeChatSessionOptionPickers } from './NativeChatSessionOptionPickersInner'
