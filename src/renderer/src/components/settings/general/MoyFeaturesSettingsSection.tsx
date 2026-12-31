import type React from 'react'
import { GitMerge, GitPullRequest, GitPullRequestClosed, GitPullRequestDraft } from 'lucide-react'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { matchesSettingsSearch } from '../search/settings-search'
import { SettingsGroup } from '../section-layout/SettingsGroup'

const PR_STATUS_CHECKED_ON = '2026-12-03'

const statusIcons = {
  draft: GitPullRequestDraft,
  open: GitPullRequest,
  merged: GitMerge,
  closed: GitPullRequestClosed
}

type PullRequest = {
  repo: 'stablyai/orca' | 'Moyf/orca'
  number: number
  status: keyof typeof statusIcons
}

type Feature = {
  title: string
  description: string
} & ({ track: 'local' } | { track: 'pr'; prs: [PullRequest, ...PullRequest[]] })

// Record only differences shipped in all-feats and refresh the PR snapshot when updating this list.
function getFeatures(t: Translate): Feature[] {
  return [
    {
      title: t('settings.moyFeatures.integrations.title', 'Jira and Linear visibility'),
      description: t(
        'settings.moyFeatures.integrations.description',
        'Hide unused integrations across settings, Tasks, and workspace menus.'
      ),
      track: 'pr',
      prs: [{ repo: 'stablyai/orca', number: 53852, status: 'draft' }]
    },
    {
      title: t('settings.moyFeatures.modelFavorites.title', 'Model favorites'),
      description: t(
        'settings.moyFeatures.modelFavorites.description',
        'Save and edit named model and reasoning presets at the top of the model picker.'
      ),
      track: 'pr',
      prs: [
        { repo: 'stablyai/orca', number: 43607, status: 'open' },
        { repo: 'Moyf/orca', number: 2, status: 'draft' }
      ]
    },
    {
      title: t('settings.moyFeatures.sideChat.title', 'Side Chat during a Codex reply'),
      description: t(
        'settings.moyFeatures.sideChat.description',
        'Open an independent Side Chat or use /btw while Codex is still replying, including during its first turn.'
      ),
      track: 'pr',
      prs: [
        { repo: 'stablyai/orca', number: 44260, status: 'open' },
        { repo: 'Moyf/orca', number: 4, status: 'draft' }
      ]
    },
    {
      title: t('settings.moyFeatures.hostAppearance.title', 'Sidebar host appearance'),
      description: t(
        'settings.moyFeatures.hostAppearance.description',
        'Customize each host’s alias, color, icon, and how they appear in the sidebar.'
      ),
      track: 'pr',
      prs: [
        { repo: 'stablyai/orca', number: 53232, status: 'open' },
        { repo: 'stablyai/orca', number: 54062, status: 'draft' }
      ]
    },
    {
      title: t('settings.moyFeatures.workspaceLabels.title', 'Shared workspace labels'),
      description: t(
        'settings.moyFeatures.workspaceLabels.description',
        'Apply labels across projects and jump from a workspace menu to manage names and colors.'
      ),
      track: 'pr',
      prs: [
        { repo: 'stablyai/orca', number: 43647, status: 'draft' },
        { repo: 'Moyf/orca', number: 3, status: 'draft' }
      ]
    },
    {
      title: t('settings.moyFeatures.botFolders.title', 'Bot folders'),
      description: t(
        'settings.moyFeatures.botFolders.description',
        'Organize bots and group chats in nested sidebar folders.'
      ),
      track: 'pr',
      prs: [{ repo: 'stablyai/orca', number: 51041, status: 'open' }]
    },
    {
      title: t('settings.moyFeatures.chatMarkdown.title', 'Chat Markdown and typography'),
      description: t(
        'settings.moyFeatures.chatMarkdown.description',
        'Render ==highlight== in chat and customize chat text through theme tokens.'
      ),
      track: 'local'
    }
  ]
}

export function MoyFeaturesSettingsSection({ query }: { query: string }): React.JSX.Element | null {
  const t = useTranslate()
  const title = t('settings.moyFeatures.title', "Moy's feats")
  const description = t(
    'settings.moyFeatures.description',
    'Features added by AllFeats. PR statuses checked on {{date}}.',
    { date: PR_STATUS_CHECKED_ON }
  )
  const features = getFeatures(t)
  const statusLabels = {
    draft: t('settings.moyFeatures.status.draft', 'Draft'),
    open: t('settings.moyFeatures.status.open', 'Open'),
    merged: t('settings.moyFeatures.status.merged', 'Merged'),
    closed: t('settings.moyFeatures.status.closed', 'Closed')
  }
  const visibleFeatures = matchesSettingsSearch(query, { title, description })
    ? features
    : features.filter((feature) => matchesSettingsSearch(query, feature))
  if (visibleFeatures.length === 0) {
    return null
  }

  return (
    <SettingsGroup id="moy-features" title={title} description={description}>
      {visibleFeatures.map((feature) => (
        <div key={feature.title} data-settings-row="" className="space-y-2 py-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-medium">{feature.title}</h4>
              <span className="rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                {feature.track === 'local'
                  ? t('settings.moyFeatures.local', 'Local')
                  : t('settings.moyFeatures.pr', 'PR')}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">{feature.description}</p>
          </div>
          {feature.track === 'pr' ? (
            <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
              {feature.prs.map(({ repo, number, status }) => {
                const Icon = statusIcons[status]
                const url = `https://github.com/${repo}/pull/${number}`
                return (
                  <li key={url} className="inline-flex flex-wrap items-center gap-x-1.5">
                    <a
                      href={url}
                      className="inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline focus-visible:underline"
                      onClick={(event) => {
                        event.preventDefault()
                        openAppHttpLink(url, { event })
                      }}
                    >
                      <Icon aria-hidden="true" className="size-3.5" />
                      {repo}#{number}
                    </a>
                    <span className="text-muted-foreground">{statusLabels[status]}</span>
                  </li>
                )
              })}
            </ul>
          ) : null}
        </div>
      ))}
    </SettingsGroup>
  )
}
