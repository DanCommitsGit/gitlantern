import { DEFAULT_SETTINGS, type Settings } from '../shared/settings'
import type { SettingsStore } from './settings'

/** A settings store held in memory, starting from the defaults with `overrides` applied. */
export function createMemorySettingsStore(overrides: Partial<Settings> = {}): SettingsStore {
    const data: Settings = { ...DEFAULT_SETTINGS, ...overrides }
    return {
        get: (key) => data[key],
        set: (key, value) => {
            Object.assign(data, { [key]: value })
        }
    }
}
