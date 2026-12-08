// The pieces of an expression written from a host and a path. Any scheme, user name and port are allowed,
// and so are scp-like URLs such as git@host:owner/repo.git.
const URL_START = '^(?:[a-z][a-z0-9+.-]*://)?(?:[^@/]+@)?'
const PORT_AND_SEPARATOR = '(?::\\d+)?[:/]'
const URL_END = '(?:\\.git)?/?$'
const OWNER_GROUP = '(?<owner>.+)'
const REPO_GROUP = '(?<repo>[^/]+?)'

export const OWNER_PLACEHOLDER = '{owner}'
export const REPO_PLACEHOLDER = '{repo}'

export interface SimpleRuleFields {
    host: string
    /** The path after the host, with {owner} and {repo} where those parts go. */
    path: string
}

export const EMPTY_SIMPLE_FIELDS: SimpleRuleFields = {
    host: '',
    path: `${OWNER_PLACEHOLDER}/${REPO_PLACEHOLDER}`
}

function escapeForExpression(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function pathExpression(path: string): string {
    return path
        .split(/(\{owner\}|\{repo\})/)
        .map((part) =>
            part === OWNER_PLACEHOLDER
                ? OWNER_GROUP
                : part === REPO_PLACEHOLDER
                  ? REPO_GROUP
                  : escapeForExpression(part)
        )
        .join('')
}

/** The expression that reads URLs on `host` whose path looks like `path`. */
export function simpleRuleExpression({ host, path }: SimpleRuleFields): string {
    return URL_START + escapeForExpression(host) + PORT_AND_SEPARATOR + pathExpression(path) + URL_END
}

/** The host and path `expression` was written from, or null when it was written by hand. */
export function simpleFieldsOf(expression: string): SimpleRuleFields | null {
    if (!expression.startsWith(URL_START) || !expression.endsWith(URL_END)) return null
    const middle = expression.slice(URL_START.length, expression.length - URL_END.length)
    const separatorIndex = middle.indexOf(PORT_AND_SEPARATOR)
    if (separatorIndex === -1) return null

    const unescape = (text: string): string => text.replace(/\\(.)/g, '$1')
    const fields = {
        host: unescape(middle.slice(0, separatorIndex)),
        path: unescape(
            middle
                .slice(separatorIndex + PORT_AND_SEPARATOR.length)
                .replaceAll(OWNER_GROUP, OWNER_PLACEHOLDER)
                .replaceAll(REPO_GROUP, REPO_PLACEHOLDER)
        )
    }
    // Writing the fields again must give the same expression, or they don't describe it.
    return simpleRuleExpression(fields) === expression ? fields : null
}
