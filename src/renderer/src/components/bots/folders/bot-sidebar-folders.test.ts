import { folderLayoutHere, snapshotPartialOrder } from './bot-folder-partial-view'
import { foldedPath, placeGroup, forgetGroup, groupPath, toggleGroup } from '../bot-folder-groups'
import { importFolders } from '../import-af-bot-folders'
import { expect, it } from 'vitest'
import {
  arrangeFolders,
  reorderFolder,
  deleteBotFolder,
  moveToFolder,
  readFolderLayout
} from './bot-sidebar-folders'

it('keeps a disconnected host’s placement through a partial roster move and reload', () => {
  const saved = readFolderLayout(
    JSON.stringify({
      folders: [
        { id: 'work', name: 'Work', icon: 'Box', folded: true, keys: ['peer/a', 'local/a'] },
        { id: 'home', name: 'Home', icon: 'Star', folded: false, keys: ['local/b', 'local/c'] }
      ],
      loose: []
    })
  )
  const moved = moveToFolder(saved, ['local/a', 'local/b'], { folder: 'home' })
  const restored = readFolderLayout(JSON.stringify(moved))
  const roster = ['local/a', 'peer/a', 'local/b', 'local/c'].map((id) => ({ id }))
  const { rows } = arrangeFolders(roster, restored, true)
  expect(rows.map((row) => row.id)).toEqual([
    'folder:work',
    'folder:home',
    'local/b',
    'local/c',
    'local/a'
  ])
  expect(restored.folders[0]?.keys).toEqual(['peer/a'])
})

it('restores legacy and custom folder marks without loading external images', () => {
  const icons = [
    'Telescope',
    { type: 'letters', text: 'PD' },
    { type: 'emoji', emoji: '🚀' },
    { type: 'image', source: 'github', src: 'https://github.com/example.png' }
  ]
  const folders = icons.map((icon, i) => ({
    id: String(i),
    name: String(i),
    icon,
    keys: [],
    color: '#f90'
  }))
  const restored = readFolderLayout(JSON.stringify({ folders, loose: [] }))
  expect(restored.folders.map((f) => f.icon)).toEqual([
    'Telescope',
    { type: 'letters', text: 'PD' },
    { type: 'emoji', emoji: '🚀' },
    'Layers'
  ])
  expect(restored.folders[1]?.color).toBe('#ff9900')
})

it('keeps manual top-level order editable after deleting the last folder and reloading', () => {
  const ids = ['a', 'b', 'c']
  const entries = ids.map((id) => ({ id }))
  const layout = {
    folders: [{ id: 'work', name: 'Work', icon: 'Box', folded: false, keys: [] }],
    loose: []
  }
  const moved = moveToFolder(layout, ['c'], { folder: null, relativeTo: 'a' }, ids)
  const restored = readFolderLayout(JSON.stringify(deleteBotFolder(moved, 'work')))
  expect(arrangeFolders(entries, restored, true).visible.map((e) => e.id)).toEqual(['c', 'a', 'b'])
  const next = moveToFolder(restored, ['b'], { folder: null, relativeTo: 'a' }, ids)
  expect(arrangeFolders(entries, next, true).visible.map((e) => e.id)).toEqual(['c', 'b', 'a'])
})

it('does not refile a bot when another window has moved its drop target', () => {
  const layout = readFolderLayout(
    JSON.stringify({
      folders: [
        { id: 'work', name: 'Work', keys: ['local/a'] },
        { id: 'home', name: 'Home', keys: ['peer/b'] }
      ]
    })
  )
  const moved = moveToFolder(layout, ['peer/b'], { folder: 'work' })
  const stale = moveToFolder(moved, ['local/a'], { folder: 'home', relativeTo: 'peer/b' })
  expect(stale.folders.map((f) => f.keys)).toEqual([['local/a', 'peer/b'], []])
})

it('keeps following host order after a drop that did not change the order', () => {
  const layout = readFolderLayout('{"folders":[{"id":"work","name":"Work","keys":[]}]}')
  const dropped = moveToFolder(layout, ['a'], { folder: null, relativeTo: 'b' }, ['a', 'b'])
  const restored = readFolderLayout(JSON.stringify(deleteBotFolder(dropped, 'work')))
  const { visible } = arrangeFolders([{ id: 'b' }, { id: 'a' }], restored, true)
  expect(visible.map((entry) => entry.id)).toEqual(['b', 'a'])
})

