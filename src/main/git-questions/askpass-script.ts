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

/** What the askpass script is given as SSH_ASKPASS_PROMPT when git runs it as its editor. */
export const EDIT_PROMPT_KIND = 'gitlantern-edit'

// git quotes the name of an editor that fails, so git's editor is this script behind a short variable.
const EDITOR_SCRIPT = `#!/bin/sh
SSH_ASKPASS_PROMPT=${EDIT_PROMPT_KIND}
export SSH_ASKPASS_PROMPT
exec "$(dirname "$0")/askpass.sh" "$@" >/dev/null
`

/** The script `writeAskpassScript` writes beside the askpass script for git to run as its editor. */
export function editorScriptPath(askpassScriptPath: string): string {
    return askpassScriptPath.replace(/askpass\.sh$/, 'editor.sh')
}

async function writeScript(path: string, contents: string): Promise<void> {
    await writeFile(path, contents)
    await chmod(path, 0o700)
}

/**
 * Writes the askpass and editor scripts into `folder`, replacing older ones, and returns the askpass script's path with
 * forward slashes.
 */
export async function writeAskpassScript(folder: string): Promise<string> {
    const scriptPath = join(folder, 'askpass.sh')
    await mkdir(folder, { recursive: true })
    await writeScript(scriptPath, askpassScript(process.platform))
    await writeScript(editorScriptPath(scriptPath), EDITOR_SCRIPT)
    return scriptPath.replaceAll('\\', '/')
}
