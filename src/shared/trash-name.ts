// "Recycle Bin" on Windows, "Trash" elsewhere.
export function trashNameOf(platform: string): string {
    return platform === 'win32' ? 'Recycle Bin' : 'Trash'
}
