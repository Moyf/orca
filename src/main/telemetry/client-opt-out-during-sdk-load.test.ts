import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { gunzipSync } from 'node:zlib'
import { getDefaultSettings } from '../../shared/orca-profiles/constants'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import type { Store } from '../persistence/loading-store/store'

const sdk = vi.hoisted(() => ({ load: Promise.withResolvers<void>() }))
const sentEvents: string[] = []

vi.mock('posthog-node', async (importOriginal) => {
  await sdk.load.promise
  return importOriginal()
})

vi.mock('../../shared/app-lifecycle/app-environment', () => ({
  getAppEnvironment: () => ({ getVersion: () => '1.5.0' }),
  hasAppEnvironment: () => true
}))

vi.mock('../network/http-client', () => ({
  getMainHttpClient: () => ({
    fetch: async (_url: string, options: RequestInit) => {
      const body = Buffer.from(await new Response(options.body).arrayBuffer())
      const json = body[0] === 0x1f ? gunzipSync(body) : body
      const { batch }: { batch: { event: string }[] } = JSON.parse(json.toString())
      sentEvents.push(...batch.map(({ event }) => event))
      return new Response('{}', { status: 200 })
    }
  })
}))

function makeStore(): Store {
  let settings: GlobalSettings = {
    ...getDefaultSettings('/home'),
    telemetry: {
      optedIn: true,
      installId: '11111111-1111-4111-8111-111111111111',
      existedBeforeTelemetryRelease: false
    }
  }
  const stub: Pick<Store, 'getActivityBarPosition' | 'getSettings' | 'updateSettings'> = {
    getActivityBarPosition: () => 'side',
    getSettings: () => settings,
    updateSettings: (patch: Partial<GlobalSettings>) => {
      settings = { ...settings, ...patch }
      return settings
    }
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: stub implements the Store methods used by the client.
  return stub as unknown as Store
}

beforeEach(() => {
  vi.resetModules()
  sdk.load = Promise.withResolvers<void>()
  sentEvents.length = 0
  for (const envVar of [
    'DO_NOT_TRACK',
    'ORCA_TELEMETRY_DISABLED',
    'CI',
    'GITHUB_ACTIONS',
    'GITLAB_CI',
    'CIRCLECI',
    'TRAVIS',
    'BUILDKITE',
    'JENKINS_URL',
    'TEAMCITY_VERSION'
  ]) {
    vi.stubEnv(envVar, '')
  }
  vi.stubGlobal('ORCA_BUILD_IDENTITY', 'stable')
  vi.stubGlobal('ORCA_POSTHOG_WRITE_KEY', 'phc_test_write_key')
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('sends nothing tracked after an opt-out that is still waiting for the SDK to load', async () => {
  const { initTelemetry, isTelemetryEnabled, setOptIn, shutdownTelemetry, track } =
    await import('./client')
  const store = makeStore()
  initTelemetry(store, () => {})
  expect(track('app_opened', {})).toBe(true)

  const optOut = setOptIn('settings', false)
  expect(isTelemetryEnabled()).toBe(false)
  expect(track('telemetry_opted_in', { via: 'settings' })).toBe(false)
  sdk.load.resolve()
  await optOut
  expect(store.getSettings().telemetry?.optedIn).toBe(false)

  await setOptIn('settings', true)
  expect(isTelemetryEnabled()).toBe(true)
  await shutdownTelemetry()
  expect(sentEvents).toEqual([
    'app_opened',
    'telemetry_opted_out',
    'app_opened',
    'telemetry_opted_in'
  ])
})

it.each(['opt-out', 'shutdown'] as const)(
  'does not send a delayed opt-in after %s while signing metadata loads',
  async (boundary) => {
    const signing = await import('./signing-provider')
    const { initTelemetry, setOptIn, shutdownTelemetry } = await import('./client')
    const started = Promise.withResolvers<void>()
    const marker = Promise.withResolvers<void>()
    vi.spyOn(signing, 'withAppOpenedSigningProvider').mockImplementationOnce(async (emit) => {
      started.resolve()
      await marker.promise
      emit({ signing_provider: 'unsigned' })
    })
    sdk.load.resolve()
    initTelemetry(makeStore(), () => {})
    const enabling = setOptIn('settings', true)
    await started.promise
    if (boundary === 'shutdown') {
      await shutdownTelemetry()
    } else {
      await setOptIn('settings', false)
    }
    marker.resolve()
    await enabling
    if (boundary === 'opt-out') {
      await shutdownTelemetry()
    }
    expect(sentEvents).toEqual(boundary === 'opt-out' ? ['telemetry_opted_out'] : [])
  }
)
