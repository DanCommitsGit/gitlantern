/** Each path in `uses` once, most recently used first, where a use is a path and its time in milliseconds since 1970. */
export function mostRecentFirst(uses: Iterable<readonly [path: string, usedAt: number]>): string[] {
    const lastUses = new Map<string, number>()
    for (const [path, usedAt] of uses) lastUses.set(path, Math.max(usedAt, lastUses.get(path) ?? 0))
    return [...lastUses].sort(([, first], [, second]) => second - first).map(([path]) => path)
}
