import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import gitlanternLicense from '../../LICENSE?raw'
import electronLicense from '../../node_modules/electron/LICENSE?raw'
import type { OpenSourceNotice } from '../shared/open-source-notices'
import type { GitConfigDocs } from './git-config-descriptions'
import gitLicense from './git-license.txt?raw'
import gitSourceOffer from './git-source-offer.txt?raw'

/**
 * The GitLantern, Git, Git documentation (when `versions.configDocs` isn't null) and Electron notices first, then each package version found in the JSON files that the build
 * writes to `noticesFolder`, sorted by name.
 */
export function readOpenSourceNotices(
    noticesFolder: string,
    versions: {
        app: string
        electron: string
        configDocs: Pick<GitConfigDocs, 'gitVersion' | 'source'> | null
    }
): OpenSourceNotice[] {
    const fixedNotices: OpenSourceNotice[] = [
        { name: 'GitLantern', version: versions.app, license: 'MIT', text: gitlanternLicense },
        { name: 'Git', version: null, license: 'GPL-2.0-only', text: `${gitSourceOffer}\n${gitLicense}` },
        ...(versions.configDocs === null
            ? []
            : [
                  {
                      name: 'Git documentation',
                      version: versions.configDocs.gitVersion,
                      license: 'GPL-2.0-only',
                      text: `The setting descriptions in Git settings, and the command and option descriptions in Search commands, come from Git's documentation at v${versions.configDocs.gitVersion}. The source is at ${versions.configDocs.source} and https://github.com/git/git/tree/v${versions.configDocs.gitVersion}/Documentation\n\n${gitLicense}`
                  }
              ]),
        {
            name: 'Electron',
            version: versions.electron,
            license: 'MIT',
            text: `${electronLicense}\nChromium's notices are in LICENSES.chromium.html, in GitLantern's install folder.\n`
        }
    ]

    const packageNotices = new Map<string, OpenSourceNotice>()
    const fileNames = existsSync(noticesFolder) ? readdirSync(noticesFolder) : []
    for (const fileName of fileNames.filter((name) => name.endsWith('.json'))) {
        const notices = JSON.parse(readFileSync(join(noticesFolder, fileName), 'utf8')) as OpenSourceNotice[]
        for (const notice of notices) packageNotices.set(`${notice.name}@${notice.version}`, notice)
    }
    const sortedPackageNotices = [...packageNotices.values()].sort((first, second) =>
        first.name.localeCompare(second.name)
    )
    return [...fixedNotices, ...sortedPackageNotices]
}
