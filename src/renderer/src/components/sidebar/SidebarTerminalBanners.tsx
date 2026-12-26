import { isPairedWebClientWindow } from '@/app-shell/chrome/desktop-window-chrome'
import { SeveredTerminalDaemonBanner } from '../maintenance/terminal-daemon/SeveredTerminalDaemonBanner'
import { StalledTerminalDaemonBanner } from '../maintenance/terminal-daemon/StalledTerminalDaemonBanner'

export function SidebarTerminalBanners(): React.JSX.Element | null {
  if (isPairedWebClientWindow()) {
    return null
  }
  return (
    <>
      <SeveredTerminalDaemonBanner />
      <StalledTerminalDaemonBanner />
    </>
  )
}
