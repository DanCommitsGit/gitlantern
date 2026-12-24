let openCount = 0

/** Counts a dialog as open until the returned function is called. */
export function addOpenDialog(): () => void {
    openCount += 1
    return () => {
        openCount -= 1
    }
}

export function isDialogOpen(): boolean {
    return openCount > 0
}
