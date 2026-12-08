// "3 commits are only on fix and will be lost.", with " and origin/fix," after fix when remoteBranchName is given.
export function lostCommitsText(count: number, branchName: string, remoteBranchName: string | null): string {
    const commits = count === 1 ? '1 commit is' : `${count} commits are`
    return remoteBranchName === null
        ? `${commits} only on ${branchName} and will be lost.`
        : `${commits} only on ${branchName} and ${remoteBranchName}, and will be lost.`
}
