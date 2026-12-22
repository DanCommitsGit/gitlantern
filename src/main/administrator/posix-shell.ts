import type { AdministratorCommand } from './administrator'

function quoteForShell(text: string): string {
    return `'${text.replaceAll("'", "'\\''")}'`
}

/** One `/bin/sh` command line that runs each command while the ones before it succeed. */
export function shellCommandLine(commands: AdministratorCommand[]): string {
    return commands
        .map(({ program, arguments: programArguments }) =>
            [program, ...programArguments].map(quoteForShell).join(' ')
        )
        .join(' && ')
}
