import { app } from 'electron'
import { existsSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { logError } from './log'
import { LOG_SCOPES } from '../shared/history-types'
import { createRepairedStore } from './repaired-store'
import type { AppData, AppDataStore } from './repository-session'
import { isPlainObject, type StoredDataChange, type StoredDataRepairs } from './stored-data'
import { isWindowPlacement } from './window-placement'

const APP_DATA_REPAIRS: StoredDataRepairs<AppData> = {
    recentRepositories: (value) =>
        Array.isArray(value) ? value.filter((path) => typeof path === 'string') : undefined,
    recentOpenTimes: (value) =>
        isPlainObject(value)
            ? (Object.fromEntries(
                  Object.entries(value).filter(([, openedAt]) => typeof openedAt === 'number')
              ) as Record<string, number>)
            : undefined,
    trustedPrograms: (value) =>
        isPlainObject(value)
            ? (Object.fromEntries(
                  Object.entries(value).filter(([, fingerprint]) => typeof fingerprint === 'string')
              ) as Record<string, string>)
            : undefined,
    gitLocation: (value) => (typeof value === 'string' || value === null ? value : undefined),
    openRepositories: (value) =>
        Array.isArray(value) ? value.filter((path) => typeof path === 'string') : undefined,
    collapsedBranchGroups: (value) =>
        isPlainObject(value)
            ? (Object.fromEntries(
                  Object.entries(value)
                      .filter(([, groups]) => Array.isArray(groups))
                      .map(([path, groups]) => [
                          path,
                          (groups as unknown[]).filter((group) => typeof group === 'string')
                      ])
              ) as Record<string, string[]>)
            : undefined,
    collapsedBranchLists: (value) =>
        Array.isArray(value) ? value.filter((path) => typeof path === 'string') : undefined,
    collapsedTagLists: (value) =>
        Array.isArray(value) ? value.filter((path) => typeof path === 'string') : undefined,
    collapsedStashLists: (value) =>
        Array.isArray(value) ? value.filter((path) => typeof path === 'string') : undefined,
    collapsedRemoteLists: (value) =>
        Array.isArray(value) ? value.filter((path) => typeof path === 'string') : undefined,
    commitDrafts: (value) =>
        isPlainObject(value)
            ? (Object.fromEntries(
                  Object.entries(value).filter(
                      ([, message]) =>
                          isPlainObject(message) &&
                          typeof message['summary'] === 'string' &&
                          typeof message['description'] === 'string'
                  )
              ) as AppData['commitDrafts'])
            : undefined,
    pushFailures: (value) =>
        isPlainObject(value)
            ? (Object.fromEntries(
                  Object.entries(value).filter(([, message]) => typeof message === 'string')
              ) as Record<string, string>)
            : undefined,
    recentCommands: (value) =>
        isPlainObject(value)
            ? (Object.fromEntries(
                  Object.entries(value).filter(
                      ([, commands]) =>
                          Array.isArray(commands) && commands.every((command) => typeof command === 'string')
                  )
              ) as AppData['recentCommands'])
            : undefined,
    recentTypedCommands: (value) =>
        isPlainObject(value)
            ? (Object.fromEntries(
                  Object.entries(value).filter(
                      ([, commands]) =>
                          Array.isArray(commands) && commands.every((command) => typeof command === 'string')
                  )
              ) as AppData['recentTypedCommands'])
            : undefined,
    windowPlacements: (value) =>
        isPlainObject(value)
            ? (Object.fromEntries(
                  Object.entries(value).filter(([, placement]) => isWindowPlacement(placement))
              ) as AppData['windowPlacements'])
            : undefined,
    lastWindowPlacement: (value) => (value === null || isWindowPlacement(value) ? value : undefined),
    logScopes: (value) =>
        isPlainObject(value)
            ? (Object.fromEntries(
                  Object.entries(value).filter(([, scope]) =>
                      (LOG_SCOPES as readonly unknown[]).includes(scope)
                  )
              ) as AppData['logScopes'])
            : undefined,
    editorProgram: (value) =>
        value === null ||
        (isPlainObject(value) && typeof value['path'] === 'string' && typeof value['name'] === 'string')
            ? (value as AppData['editorProgram'])
            : undefined
}

const APP_DATA_FORMAT_CHANGES: StoredDataChange[] = [
    // One window's lastOpenRepository became a list with a repository for each window.
    (stored) => {
        if (!Object.hasOwn(stored, 'lastOpenRepository')) return
        const lastOpenRepository = stored['lastOpenRepository']
        if (!Object.hasOwn(stored, 'openRepositories')) {
            stored['openRepositories'] = typeof lastOpenRepository === 'string' ? [lastOpenRepository] : []
        }
        delete stored['lastOpenRepository']
    }
]

// A mapped type, unlike the AppData interface, fits electron-store's type for defaults.
function createAppDataDefaults(): { [Key in keyof AppData]: AppData[Key] } {
    return {
        recentRepositories: [],
        recentOpenTimes: {},
        trustedPrograms: {},
        gitLocation: null,
        openRepositories: [],
        collapsedBranchGroups: {},
        collapsedBranchLists: [],
        collapsedTagLists: [],
        collapsedStashLists: [],
        collapsedRemoteLists: [],
        commitDrafts: {},
        pushFailures: {},
        recentCommands: {},
        recentTypedCommands: {},
        windowPlacements: {},
        lastWindowPlacement: null,
        logScopes: {},
        editorProgram: null
    }
}

export function createMemoryAppDataStore(data: AppData = createAppDataDefaults()): AppDataStore {
    return {
        get: (key) => data[key],
        set: (key, value) => {
            data[key] = value
        }
    }
}

function moveToMemoryWhenFileFails(fileStore: AppDataStore, onNotSaved: () => void): AppDataStore {
    const lastKnown: AppData = {
        recentRepositories: fileStore.get('recentRepositories'),
        recentOpenTimes: fileStore.get('recentOpenTimes'),
        trustedPrograms: fileStore.get('trustedPrograms'),
        gitLocation: fileStore.get('gitLocation'),
        openRepositories: fileStore.get('openRepositories'),
        collapsedBranchGroups: fileStore.get('collapsedBranchGroups'),
        collapsedBranchLists: fileStore.get('collapsedBranchLists'),
        collapsedTagLists: fileStore.get('collapsedTagLists'),
        collapsedStashLists: fileStore.get('collapsedStashLists'),
        collapsedRemoteLists: fileStore.get('collapsedRemoteLists'),
        commitDrafts: fileStore.get('commitDrafts'),
        pushFailures: fileStore.get('pushFailures'),
        recentCommands: fileStore.get('recentCommands'),
        recentTypedCommands: fileStore.get('recentTypedCommands'),
        windowPlacements: fileStore.get('windowPlacements'),
        lastWindowPlacement: fileStore.get('lastWindowPlacement'),
        logScopes: fileStore.get('logScopes'),
        editorProgram: fileStore.get('editorProgram')
    }
    let memoryStore: AppDataStore | null = null

    function switchToMemory(error: unknown): AppDataStore {
        logError('state.json stopped working, so changes last until the app closes', error)
        memoryStore = createMemoryAppDataStore(lastKnown)
        onNotSaved()
        return memoryStore
    }

    return {
        get: (key) => {
            if (memoryStore !== null) return memoryStore.get(key)
            try {
                const value = fileStore.get(key)
                lastKnown[key] = value
                return value
            } catch (error) {
                return switchToMemory(error).get(key)
            }
        },
        set: (key, value) => {
            if (memoryStore !== null) return memoryStore.set(key, value)
            try {
                fileStore.set(key, value)
                lastKnown[key] = value
            } catch (error) {
                switchToMemory(error).set(key, value)
            }
        }
    }
}

// Older versions named this file config.json.
function moveOldStateFile(folder: string): void {
    const oldPath = join(folder, 'config.json')
    const newPath = join(folder, 'state.json')
    if (existsSync(oldPath) && !existsSync(newPath)) renameSync(oldPath, newPath)
}

/** `onNotSaved` runs once, when changes can no longer be saved to the file. */
export function createAppDataStore(
    folder: string = app.getPath('userData'),
    onNotSaved: () => void = () => {}
): AppDataStore {
    try {
        moveOldStateFile(folder)
        const fileStore = createRepairedStore<AppData>(
            {
                name: 'state',
                cwd: folder,
                defaults: createAppDataDefaults(),
                formatChanges: APP_DATA_FORMAT_CHANGES,
                // Repository paths contain dots.
                accessPropertiesByDotNotation: false
            },
            APP_DATA_REPAIRS
        )
        return moveToMemoryWhenFileFails(fileStore, onNotSaved)
    } catch (error) {
        logError(
            'Could not open state.json, so trust decisions and recent repositories last until the app closes',
            error
        )
        onNotSaved()
        return createMemoryAppDataStore()
    }
}
