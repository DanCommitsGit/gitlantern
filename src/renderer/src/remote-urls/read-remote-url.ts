import type { RemoteUrlRule } from '../../../shared/settings'
import { simpleRuleExpression } from './simple-rule'

export interface ReadRemoteUrl {
    /** The site's name or host, or null for a folder on this computer. */
    site: string | null
    owner: string | null
    repository: string
}

const KNOWN_SITE_RULES: readonly RemoteUrlRule[] = [
    { name: 'GitHub', host: 'github.com', path: '{owner}/{repo}' },
    { name: 'GitLab', host: 'gitlab.com', path: '{owner}/{repo}' },
    { name: 'Bitbucket', host: 'bitbucket.org', path: '{owner}/{repo}' },
    { name: 'Codeberg', host: 'codeberg.org', path: '{owner}/{repo}' },
    { name: 'SourceHut', host: 'git.sr.ht', path: '{owner}/{repo}' },
    { name: 'Azure DevOps', host: 'dev.azure.com', path: '{owner}/_git/{repo}' },
    { name: 'Azure DevOps', host: 'ssh.dev.azure.com', path: 'v3/{owner}/{repo}' }
].map(({ name, host, path }) => ({ name, expression: simpleRuleExpression({ host, path }) }))

/** `expression` as a regular expression, or null when it isn't a valid one. */
export function compileRuleExpression(expression: string): RegExp | null {
    try {
        return new RegExp(expression)
    } catch {
        return null
    }
}

/** What `rule` reads from `url`, or null when the rule doesn't match it or finds no repository name. */
export function readWithRule(rule: RemoteUrlRule, url: string): ReadRemoteUrl | null {
    const groups = compileRuleExpression(rule.expression)?.exec(url)?.groups
    if (!groups?.repo) return null
    return { site: rule.name, owner: groups.owner || null, repository: groups.repo }
}

const SCHEME_URL = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/]*@)?([^/:]+)(?::\d*)?\/(.*)$/i
// Like git@host:owner/repo.git. A one-letter host would be a Windows drive, as in C:\repos.
const SCP_LIKE_URL = /^(?:[^@/]+@)?([^/\\:]{2,}):(?!\/\/)(.+)$/
const FILE_URL = /^file:\/\//i

function pathParts(path: string): string[] {
    return path
        .replace(/[\\/]+$/, '')
        .replace(/\.git$/, '')
        .split(/[\\/]/)
        .filter((part) => part !== '')
}

// Reads a URL GitLantern has no rule for: the host, then the repository's name, with the rest of the path as the owner.
function readByShape(url: string): ReadRemoteUrl | null {
    const hosted = FILE_URL.test(url) ? null : (SCHEME_URL.exec(url) ?? SCP_LIKE_URL.exec(url))
    if (hosted !== null) {
        const parts = pathParts(hosted[2])
        const repository = parts.pop()
        if (repository === undefined) return null
        return { site: hosted[1], owner: parts.length === 0 ? null : parts.join('/'), repository }
    }

    // A folder on this computer: only the folder it sits in tells two of the same name apart.
    const parts = pathParts(url.replace(FILE_URL, ''))
    const repository = parts.pop()
    if (repository === undefined || repository === '.' || repository === '..') return null
    const parent = parts.pop()
    return {
        site: null,
        owner: parent === undefined || parent === '.' || parent === '..' ? null : parent,
        repository
    }
}

/** Reads `url` with the user's `rules` first, then the known sites, then by its shape. Null when it can't be read. */
export function readRemoteUrl(url: string, rules: readonly RemoteUrlRule[]): ReadRemoteUrl | null {
    for (const rule of [...rules, ...KNOWN_SITE_RULES]) {
        const read = readWithRule(rule, url)
        if (read !== null) return read
    }
    return readByShape(url)
}
