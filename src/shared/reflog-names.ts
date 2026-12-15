import type { ReflogSource } from './reflog-types'

/** The name a person types for the ref, such as "HEAD", "main" or "origin/main". */
export function shortRefOf(source: ReflogSource): string {
    return source.kind === 'head' ? 'HEAD' : source.name
}

/** The full name of the ref, which git can't read as an option or as a tag. */
export function fullRefOf(source: ReflogSource): string {
    if (source.kind === 'head') return 'HEAD'
    return `refs/${source.kind === 'branch' ? 'heads' : 'remotes'}/${source.name}`
}
