import type { EditorId } from '../../shared/editor-recents'

export interface EditorApp {
    /** The program's file names on Windows, in lowercase. */
    windows: readonly string[]
    /** The app's names in the Applications folders on macOS. */
    macos: readonly string[]
    /** The command on Linux. */
    linux: string
}

// GitHub Desktop is a git client, so it isn't offered as an editor.
export const EDITOR_APPS: Record<Exclude<EditorId, 'github-desktop'>, EditorApp> = {
    vscode: { windows: ['code.exe'], macos: ['Visual Studio Code'], linux: 'code' },
    'visual-studio': { windows: ['devenv.exe'], macos: [], linux: 'devenv' },
    'android-studio': { windows: ['studio64.exe', 'studio.exe'], macos: ['Android Studio'], linux: 'studio' },
    'intellij-idea': { windows: ['idea64.exe'], macos: ['IntelliJ IDEA', 'IntelliJ IDEA CE'], linux: 'idea' },
    pycharm: { windows: ['pycharm64.exe'], macos: ['PyCharm', 'PyCharm CE'], linux: 'pycharm' },
    webstorm: { windows: ['webstorm64.exe'], macos: ['WebStorm'], linux: 'webstorm' },
    phpstorm: { windows: ['phpstorm64.exe'], macos: ['PhpStorm'], linux: 'phpstorm' },
    clion: { windows: ['clion64.exe'], macos: ['CLion'], linux: 'clion' },
    goland: { windows: ['goland64.exe'], macos: ['GoLand'], linux: 'goland' },
    rubymine: { windows: ['rubymine64.exe'], macos: ['RubyMine'], linux: 'rubymine' },
    rustrover: { windows: ['rustrover64.exe'], macos: ['RustRover'], linux: 'rustrover' },
    datagrip: { windows: ['datagrip64.exe'], macos: ['DataGrip'], linux: 'datagrip' }
}
