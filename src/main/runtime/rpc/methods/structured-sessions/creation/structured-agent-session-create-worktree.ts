import type {
  AgentSessionAttachResult,
  AgentSessionMutationEnvelope,
  AgentSessionMutationResult
} from '../../../../../../shared/agent-session/agent-session-wire'
import type { StructuredAgentSessionFirstMessage } from '../../../../../../shared/agent-session/lifecycle/operations/structured-agent-session-create'
import type { StructuredAgentId } from '../../../../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle'
import type { StructuredAgentSessionHost } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-host'
import type { StructuredAgentSessionCaller } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-host-types'
import type { OrcaRuntimeService } from '../../../../orca-runtime'
import { assertAgentPromptRequestActive } from '../../../../terminal/input/agent-prompt-signals'
import {
  commitStructuredAgentSessionCreate,
  prepareStructuredAgentSessionCreateForWorktree,
  structuredAgentSessionCreateIntentFingerprint
} from './structured-agent-session-create'
import { resolveUncommittedStructuredCreate } from './structured-agent-session-precommit-refusal'

export async function createStructuredAgentSessionForWorktree(args: {
  runtime: OrcaRuntimeService
  ensureHost: () => Promise<StructuredAgentSessionHost>
  caller: StructuredAgentSessionCaller
  envelope: AgentSessionMutationEnvelope
  worktree: string
  agent: StructuredAgentId
  activate: boolean
  optionsMode?: 'replace-model-selection'
  options?: Readonly<Record<string, string>>
  tabId?: string
  atRest?: true
  publishTab?: false
  firstMessage?: StructuredAgentSessionFirstMessage
  signal?: AbortSignal
  userConversationName?: string
  beforeFirstMessage?: () => void | Promise<void>
  beforeDelivery?: () => boolean
}): Promise<AgentSessionMutationResult<AgentSessionAttachResult>> {
  const envelope = args.atRest
    ? { ...args.envelope, payloadFingerprint: structuredAgentSessionCreateIntentFingerprint(args) }
    : args.envelope
  const { signal, beforeDelivery } = args
  const deliverable = signal
    ? () => !signal.aborted && (beforeDelivery?.() ?? true)
    : beforeDelivery
  const prepared = await resolveUncommittedStructuredCreate(
    () =>
      prepareStructuredAgentSessionCreateForWorktree({
        ...args,
        envelope,
        ...(deliverable ? { beforeDelivery: deliverable } : {})
      }),
    args.agent
  )
  if ('refusal' in prepared) {
    return { ok: false, refusal: prepared.refusal }
  }
  assertAgentPromptRequestActive(args.signal)
  return commitStructuredAgentSessionCreate({
    runtime: args.runtime,
    caller: args.caller,
    prepared: args.publishTab === false ? { ...prepared, tab: null } : prepared,
    activate: args.activate
  })
}