it('imports nested AF folders once without stealing official or offline placements', () => {
  const old = {
    folders: [
      { id: 'a', name: 'Outer' },
      { id: 'b', name: 'Inner', parentId: 'a' }
    ],
    placements: { 'peer/x': 'b', 'local/x': 'b', 'local/group': 'b', 'local/y': 'b' }
  }
  const initial = readFolderLayout(
    '{"folders":[{"id":"a","name":"Official","keys":["local/x"]}],"loose":["local/y"]}'
  )
  const migrated = importFolders(initial, old, ['bot-folder:a', 'bot-folder:b'])
  const restored = readFolderLayout(JSON.stringify(migrated))
  expect(restored.folders.map((f) => [f.id, f.parentId, f.keys])).toEqual([
    ['a', undefined, ['local/x']],
    ['af-a', undefined, []],
    ['b', 'af-a', ['peer/x', 'local/group']]
  ])
  expect(restored.loose).toEqual(['local/y'])
  expect([...foldedPath(restored, 'local/group')]).toEqual(['b', 'af-a'])
  const entries = [
    { id: 'local/group', kind: 'group' },
    { id: 'local/x', kind: 'bot' }
  ]
  const grouped = arrangeFolders(entries, restored, true)
  expect(grouped.visible.map((e) => e.id)).toEqual(['local/x'])
  expect(grouped.all.map((e) => e.id)).toEqual(['local/x', 'local/group'])
  const promoted = deleteBotFolder(restored, 'af-a')
  expect(promoted.folders[1]?.parentId).toBeUndefined()
  const empty = readFolderLayout(
    JSON.stringify(deleteBotFolder(deleteBotFolder(promoted, 'a'), 'b'))
  )
  expect(importFolders(empty, old, []).folders).toEqual([])
  expect(arrangeFolders(entries, empty, true).visible).toHaveLength(2)
  expect(reorderFolder(restored, 'af-a', 'b')).toBe(restored)
})

it('uses host order until a manual nested drop and keeps the offline keys', () => {
  const saved = importFolders(
    readFolderLayout(null),
    {
      folders: [
        { id: 'a', name: 'A' },
        { id: 'b', name: 'B', parentId: 'a' }
      ],
      placements: { 'local/z': 'b', 'peer/z': 'b', 'local/y': 'b', 'local/x': 'b' }
    },
    []
  )
  const ids = ['local/x', 'local/y', 'local/z']
  const entries = ids.map((id) => ({ id }))
  expect(arrangeFolders(entries, saved, true).visible.map((e) => e.id)).toEqual(ids)
  const moved = moveToFolder(saved, ['local/z'], { folder: 'b', relativeTo: 'local/y' }, ids)
  const restored = readFolderLayout(JSON.stringify(moved))
  expect(restored.folders[1]?.keys).toEqual(['local/x', 'local/z', 'local/y', 'peer/z'])
  expect(arrangeFolders(entries, restored, true).visible.map((e) => e.id)).toEqual([
    'local/x',
    'local/z',
    'local/y'
  ])
  expect(arrangeFolders(entries, restored, false).visible.map((e) => e.id)).toEqual(ids)
})

it('repairs cycles and missing parents without hiding a subtree', () => {
  const layout = importFolders(
    readFolderLayout(null),
    {
      folders: [
        { id: 'a', name: 'A', parentId: 'b' },
        { id: 'b', name: 'B', parentId: 'a' },
        { id: 'c', name: 'C', parentId: 'gone' }
      ]
    },
    []
  )
  expect(arrangeFolders([], layout, true).rows.map((r) => r.id)).toEqual([
    'folder:a',
    'folder:b',
    'folder:c'
  ])
})

