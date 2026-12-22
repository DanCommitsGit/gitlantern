import { join } from 'node:path'
import {
    runPromptingProgram,
    type AdministratorCommand,
    type AdministratorResult,
    type ProgramOutcome
} from './administrator'

const PROGRAM_VARIABLE = 'GITLANTERN_ADMINISTRATOR_PROGRAM'
const ARGUMENTS_VARIABLE = 'GITLANTERN_ADMINISTRATOR_ARGUMENTS'
// Exit codes of the start script itself, outside the range git uses.
const DECLINED_EXIT_CODE = 1223
const NOT_STARTED_EXIT_CODE = 9001
const MAX_ARGUMENTS_LENGTH = 32_000

export function windowsPowerShellPath(): string {
    return join(
        process.env['SystemRoot'] ?? 'C:\\Windows',
        'System32',
        'WindowsPowerShell',
        'v1.0',
        'powershell.exe'
    )
}

/** Quotes one argument the way Windows programs split their command line. */
export function quoteWindowsArgument(argument: string): string {
    return `"${argument.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`
}

// PowerShell also ends a single-quoted string at the curly single quotes.
export function quotePowerShell(text: string): string {
    return `'${text.replace(/['\u2018\u2019\u201a\u201b]/g, '$&$&')}'`
}

function encodedCommandArguments(script: string): string[] {
    return [
        '-NoProfile',
        '-NonInteractive',
        '-EncodedCommand',
        Buffer.from(script, 'utf16le').toString('base64')
    ]
}

/** The script that starts a program, asking for an administrator's approval when `asksForApproval` is true. */
export function startScript(asksForApproval: boolean): string {
    return [
        "$ErrorActionPreference = 'Stop'",
        "$ProgressPreference = 'SilentlyContinue'",
        'try {',
        '    $start = New-Object System.Diagnostics.ProcessStartInfo',
        `    $start.FileName = $env:${PROGRAM_VARIABLE}`,
        `    $start.Arguments = $env:${ARGUMENTS_VARIABLE}`,
        ...(asksForApproval ? ["    $start.Verb = 'runas'"] : []),
        '    $start.UseShellExecute = $true',
        "    $start.WindowStyle = 'Hidden'",
        '    $process = [System.Diagnostics.Process]::Start($start)',
        '} catch {',
        '    $failure = $_.Exception',
        '    while ($failure.InnerException) { $failure = $failure.InnerException }',
        // 1223 is ERROR_CANCELLED, from clicking No. The exception's message is translated.
        `    if ($failure.NativeErrorCode -eq 1223) { exit ${DECLINED_EXIT_CODE} }`,
        `    exit ${NOT_STARTED_EXIT_CODE}`,
        '}',
        '$process.WaitForExit()',
        'exit $process.ExitCode'
    ].join('\n')
}

// Runs inside the elevated PowerShell, which has no console to show.
function severalCommandsScript(commands: AdministratorCommand[]): string {
    return [
        "$ErrorActionPreference = 'Stop'",
        "$ProgressPreference = 'SilentlyContinue'",
        ...commands.map(({ program, arguments: programArguments }) =>
            [
                `$start = New-Object System.Diagnostics.ProcessStartInfo ${quotePowerShell(program)}, ${quotePowerShell(programArguments.map(quoteWindowsArgument).join(' '))}`,
                '$start.UseShellExecute = $false',
                '$start.CreateNoWindow = $true',
                '$process = [System.Diagnostics.Process]::Start($start)',
                '$process.WaitForExit()',
                'if ($process.ExitCode -ne 0) { exit $process.ExitCode }'
            ].join('\n')
        )
    ].join('\n')
}

/** The PowerShell to start for `commands`, or null when they are too long for a Windows command line. */
export function windowsInvocation(
    commands: AdministratorCommand[],
    asksForApproval: boolean
): { programArguments: string[]; environment: Record<string, string> } | null {
    const [program, programArguments] =
        commands.length === 1
            ? [commands[0].program, commands[0].arguments.map(quoteWindowsArgument).join(' ')]
            : [windowsPowerShellPath(), encodedCommandArguments(severalCommandsScript(commands)).join(' ')]
    if (programArguments.length > MAX_ARGUMENTS_LENGTH) return null
    return {
        programArguments: encodedCommandArguments(startScript(asksForApproval)),
        environment: { [PROGRAM_VARIABLE]: program, [ARGUMENTS_VARIABLE]: programArguments }
    }
}

export function windowsResult({ exitCode }: ProgramOutcome): AdministratorResult {
    if (exitCode === DECLINED_EXIT_CODE) return { kind: 'declined' }
    if (exitCode === undefined || exitCode === NOT_STARTED_EXIT_CODE) return { kind: 'unavailable' }
    return { kind: 'ran', exitCode, output: '' }
}

export async function runAsWindowsAdministrator(
    commands: AdministratorCommand[]
): Promise<AdministratorResult> {
    const invocation = windowsInvocation(commands, true)
    if (invocation === null)
        return { kind: 'refused', message: 'These changes are too long to save at once.' }
    return windowsResult(
        await runPromptingProgram(
            windowsPowerShellPath(),
            invocation.programArguments,
            invocation.environment
        )
    )
}
