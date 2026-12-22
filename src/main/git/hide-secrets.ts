import type { CommandRecord } from '../../shared/command-record'
import { quoteForDisplay } from '../../shared/git-actions'

function replaceAllText(text: string, search: string, replacement: string): string {
    return search === '' ? text : text.split(search).join(replacement)
}

/** The text with each secret, quoted for a command or not, replaced by ***. */
export function hideSecrets(text: string, secrets: readonly string[]): string {
    return secrets.reduce(
        (shown, secret) =>
            replaceAllText(replaceAllText(shown, quoteForDisplay(secret), '***'), secret, '***'),
        text
    )
}

/** Hides each secret that a change names, in the command and in git's message. */
export function withoutSecrets(record: CommandRecord, secrets: readonly string[]): CommandRecord {
    return {
        ...record,
        typedCommand: hideSecrets(record.typedCommand, secrets),
        ranCommand: hideSecrets(record.ranCommand, secrets),
        exactCommand: hideSecrets(record.exactCommand, secrets),
        output: hideSecrets(record.output, secrets)
    }
}
