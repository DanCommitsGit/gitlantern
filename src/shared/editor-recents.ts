/** The other editors whose recent projects GitLantern lists, in the order they're shown. */
export const EDITORS = {
    vscode: 'VS Code',
    'android-studio': 'Android Studio',
    'intellij-idea': 'IntelliJ IDEA',
    pycharm: 'PyCharm',
    webstorm: 'WebStorm',
    phpstorm: 'PhpStorm',
    clion: 'CLion',
    goland: 'GoLand',
    rubymine: 'RubyMine',
    rustrover: 'RustRover',
    datagrip: 'DataGrip'
} as const

export type EditorId = keyof typeof EDITORS

export const EDITOR_IDS = Object.keys(EDITORS) as EditorId[]

export interface EditorRepository {
    path: string
    name: string
}

/** An editor installed on this computer, with the git repositories recently opened in it, most recent first. */
export interface EditorRecents {
    id: EditorId
    name: string
    repositories: EditorRepository[]
}
