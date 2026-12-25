import { chmod, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// git and ssh run this with the question as its argument, and read the answer from what it prints. dash, which is sh
// on many Linux systems, has no /dev/tcp. LC_ALL=C makes ${#1} count bytes.
function askpassScript(platform: NodeJS.Platform): string {
    return `${platform === 'win32' ? '#!/bin/sh' : '#!/usr/bin/env bash'}
LC_ALL=C
exec 3<>"/dev/tcp/127.0.0.1/$GITLANTERN_ASK_PORT" || exit 1
printf '%s\\n%s\\n%s\\n%s\\n%s' "$GITLANTERN_ASK_TOKEN" "$SSH_ASKPASS_PROMPT" "$PPID" "\${#1}" "$1" >&3
IFS= read -r status <&3 && [ "$status" = ok ] || exit 1
IFS= read -r answer <&3 || exit 1
printf '%s\\n' "$answer"
`
}

/** Writes the askpass script into `folder`, replacing an older one, and returns its path with forward slashes. */
export async function writeAskpassScript(folder: string): Promise<string> {
    const scriptPath = join(folder, 'askpass.sh')
    await mkdir(folder, { recursive: true })
    await writeFile(scriptPath, askpassScript(process.platform))
    await chmod(scriptPath, 0o700)
    return scriptPath.replaceAll('\\', '/')
}
