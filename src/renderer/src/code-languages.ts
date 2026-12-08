import { bundledLanguages, type BundledLanguage } from 'shiki/langs'

// Extensions that aren't Shiki language ids or aliases, and the language each one maps to.
const LANGUAGE_BY_EXTENSION: Record<string, BundledLanguage> = {
    h: 'cpp',
    hh: 'cpp',
    hpp: 'cpp',
    hxx: 'cpp',
    cc: 'cpp',
    cxx: 'cpp',
    m: 'objective-c',
    mm: 'objective-cpp',
    pyi: 'python',
    pyw: 'python',
    pl: 'perl',
    pm: 'perl',
    ex: 'elixir',
    exs: 'elixir',
    ml: 'ocaml',
    cljs: 'clojure',
    fsx: 'fsharp',
    gradle: 'groovy',
    htm: 'html',
    xhtml: 'html',
    svg: 'xml',
    xsd: 'xml',
    plist: 'xml',
    psm1: 'powershell',
    mk: 'make',
    cfg: 'ini',
    conf: 'ini',
    editorconfig: 'ini',
    gitattributes: 'ini',
    npmrc: 'ini',
    env: 'dotenv'
}

/** The language of the file at `path`, from its extension, or its whole name when it has no dot; null when none is known. */
export function languageOf(path: string): BundledLanguage | null {
    const name = (path.split('/').at(-1) ?? path).toLowerCase()
    const dot = name.lastIndexOf('.')
    const extension = dot === -1 ? name : name.slice(dot + 1)
    if (Object.hasOwn(LANGUAGE_BY_EXTENSION, extension)) return LANGUAGE_BY_EXTENSION[extension]
    return Object.hasOwn(bundledLanguages, extension) ? (extension as BundledLanguage) : null
}
