import { createContext, useContext } from 'react'
import type { ConfigFileScope, GitConfigChange, GitConfigTarget } from '../../../shared/git-config'

export interface GitConfigActions {
    /** The tab being shown. */
    scope: ConfigFileScope
    /** True when the tab's settings can only be read. */
    isReadOnly: boolean
    /** True while the key in this tab has a change waiting for Save. */
    isPending(name: string): boolean
    /** True when a change to the target waits for Save. */
    needsAdministrator(target: GitConfigTarget): boolean
    /** Runs the change, or keeps it for Save. Resolves to git's message in plain words when git refuses it, and to null when it worked. */
    write(change: GitConfigChange): Promise<string | null>
    /** True while the key in this tab has a value other than the one it had when the dialog opened. */
    isChanged(name: string): boolean
    /** Puts the key in this tab back as it was when the dialog opened. */
    revert(name: string): Promise<string | null>
    /** Shows the tab for `scope` and scrolls to the key's row there. */
    showSource(scope: ConfigFileScope, name: string): void
}

export const GitConfigActionsContext = createContext<GitConfigActions | null>(null)

export function useGitConfigActions(): GitConfigActions {
    const actions = useContext(GitConfigActionsContext)
    if (actions === null)
        throw new Error('Git config actions are only available inside the Git settings dialog')
    return actions
}
