import { useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import { initAction } from '../../shared/git-actions'
import type { OpenResult } from '../../shared/gitlantern-api'
import { previewAction } from './command-preview'
import { cloneAction } from './command-search/repository-actions'
import { useMenuDetails, useSearchActions } from './command-search/use-search-actions'
import { useMenuCommand } from './use-menu-command'

export const INIT_PREVIEW = previewAction(initAction(), 'Makes a new repository in a folder you choose.')

interface RepositoryStartersOptions {
    onOpen(folder: string): void
    onCreate(folder: string): void
    onCloned(result: OpenResult, record: CommandRecord): void
    onFailure(error: unknown): void
}

export interface RepositoryStarters {
    chooseToOpen(): void
    chooseToCreate(): void
    openClone(url?: string): void
    /** The Clone dialog's props, or null while it is closed. */
    cloneDialog: {
        initialUrl: string
        onCloned(result: OpenResult, record: CommandRecord): void
        onClose(): void
    } | null
}

/** Open, Create and Clone, for the File menu, Search commands and the buttons that do the same. */
export function useRepositoryStarters({
    onOpen,
    onCreate,
    onCloned,
    onFailure
}: RepositoryStartersOptions): RepositoryStarters {
    // The URL the Clone dialog starts with; null while the dialog is closed.
    const [cloneUrl, setCloneUrl] = useState<string | null>(null)

    async function chooseFolderThen(onChosen: (folder: string) => void): Promise<void> {
        try {
            const folder = await window.api.chooseFolder()
            if (folder !== null) onChosen(folder)
        } catch (error) {
            onFailure(error)
        }
    }

    const chooseToOpen = (): void => void chooseFolderThen(onOpen)
    const chooseToCreate = (): void => void chooseFolderThen(onCreate)
    const openClone = (url = ''): void => setCloneUrl(url)

    useMenuCommand('openRepository', chooseToOpen)
    useMenuCommand('createRepository', chooseToCreate)
    useMenuCommand('cloneRepository', () => openClone())
    useMenuDetails([['createRepository', { preview: INIT_PREVIEW }]])
    useSearchActions([cloneAction(openClone)])

    return {
        chooseToOpen,
        chooseToCreate,
        openClone,
        cloneDialog:
            cloneUrl === null
                ? null
                : {
                      initialUrl: cloneUrl,
                      onCloned: (result: OpenResult, record: CommandRecord): void => {
                          setCloneUrl(null)
                          onCloned(result, record)
                      },
                      onClose: (): void => setCloneUrl(null)
                  }
    }
}
