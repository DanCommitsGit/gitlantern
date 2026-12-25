/**
 * The variables that say which program git and ssh ask. A program named by core.askPass stays in use, and on Linux so
 * does one the desktop session set in GIT_ASKPASS or SSH_ASKPASS.
 */
export function askpassVariables(
    platform: NodeJS.Platform,
    appEnvironment: NodeJS.ProcessEnv,
    scriptPath: string,
    hasCoreAskPass: boolean
): NodeJS.ProcessEnv {
    const isLinux = platform === 'linux'
    const keepsSshProgram = isLinux && !!appEnvironment['SSH_ASKPASS']
    // git falls back to SSH_ASKPASS, and GIT_ASKPASS would override both it and core.askPass.
    const keepsGitProgram = hasCoreAskPass || keepsSshProgram || (isLinux && !!appEnvironment['GIT_ASKPASS'])
    return {
        ...(keepsGitProgram ? {} : { GIT_ASKPASS: scriptPath }),
        ...(keepsSshProgram ? {} : { SSH_ASKPASS: scriptPath }),
        // ssh otherwise uses the program only where there is a display.
        SSH_ASKPASS_REQUIRE: 'force'
    }
}
