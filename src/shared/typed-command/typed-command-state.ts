/** A command someone typed, as it is now. */
export interface TypedCommandState {
    id: string
    /** What was typed, without the user names and passwords in URLs. */
    text: string
    /** What the command has printed, with colors kept as escape codes. */
    output: string
    /** Output was left out at the start or the end. */
    isCut: boolean
    isRunning: boolean
    /** Null while the command runs, and when it was stopped. */
    exitCode: number | null
    wasStopped: boolean
    /**
     * `answer` from the first prompt with no line end until the command ends, `input` while a command that reads input can
     * get more.
     */
    waitsFor: 'answer' | 'input' | null
    /** The command changes nothing, so it locks nothing. */
    onlyReads: boolean
}