it('keeps legacy group links through migration, offline filtering and a nested reveal', () => {
  const old = {
    folders: [
      { id: 'work', name: 'Work' },
      { id: 'sub', parentId: 'work', name: 'Sub' }
    ],
    placements: { 'local/a': 'sub', 'local/root': null, 'peer/a': 'work' },
    groupParents: {
      'local/b': 'local/a',
      'local/c': 'local/b',
      'peer/b': 'peer/a',
      'local/root': 'local/a',
      'local/owned': 'local/a'
    }
  }
  const raw = JSON.stringify(old)
  const official = readFolderLayout(
    '{"folders":[{"id":"native","name":"Work","keys":["local/owned"]}]}'
  )
  const migrated = importFolders(official, old, ['bot-group:local/b', 'bot-folder:work'])
  const layout = readFolderLayout(JSON.stringify(migrated))
  expect(importFolders(layout, old, [])).toBe(layout)
  expect(JSON.stringify(old)).toBe(raw)
  expect(groupPath(layout, 'local/c')).toEqual(['local/c', 'local/b', 'local/a'])
  expect([...foldedPath(layout, 'local/a')]).toEqual(['work'])
  const entries = ['local/c', 'local/b', 'local/a', 'peer/b', 'local/root', 'local/owned'].map(
    (id) => ({ kind: 'group', id, name: 'Same' })
  )
  const offline = arrangeFolders(entries, layout, true)
  expect(offline.visible.map((e) => e.id)).toEqual(['peer/b', 'local/root', 'local/owned'])
  expect(offline.all.map((e) => e.id)).toEqual([
    'peer/b',
    'local/root',
    'local/owned',
    'local/a',
    'local/b',
    'local/c'
  ])
  const online = [...entries, { kind: 'group', id: 'peer/a', name: 'Same' }]
  const opened = { ...layout, folders: layout.folders.map((f) => ({ ...f, folded: false })) }
  const grouped = arrangeFolders(online, opened, true)
  expect(grouped.visible.map((e) => e.id)).toEqual([
    'local/root',
    'local/owned',
    'peer/a',
    'peer/b',
    'local/a',
    'local/b'
  ])
  expect(grouped.depths.get('local/c')).toBe(4)
  const unfolded = toggleGroup(opened, 'local/b')
  expect(arrangeFolders(online, unfolded, true).visible.at(-1)?.id).toBe('local/c')
  const promoted = forgetGroup(unfolded, 'local/b')
  expect(groupPath(promoted, 'local/c')).toEqual(['local/c', 'local/a'])
  expect(groupPath(unfolded, 'peer/b')).toEqual(['peer/b', 'peer/a'])
})

it('upgrades group-only and already migrated profiles without resurrecting explicitly moved rooms', () => {
  const old = {
    folders: [],
    groupParents: { 'host/child': 'host/parent', 'host/grandchild': 'host/child' }
  }
  for (const raw of [null, '{"migratedAF":true,"folders":[],"loose":[]}']) {
    const layout = importFolders(readFolderLayout(raw), old, [])
    expect(groupPath(layout, 'host/grandchild')).toEqual([
      'host/grandchild',
      'host/child',
      'host/parent'
    ])
    const moved = moveToFolder(layout, ['host/child'], { folder: null })
    const restored = importFolders(readFolderLayout(JSON.stringify(moved)), old, [])
    expect(groupPath(restored, 'host/grandchild')).toEqual(['host/grandchild', 'host/child'])
  }
})

it('moves a room without changing its descendants and rejects a cycle atomically', () => {
  const layout = readFolderLayout(
    JSON.stringify({
      folders: [{ id: 'f', name: 'A', keys: ['peer/a', 'local/a'] }],
      groupParents: { 'local/b': 'local/a' },
      foldedGroups: ['local/c']
    })
  )
  expect(placeGroup(layout, 'local/a', 'local/b')).toBe(layout)
  const moved = placeGroup(layout, 'local/a', 'local/c')
  expect(moved.folders[0]?.keys).toEqual(['peer/a'])
  expect(moved.foldedGroups).toEqual([])
  expect(groupPath(moved, 'local/b')).toEqual(['local/b', 'local/a', 'local/c'])
  expect(forgetGroup(layout, 'local/a').folders[0]?.keys).toEqual(['peer/a'])
})

