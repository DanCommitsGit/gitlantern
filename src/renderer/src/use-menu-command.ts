import { useEffect, useEffectEvent, useSyncExternalStore } from 'react'
import type { MenuCommand, MenuState } from '../../shared/app-menus'
import { MenuCommandRegistry } from './menu-command-registry'

const registry = new MenuCommandRegistry((state) => void window.api.setMenuState(state))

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

/** Gives the app menu item for `command` a check mark in this window while `isChecked`. */
export function useMenuCheck(command: MenuCommand, isChecked: boolean): void {
    useEffect(() => (isChecked ? registry.check(command) : undefined), [command, isChecked])
}

/** What this window's menu items show right now. */
export function useMenuState(): MenuState {
    return useSyncExternalStore(registry.subscribe, registry.menuState)
}

export const menuState = registry.menuState
