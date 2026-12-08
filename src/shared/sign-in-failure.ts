// What git, curl and ssh print when a remote turns down the sign-in or git can't ask for one.
const SIGN_IN_FAILURE_PATTERNS = [
    /terminal prompts disabled/i,
    /could not read (username|password)/i,
    /authentication failed/i,
    /invalid username or password/i,
    /HTTP Basic: Access denied/i,
    /requested URL returned error: (401|403)/i,
    /Permission denied \(publickey/i
]

/** Whether the output of a command that contacted a remote says signing in to the remote failed. */
export function isSignInFailure(output: string): boolean {
    return SIGN_IN_FAILURE_PATTERNS.some((pattern) => pattern.test(output))
}
