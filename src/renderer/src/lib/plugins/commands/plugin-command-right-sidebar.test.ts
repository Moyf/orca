import { expect, it } from 'vitest'
import { isPluginCommandUnavailableRightSidebarAlias } from './plugin-command-right-sidebar'

const sidebarToggle = { handler: { type: 'built-in', action: 'sidebar.right.toggle' } } as const

it('hides a right-sidebar toggle status item while its target sidebar cannot appear', () => {
  for (const view of [
    'settings',
    'tasks',
    'activity',
    'automations',
    'space',
    'skills',
    'artifacts',
    'mobile',
    'plugins'
  ] as const) {
    expect(isPluginCommandUnavailableRightSidebarAlias(sidebarToggle, view)).toBe(true)
  }
})

it('keeps the workspace button and does not hide other plugin commands', () => {
  expect(isPluginCommandUnavailableRightSidebarAlias(sidebarToggle, 'terminal')).toBe(false)
  expect(
    isPluginCommandUnavailableRightSidebarAlias({ handler: { type: 'worker' } }, 'settings')
  ).toBe(false)
  expect(
    isPluginCommandUnavailableRightSidebarAlias(
      { handler: { type: 'built-in', action: 'sidebar.left.toggle' } },
      'settings'
    )
  ).toBe(false)
})
