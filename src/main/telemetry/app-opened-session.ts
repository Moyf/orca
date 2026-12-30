import type { EventProps } from '../../shared/telemetry/telemetry-event-classification'
import type { Store } from '../persistence/loading-store/store'
import { getCohortAtEmit } from './cohort-classifier'
import { flushPickerAccepts } from './picker-accept-rollup'
import { flushRemoteOutcomes } from './remote-outcome-rollup'
import { withAppOpenedSigningProvider } from './signing-provider'

type Track = <N extends 'app_opened' | 'native_chat_picker_accepts_daily'>(
  name: N,
  props: EventProps<N>
) => boolean

export function createAppOpenedSession(
  track: Track,
  getStore: () => Store | null,
  isShuttingDown: () => boolean
) {
  let tracked = false
  let consentEpoch = 0

  function reset(): void {
    tracked = false
    consentEpoch++
  }

  // Revocation invalidates pending signing reads even if sharing is enabled again.
  function beginConsentChange(optedIn: boolean): number {
    if (!optedIn) {
      consentEpoch++
    }
    return consentEpoch
  }

  function isCurrent(epoch: number): boolean {
    return epoch === consentEpoch && !isShuttingDown()
  }

  function enqueueOnce(): Promise<void> | void {
    if (tracked) {
      return
    }
    const epoch = consentEpoch
    return withAppOpenedSigningProvider((signingProps) => {
      if (isCurrent(epoch) && !tracked) {
        // Repo count zero identifies the pre-repo cohort.
        tracked = track('app_opened', { ...getCohortAtEmit(), ...signingProps })
        flushPickerAccepts(Date.now(), getStore(), track)
        flushRemoteOutcomes()
      }
    })
  }

  return { reset, beginConsentChange, isCurrent, enqueueOnce }
}
