// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  act,
  renderHook,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from '@testing-library/react'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useAppStore } from '@/store/index'
import type {
  SessionOptionDescriptor,
  SessionOptionsSurface
} from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import { NativeChatSessionOptionPickers } from './NativeChatSessionOptionPickers'
import {
  applyNativeChatModelPreset,
  sameNativeChatModelPreset,
  useNativeChatModelPresets,
  currentNativeChatModelPreset
} from './native-chat-model-presets'

const { errorToast, infoToast } = vi.hoisted(() => ({ errorToast: vi.fn(), infoToast: vi.fn() }))
vi.mock('sonner', () => ({ toast: { error: errorToast, info: infoToast } }))

function snapshot(
  model = 'strong',
  effort = 'high',
  transport: 'catalog' | 'agent-session' = 'agent-session'
): SessionOptionDescriptor[] {
  return [
    {
      id: 'model',
      label: 'Model',
      category: 'model',
      transport,
      settable: true,
      valueSource: 'applied',
      kind: {
        type: 'select',
        currentValue: model,
        choices: [
          { value: 'strong', label: 'Strong' },
          { value: 'quick', label: 'Quick' }
        ]
      }
    },
    {
      id: 'effort',
      label: 'Effort',
      category: 'thought_level',
      transport,
      settable: true,
      valueSource: 'applied',
      kind: {
        type: 'select',
        currentValue: effort,
        choices: [
          { value: 'low', label: 'Low' },
          { value: 'high', label: 'High' }
        ]
      }
    }
  ]
}

function session(initial = snapshot()) {
  let current = initial
  const writes: [string, string | boolean][] = []
  const setOption = vi.fn(async (id: string, value: string | boolean) => {
    writes.push([id, value])
    current = current.map((option) => {
      if (option.id === id) {
        return {
          ...option,
          kind:
            option.kind.type === 'select'
              ? { ...option.kind, currentValue: String(value) }
              : { ...option.kind, currentValue: Boolean(value) }
        }
      }
      return id === 'model' && option.id === 'effort' && option.kind.type === 'select'
        ? { ...option, kind: { ...option.kind, currentValue: 'low' } }
        : option
    })
    return { snapshot: current }
  })
  const surface: SessionOptionsSurface = {
    getSnapshot: () => current,
    subscribe: () => () => {},
    setOption,
    invokeAction: async () => ({ snapshot: current })
  }
  return {
    surface,
    writes,
    setOption,
    replace: (next: SessionOptionDescriptor[]) => {
      current = next
    }
  }
}

function View({
  source,
  scope = 'codex:local',
  working = false
}: {
  source: ReturnType<typeof session>
  scope?: string
  working?: boolean
}) {
  return (
    <TooltipProvider>
      <div data-native-chat-root="true">
        <div data-native-chat-composer-scope="composer">
          <textarea aria-label="Prompt" defaultValue="Keep my draft" />
          <NativeChatSessionOptionPickers
            surface={source.surface}
            snapshot={source.surface.getSnapshot()}
            isWorking={working}
            presetScope={scope}
          />
        </div>
      </div>
    </TooltipProvider>
  )
}

function openPicker() {
  const isMac = navigator.userAgent.includes('Mac')
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Prompt' }), {
    key: 'm',
    code: 'KeyM',
    ctrlKey: true,
    shiftKey: isMac,
    altKey: !isMac
  })
}

function pressPreset(slot = 1, extra: KeyboardEventInit = {}) {
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Prompt' }), {
    key: ['¡', '™', '£'][slot - 1],
    code: `Digit${slot}`,
    metaKey: false,
    altKey: true,
    ...extra
  })
}

