import { execa } from 'execa'
import { prepareGit, type GitRepository } from './run-git'

// The answer at the start of the output and how many characters it takes up, or null while it is incomplete.
export type TakeAnswer<Answer> = (output: string) => { answer: Answer; length: number } | null

/**
 * A git command that keeps running and answers one request at a time. Output is read as latin1, one character for
 * each byte. A request rejects with git's message when git stops before answering it.
 */
export class GitStream {
    private output = ''
    private errorOutput = ''
    private failure: Error | null = null
    private check: () => void = () => {}
    private readonly subprocess

    constructor(repository: GitRepository, gitArguments: string[]) {
        const { fullArguments, env } = prepareGit({ ...repository, gitArguments })
        this.subprocess = execa(repository.gitPath, fullArguments, {
            env,
            buffer: false,
            // Keeps execa from stopping git when the app quits.
            cleanup: false,
            reject: false
        })
        this.subprocess.stdout.on('data', (chunk: Buffer) => {
            this.output += chunk.toString('latin1')
            this.check()
        })
        this.subprocess.stderr.on('data', (chunk: Buffer) => (this.errorOutput += chunk.toString()))
        // Git can't be asked anything more, so it is stopped, and its end rejects the waiting request.
        this.subprocess.stdin.on('error', () => this.subprocess.kill())
        void this.subprocess.then((result) => {
            this.failure = new Error(this.errorOutput.trim() || result.shortMessage || 'git stopped')
            this.check()
        })
    }

    ask<Answer>(input: string | Uint8Array, takeAnswer: TakeAnswer<Answer>): Promise<Answer> {
        return new Promise((resolve, reject) => {
            this.check = () => {
                const taken = takeAnswer(this.output)
                if (taken === null && this.failure === null) return
                this.check = () => {}
                if (taken === null) return reject(this.failure)
                this.output = this.output.slice(taken.length)
                resolve(taken.answer)
            }
            if (this.failure === null) this.subprocess.stdin.write(input)
            this.check()
        })
    }

    // Waits for git to exit, so that it no longer holds the repository's folder.
    async close(): Promise<void> {
        this.subprocess.stdin.end()
        await this.subprocess
    }
}
