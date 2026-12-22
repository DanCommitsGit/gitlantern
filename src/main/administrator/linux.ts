import {
    runPromptingProgram,
    type AdministratorCommand,
    type AdministratorResult,
    type ProgramOutcome
} from './administrator'
import { shellCommandLine } from './posix-shell'

export function linuxArguments(commands: AdministratorCommand[]): string[] {
    const command =
        commands.length === 1
            ? [commands[0].program, ...commands[0].arguments]
            : ['/bin/sh', '-c', shellCommandLine(commands)]
    return ['--disable-internal-agent', ...command]
}

export function linuxResult({ exitCode, errorOutput }: ProgramOutcome): AdministratorResult {
    if (exitCode === 126) return { kind: 'declined' }
    if (exitCode === undefined || exitCode === 127) return { kind: 'unavailable' }
    return { kind: 'ran', exitCode, output: errorOutput }
}

export async function runAsLinuxAdministrator(
    commands: AdministratorCommand[]
): Promise<AdministratorResult> {
    return linuxResult(await runPromptingProgram('/usr/bin/pkexec', linuxArguments(commands)))
}
