/** Seven made-up commits for the graph preview in Settings: two merges whose side branches start from the same commit. */
export const GRAPH_PREVIEW_COMMITS = [
    { hash: 'merge-one', parentHashes: ['merge-two', 'side-tip'], isHead: true },
    { hash: 'side-tip', parentHashes: ['side-base'], isHead: false },
    { hash: 'merge-two', parentHashes: ['main', 'other-tip'], isHead: false },
    { hash: 'other-tip', parentHashes: ['side-base'], isHead: false },
    { hash: 'side-base', parentHashes: ['main'], isHead: false },
    { hash: 'main', parentHashes: ['root'], isHead: false },
    { hash: 'root', parentHashes: [], isHead: false }
] as const
