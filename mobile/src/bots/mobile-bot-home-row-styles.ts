import { StyleSheet } from 'react-native'
import { spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet } from '../theme/themed-styles'

export const mobileBotHomeRowStyles = themedStyleSheet((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    minHeight: 64
  },
  avatar: { position: 'relative', flexShrink: 0 },
  divider: {
    position: 'absolute',
    top: 0,
    right: 0,
    // The title's edge: the row's padding, the 32 pt picture and its gap.
    left: spacing.lg + 32 + spacing.md,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.separator
  },
  main: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  title: { ...type.rowTitle, flex: 1, fontWeight: '500', color: colors.textPrimary },
  titleMarked: { flexGrow: 0, flexShrink: 1, flexBasis: 'auto' },
  fill: { flex: 1 },
  unread: { fontWeight: '600' },
  // Paused or offline: greyer text at full opacity, the line naming the state.
  titleDimmed: { color: colors.textSecondary },
  count: { ...type.meta, color: colors.textMuted },
  activity: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xxs },
  folderPath: { ...type.meta, maxWidth: '50%', color: colors.textMuted },
  preview: { ...type.rowSubtitle, flex: 1, color: colors.textSecondary },
  previewDimmed: { color: colors.textMuted },
  previewAsking: { color: colors.agentQuestion },
  age: { ...type.meta, color: colors.textMuted },
  active: { backgroundColor: colors.bgPanel }
}))
