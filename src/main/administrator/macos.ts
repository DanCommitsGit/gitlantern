import {
    runPromptingProgram,
    type AdministratorCommand,
    type AdministratorResult,
    type ProgramOutcome
} from './administrator'
import { shellCommandLine } from './posix-shell'

export function macosArguments(commands: AdministratorCommand[]): string[] {
    return [
        '-e',
        'on run argv',
        '-e',
        'do shell script (item 1 of argv) with administrator privileges',
        '-e',
        'end run',
        shellCommandLine(commands)
    ]
}

// osascript ends its error message with the AppleScript error number, or the shell command's exit code, in brackets.
export function macosResult({ exitCode, errorOutput }: ProgramOutcome): AdministratorResult {
    if (exitCode === undefined) return { kind: 'unavailable' }
    if (exitCode === 0) return { kind: 'ran', exitCode, output: '' }
    const errorNumber = Number(/\((-?\d+)\)$/.exec(errorOutput)?.[1] ?? exitCode)
    if (errorNumber === -128) return { kind: 'declined' }
    return { kind: 'ran', exitCode: errorNumber, output: errorOutput }
}

export async function runAsMacosAdministrator(
    commands: AdministratorCommand[]
): Promise<AdministratorResult> {
    return macosResult(await runPromptingProgram('/usr/bin/osascript', macosArguments(commands)))
}
