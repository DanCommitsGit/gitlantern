import { findOnPath } from '../find-on-path'

// shortcut: apps started from the macOS Finder get a minimal PATH, which misses Homebrew's git. Search known folders when this reaches Mac testing.
export function findGitPath(searchPath?: string): string | null {
    return findOnPath('git', searchPath)
}
