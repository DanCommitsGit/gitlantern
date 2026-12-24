import { useEffect, useEffectEvent, useSyncExternalStore } from 'react'
import type { MenuCommand } from '../../shared/app-menus'
import { MenuCommandRegistry } from './menu-command-registry'

const registry = new MenuCommandRegistry((commands) => void window.api.setRunnableMenuCommands(commands))

/** Runs each menu command the app menus send to this window. Returns a function that stops listening. */
export function listenForMenuCommands(): () => void {
    return window.api.onMenuCommand((command) => registry.run(command))
}

/**
 * Makes the app menu item for `command`, and its shortcut, call `run` in this window. Pass null while the action
 * can't run, which greys the item out.
 */
export function useMenuCommand(command: MenuCommand, run: (() => void) | null): void {
    const runLatest = useEffectEvent(() => run?.())
    const canRun = run !== null
    useEffect(() => (canRun ? registry.add(command, () => runLatest()) : undefined), [command, canRun])
}

/** The commands this window can run right now. */
export function useRunnableMenuCommands(): readonly MenuCommand[] {
    return useSyncExternalStore(registry.subscribe, registry.runnableCommands)
}

export const runnableMenuCommands = registry.runnableCommands
