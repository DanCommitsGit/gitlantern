/** Receives lines from the git code for the log file. */
export interface GitReporter {
    info(message: string): void
    warning(message: string): void
}

// Silent until index.ts calls setGitReporter, so tests that run git write nothing.
let reporter: GitReporter = { info: () => {}, warning: () => {} }

export function setGitReporter(nextReporter: GitReporter): void {
    reporter = nextReporter
}

export function reportGitInfo(message: string): void {
    reporter.info(message)
}

export function reportGitWarning(message: string): void {
    reporter.warning(message)
}
