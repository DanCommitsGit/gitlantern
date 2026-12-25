import { existsSync, readFileSync } from 'node:fs'

/** The file `scripts/git-command-docs.mts` writes. */
export interface GitCommandDocs {
    gitVersion: string
    license: string
    source: string
    /** By command name, such as `push`. */
    commands: Record<string, { summary: string; options: { names: string[]; description: string }[] }>
}

/** Reads the command documentation file, or returns null when it isn't there. */
export function readGitCommandDocs(path: string): GitCommandDocs | null {
    return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as GitCommandDocs) : null
}
