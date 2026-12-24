import type { BrowserWindow } from 'electron'
import type { AppDataStore } from './repository-session'
import { withPlacement } from './window-placement'

const SAVE_DELAY = 500

/**
 * Call right after creating `window`. Saves where the window is as it moves, resizes and gains focus, and returns a
 * function that saves now.
 */
export function savePlacementOf(
    window: BrowserWindow,
    store: AppDataStore,
    repositoryPath: () => string | null,
    isQuitting: () => boolean
): () => void {
    // Until the first paint, the window isn't yet maximized as saved.
    let isReady = false
    let timer: NodeJS.Timeout | undefined

    function save(): void {
        clearTimeout(timer)
        if (!isReady || window.isDestroyed() || window.isMinimized() || window.isFullScreen()) return
        const placement = { ...window.getNormalBounds(), isMaximized: window.isMaximized() }
        const path = repositoryPath()
        if (path !== null) {
            const placements = store.get('windowPlacements')
            const recentPaths = store.get('recentRepositories')
            store.set('windowPlacements', withPlacement(placements, path, placement, recentPaths))
        }
        // Focus passes from window to window as they close during a quit.
        if (window.isFocused() && !isQuitting()) store.set('lastWindowPlacement', placement)
    }

    function saveSoon(): void {
        clearTimeout(timer)
        timer = setTimeout(save, SAVE_DELAY)
    }

    window.once('ready-to-show', () => {
        isReady = true
    })
    window.on('move', saveSoon)
    window.on('resize', saveSoon)
    window.on('maximize', saveSoon)
    window.on('unmaximize', saveSoon)
    window.on('focus', save)
    window.on('closed', () => clearTimeout(timer))
    return save
}
