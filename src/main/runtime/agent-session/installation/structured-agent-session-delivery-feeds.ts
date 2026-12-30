import { writeStructuredAgentSessionOrcaNote } from '../../../native-chat/agent-session-wire/structured-agent-session-orca-note'
import { subscribeTurnContextFeeds } from './structured-agent-session-turn-context-feeds'
import type { StructuredAgentSessionHost } from '../../../native-chat/agent-session-wire/host/structured-agent-session-host'
import type { OpenedAgentSessionRecordStore } from '../records/agent-session-record-store-slot'
import type { StructuredAgentSessionRuntimeDeps } from './structured-agent-session-runtime-contract'

export function subscribeSessionDeliveryFeeds(
  host: StructuredAgentSessionHost,
  store: OpenedAgentSessionRecordStore['store'],
  deps: StructuredAgentSessionRuntimeDeps
): void {
  if (deps.attentionDelivery) {
    const delivery = deps.attentionDelivery
    host.subscribeTurnCompletions({
      id: 'host-attention-delivery',
      userNotifications: true,
      includePrompts: true,
      emit: (event) => {
        if (event.type === 'end') {
          return
        }
        const sessionId =
          event.type === 'prompt' ? event.prompt.sessionId : event.completion.sessionId
        delivery.deliver(event, host.readStatusSummary(sessionId))
      },
      onState: delivery.reconcile,
      onClosed: delivery.forget
    })
  }
  subscribeTurnContextFeeds(
    host,
    deps.turnContext,
    (sessionId, clientMessageId, body) =>
      writeStructuredAgentSessionOrcaNote(host, sessionId, clientMessageId, body),
    (sessionId, keys) =>
      void store.updateRecord(sessionId, { kind: 'bot-context-keys', keys }).catch(() => {})
  )
}