async function saveFavorite(name: string) {
  fireEvent.click(await screen.findByRole('button', { name: 'Create favorite from Strong' }))
  fireEvent.change(await screen.findByRole('textbox', { name: 'Preset name' }), {
    target: { value: name }
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Preset name' })).toBeNull())
}

function seedLegacySlots(presets: unknown[]) {
  localStorage.setItem('orca.chat.modelPresets.v1:codex:local', JSON.stringify(presets))
}

beforeEach(() => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mac')
  localStorage.clear()
  useAppStore.setState({ keybindings: {} })
  errorToast.mockReset()
  infoToast.mockReset()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('saves a named favorite and applies it after remount without changing the draft', async () => {
  const source = session()
  const first = render(<View source={source} />)
  openPicker()
  await saveFavorite('My strong preset')
  // Saving now switches the session on its own; let that settle before testing the click path.
  await waitFor(() =>
    expect(source.writes).toEqual([
      ['model', 'strong'],
      ['effort', 'high']
    ])
  )
  source.writes.length = 0
  first.unmount()
  source.replace(snapshot('quick', 'low'))
  render(<View source={source} />)
  openPicker()
  fireEvent.click(await screen.findByText('My strong preset'))
  await waitFor(() =>
    expect(source.writes).toEqual([
      ['model', 'strong'],
      ['effort', 'high']
    ])
  )
  const prompt = screen.getByRole('textbox', { name: 'Prompt' })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(prompt instanceof HTMLTextAreaElement && prompt.value).toBe('Keep my draft')
})

it('switches the session to the favorite right after saving it', async () => {
  const source = session()
  const first = render(<View source={source} />)
  openPicker()
  await saveFavorite('My strong preset')
  // The save itself applied the new favorite: model and effort both switch.
  await waitFor(() =>
    expect(source.writes).toEqual([
      ['model', 'strong'],
      ['effort', 'high']
    ])
  )
  expect(screen.queryByRole('dialog')).toBeNull()
  first.unmount()
  render(<View source={source} />)
  openPicker()
  const row = await screen.findByText('My strong preset')
  expect(row.closest('[cmdk-item]')?.getAttribute('aria-current')).toBe('true')
})

it('does not switch the session when saving an edit to a favorite', async () => {
  const source = session()
  render(<View source={source} />)
  openPicker()
  await saveFavorite('My strong preset')
  await waitFor(() =>
    expect(source.writes).toEqual([
      ['model', 'strong'],
      ['effort', 'high']
    ])
  )
  openPicker()
  fireEvent.click(await screen.findByRole('button', { name: 'Manage favorites' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Edit My strong preset' }))
  fireEvent.change(await screen.findByRole('textbox', { name: 'Preset name' }), {
    target: { value: 'Renamed preset' }
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Preset name' })).toBeNull())
  expect(screen.getByText('Renamed preset')).toBeTruthy()
  expect(source.writes).toEqual([
    ['model', 'strong'],
    ['effort', 'high']
  ])
})

it('keeps named favorites separate between preset scopes', async () => {
  const source = session()
  const first = render(<View source={source} />)
  openPicker()
  await saveFavorite('Local favorite')
  first.unmount()
  render(<View source={source} scope="codex:remote" />)
  openPicker()
  expect(screen.queryByText('Local favorite')).toBeNull()
})

it('applies legacy shortcut slots after migrating their stored presets', async () => {
  seedLegacySlots([
    { model: 'strong', modelLabel: 'Strong', effort: 'high' },
    { model: 'quick', modelLabel: 'Quick', effort: 'low' },
    null
  ])
  const source = session()
  render(<View source={source} />)
  pressPreset(2)
  await waitFor(() =>
    expect(source.writes).toEqual([
      ['model', 'quick'],
      ['effort', 'low']
    ])
  )
})

it('does not apply an unconfigured legacy shortcut slot', () => {
  seedLegacySlots([{ model: 'strong', modelLabel: 'Strong', effort: 'high' }, null, null])
  const source = session()
  render(<View source={source} />)
  pressPreset(3)
  expect(source.writes).toEqual([])
  expect(infoToast).toHaveBeenCalled()
})

it('blocks terminal preset changes while a turn runs', async () => {
  const source = session(snapshot('strong', 'high', 'catalog'))
  await expect(
    applyNativeChatModelPreset(
      source.surface,
      { model: 'strong', modelLabel: 'Strong', effort: 'high' },
      true
    )
  ).rejects.toThrow()
  expect(source.writes).toEqual([])
})

it('does not send a missing model and reports an unavailable effort after the model changes', async () => {
  const source = session()
  await expect(
    applyNativeChatModelPreset(source.surface, { model: 'missing', modelLabel: 'Missing' }, false)
  ).rejects.toThrow()
  expect(source.writes).toEqual([])
  source.setOption.mockImplementation(async () => ({
    snapshot: snapshot('strong', 'low').filter((entry) => entry.id !== 'effort')
  }))
  await expect(
    applyNativeChatModelPreset(
      source.surface,
      { model: 'strong', modelLabel: 'Strong', effort: 'high' },
      false
    )
  ).rejects.toThrow()
  expect(source.setOption.mock.calls).toEqual([['model', 'strong']])
})

it('keeps opposite Fast values distinct across slot migration, edits and reloads', () => {
  const base = { model: 'strong', modelLabel: 'Strong', effort: 'high' }
  const fast = { ...base, speed: { id: 'fastMode' as const, value: true } }
  const standard = { ...base, speed: { id: 'fastMode' as const, value: false } }
  seedLegacySlots([fast, standard, base])
  const read = () => renderHook(() => useNativeChatModelPresets('codex:local'))
  const first = read()
  expect(first.result.current.favoriteForSlot(2)?.speed).toEqual({ id: 'fastMode', value: false })
  act(() => {
    first.result.current.add(fast, 'Custom')
  })
  const id = first.result.current.favorites[3].id
  act(() => {
    first.result.current.update(id, standard, 'Custom')
  })
  first.unmount()
  const restored = read().result.current
  expect(restored.favoriteForSlot(1)?.speed).toEqual({ id: 'fastMode', value: true })
  expect(restored.favoriteForSlot(3)?.speed).toBeUndefined()
  expect(restored.favorites[3].speed).toEqual({ id: 'fastMode', value: false })
  expect(sameNativeChatModelPreset(restored.favorites[3], fast)).toBe(false)
})

it('rejects an incompatible target before changing the session', async () => {
  const source = session(speedSnapshot(true))
  await expect(
    applyNativeChatModelPreset(
      source.surface,
      {
        model: 'quick',
        modelLabel: 'Quick',
        speed: { id: 'fastMode', value: false }
      },
      false
    )
  ).rejects.toThrow()
  expect(currentNativeChatModelPreset(source.surface.getSnapshot())?.model).toBe('strong')
})

it('restores the prior effort if the provider refuses the speed change', async () => {
  const source = session(speedSnapshot(true))
  const surface = {
    ...source.surface,
    setOption: async (id: string, value: string | boolean) =>
      id === 'fastMode'
        ? { accepted: false, snapshot: source.surface.getSnapshot() }
        : source.surface.setOption(id, value)
  }
  await expect(
    applyNativeChatModelPreset(
      surface,
      {
        model: 'strong',
        modelLabel: 'Strong',
        effort: 'low',
        speed: { id: 'fastMode', value: false }
      },
      false
    )
  ).rejects.toThrow()
  expect(currentNativeChatModelPreset(surface.getSnapshot())).toMatchObject({
    model: 'strong',
    effort: 'high',
    speed: { id: 'fastMode', value: true }
  })
})

function speedSnapshot(value: string | boolean): SessionOptionDescriptor[] {
  return [
    ...snapshot(),
    {
      id: typeof value === 'boolean' ? 'fastMode' : 'serviceTier',
      label: 'Speed',
      transport: 'agent-session',
      settable: true,
      valueSource: 'applied',
      kind:
        typeof value === 'boolean'
          ? { type: 'boolean', currentValue: value }
          : {
              type: 'select',
              currentValue: value,
              choices: [
                { value: 'default', label: 'Standard' },
                { value: 'priority', label: 'Fast' },
                { value: 'flex', label: 'Flex' }
              ]
            }
    }
  ]
}

it.each(['priority', 'default', 'flex', true, false])(
  'restores speed %s with model and effort',
  async (value) => {
    const source = session(speedSnapshot(typeof value === 'boolean' ? !value : 'default'))
    await applyNativeChatModelPreset(
      source.surface,
      {
        model: 'strong',
        modelLabel: 'Strong',
        effort: 'high',
        speed:
          typeof value === 'boolean'
            ? { id: 'fastMode', value }
            : { id: 'serviceTier', value, label: 'Fast' }
      },
      false
    )
    expect(source.writes).toEqual([
      ['model', 'strong'],
      ['effort', 'high'],
      [typeof value === 'boolean' ? 'fastMode' : 'serviceTier', value]
    ])
  }
)

it('preserves speed for older presets that did not save it', async () => {
  const source = session(speedSnapshot('priority'))
  await applyNativeChatModelPreset(
    source.surface,
    { model: 'strong', modelLabel: 'Strong', effort: 'high' },
    false
  )
  expect(source.writes).toEqual([
    ['model', 'strong'],
    ['effort', 'high']
  ])
  expect(
    source.surface.getSnapshot().find((entry) => entry.id === 'serviceTier')?.kind.currentValue
  ).toBe('priority')
})

it('rejects speed unavailable on the target model instead of sending an unsupported value', async () => {
  const source = session(speedSnapshot('priority'))
  source.setOption.mockImplementation(async () => ({ snapshot: snapshot() }))
  await expect(
    applyNativeChatModelPreset(
      source.surface,
      {
        model: 'strong',
        modelLabel: 'Strong',
        speed: { id: 'serviceTier', value: 'priority', label: 'Fast' }
      },
      false
    )
  ).rejects.toThrow()
  expect(source.setOption.mock.calls).toEqual([['model', 'strong']])
})

it.each(['unknown', 'unconfirmed', 'action'] as const)(
  'does not save an %s Fast state',
  (state) => {
    const options = speedSnapshot(true)
    const speed = options[2]
    if (state === 'unknown') {
      speed.valueSource = 'unknown'
    }
    if (state === 'unconfirmed') {
      speed.valueSource = 'dispatched'
      speed.transport = 'catalog'
    }
    if (state === 'action') {
      speed.action = { type: 'toggle-command' }
    }
    expect(currentNativeChatModelPreset(options)).toBeNull()
  }
)
