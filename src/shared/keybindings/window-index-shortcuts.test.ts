import { expect, it } from 'vitest'
import { resolveWindowShortcutAction } from './window-shortcut-policy'

it('routes a configured Bot range without taking over Workspace or Tab ranges', () => {
  const digit = { type: 'keyDown', key: '4', code: 'Digit4' }
  const botChord = { ...digit, control: true, shift: true }
  expect(resolveWindowShortcutAction(botChord, 'win32')).toBeNull()
  expect(
    resolveWindowShortcutAction(botChord, 'win32', { 'bot.selectByIndex': ['Mod+Shift+1'] })
  ).toEqual({ type: 'jumpToBotIndex', index: 3 })
  expect(
    resolveWindowShortcutAction({ ...digit, control: true }, 'win32', {
      'bot.selectByIndex': ['Mod+1']
    })
  ).toEqual({ type: 'jumpToWorktreeIndex', index: 3 })
  expect(
    resolveWindowShortcutAction({ ...digit, alt: true }, 'win32', {
      'bot.selectByIndex': ['Alt+1']
    })
  ).toEqual({ type: 'jumpToTabIndex', index: 3 })
})
