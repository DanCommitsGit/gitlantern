import { TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import { hasCommitOption, isDryRun, type CommitRequest } from '../../../shared/commit-options'
import { commitAction } from '../../../shared/git-actions'
import type { Identity } from '../../../shared/gitlantern-api'
import type { CommitFormRequest } from '../commit-form-request'
import { previewAction } from '../command-preview'
import { errorMessage } from '../error-message'
import { useSettings } from '../settings/settings-context'
import { GLOSSARY } from '../glossary'
import { splitPerson } from '../../../shared/person'
import { summaryCount } from '../summary-count'
import { useAmend } from '../use-amend'
import { useCommitOptions } from '../use-commit-options'
import { CommandButton } from './CommandButton'
import { CommitOptionList } from './CommitOptionList'
import { CommitOptionMenu } from './CommitOptionMenu'
import { Hint } from './Hint'
import { TextTooltip } from './TextTooltip'

// The checkbox list has no Staged list, so the button says how many files go in.
function commitButtonLabel(branchName: string | null, fileCount: number): string {
    const files = fileCount === 0 ? '' : ` ${fileCount} ${fileCount === 1 ? 'file' : 'files'}`
    return branchName === null ? `Commit${files}` : `Commit${files} to ${branchName}`
}

// Turns "Name <email>" into "Name, email" for the line under the button.
function authorName(author: string): string {
    const { name, email } = splitPerson(author)
    return email === '' ? name : `${name}, ${email}`
}

interface CommitFormProps {
    branchName: string | null
    stagedCount: number
    hasCommits: boolean
    identity: Identity
    formRequest: CommitFormRequest | null
    runCommand(command: () => Promise<CommandRecord>): Promise<CommandRecord | null>
}

export function CommitForm({
    branchName,
    stagedCount,
    hasCommits,
    identity,
    formRequest,
    runCommand
}: CommitFormProps): React.JSX.Element {
    const [message, setMessage] = useState({ summary: '', description: '' })
    const [failureMessage, setFailureMessage] = useState<string | null>(null)
    const { fileListStyle, summaryLimit } = useSettings().settings
    const amendState = useAmend(message, setMessage)
    const optionsState = useCommitOptions()

    const trimmedSummary = message.summary.trim()
    const count = summaryCount(message.summary, summaryLimit)
    const { amend, lastCommit } = amendState
    const request: CommitRequest = {
        summary: trimmedSummary,
        description: message.description,
        amend,
        keepMessage: amendState.keepsMessage,
        options: optionsState.options
    }
    const hasSomethingToCommit = stagedCount > 0 || amend || hasCommitOption(request.options, '--allow-empty')
    const canCommit =
        hasSomethingToCommit &&
        (trimmedSummary !== '' || hasCommitOption(request.options, '--allow-empty-message')) &&
        (!amend || lastCommit !== null) &&
        optionsState.complete
    const authorOption = optionsState.added.find((option) => option.definition.name === '--author')
    const shortcutLabel = window.api.platform === 'darwin' ? 'Cmd+Enter' : 'Ctrl+Enter'

    async function commit(): Promise<void> {
        if (!canCommit) return

        const record = await runCommand(() => window.api.commit(request))
        if (record === null) return
        if (record.exitCode !== 0) {
            setFailureMessage(record.output)
            return
        }
        setFailureMessage(null)
        if (isDryRun(request)) return
        setMessage({ summary: '', description: '' })
        amendState.clear()
        optionsState.clear()
    }

    function setAmend(nextAmend: boolean): void {
        amendState.setAmend(nextAmend).catch((error: unknown) => setFailureMessage(errorMessage(error)))
    }

    // The last formRequest acted on.
    const [shownFormRequest, setShownFormRequest] = useState<CommitFormRequest | null>(null)
    if (formRequest !== shownFormRequest) {
        setShownFormRequest(formRequest)
        if (formRequest?.kind === 'message') {
            amendState.clear()
            setMessage({ summary: formRequest.summary, description: formRequest.description })
        }
    }

    // Ticking Amend reads the last commit, so it waits for an effect.
    const handledAmendRequest = useRef<CommitFormRequest | null>(null)
    useEffect(() => {
        if (formRequest?.kind !== 'amend' || formRequest === handledAmendRequest.current) return
        handledAmendRequest.current = formRequest
        if (!amend) setAmend(true)
    })

    // The Amend checkbox applies to the branch it was ticked on, so switching branches clears it.
    const amendBranchName = useRef(branchName)
    useEffect(() => {
        if (amendBranchName.current === branchName) return
        amendBranchName.current = branchName
        if (amend) setAmend(false)
    })

    function commitOnShortcut(event: KeyboardEvent): void {
        // Key presses in the Option menu popup bubble here through the React tree, though the popup is rendered outside the form.
        if (!event.currentTarget.contains(event.target as Node)) return
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault()
            void commit()
        }
    }

    return (
        <div className="commit-form" onKeyDown={commitOnShortcut}>
            <div className="flex items-center justify-between gap-2">
                <label className="text-label text-ink-2" htmlFor="commit-summary">
                    <Hint entry={GLOSSARY.summary}>Summary</Hint>
                </label>
                {count.hint === null ? (
                    <span className="text-small text-ink-3">{count.text}</span>
                ) : (
                    <TextTooltip text={count.hint}>
                        <span
                            className={`cursor-help text-small ${count.overLimit ? 'text-attn' : 'text-ink-3'}`}
                            tabIndex={0}
                        >
                            {count.text}
                        </span>
                    </TextTooltip>
                )}
            </div>
            <input
                className="input"
                id="commit-summary"
                value={message.summary}
                onChange={(event) => setMessage({ ...message, summary: event.target.value })}
            />
            <label className="text-label text-ink-2" htmlFor="commit-description">
                <Hint entry={GLOSSARY.description}>Description</Hint>
            </label>
            <textarea
                className="input block resize-none"
                id="commit-description"
                rows={3}
                value={message.description}
                onChange={(event) => setMessage({ ...message, description: event.target.value })}
            />
            {lastCommit !== null && (
                <span className="text-small text-ink-3">Message of {lastCommit.shortHash}</span>
            )}
            <CommitOptionList state={optionsState} />
            <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-ink-2">
                    <input
                        type="checkbox"
                        checked={amend}
                        disabled={!hasCommits}
                        onChange={(event) => setAmend(event.target.checked)}
                    />
                    Amend last commit
                </label>
                <CommitOptionMenu
                    addedNames={optionsState.added.map((option) => option.definition.name)}
                    onAdd={optionsState.add}
                />
            </div>
            {lastCommit?.pushedTo != null && (
                <div className="banner banner-warning flex items-start gap-2">
                    <TriangleAlert className="size-4 flex-none" />
                    {lastCommit.shortHash} is already on {lastCommit.pushedTo}. Amending will mean a force
                    push.
                </div>
            )}
            {failureMessage !== null && <div className="banner banner-danger">{failureMessage}</div>}
            {branchName === null && (
                <p className="text-small text-attn">
                    You&apos;re not on a branch. New commits here won&apos;t belong to any branch.
                </p>
            )}
            <CommandButton
                className="button button-primary min-h-8.5 px-3.5"
                disabled={!canCommit}
                preview={previewAction(
                    commitAction(request),
                    amend
                        ? 'Replaces the last commit with one that has this message and the staged changes'
                        : 'Saves the staged changes as a new point in history'
                )}
                onClick={() => void commit()}
            >
                {amend && lastCommit !== null
                    ? `Amend ${lastCommit.shortHash}`
                    : commitButtonLabel(branchName, fileListStyle === 'checkboxes' ? stagedCount : 0)}
            </CommandButton>
            <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-small text-ink-3">
                    {!hasSomethingToCommit
                        ? 'Stage a file to commit it.'
                        : authorOption !== undefined && authorOption.value.trim() !== ''
                          ? `As ${authorName(authorOption.value)}`
                          : `As ${identity.name}, ${identity.email}`}
                </span>
                <span className="flex-none text-small text-ink-3">{shortcutLabel}</span>
            </div>
        </div>
    )
}
