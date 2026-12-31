import { expect, it, vi } from 'vitest'
import type { BotChangeScope } from '#shared/bots/core/bot-change-scope'
import { BotChangeNotices } from './core/bot-change-notices'

it('coalesces folder changes even after the last local bot leaves', () => {
  vi.useFakeTimers()
  try {
    const sent: BotChangeScope[] = []
    let local = true
    const notices = new BotChangeNotices({
      emit: (scope) => sent.push(scope),
      hasBots: () => local
    })
    notices.changed({ kinds: ['bot'] })
    notices.foldersChanged()
    vi.advanceTimersToNextTimer()
    expect(sent).toEqual([{ kinds: ['bot'] }])

    local = false
    notices.changed({ kinds: ['chats'] })
    notices.foldersChanged()
    vi.runAllTimers()
    expect(sent).toEqual([{ kinds: ['bot'] }, { kinds: ['bot'] }])
  } finally {
    vi.useRealTimers()
  }
})
