import { withoutUrlCredentials } from './url-credentials'

interface KeyParts {
    section: string
    /** The part between the first and last dot, or null when the key has none. */
    subsection: string | null
    variable: string
}

function splitKey(key: string): KeyParts | null {
    const firstDot = key.indexOf('.')
    const lastDot = key.lastIndexOf('.')
    if (firstDot <= 0 || lastDot === key.length - 1) return null
    return {
        section: key.slice(0, firstDot),
        subsection: lastDot === firstDot ? null : key.slice(firstDot + 1, lastDot),
        variable: key.slice(lastDot + 1)
    }
}

/** True when git accepts `key` as a name: a section, an optional subsection and a variable name. */
export function isValidConfigKey(key: string): boolean {
    const parts = splitKey(key)
    // A name starting with "-" would be read as an option by any command that doesn't end its options first.
    if (parts === null || key.startsWith('-')) return false
    return (
        /^[A-Za-z0-9-]+$/.test(parts.section) &&
        /^[A-Za-z][A-Za-z0-9-]*$/.test(parts.variable) &&
        (parts.subsection === null || !/[\0\n]/.test(parts.subsection))
    )
}

/** The form `git config --list` prints: the section and variable in lower case, the subsection as written. */
export function normalizeConfigKey(key: string): string {
    const parts = splitKey(key)
    if (parts === null) return key.toLowerCase()
    const subsection = parts.subsection === null ? '' : `.${parts.subsection}`
    return `${parts.section.toLowerCase()}${subsection}.${parts.variable.toLowerCase()}`
}

/** The section of a key, in lower case. It is the part before the first dot. */
export function sectionOf(key: string): string {
    const dotIndex = key.indexOf('.')
    return (dotIndex === -1 ? key : key.slice(0, dotIndex)).toLowerCase()
}

function isPlaceholder(part: string): boolean {
    return part === '*' || /^<.+>$/.test(part)
}

/** The placeholders in a documented key, such as `<name>` in `remote.<name>.url`, in order. */
export function placeholdersOf(documentedName: string): string[] {
    const parts = splitKey(documentedName)
    if (parts === null) return []
    return [parts.subsection, parts.variable].filter(
        (part): part is string => part !== null && isPlaceholder(part)
    )
}

/** What to call a placeholder when asking for its value: `name` for `<name>`, and for `*`. */
export function placeholderLabel(placeholder: string): string {
    return placeholder === '*' ? 'name' : placeholder.slice(1, -1)
}

/** The key a documented key makes with each placeholder replaced by the next of `values`. */
export function fillPlaceholders(documentedName: string, values: readonly string[]): string {
    let nextValue = 0
    return documentedName
        .split('.')
        .map((part) => (isPlaceholder(part) ? (values[nextValue++] ?? part) : part))
        .join('.')
}

function matchesDocumentedParts(key: KeyParts, documented: KeyParts): boolean {
    if (key.section.toLowerCase() !== documented.section.toLowerCase()) return false
    if ((key.subsection === null) !== (documented.subsection === null)) return false
    if (
        documented.subsection !== null &&
        !isPlaceholder(documented.subsection) &&
        documented.subsection !== key.subsection
    ) {
        return false
    }
    return (
        isPlaceholder(documented.variable) || documented.variable.toLowerCase() === key.variable.toLowerCase()
    )
}

/** The documented key that `key` is an instance of, preferring the one with the fewest placeholders. */
export function matchDocumentedKey(key: string, documentedNames: readonly string[]): string | null {
    const keyParts = splitKey(key)
    if (keyParts === null) return null
    let best: { name: string; placeholderCount: number } | null = null
    for (const documentedName of documentedNames) {
        const documentedParts = splitKey(documentedName)
        if (documentedParts === null || !matchesDocumentedParts(keyParts, documentedParts)) continue
        const placeholderCount = placeholdersOf(documentedName).length
        if (best === null || placeholderCount < best.placeholderCount) {
            best = { name: documentedName, placeholderCount }
        }
    }
    return best?.name ?? null
}

/** `key` with the section and variable spelled as the documented key spells them, such as `core.autoCRLF`. */
export function displayConfigKey(key: string, documentedName: string | null): string {
    const keyParts = splitKey(key)
    const documentedParts = documentedName === null ? null : splitKey(documentedName)
    if (keyParts === null || documentedParts === null) return key
    const section = isPlaceholder(documentedParts.section) ? keyParts.section : documentedParts.section
    const variable = isPlaceholder(documentedParts.variable) ? keyParts.variable : documentedParts.variable
    const subsection = keyParts.subsection === null ? '' : `.${keyParts.subsection}`
    return `${section}${subsection}.${variable}`
}

// Keys that git reads every value of, so they can be set more than once.
const MULTI_VALUED_KEYS = [
    'remote.<name>.url',
    'remote.<name>.pushurl',
    'remote.<name>.fetch',
    'remote.<name>.push',
    'remote.<name>.serverOption',
    'remote.<name>.negotiationInclude',
    'remote.<name>.negotiationRestrict',
    'branch.<name>.merge',
    'credential.helper',
    'credential.<url>.helper',
    'http.extraHeader',
    'http.<url>.extraHeader',
    'safe.directory',
    'include.path',
    'includeIf.<condition>.path',
    'url.<base>.insteadOf',
    'url.<base>.pushInsteadOf',
    'versionsort.suffix',
    'transfer.hideRefs',
    'uploadpack.hideRefs',
    'receive.hideRefs',
    'fetch.negotiationTip',
    'push.pushOption',
    'notes.displayRef',
    'notes.rewriteRef',
    'blame.ignoreRevsFile',
    'log.excludeDecoration',
    'maintenance.repo',
    'format.headers',
    'format.to',
    'format.cc',
    'sendemail.to',
    'sendemail.cc',
    'sendemail.bcc',
    'sendemail.smtpServerOption',
    'sendemail.<identity>.to',
    'sendemail.<identity>.cc',
    'sendemail.<identity>.bcc',
    'sendemail.<identity>.smtpServerOption',
    'hook.<name>.event',
    'pack.island',
    'pack.preferBitmapTips',
    'tag.sort',
    'branch.sort'
]

/** True when git lets `key` have several values. */
export function isMultiValuedKey(key: string): boolean {
    return matchDocumentedKey(key, MULTI_VALUED_KEYS) !== null
}

function isHiddenValueKey(key: string): boolean {
    const parts = splitKey(normalizeConfigKey(key))
    if (parts === null) return false
    if (parts.section === 'http' && parts.variable === 'extraheader') return true
    return (
        parts.section === 'credential' &&
        (parts.variable.endsWith('username') || parts.variable.endsWith('password'))
    )
}

/** The value as it can be shown: `***` for a value that is entirely a secret, and a URL without its user name and password. */
export function maskedConfigValue(key: string, value: string): string {
    if (isHiddenValueKey(key)) return value === '' ? value : '***'
    return withoutUrlCredentials(value)
}

/** True when showing `value` as it is would show a secret. */
export function hasHiddenCredentials(key: string, value: string): boolean {
    return maskedConfigValue(key, value) !== value
}
