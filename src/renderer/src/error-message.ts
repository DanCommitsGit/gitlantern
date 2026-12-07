// Electron puts this before the message of an error thrown in the main process.
const REMOTE_PREFIX = /^Error invoking remote method '[^']*': (?:[A-Za-z]*Error: )?/

export function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message.replace(REMOTE_PREFIX, '') : String(error)
}
