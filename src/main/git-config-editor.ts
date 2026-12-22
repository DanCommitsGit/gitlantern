import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import type { RunAsAdministrator } from './administrator/administrator'
import { needsAdministrator } from './administrator/needs-administrator'
import type { CommandRecord } from '../shared/command-record'
import type {
    ConfigFileScope,
    ConfigScope,
    DocumentedConfigKey,
    GitConfigChange,
    GitConfigEntry,
    GitConfigSaveResult,
    GitConfigSnapshot,
    GitConfigTarget
} from '../shared/git-config'
import { configChangeAction } from './git/config-actions'
import { absoluteConfigPath, isSamePath, readConfigFiles, withForwardSlashes } from './git/config-files'
import { readDocumentedKeys } from './git/config-keys'
import { readConfigList } from './git/config-list'
import { withoutSecrets } from './git/hide-secrets'
import { isInIncludedGit } from './git/included-git'
import { runAction } from './git/run-action'
import type { Git } from './git/run-git'
import { CONFIG_LOG_DESCRIPTION, saveSystemConfig, secretsOf } from './git/save-system-config'

/** What the editor needs from the window's repository session. */
export interface GitConfigEditorHost {
    /** Throws when no git has been found. */
    git(): Git
    repositoryPath(): string | null
    /**
     * Called before a write to a file the repository's own config reads, such as `.git/config`. The returned function
     * is called after the write succeeded.
     */
    beforeRepositoryConfigWrite(): Promise<() => Promise<void>>
    installedGitPath(): string | null
    runAsAdministrator: RunAsAdministrator
    /** Called after a write created the system file, which the included git only reads once git is checked again. */
    systemFileCreated(): Promise<void>
}

const REPOSITORY_SCOPES: readonly ConfigScope[] = ['local', 'worktree']

/** Reads every git config file and changes values in them. */
export class GitConfigEditor {
    // Every include file read since the repository was opened, with the scope whose file includes it. A file whose
    // last setting was removed is no longer listed by git, and must stay writable so the setting can be put back.
    private readonly includeFileScopes = new Map<string, ConfigScope>()
    private includeFilesRepositoryPath: string | undefined

    constructor(private readonly host: GitConfigEditorHost) {}

    async read(): Promise<GitConfigSnapshot> {
        const git = this.host.git()
        const repositoryPath = this.host.repositoryPath() ?? undefined
        // Git reads the repository around the app's own folder when no folder is given.
        const entries = (await readConfigList(git, repositoryPath))
            .filter(({ scope }) => repositoryPath !== undefined || scope === 'system' || scope === 'global')
            .map((entry) => ({
                ...entry,
                file:
                    entry.file === null
                        ? null
                        : repositoryPath === undefined
                          ? withForwardSlashes(entry.file)
                          : absoluteConfigPath(repositoryPath, entry.file)
            }))
        const files = await readConfigFiles(git, repositoryPath, entries)
        const snapshotEntries = entries.map((listed): GitConfigEntry => {
            const entry =
                listed.file !== null && isInIncludedGit(listed.file)
                    ? { ...listed, scope: 'included-git' as const }
                    : listed
            const scopeFile =
                entry.scope === 'command' || entry.scope === 'included-git' ? null : files[entry.scope]
            return {
                ...entry,
                isIncluded: entry.file !== null && scopeFile !== null && !isSamePath(entry.file, scopeFile)
            }
        })
        if (repositoryPath !== this.includeFilesRepositoryPath) this.includeFileScopes.clear()
        this.includeFilesRepositoryPath = repositoryPath
        for (const { scope, file, isIncluded } of snapshotEntries) {
            if (isIncluded) this.includeFileScopes.set(file!, scope)
        }
        const worktreeConfigValue = snapshotEntries.findLast(
            ({ name }) => name === 'extensions.worktreeconfig'
        )?.value
        return {
            hasRepository: repositoryPath !== undefined,
            isWorktreeConfigEnabled: ['true', 'yes', 'on', '1'].includes(
                worktreeConfigValue?.toLowerCase() ?? ''
            ),
            files,
            entries: snapshotEntries,
            filesNeedingAdministrator: await this.findFilesNeedingAdministrator(files.system)
        }
    }

    readKeys(): Promise<DocumentedConfigKey[]> {
        return readDocumentedKeys(this.host.git())
    }

