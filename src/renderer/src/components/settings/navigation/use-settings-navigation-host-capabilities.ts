import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import {
  isWindowsTerminalCapabilityHost,
  useWindowsTerminalCapabilities
} from '@/runtime/hosts/capabilities/windows-terminal-capabilities'
import { defaultScopeHost } from '@/runtime/hosts/selection/default-creation-host'
import { useWindowsTerminalCapabilityOwnerKey } from '../../../runtime/hosts/capabilities/useWindowsTerminalCapabilityOwnerKey'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { useMcpServersAvailable } from './use-mcp-servers-available'

type HostCapabilitiesInput = {
  settings: Pick<GlobalSettings, 'activeRuntimeEnvironmentId'> | null | undefined
  isWindows: boolean
  pickedHost?: RuntimeClientTarget
}

/** Host-scope capability flags the settings navigation reads: MCP servers on the default or
 *  picked host, and which Windows terminal capability host (local or the runtime target) applies. */
export function useSettingsNavigationHostCapabilities({
  settings,
  isWindows,
  pickedHost
}: HostCapabilitiesInput): {
  mcpServersAvailable: boolean
  isLocalWindowsHost: boolean
  isWindowsTerminalHost: boolean
} {
  const isWebClient = isWebClientLocation()
  const windowsTerminalCapabilityOwnerKey = useWindowsTerminalCapabilityOwnerKey(
    settings?.activeRuntimeEnvironmentId
  )
  // Why: navigation is shared with the palette, which has no host picker.
  const runtimeTarget = defaultScopeHost(settings)
  const mcpServersAvailable = useMcpServersAvailable(
    isWebClient ? { kind: 'local' } : runtimeTarget,
    isWebClient ? undefined : pickedHost
  )
  const capabilityLoadTarget = isWebClient ? { kind: 'local' as const } : runtimeTarget
  const windowsTerminalCapabilities = useWindowsTerminalCapabilities(
    isWindows || isWebClient || runtimeTarget.kind === 'environment',
    false,
    windowsTerminalCapabilityOwnerKey,
    capabilityLoadTarget
  )
  const isLocalWindowsHost = isWindowsTerminalCapabilityHost({
    isWindowsRenderer: isWindows,
    isWebClient,
    target: { kind: 'local' },
    hostPlatform:
      isWebClient || runtimeTarget.kind === 'local'
        ? windowsTerminalCapabilities.hostPlatform
        : null
  })
  const isWindowsTerminalHost = isWindowsTerminalCapabilityHost({
    isWindowsRenderer: isWindows,
    isWebClient,
    target: runtimeTarget,
    hostPlatform: windowsTerminalCapabilities.hostPlatform
  })
  return { mcpServersAvailable, isLocalWindowsHost, isWindowsTerminalHost }
}
