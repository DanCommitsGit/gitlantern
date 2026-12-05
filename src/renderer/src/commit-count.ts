export function commitCount(count: number): string {
    return count === 1 ? '1 commit' : `${count} commits`
}