    async change({ target, name, operation }: GitConfigChange): Promise<CommandRecord> {
        const git = this.host.git()
        const repositoryPath = this.host.repositoryPath()
        const { scopeOption, typedScopeOption, scope, file } = await this.resolveTarget(target)
        const afterWrite = REPOSITORY_SCOPES.includes(scope)
            ? await this.host.beforeRepositoryConfigWrite()
            : null
        const wasMissing = scope === 'system' && !existsSync(file!)
        const record = withoutSecrets(
            await runAction(
                { ...git, repositoryPath: repositoryPath ?? undefined },
                configChangeAction(scopeOption, name, operation, typedScopeOption),
                { logDescription: CONFIG_LOG_DESCRIPTION }
            ),
            secretsOf({ name, operation })
        )
        if (record.exitCode === 0) await afterWrite?.()
        if (wasMissing && existsSync(file!)) await this.host.systemFileCreated()
        return record
    }

    /** Saves changes to the system file and the files it includes, and to no others. */
    async saveSystem(changes: GitConfigChange[]): Promise<GitConfigSaveResult> {
        const git = this.host.git()
        const systemFile = await this.readSystemFile()
        const resolved = await Promise.all(
            changes.map(async ({ target, name, operation }) => {
                const { scope, file, typedScopeOption } = await this.resolveTarget(target, systemFile)
                if (scope !== 'system') throw new Error('Only system settings are saved this way')
                return { file: file!, typedScopeOption, name, operation }
            })
        )
        const wasMissing = systemFile !== null && !existsSync(systemFile)
        const result = await saveSystemConfig({
            git,
            administratorGit: this.host.installedGitPath() ?? git.gitPath,
            changes: resolved,
            runAsAdministrator: this.host.runAsAdministrator
        })
        if (wasMissing && existsSync(systemFile)) await this.host.systemFileCreated()
        return result
    }

    /** The file of a scope, created empty if there is none. */
    async fileToOpen(scope: ConfigFileScope): Promise<string> {
        const path = (await this.readFiles())[scope]
        if (path === null) throw new Error('There is no file to open')
        try {
            await writeFile(path, '', { flag: 'wx' })
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'EEXIST') return path
            throw new Error("This file doesn't exist yet.", { cause: error })
        }
        if (scope === 'system') await this.host.systemFileCreated()
        return path
    }

    private async readFiles(): Promise<Record<ConfigFileScope, string | null>> {
        const git = this.host.git()
        const repositoryPath = this.host.repositoryPath() ?? undefined
        return readConfigFiles(git, repositoryPath, await readConfigList(git, repositoryPath))
    }

    private async readSystemFile(): Promise<string | null> {
        return (await this.readFiles()).system
    }

    private async findFilesNeedingAdministrator(systemFile: string | null): Promise<string[]> {
        if (systemFile === null) return []
        const includeFiles = [...this.includeFileScopes]
            .filter(([, scope]) => scope === 'system')
            .map(([path]) => path)
        const files = [systemFile, ...includeFiles]
        const needed = await Promise.all(files.map((path) => needsAdministrator(path)))
        return files.filter((_, index) => needed[index])
    }

    /** `systemFile` saves reading it again when the caller already has it. */
    private async resolveTarget(
        target: GitConfigTarget,
        systemFile?: string | null
    ): Promise<{
        scopeOption: string[]
        typedScopeOption: string[]
        scope: ConfigScope
        /** The path of the system file or include file, and null for the other scopes. */
        file: string | null
    }> {
        if (target.kind === 'system') {
            // `--system` can mean the included git's own file when that git is in use.
            const file = systemFile === undefined ? await this.readSystemFile() : systemFile
            if (file === null) throw new Error('There are no system settings to change')
            return { scopeOption: ['--file', file], typedScopeOption: ['--system'], scope: 'system', file }
        }
        if (target.kind !== 'file') {
            if (REPOSITORY_SCOPES.includes(target.kind) && this.host.repositoryPath() === null)
                throw new Error('No repository is open')
            const scopeOption = [`--${target.kind}`]
            return { scopeOption, typedScopeOption: scopeOption, scope: target.kind, file: null }
        }
        const includeFile = [...this.includeFileScopes].find(([path]) => isSamePath(path, target.path))
        if (includeFile === undefined) throw new Error("That file isn't one git reads settings from")
        const [path, scope] = includeFile
        const scopeOption = ['--file', path]
        return { scopeOption, typedScopeOption: scopeOption, scope, file: path }
    }
}
