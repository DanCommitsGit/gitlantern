import type { CommandView } from '../../shared/typed-command/command-view'
import type { TypedLogQuery } from '../../shared/typed-command/typed-log'

/** A typed command whose commits History lists. Each request is a new object, so opening it again reads again. */
export interface TypedLogRequest {
    line: string
    query: TypedLogQuery
}

export function typedLogOf(
    { listArguments, limit, graph }: Extract<CommandView, { kind: 'commits' }>,
    line: string
): TypedLogRequest {
    return { line, query: { listArguments, limit, showsGraph: graph === 'shown' } }
}
