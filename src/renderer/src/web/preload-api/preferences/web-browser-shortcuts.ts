import { noopUnsubscribe } from '../web-storage'

// Browser controls in web clients use DOM handlers instead of desktop menu events.
export const webBrowserShortcuts = {
    onBrowserPageTabShortcut: () => noopUnsubscribe,
    onToggleProjectsCollapse: () => noopUnsubscribe,
    onFocusBrowserAddressBar: () => noopUnsubscribe,
    onShowBrowserHistory: () => noopUnsubscribe,
    onFindInBrowserPage: () => noopUnsubscribe,
    onReloadBrowserPage: () => noopUnsubscribe,
    onBrowserHistoryNavigate: () => noopUnsubscribe,
    onBrowserPagePointerDown: () => noopUnsubscribe,
    onZoomBrowserPage: () => noopUnsubscribe,
    onHardReloadBrowserPage: () => noopUnsubscribe,
}
