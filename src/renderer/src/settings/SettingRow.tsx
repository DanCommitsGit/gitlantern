import { useId, type ReactNode } from 'react'
import { DEFAULT_SETTINGS, type SettingKey } from '../../../shared/settings'
import { ContextMenu } from '../components/ContextMenu'
import { HighlightedText } from '../search/SearchHighlight'
import { EditorChoices } from './EditorChoices'
import { EditorControl } from './EditorControl'
import { GitSourceControl } from './GitSourceControl'
import { GraphLinesControl } from './GraphLinesControl'
import { PictureChoice } from './PictureChoice'
import { PushAlertSettings } from './PushAlertSettings'
import { RemoteUrlRules } from './RemoteUrlRules'
import { SegmentedChoice } from './SegmentedChoice'
import { SelectChoice } from './SelectChoice'
import { SETTING_PICTURES } from './setting-pictures'
import { SETTING_TEXT, type ChoiceSettingKey, type SettingText, type SwitchSettingKey } from './setting-text'
import { useSettings } from './settings-context'
import { NESTED_SETTINGS, type SettingsRowKey } from './settings-sections'
import { SettingSwitch } from './SettingSwitch'

const SEGMENTED_SETTINGS: readonly SettingsRowKey[] = ['graphSpacing', 'summaryLimit', 'rebaseListOrder']

// A Record, so leaving out an on or off setting is a type error.
const SWITCH_SETTINGS: Record<SwitchSettingKey, true> = {
    wordExplanations: true,
    commandCard: true,
    commandBar: true,
    autoUpdate: true,
    editorRecents: true,
    stashUntrackedFiles: true,
    restageStashedChanges: true,
    autoFetchOnlyWhenFocused: true,
    refreshOnlyWhenFocused: true,
    commandNotifications: true,
    askBeforeTypedCommands: true
}

// Settings changed in another setting's row, so resetting that row resets them too.
const RESET_TOGETHER: Partial<Record<SettingsRowKey, SettingKey>> = { editorRecents: 'hiddenEditors' }

// Resetting the URL rules would delete them.
const SETTINGS_WITHOUT_RESET: readonly SettingsRowKey[] = ['remoteUrlRules']

interface Ids {
    labelId: string
    descriptionId: string
}

// The control beside the label, and what goes under the label, such as a row of pictures.
function controlsOf(
    settingKey: SettingsRowKey,
    { labelId, descriptionId }: Ids
): { beside?: ReactNode; under?: ReactNode } {
    const pictures = SETTING_PICTURES[settingKey]
    if (pictures !== undefined) {
        return {
            under: (
                <PictureChoice
                    settingKey={settingKey as ChoiceSettingKey}
                    pictures={pictures}
                    labelId={labelId}
                />
            )
        }
    }
    if (settingKey === 'graphLineShape') return { under: <GraphLinesControl labelId={labelId} /> }
    if (settingKey === 'remoteUrlRules') return { under: <RemoteUrlRules labelId={labelId} /> }
    if (settingKey === 'pushSuccessAlert') return { under: <PushAlertSettings /> }
    if (settingKey === 'editor') return { beside: <EditorControl labelId={labelId} /> }
    if (settingKey === 'gitSource') return { beside: <GitSourceControl labelId={labelId} /> }
    if (SEGMENTED_SETTINGS.includes(settingKey)) {
        return { beside: <SegmentedChoice settingKey={settingKey as ChoiceSettingKey} labelId={labelId} /> }
    }
    if (Object.hasOwn(SWITCH_SETTINGS, settingKey)) {
        return {
            under: settingKey === 'editorRecents' ? <EditorChoices labelId={labelId} /> : undefined,
            beside: (
                <SettingSwitch
                    settingKey={settingKey as SwitchSettingKey}
                    labelId={labelId}
                    descriptionId={descriptionId}
                />
            )
        }
    }
    return { beside: <SelectChoice settingKey={settingKey as ChoiceSettingKey} labelId={labelId} /> }
}

function NestedSwitch({ settingKey }: { settingKey: SwitchSettingKey }): React.JSX.Element {
    const labelId = useId()
    return (
        <div className="flex items-center gap-4 pt-3">
            <span className="min-w-0 flex-1 text-ink-2" id={labelId}>
                <HighlightedText text={SETTING_TEXT[settingKey].label} />
            </span>
            <SettingSwitch settingKey={settingKey} labelId={labelId} />
        </div>
    )
}

/** A second setting's switch, shown under the setting it depends on while that setting turns it on. */
function NestedSetting({ settingKey }: { settingKey: SettingsRowKey }): React.JSX.Element | null {
    const { settings } = useSettings()
    if (settingKey === 'autoFetchInterval' && settings.autoFetchInterval !== 'never') {
        return <NestedSwitch settingKey="autoFetchOnlyWhenFocused" />
    }
    if (settingKey === 'refreshTrigger' && settings.refreshTrigger === 'repository-change') {
        return <NestedSwitch settingKey="refreshOnlyWhenFocused" />
    }
    return null
}

interface SettingRowProps {
    settingKey: SettingsRowKey
    /** Shown above the label, in search results. */
    sectionName?: string
}

/** A setting's label, description and control, with a right-click menu to reset it. */
export function SettingRow({ settingKey, sectionName }: SettingRowProps): React.JSX.Element {
    const { settings, saveSetting } = useSettings()
    const labelId = useId()
    const descriptionId = useId()
    const text: SettingText = SETTING_TEXT[settingKey]
    const { beside, under } = controlsOf(settingKey, { labelId, descriptionId })
    const nestedKey = (NESTED_SETTINGS as Partial<Record<SettingsRowKey, SettingKey>>)[settingKey]
    const keys: SettingKey[] = [settingKey, nestedKey, RESET_TOGETHER[settingKey]].filter(
        (key) => key !== undefined
    )

    const row = (
        <div className="setting-row">
            {sectionName !== undefined && <p className="mb-1 text-small text-ink-3">{sectionName}</p>}
            <div className="flex items-center gap-4">
                <div className="min-w-0 flex-1">
                    <p className="font-medium" id={labelId}>
                        <HighlightedText text={text.label} />
                    </p>
                    {text.description !== undefined && (
                        <p className="mt-0.5 text-small text-ink-2" id={descriptionId}>
                            <HighlightedText text={text.description} />
                        </p>
                    )}
                </div>
                {beside}
            </div>
            {under !== undefined && <div className="pt-3">{under}</div>}
            <NestedSetting settingKey={settingKey} />
        </div>
    )

    if (SETTINGS_WITHOUT_RESET.includes(settingKey)) return row
    return (
        <ContextMenu
            items={[
                {
                    label: 'Reset to default',
                    preview: null,
                    disabled: keys.every((key) => settings[key] === DEFAULT_SETTINGS[key]),
                    onSelect: () => keys.forEach((key) => saveSetting(key, DEFAULT_SETTINGS[key]))
                }
            ]}
        >
            {row}
        </ContextMenu>
    )
}
