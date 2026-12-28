import { shell } from 'electron'
import type { AppAction } from '../shared/app-menus'
import type { GitCheck } from '../shared/gitlantern-api'
import { RELEASES_URL, REPOSITORY_URL } from '../shared/project-links'
import { readAboutDetails } from './about-details'
import { showLogFile } from './log'
import { problemReportUrl } from './problem-report'

/** Does what the Help menu item for `action` says. `readGit` is as in `readAboutDetails`. */
export async function runAppAction(
    action: AppAction,
    readGit: (() => Promise<GitCheck>) | null
): Promise<void> {
    switch (action) {
        case 'openGitHub':
            return shell.openExternal(REPOSITORY_URL)
        case 'releaseNotes':
            return shell.openExternal(RELEASES_URL)
        case 'reportProblem':
            return shell.openExternal(problemReportUrl(await readAboutDetails(readGit)))
        case 'openLogs':
            showLogFile()
    }
}
