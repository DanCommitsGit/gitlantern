import { useEffect } from 'react'
import type { SettingsRowKey } from './settings-sections'

type ShowSetting = (settingKey: SettingsRowKey) => void

let listener: ShowSetting | null = null

/** Opens Settings at the row of `settingKey`. */
export function showSetting(settingKey: SettingsRowKey): void {
    listener?.(settingKey)
}

/** Makes `onShow` what `showSetting` calls. For the window's Settings dialog. */
export function useShowSettingListener(onShow: ShowSetting): void {
    useEffect(() => {
        listener = onShow
        return () => {
            listener = null
        }
    })
}
