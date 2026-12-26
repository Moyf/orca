import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { getChatBehaviorEntriesByKey } from './chat-behavior-search'

export function ChatComposerSettings({
  settings,
  updateSettings,
  forceVisible
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
  forceVisible: boolean
}): React.JSX.Element {
  const entries = getChatBehaviorEntriesByKey()
  const composerSpellcheckEnabled = settings.nativeChatComposerSpellcheck !== false
  const composerMarkdownEnabled = settings.nativeChatComposerMarkdown !== false
  const composerDetailsShown = settings.nativeChatComposerDetails === true
  return (
    <>
      <SearchableSetting
        {...entries.composerSpellcheck}
        id={entries.composerSpellcheck.targetSectionId}
        forceVisible={forceVisible}
        className="max-w-none"
      >
        <SettingsSwitchRow
          label={entries.composerSpellcheck.title}
          description={entries.composerSpellcheck.description}
          checked={composerSpellcheckEnabled}
          ariaLabel={entries.composerSpellcheck.title}
          onChange={() =>
            updateSettings({ nativeChatComposerSpellcheck: !composerSpellcheckEnabled })
          }
        />
      </SearchableSetting>
      <SearchableSetting
        {...entries.composerMarkdown}
        id={entries.composerMarkdown.targetSectionId}
        forceVisible={forceVisible}
        className="max-w-none"
      >
        <SettingsSwitchRow
          label={entries.composerMarkdown.title}
          description={entries.composerMarkdown.description}
          checked={composerMarkdownEnabled}
          ariaLabel={entries.composerMarkdown.title}
          onChange={() => updateSettings({ nativeChatComposerMarkdown: !composerMarkdownEnabled })}
        />
      </SearchableSetting>
      <SearchableSetting
        {...entries.composerDetails}
        id={entries.composerDetails.targetSectionId}
        forceVisible={forceVisible}
        className="max-w-none"
      >
        <SettingsSwitchRow
          label={entries.composerDetails.title}
          checked={composerDetailsShown}
          onChange={() => updateSettings({ nativeChatComposerDetails: !composerDetailsShown })}
        />
      </SearchableSetting>
    </>
  )
}
