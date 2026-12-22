// Git lowercases section and variable names in `git config --list`, and keeps subsection case.
const PROGRAM_SETTING_PATTERNS = [
    /^core\.(sshcommand|hookspath|pager|editor|askpass|gitproxy|alternaterefscommand)$/,
    /^diff\.external$/,
    /^diff\..+\.(command|textconv)$/,
    /^filter\..+\.(clean|smudge|process)$/,
    /^merge\..+\.driver$/,
    /^(difftool|mergetool)\..+\.(cmd|path)$/,
    /^credential\.(.+\.)?helper$/,
    /^gpg\.(.+\.)?program$/,
    /^sequence\.editor$/,
    /^pager\./,
    /^remote\..+\.(uploadpack|receivepack|vcs)$/,
    /^trailer\..+\.(command|cmd)$/,
    /^(browser|man)\..+\.(cmd|path)$/,
    /^web\.browser$/,
    /^hook\..+\.command$/,
    /^sendemail\.(.+\.)?(sendmailcmd|tocmd|cccmd)$/
]

/** True when git would run a program because `name` has this value. `name` is in the form `git config --list` prints. */
export function isProgramSetting(name: string, value: string): boolean {
    if (name === 'core.fsmonitor') return value !== 'true' && value !== 'false'
    if (/^alias\./.test(name) || /^submodule\..+\.update$/.test(name)) return value.startsWith('!')
    return PROGRAM_SETTING_PATTERNS.some((pattern) => pattern.test(name))
}
