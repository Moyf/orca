import React, { useRef } from 'react'
import type { ActiveRightSidebarTab } from '../../../../../shared/ui-chrome/ui-chrome-types'
import type { CheckStatus as CoarseCheckStatus } from '../../../../../shared/github/pull-requests/pull-request-types'
import { useTranslate } from '@/i18n/use-translate'
import type { useSharedBotPendingBot } from '@/lib/shared-bot-pending-open'
import { RightSidebarPendingBotChats } from '../RightSidebarPendingBotChats'
import type { ActivityBarItem } from '../activity-bar/activity-bar-buttons'
import { RightSidebarPanelContent } from '../right-sidebar-panel-content'
import {
  RetainedPluginPanelHost,
  useRetainedPluginPanelHosts
} from '../plugin-panels/RetainedPluginPanels'
import { RightSidebarGutterResizeProvider } from './right-sidebar-gutter-resize'
import { RightSidebarSecondaryHeader } from './right-sidebar-secondary-header'
import { RightSidebarSplitResizeHandle } from './right-sidebar-split-resize-handle'
import { RightSidebarSplitDropZones } from './right-sidebar-split-drop-zones'

type CheckStatus = CoarseCheckStatus | 'cancelled'
type GutterResizeValue = React.ComponentProps<typeof RightSidebarGutterResizeProvider>['value']

export function RightSidebarSplitBody({
  isSplit,
  canSplit,
  rightSidebarOpen,
  splitRatio,
  onSplitRatioChange,
  effectiveTab,
  tabTitle,
  secondaryEffectiveTab,
  secondaryTabTitle,
  shownPluginPanel,
  shownSecondaryPluginPanel,
  creatingWorktree,
  pendingBot,
  gutterResize,
  focusVaultSearch,
  onVaultSearchFocusHandled,
  visibleItems,
  checksStatus,
  onSelectSecondaryTab,
  onSwap,
  onCloseSplit,
  activeDragTab
}: {
  isSplit: boolean
  canSplit: boolean
  rightSidebarOpen: boolean
  splitRatio: number
  onSplitRatioChange: (ratio: number) => void
  effectiveTab: ActiveRightSidebarTab
  tabTitle: string | undefined
  secondaryEffectiveTab: ActiveRightSidebarTab | null
  secondaryTabTitle: string | undefined
  shownPluginPanel: string | null
  shownSecondaryPluginPanel: string | null
  creatingWorktree: boolean
  pendingBot: ReturnType<typeof useSharedBotPendingBot>
  gutterResize: GutterResizeValue
  focusVaultSearch: boolean
  onVaultSearchFocusHandled: () => void
  visibleItems: ActivityBarItem[]
  checksStatus: CheckStatus | null
  onSelectSecondaryTab: (tab: ActiveRightSidebarTab) => void
  onSwap: () => void
  onCloseSplit: () => void
  activeDragTab: ActiveRightSidebarTab | null
}): React.JSX.Element {
  const t = useTranslate()
  const splitContainerRef = useRef<HTMLDivElement | null>(null)
  const pluginHosts = useRetainedPluginPanelHosts({
    primaryShownTabKey: shownPluginPanel,
    secondaryShownTabKey: shownSecondaryPluginPanel
  })
  const primaryContent = rightSidebarOpen ? (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden scrollbar-sleek-parent">
      {pendingBot ? (
        <RightSidebarPendingBotChats bot={pendingBot} />
      ) : creatingWorktree ? (
        <div className="flex flex-1 items-center justify-center px-4 text-center text-[11px] text-muted-foreground">
          {t(
            'auto.components.right.sidebar.index.creatingWorkspace',
            'Available when the workspace is ready'
          )}
        </div>
      ) : (
        // Keep panels mounted across worktree switches; remounts caused Windows IPC storms and multi-second freezes.
        <RightSidebarGutterResizeProvider value={gutterResize}>
          <RightSidebarPanelContent
            effectiveTab={effectiveTab}
            tabTitle={tabTitle}
            rightSidebarOpen={rightSidebarOpen}
            focusVaultSearch={effectiveTab === 'vault' && focusVaultSearch}
            onVaultSearchFocusHandled={onVaultSearchFocusHandled}
          />
        </RightSidebarGutterResizeProvider>
      )}
    </div>
  ) : null
  const secondaryPanelContent =
    isSplit && secondaryEffectiveTab !== null && !shownSecondaryPluginPanel ? (
      <div className="flex flex-col flex-1 min-h-0 overflow-hidden scrollbar-sleek-parent">
        <RightSidebarGutterResizeProvider value={gutterResize}>
          <RightSidebarPanelContent
            effectiveTab={secondaryEffectiveTab}
            tabTitle={secondaryTabTitle}
            rightSidebarOpen={rightSidebarOpen}
            focusVaultSearch={secondaryEffectiveTab === 'vault' && focusVaultSearch}
            onVaultSearchFocusHandled={onVaultSearchFocusHandled}
          />
        </RightSidebarGutterResizeProvider>
      </div>
    ) : null

  return (
    <div
      ref={splitContainerRef}
      data-right-sidebar-split={isSplit ? 'vertical' : undefined}
      className="relative grid min-h-0 flex-1 grid-cols-1 overflow-hidden"
      style={{
        gridTemplateRows: isSplit
          ? `clamp(min(96px, 35%), ${splitRatio * 100}%, max(65%, 100% - 96px)) 1px auto minmax(0, 1fr)`
          : 'minmax(0, 1fr)'
      }}
    >
      <div
        data-right-sidebar-slot="primary"
        className="col-start-1 row-start-1 flex min-h-0 flex-col overflow-hidden"
      >
        {shownPluginPanel ? null : primaryContent}
      </div>
      {isSplit && secondaryEffectiveTab !== null ? (
        <>
          <RightSidebarSplitResizeHandle
            containerRef={splitContainerRef}
            ratio={splitRatio}
            onRatioChange={onSplitRatioChange}
          />
          <RightSidebarSecondaryHeader
            items={visibleItems}
            primaryTab={effectiveTab}
            secondaryTab={secondaryEffectiveTab}
            checksStatus={checksStatus}
            onSelectSecondaryTab={onSelectSecondaryTab}
            onSwap={onSwap}
            onClose={onCloseSplit}
          />
          <div
            data-right-sidebar-slot="secondary"
            className="col-start-1 row-start-4 flex min-h-0 flex-col overflow-hidden"
          >
            {secondaryPanelContent}
          </div>
        </>
      ) : null}
      <RetainedPluginPanelHost host={pluginHosts.primary} secondary={pluginHosts.secondary} />

      <RightSidebarSplitDropZones
        activeDragTab={canSplit ? activeDragTab : null}
        primaryTab={effectiveTab}
        secondaryTab={secondaryEffectiveTab}
      />
    </div>
  )
}
