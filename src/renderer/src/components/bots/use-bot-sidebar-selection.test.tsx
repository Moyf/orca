// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import { makeTestBot } from '../../../../shared/bots/bot.test-fixture'
import { makeFolderWorkspace } from '@/store/folder-workspaces/folder-workspace.test-fixture'
import { botSidebarEntryKey } from './bot-sidebar-entry-keys'
import { useBotSidebarSelection, type BotSidebarSelectionEntry } from './use-bot-sidebar-selection'

it('ranges follow visible order and a filtered host cannot be moved through a stale selection', () => {
  const makeEntry = (hostId: 'local' | 'ssh:test', name: string): BotSidebarSelectionEntry => {
    const bot = makeTestBot({ id: name })
    return {
      kind: 'bot',
      id: botSidebarEntryKey({ hostId, id: bot.id }),
      bot,
      home: makeFolderWorkspace({ id: name })
    }
  }
  const local = makeEntry('local', 'same')
  const remote = makeEntry('ssh:test', 'same')
  const last = makeEntry('local', 'last')
  const getScope = () => document.body
  const { result, rerender } = renderHook(
    ({ entries }) =>
      useBotSidebarSelection({
        entries,
        activeGroupId: null,
        activeWorkspaceId: null,
        getScope
      }),
    { initialProps: { entries: [local, remote, last] } }
  )
  act(() => {
    result.current
      .forEntry(local)
      .onSelectionGesture({ ctrlKey: false, metaKey: false, shiftKey: false })
  })
  act(() => {
    result.current
      .forEntry(last)
      .onSelectionGesture({ ctrlKey: false, metaKey: false, shiftKey: true })
  })
  expect(result.current.selectedEntries.map((e) => e.id)).toEqual([
    'local/same',
    'ssh:test/same',
    'local/last'
  ])
  rerender({ entries: [remote] })
  expect(result.current.selectedEntries.map((e) => e.id)).toEqual(['ssh:test/same'])
  let keys: readonly BotSidebarSelectionEntry[] = []
  act(() => {
    keys = result.current.forEntry(remote).onContextMenuSelect()
  })
  expect(keys.map((e) => e.id)).toEqual(['ssh:test/same'])
})
