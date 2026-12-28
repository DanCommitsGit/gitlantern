import { aboutLines, type AboutDetails } from '../shared/about-details'
import { REPOSITORY_URL } from '../shared/project-links'

/** The address of a new GitHub issue with `details` filled in. */
export function problemReportUrl(details: AboutDetails): string {
    const body = ['**What happened**', '', '', '**What you expected**', '', '', '---', ...aboutLines(details)]
    return `${REPOSITORY_URL}/issues/new?body=${encodeURIComponent(body.join('\n'))}`
}
