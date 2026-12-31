import { clampRightSidebarSplitRatio } from '#shared/ui-chrome/right-sidebar-split'
import type { AppStoreSet } from '../../types'
import type { RightSidebarState } from './right-sidebar-state'

type SplitActions = Pick<
  RightSidebarState,
  | 'setRightSidebarSecondaryTab'
  | 'setRightSidebarSplitTabs'
  | 'setRightSidebarSplitRatio'
  | 'swapRightSidebarSplitTabs'
>

export function createSplitActions(set: AppStoreSet): SplitActions {
  return {
    setRightSidebarSecondaryTab: (tab) =>
      set((s) => {
        if (tab === null) {
          return s.rightSidebarSecondaryTab === null ? {} : { rightSidebarSecondaryTab: null }
        }
        const currentPrimary = s.rightSidebarEffectiveTab ?? s.rightSidebarTab
        if (tab === currentPrimary) {
          return s.rightSidebarSecondaryTab !== null && s.rightSidebarSecondaryTab !== tab
            ? {
                rightSidebarTab: s.rightSidebarSecondaryTab,
                rightSidebarSecondaryTab: tab,
                rightSidebarRouteRequestId: s.rightSidebarRouteRequestId + 1,
                rightSidebarRouteWorktreeId: null,
                rightSidebarRouteFocusesVaultSearch: false
              }
            : {}
        }
        return s.rightSidebarSecondaryTab === tab
          ? {}
          : {
              rightSidebarOpen: true,
              rightSidebarSecondaryTab: tab
            }
      }),
    setRightSidebarSplitTabs: (primaryTab, secondaryTab) =>
      set((s) => ({
        rightSidebarOpen: true,
        rightSidebarTab: primaryTab,
        rightSidebarSecondaryTab: secondaryTab === primaryTab ? null : secondaryTab,
        rightSidebarRouteRequestId: s.rightSidebarRouteRequestId + 1,
        rightSidebarRouteWorktreeId: null,
        rightSidebarRouteFocusesVaultSearch: false
      })),
    setRightSidebarSplitRatio: (ratio) =>
      set((s) => {
        const clamped = clampRightSidebarSplitRatio(ratio)
        return clamped === undefined || clamped === s.rightSidebarSplitRatio
          ? {}
          : { rightSidebarSplitRatio: clamped }
      }),
    swapRightSidebarSplitTabs: () =>
      set((s) => {
        const currentPrimary = s.rightSidebarEffectiveTab ?? s.rightSidebarTab
        if (s.rightSidebarSecondaryTab === null || s.rightSidebarSecondaryTab === currentPrimary) {
          return {}
        }
        return {
          rightSidebarTab: s.rightSidebarSecondaryTab,
          rightSidebarSecondaryTab: currentPrimary,
          rightSidebarRouteRequestId: s.rightSidebarRouteRequestId + 1,
          rightSidebarRouteWorktreeId: null,
          rightSidebarRouteFocusesVaultSearch: false
        }
      })
  }
}
