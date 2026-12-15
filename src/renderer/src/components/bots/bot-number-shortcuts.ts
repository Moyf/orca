import { isModalBackdropShown } from '@/lib/overlay-interaction/visible-overlay'
import { useAppStore } from '@/store'
import { shortcutPlatform } from '@/app-shell/chrome/app-window-chrome'
import { isBotWindow, isTabWindow } from '@/lib/workspace/ownership/window-ownership-identity'
import { resolveIndexShortcut } from '../../../../shared/keybindings/window-index-shortcuts'
import type {
  KeybindingMatchOptions,
  KeybindingOverrides
} from '../../../../shared/keybindings/types'
import type { WindowShortcutInput } from '../../../../shared/keybindings/window-shortcut-policy'

type JumpToBot = (index: number) => void

// Module state is local to each window's renderer. An empty search still owns the shortcut.
const targets: { list?: JumpToBot; search?: JumpToBot } = {}

export function setBotNumberShortcutTarget(
  slot: keyof typeof targets,
  jump: JumpToBot
): () => void {
  targets[slot] = jump
  return () => {
    if (targets[slot] === jump) {
      delete targets[slot]
    }
  }
}

export function activateBotNumberShortcut(index: number): void {
  const { activeModal, activeView } = useAppStore.getState()
  if (activeView === 'settings' || activeModal === 'worktree-palette' || isModalBackdropShown()) {
    return
  }
  const jump = targets.search ?? targets.list
  jump?.(index)
}

// Secondary windows route local keydowns in the renderer; browser guests still send IPC.
export function dispatchSecondaryBotShortcut(
  input: WindowShortcutInput & { preventDefault: () => void },
  keybindings: KeybindingOverrides | undefined,
  options: KeybindingMatchOptions,
  notifyTerminalCapture: (actionId: 'bot.selectByIndex') => void
): boolean {
  if (
    !keybindings?.['bot.selectByIndex']?.length ||
    (!isBotWindow() && !isTabWindow()) ||
    !(targets.search ?? targets.list)
  ) {
    return false
  }
  const action = resolveIndexShortcut(input, shortcutPlatform, keybindings, options)
  if (action?.type !== 'jumpToBotIndex') {
    return false
  }
  input.preventDefault()
  notifyTerminalCapture('bot.selectByIndex')
  activateBotNumberShortcut(action.index)
  return true
}
