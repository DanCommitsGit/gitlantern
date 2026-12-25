import { editorScriptPath } from './askpass-script'

// git runs this with sh and adds the file's path.
const EDITOR = '"$GITLANTERN_EDITOR"'

export function editorVariables(askpassScriptPath: string): NodeJS.ProcessEnv {
    return {
        GIT_EDITOR: EDITOR,
        GIT_SEQUENCE_EDITOR: EDITOR,
        GITLANTERN_EDITOR: editorScriptPath(askpassScriptPath)
    }
}
