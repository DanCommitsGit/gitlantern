import { tagRemoteOf } from '../../shared/remote-choice'
import type { Remote, RepositoryStatus } from '../../shared/repository-types'
import { openWebPage, webPageLabel } from './remote-urls/web-page-item'
import { remoteWebPage } from './remote-urls/web-page'
import { useSettings } from './settings/settings-context'
import { useMenuCommand, useMenuLabel } from './use-menu-command'

/** Names and enables the Repository menu's web page item, for the remote `tagRemoteOf` picks. */
export function useWebPageMenuCommand(status: RepositoryStatus | null, remotes: Remote[]): void {
    const { remoteUrlRules } = useSettings().settings
    const remoteName = status && tagRemoteOf(status)
    const remote = remotes.find((candidate) => candidate.name === remoteName)
    const page = remote === undefined ? null : remoteWebPage(remote, remoteUrlRules)

    useMenuCommand('viewOnWeb', page && (() => openWebPage(page)))
    useMenuLabel('viewOnWeb', page && webPageLabel(page))
}
