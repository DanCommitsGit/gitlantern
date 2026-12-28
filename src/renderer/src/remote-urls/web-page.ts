import { SCP_LIKE_URL, SITE_NAMES, WEB_HOSTS } from '../../../shared/remote-hosts'
import type { Remote } from '../../../shared/repository-types'
import type { RemoteUrlRule } from '../../../shared/settings'
import { compileRuleExpression } from './read-remote-url'

export interface RemoteWebPage {
    /** The site's name, or its host for a site GitLantern doesn't know. */
    site: string
    address: string
}

interface HostedUrl {
    // With its colon, as in "https:". scp-like URLs such as git@host:owner/repo are "ssh:".
    scheme: string
    host: string
    port: string
    path: string
}

const SCHEMES = ['http:', 'https:', 'ssh:', 'git:', 'git+ssh:', 'ssh+git:']
const SCHEME_URL_START = /^[a-z][a-z0-9+.-]*:\/\//i
const HOST_NAME = /^(?:[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.?|\[[0-9a-f:.]+\])$/i

const AZURE_SSH_HOSTS = ['ssh.dev.azure.com', 'vs-ssh.visualstudio.com']
const AZURE_SSH_PATH = /^v3\/([^/]+)\/([^/]+)\/([^/]+)$/
const CODECOMMIT_HOST = /^git-codecommit(?:-fips)?\.([a-z0-9-]+)\.amazonaws\.com$/
// Bitbucket Data Center clones from /scm/PROJECT/repo, or over SSH on port 7999 from /PROJECT/repo.
const BITBUCKET_WEB_PATH = /^((?:bitbucket|stash)\/)?scm\/(~?)([^/]+)\/([^/]+)$/
const BITBUCKET_SSH_PATH = /^()(~?)([^/]+)\/([^/]+)$/
const BITBUCKET_SSH_PORT = '7999'

function hostedUrlOf(url: string): HostedUrl | null {
    let scheme = 'ssh:'
    let host: string
    let port = ''
    let path: string
    if (SCHEME_URL_START.test(url)) {
        if (!URL.canParse(url)) return null
        const parsed = new URL(url)
        if (!SCHEMES.includes(parsed.protocol)) return null
        ;({ protocol: scheme, hostname: host, port, pathname: path } = parsed)
    } else {
        const match = SCP_LIKE_URL.exec(url)
        // "helper::address" hands the address to another program.
        if (match === null || match[2].startsWith(':')) return null
        ;[, host, path] = match
    }
    path = path.replace(/^\/+|\/+$/g, '')
    if (!HOST_NAME.test(host) || path === '') return null
    host = host.toLowerCase()
    return { scheme, host: WEB_HOSTS[host] ?? host, port, path }
}

// The address worked out from a clone URL, or null when the URL has no web page. Takes no user name, password or token,
// so none reaches the address.
function addressOf({ scheme, host, port, path }: HostedUrl): string | null {
    const isWeb = scheme === 'http:' || scheme === 'https:'
    const origin = `${scheme === 'http:' ? 'http' : 'https'}://${host}${isWeb && port !== '' ? `:${port}` : ''}`
    const withoutSuffix = path.replace(/\.git$/, '')

    if (AZURE_SSH_HOSTS.includes(host)) {
        const match = AZURE_SSH_PATH.exec(withoutSuffix)
        return match && `https://dev.azure.com/${match[1]}/${match[2]}/_git/${match[3]}`
    }
    const codeCommitRegion = CODECOMMIT_HOST.exec(host)?.[1]
    if (codeCommitRegion !== undefined) {
        const name = withoutSuffix.replace(/^v1\/repos\//, '')
        return `https://${codeCommitRegion}.console.aws.amazon.com/codesuite/codecommit/repositories/${name}/browse`
    }
    // kernel.org pages keep ".git".
    if (host === 'git.kernel.org') return `${origin}/${path}`

    if (SITE_NAMES[host] === undefined) {
        const bitbucketPath = isWeb
            ? BITBUCKET_WEB_PATH.exec(withoutSuffix)
            : port === BITBUCKET_SSH_PORT
              ? BITBUCKET_SSH_PATH.exec(withoutSuffix)
              : null
        if (bitbucketPath !== null) {
            const [, prefix = '', isPersonal, project, repository] = bitbucketPath
            const owners = isPersonal === '~' ? 'users' : 'projects'
            return `${origin}/${prefix}${owners}/${project}/repos/${repository}`
        }
    }
    const wiki = /^(.+)\.wiki$/.exec(withoutSuffix)?.[1]
    if (wiki !== undefined && host === 'github.com') return `${origin}/${wiki}/wiki`
    if (wiki !== undefined && host === 'gitlab.com') return `${origin}/${wiki}/-/wikis/home`
    return `${origin}/${withoutSuffix}`
}

// `address` as a web address without a user name or password, or null when it isn't one.
function webAddress(address: string): URL | null {
    if (!URL.canParse(address)) return null
    const parsed = new URL(address)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    parsed.username = ''
    parsed.password = ''
    return parsed
}

function fill(template: string, owner: string, repository: string): string {
    return template.replaceAll('{owner}', owner).replaceAll('{repo}', repository)
}

/**
 * The web page of `remote`'s repository, or null when it has none, such as a folder on this computer. The first
 * matching rule names the site, and its web page, if set, is the address.
 */
export function remoteWebPage(
    remote: Pick<Remote, 'url' | 'connectionUrl'>,
    rules: readonly RemoteUrlRule[]
): RemoteWebPage | null {
    const hosted = hostedUrlOf(remote.connectionUrl)
    // "?" and "#" in a path would otherwise end it.
    const path = hosted?.path.replaceAll('?', '%3F').replaceAll('#', '%23')
    const derived = hosted && addressOf({ ...hosted, path: path as string })

    for (const rule of rules) {
        const expression = compileRuleExpression(rule.expression)
        const groups = (expression?.exec(remote.url) ?? expression?.exec(remote.connectionUrl))?.groups
        if (!groups?.repo) continue
        const address = webAddress(
            rule.webPage ? fill(rule.webPage, groups.owner ?? '', groups.repo) : (derived ?? '')
        )
        return address && { site: rule.name, address: address.href }
    }

    const address = webAddress(derived ?? '')
    if (address === null) return null
    const { hostname } = address
    const site =
        SITE_NAMES[hostname] ??
        (hostname.endsWith('.visualstudio.com')
            ? 'Azure DevOps'
            : hostname.endsWith('.console.aws.amazon.com')
              ? 'AWS'
              : hostname)
    return { site, address: address.href }
}
