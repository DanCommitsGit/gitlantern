import { execFile } from 'node:child_process'
import { SCP_LIKE_URL, SITE_NAMES, WEB_HOSTS } from '../../shared/remote-hosts'
import { findOnPath } from '../find-on-path'

const SSH_URL = /^(?:ssh|git\+ssh|ssh\+git):\/\/(?:[^@/]*@)?([^/:]+)/i
// Nothing that could pass for an option or a second argument.
const HOST_ALIAS = /^[A-Za-z0-9_][A-Za-z0-9._-]*$/
const SSH_TIMEOUT_MILLISECONDS = 2000

export type ReadSshHostName = (hostAlias: string) => Promise<string | null>

const hostNames = new Map<string, Promise<string | null>>()

// The host ssh connects to for `hostAlias`, from the user's ssh configuration.
// shortcut: runs the ssh on PATH, not core.sshCommand, and keeps the answer until the app quits.
function readSshHostName(hostAlias: string): Promise<string | null> {
    let hostName = hostNames.get(hostAlias)
    if (hostName === undefined) {
        hostName = new Promise((resolve) => {
            const sshPath = findOnPath('ssh')
            if (sshPath === null) return resolve(null)
            execFile(
                sshPath,
                ['-G', hostAlias],
                { timeout: SSH_TIMEOUT_MILLISECONDS, windowsHide: true },
                (error, output) => resolve(error ? null : (/^hostname (\S+)/m.exec(output)?.[1] ?? null))
            )
        })
        hostNames.set(hostAlias, hostName)
    }
    return hostName
}

/** `url` with an SSH host alias, such as "work" in work:owner/repo, replaced by the host it stands for. */
export async function withSshHostName(
    url: string,
    readHostName: ReadSshHostName = readSshHostName
): Promise<string> {
    // "helper::address" hands the address to another program.
    const scpLike = url.includes('://') || url.includes('::') ? null : SCP_LIKE_URL.exec(url)
    const host = SSH_URL.exec(url)?.[1] ?? scpLike?.[1]
    if (host === undefined || !HOST_ALIAS.test(host)) return url
    // A configuration that sends a known host to another address changes the connection, not the web site.
    if (SITE_NAMES[host.toLowerCase()] !== undefined || WEB_HOSTS[host.toLowerCase()] !== undefined)
        return url

    const hostName = await readHostName(host)
    if (hostName === null || !HOST_ALIAS.test(hostName)) return url
    // The host starts the URL or follows the first "@" or "//", as user names hold neither.
    const start = url.search(new RegExp(`(?:^|@|//)${host.replaceAll('.', '\\.')}(?=[:/])`))
    const hostStart = url.indexOf(host, start)
    return url.slice(0, hostStart) + hostName + url.slice(hostStart + host.length)
}
