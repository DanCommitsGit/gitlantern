// Git lists the files a switch would overwrite one per line, indented with a tab. The rest of the message is
// translated, but the paths aren't, and git's other refusals list no paths.
export function overwrittenPaths(switchOutput: string): string[] {
    return switchOutput
        .split(/\r?\n/)
        .filter((line) => line.startsWith('\t'))
        .map((line) => line.slice(1))
}
