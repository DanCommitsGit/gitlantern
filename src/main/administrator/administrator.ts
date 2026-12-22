import { execa } from 'execa'

export interface AdministratorCommand {
    program: string
    arguments: string[]
}

export type AdministratorResult =
    /** `output` is empty on Windows, where only the exit code of an elevated program can be read. */
    | { kind: 'ran'; exitCode: number; output: string }
    | { kind: 'declined' }
    | { kind: 'unavailable' }
    /** Nothing was run, for the reason in `message`. */
    | { kind: 'refused'; message: string }

/** Runs the commands in order after one administrator prompt, and stops at the first one that fails. */
export type RunAsAdministrator = (commands: AdministratorCommand[]) => Promise<AdministratorResult>

export interface ProgramOutcome {
    /** Undefined when the program could not be started or was ended by a signal. */
    exitCode: number | undefined
    errorOutput: string
}

// No time limit, because the user may take a while to answer the prompt.
export async function runPromptingProgram(
    program: string,
    programArguments: string[],
    environment?: NodeJS.ProcessEnv
): Promise<ProgramOutcome> {
    const result = await execa(program, programArguments, { env: environment, reject: false })
    return { exitCode: result.exitCode, errorOutput: result.stderr.trim() }
}
