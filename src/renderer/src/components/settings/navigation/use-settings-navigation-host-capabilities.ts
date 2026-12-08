import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { useMcpServersAvailable } from './use-mcp-servers-available'
import { useSettingsNavigationWindowsHost } from './use-settings-navigation-windows-host'

type HostCapabilitiesInput = {
  defaultHost: RuntimeClientTarget
  isWindows: boolean
  pickedHost?: RuntimeClientTarget
  windowsTerminalCapabilityOwnerKey: string
}

/** Host-scope capability flags the settings navigation reads: MCP servers on the default or
 *  picked host, and which Windows terminal capability host (local or the runtime target) applies. */
export function useSettingsNavigationHostCapabilities({
  defaultHost,
  isWindows,
  pickedHost,
  windowsTerminalCapabilityOwnerKey
}: HostCapabilitiesInput): {
  mcpServersAvailable: boolean
  isLocalWindowsHost: boolean
  isWindowsTerminalHost: boolean
} {
  const isWebClient = isWebClientLocation()
  const runtimeTarget = pickedHost ?? defaultHost
  const mcpServersAvailable = useMcpServersAvailable(
    isWebClient ? { kind: 'local' } : defaultHost,
    isWebClient ? undefined : pickedHost
  )
  const { isLocalWindowsHost, isWindowsTerminalHost } = useSettingsNavigationWindowsHost({
    isWindows,
    isWebClient,
    runtimeTarget,
    windowsTerminalCapabilityOwnerKey
  })
  return { mcpServersAvailable, isLocalWindowsHost, isWindowsTerminalHost }
}
