/** Which commits a `commits` view lists. */
export interface TypedLogQuery {
    // The listArguments of the view, and nothing else.
    listArguments: string[]
    // What -n or --max-count allows, or null without one.
    limit: number | null
    showsGraph: boolean
}