it('keeps explicit root separate from automatic group placement across AF import and reload', () => {
  const legacy = {
    placements: { 'local/child': null },
    groupParents: { 'local/child': 'local/parent', 'peer/child': 'peer/parent' }
  }
  const saved = importFolders(readFolderLayout(null), legacy, [])
  const restored = readFolderLayout(JSON.stringify(saved))
  expect(groupPath(restored, 'local/child')).toEqual(['local/child'])
  expect(groupPath(restored, 'peer/child')).toEqual(['peer/child', 'peer/parent'])
  expect(restored.groupParents).toEqual(legacy.groupParents)
  const automatic = readFolderLayout(JSON.stringify({ ...restored, explicitRoot: [] }))
  expect(groupPath(importFolders(automatic, legacy, []), 'local/child')).toEqual([
    'local/child',
    'local/parent'
  ])
})

it('keeps automatic membership separate from persisted folder and group placements', () => {
  const layout = importFolders(
    readFolderLayout(null),
    {
      folders: [{ id: 'work', name: 'Work', parentId: null }],
      placements: { 'local/parent': 'work', 'peer/a': null },
      groupParents: { 'local/room': 'local/parent' }
    },
    ['bot-group:local/room']
  )
  const entries = [
    { kind: 'group', id: 'local/parent' },
    { kind: 'group', id: 'local/room' },
    { kind: 'bot', id: 'local/a' },
    { kind: 'bot', id: 'peer/a' }
  ]
  const memberships = new Map([
    ['local/a', ['local/missing', 'local/room']],
    ['peer/a', ['local/room']]
  ])
  const result = arrangeFolders(entries, layout, true, memberships)
  expect(result.visible.map((entry) => entry.id)).toEqual(['peer/a', 'local/parent', 'local/room'])
  expect(result.depths.get('local/a')).toBe(3)
  expect(readFolderLayout(JSON.stringify(layout)).groupParents).toEqual({
    'local/room': 'local/parent'
  })
})

it('keeps nested folders and group links while moving a folder across a loose bot', () => {
  const layout = readFolderLayout(
    JSON.stringify({
      folders: [
        { id: 'a', name: 'A', keys: [] },
        { id: 'b', name: 'B', parentId: 'a', keys: ['local/parent'] },
        { id: 'c', name: 'C', keys: [] }
      ],
      groupParents: { 'local/child': 'local/parent' }
    })
  )
  const moved = reorderFolder(layout, 'folder:a', 'local/bot', true, ['local/bot'])
  const saved = readFolderLayout(JSON.stringify(moved))
  const rows = arrangeFolders(
    [
      { id: 'local/bot', kind: 'bot' },
      { id: 'local/parent', kind: 'group' },
      { id: 'local/child', kind: 'group' }
    ],
    saved,
    true
  )
  expect(rows.rootIds).toEqual(['folder:c', 'local/bot', 'folder:a'])
  expect(rows.rows.map((r) => r.id)).toEqual([
    'folder:c',
    'local/bot',
    'folder:a',
    'folder:b',
    'local/parent',
    'local/child'
  ])
  expect(rows.depths.get('local/child')).toBe(3)
})

it('keeps hidden descendants and group ancestry after saving the order of a partial window', () => {
  const layout = readFolderLayout(
    JSON.stringify({
      migratedAF: true,
      folders: [
        { id: 'a', name: 'A', keys: [] },
        { id: 'b', name: 'B', parentId: 'a', keys: ['local/parent', 'peer/offline'] },
        { id: 'c', name: 'C', keys: ['local/other'] },
        { id: 'd', name: 'D', parentId: 'c', keys: ['peer/hidden'] }
      ],
      groupParents: { 'local/child': 'local/parent' }
    })
  )
  const here = folderLayoutHere(layout, [{ id: 'local/parent' }], new Set(['bot-folder:a']))
  expect(here.folders.map((f) => [f.id, f.folded])).toEqual([
    ['a', true],
    ['b', false]
  ])
  const moved = snapshotPartialOrder(layout, ['folder:c', 'folder:a'], ['local/child'])
  const saved = readFolderLayout(JSON.stringify(moved))
  expect(saved.folders.map((f) => [f.id, f.parentId, f.keys])).toEqual([
    ['c', undefined, ['local/other']],
    ['b', 'a', ['local/parent', 'peer/offline']],
    ['a', undefined, []],
    ['d', 'c', ['peer/hidden']]
  ])
  expect(groupPath(saved, 'local/child')).toEqual(['local/child', 'local/parent'])
  expect(saved.migratedAF).toBe(true)
})
