import type { CommandFlag } from '../../shared/typed-command/suggestion-types'
import type { GitCommandDocs } from './git-command-docs'

type Option = GitCommandDocs['commands'][string]['options'][number]

function bare(name: string): string {
    return name.replace(/=$/, '')
}

// The documentation also groups flags that differ, such as --ours and --theirs. Only a short and a long spelling
// are taken to mean the same.
function otherSpellings(option: Option, name: string): string[] {
    const spellings = [...new Set(option.names.filter((spelling) => !spelling.startsWith('--no-')).map(bare))]
    const isPair =
        spellings.length === 2 && spellings.filter((spelling) => !spelling.startsWith('--')).length === 1
    return isPair && spellings.includes(bare(name))
        ? spellings.filter((spelling) => spelling !== bare(name))
        : []
}

/** Which documented flags that git didn't list to add: all of them, those without a long spelling, or none. */
export type UnlistedFlags = 'all' | 'short' | 'none'

/** git's flags with the documentation's descriptions, then the documented flags that `unlistedFlags` asks for. */
export function documentedFlags(
    gitFlags: string[],
    options: Option[],
    unlistedFlags: UnlistedFlags
): CommandFlag[] {
    const flags = gitFlags.map((name) => {
        const option = options.find((candidate) =>
            candidate.names.some((other) => bare(other) === bare(name))
        )
        return {
            name,
            description: option?.description ?? '',
            sameAs: option ? otherSpellings(option, name) : []
        }
    })
    if (unlistedFlags === 'none') return flags

    const listed = new Set(gitFlags.map(bare))
    const unlisted = options
        .filter((option) => !option.names.some((name) => listed.has(bare(name))))
        .filter((option) => unlistedFlags === 'all' || !option.names.some((name) => name.startsWith('--')))
        .map((option) => {
            const name =
                option.names.find((spelling) => spelling.startsWith('--') && !spelling.startsWith('--no-')) ??
                option.names[0]
            return { name, description: option.description, sameAs: otherSpellings(option, name) }
        })
    return [...flags, ...unlisted]
}
