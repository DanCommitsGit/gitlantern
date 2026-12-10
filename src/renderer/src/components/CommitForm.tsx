import { FileText, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import { pasteIntoSummary } from '../../../shared/commit-message'
import { hasCommitOption, isDryRun, type CommitRequest } from '../../../shared/commit-options'
import { commitAction, continueOperationAction } from '../../../shared/git-actions'
import type { Identity } from '../../../shared/gitlantern-api'
import type { Operation } from '../../../shared/repository-types'
import type { CommitFormRequest, FixupTarget } from '../commit-form-request'
import { previewAction } from '../command-preview'
import { errorMessage } from '../error-message'
import { useSettings } from '../settings/settings-context'
import { GLOSSARY } from '../glossary'
import { splitPerson } from '../../../shared/person'
import { shortHashOf } from '../../../shared/short-hash'
import { continueOperation } from '../operation-actions'
import { summaryCount } from '../summary-count'
import { useAmend, type CommitMessage } from '../use-amend'
import { useCommitDraft } from '../use-commit-draft'
import { useCommitTemplate } from '../use-commit-template'
import { useMessageReplacement } from '../use-message-replacement'
import { useCommitOptions } from '../use-commit-options'
import { CommandButton } from './CommandButton'
import { CommitOptionList } from './CommitOptionList'
import { CommitOptionMenu } from './CommitOptionMenu'
import { FixupStrip } from './FixupStrip'
import { Hint } from './Hint'
import { ReplaceMessageDialog } from './ReplaceMessageDialog'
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
    repositoryPath: string
    branchName: string | null
    stagedCount: number
    hasCommits: boolean
    identity: Identity
    message: CommitMessage
    // While git is stopped in an operation, the button continues it instead of committing.
    operation: Operation | null
    conflictCount: number
    formRequest: CommitFormRequest | null
    onMessageChange(message: CommitMessage): void
    runCommand(command: () => Promise<CommandRecord>): Promise<CommandRecord | null>
}

export function CommitForm({
    repositoryPath,
    branchName,
    stagedCount,
    hasCommits,
    identity,
    message,
    operation,
    conflictCount,
    formRequest,
    onMessageChange: setMessage,
    runCommand
}: CommitFormProps): React.JSX.Element {
    const [failureMessage, setFailureMessage] = useState<string | null>(null)
    const { fileListStyle, summaryLimit } = useSettings().settings
    const amendState = useAmend(message, setMessage)
    const optionsState = useCommitOptions()
    const template = useCommitTemplate()
    const replacement = useMessageReplacement(message, setMessage)

    // A fixup request starts a fixup or squash commit. An Amend request or switching branches cancels it.
    const [fixup, setFixup] = useState<FixupTarget | null>(null)
    const [fixupSeenFor, setFixupSeenFor] = useState<{
        formRequest: CommitFormRequest | null
        branchName: string | null
    }>({ formRequest: null, branchName })
    if (formRequest !== fixupSeenFor.formRequest || branchName !== fixupSeenFor.branchName) {
        setFixupSeenFor({ formRequest, branchName })
        if (branchName !== fixupSeenFor.branchName || formRequest?.kind === 'amend') setFixup(null)
        else if (formRequest?.kind === 'fixup') setFixup(formRequest.target)
    }
    const activeFixup = operation === null ? fixup : null

    const trimmedSummary = message.summary.trim()
    // Git writes the summary of a fixup or squash commit, so the form shows git's summary, not the typed one.
    const shownSummary =
        activeFixup === null ? message.summary : `${activeFixup.kind}! ${activeFixup.subject}`
    const count = summaryCount(shownSummary, summaryLimit)
    const { amend, lastCommit } = amendState
    // No saving while amending or while git is stopped in an operation, because the form then shows another message.
    // The saved draft stays as it was.
    useCommitDraft(repositoryPath, message, operation === null && !amend)
    const request: CommitRequest = {
        summary: trimmedSummary,
        description: message.description,
        amend,
        keepMessage: amendState.keepsMessage,
        options: optionsState.options,
        ...(activeFixup === null
            ? {}
            : { fixup: { kind: activeFixup.kind, commitHash: activeFixup.commitHash } })
    }
    const hasSomethingToCommit = stagedCount > 0 || amend || hasCommitOption(request.options, '--allow-empty')
    const needsSummary =
        trimmedSummary === '' &&
        activeFixup === null &&
        !hasCommitOption(request.options, '--allow-empty-message')
    const canCommit =
        hasSomethingToCommit && !needsSummary && (!amend || lastCommit !== null) && optionsState.complete
    const canContinue = conflictCount === 0 && trimmedSummary !== ''
    const authorOption = optionsState.added.find((option) => option.definition.name === '--author')
    const shortcutLabel = window.api.platform === 'darwin' ? 'Cmd+Enter' : 'Ctrl+Enter'

    async function commit(): Promise<void> {
        if (operation !== null) {
            if (canContinue) await continueOperation(runCommand, message)
            return
        }
        if (!canCommit) return

        const record = await runCommand(() => window.api.commit(request))
        if (record === null) return
        if (record.exitCode !== 0) {
            setFailureMessage(record.output)
            return
        }
        setFailureMessage(null)
        if (isDryRun(request)) return
        // A fixup commit leaves the typed summary and description unused, so they stay for the next commit.
        if (activeFixup?.kind !== 'fixup') setMessage({ summary: '', description: '' })
        setFixup(null)
        amendState.clear()
        optionsState.clear()
    }

    function setAmend(nextAmend: boolean): void {
        amendState.setAmend(nextAmend).catch((error: unknown) => setFailureMessage(errorMessage(error)))
    }

    // The message lives above the form and ticking Amend reads the last commit, so requests wait for an effect.
    const handledFormRequest = useRef<CommitFormRequest | null>(null)
    useEffect(() => {
        if (formRequest === null || formRequest === handledFormRequest.current) return
        handledFormRequest.current = formRequest
        if (formRequest.kind === 'amend') {
            if (!amend) setAmend(true)
        } else if (formRequest.kind === 'fixup') {
            if (amend) setAmend(false)
        } else if (formRequest.askFirstAs !== undefined) {
            replacement.replace(
                { summary: formRequest.summary, description: formRequest.description },
                formRequest.askFirstAs
            )
        } else {
            amendState.clear()
            setMessage({ summary: formRequest.summary, description: formRequest.description })
        }
    })

    // The Amend checkbox applies to the branch it was ticked on, so switching branches clears it.
    const amendBranchName = useRef(branchName)
    useEffect(() => {
        if (amendBranchName.current === branchName) return
        amendBranchName.current = branchName
        if (amend) setAmend(false)
    })

    const descriptionField = useRef<HTMLTextAreaElement>(null)

    // Enter moves to the description. Shift+Enter adds a summary line.
    function moveToDescriptionOnEnter(event: KeyboardEvent<HTMLTextAreaElement>): void {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
        if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return
        event.preventDefault()
        descriptionField.current?.focus()
    }

    function splitPastedMessage(event: ClipboardEvent<HTMLTextAreaElement>): void {
        if (activeFixup !== null) return
        const field = event.currentTarget
        const pasted = pasteIntoSummary(
            message,
            field.selectionStart,
            field.selectionEnd,
            event.clipboardData.getData('text/plain')
        )
        if (pasted === null) return
        event.preventDefault()
        setMessage(pasted)
    }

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
            {activeFixup !== null && <FixupStrip target={activeFixup} onCancel={() => setFixup(null)} />}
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
            <textarea
                className="input block field-sizing-content max-h-[calc(3lh+10px)] resize-none"
                id="commit-summary"
                rows={1}
                readOnly={activeFixup !== null}
                value={shownSummary}
                onChange={(event) => setMessage({ ...message, summary: event.target.value })}
                onKeyDown={moveToDescriptionOnEnter}
                onPaste={splitPastedMessage}
            />
            <div className="flex items-center justify-between gap-2">
                <label className="text-label text-ink-2" htmlFor="commit-description">
                    <Hint entry={GLOSSARY.description}>Description</Hint>
                </label>
                {template !== null && operation === null && activeFixup === null && (
                    <button
                        className="button button-quiet min-h-6 gap-1 px-1.5 text-small"
                        type="button"
                        onClick={() => replacement.replace(template, 'the template')}
                    >
                        <FileText className="size-3.5" />
                        <span className="centered-label">Insert template</span>
                    </button>
                )}
            </div>
            <textarea
                ref={descriptionField}
                className="input block field-sizing-content max-h-[calc(10lh+10px)] min-h-[calc(3lh+10px)] resize-none"
                id="commit-description"
                // A fixup commit has no description.
                disabled={activeFixup?.kind === 'fixup'}
                value={activeFixup?.kind === 'fixup' ? '' : message.description}
                onChange={(event) => setMessage({ ...message, description: event.target.value })}
            />
            {lastCommit !== null && (
                <span className="text-small text-ink-3">Message of {lastCommit.shortHash}</span>
            )}
            <CommitOptionList state={optionsState} />
            <div className="flex items-center justify-between gap-2">
                <label className="flex min-h-[1lh] items-center gap-2 text-ink-2">
                    <input
                        type="checkbox"
                        checked={amend}
                        disabled={!hasCommits || operation !== null || activeFixup !== null}
                        onChange={(event) => setAmend(event.target.checked)}
                    />
                    <span className="centered-label">Amend last commit</span>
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
            {branchName === null && operation === null && (
                <p className="text-small text-attn">
                    You&apos;re not on a branch. New commits here won&apos;t belong to any branch.
                </p>
            )}
            {operation === null ? (
                <CommandButton
                    className="button button-primary min-h-8.5 px-3.5"
                    disabled={!canCommit}
                    preview={previewAction(
                        commitAction(request),
                        activeFixup !== null
                            ? `Saves the staged changes as a commit for ${shortHashOf(activeFixup.commitHash)}, to fold in later with git rebase --autosquash`
                            : amend
                              ? 'Replaces the last commit with one that has this message and the staged changes'
                              : 'Saves the staged changes as a new point in history'
                    )}
                    onClick={() => void commit()}
                >
                    {activeFixup !== null
                        ? `Commit ${activeFixup.kind}${branchName === null ? '' : ` to ${branchName}`}`
                        : amend && lastCommit !== null
                          ? `Amend ${lastCommit.shortHash}`
                          : commitButtonLabel(branchName, fileListStyle === 'checkboxes' ? stagedCount : 0)}
                </CommandButton>
            ) : (
                <CommandButton
                    className="button button-primary min-h-8.5 px-3.5"
                    disabled={!canContinue}
                    preview={previewAction(
                        continueOperationAction(operation.kind),
                        `Commits with this message and continues the ${operation.kind}`
                    )}
                    onClick={() => void commit()}
                >
                    Continue {operation.kind}
                </CommandButton>
            )}
            <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-small text-ink-3">
                    {operation !== null && conflictCount > 0
                        ? 'Resolve every conflict to continue.'
                        : operation === null && !hasSomethingToCommit
                          ? 'Stage a file to commit it.'
                          : operation === null && needsSummary
                            ? 'Write a summary to commit.'
                            : authorOption !== undefined && authorOption.value.trim() !== ''
                              ? `As ${authorName(authorOption.value)}`
                              : `As ${identity.name}, ${identity.email}`}
                </span>
                <span className="flex-none text-small text-ink-3">{shortcutLabel}</span>
            </div>
            {replacement.pending !== null && (
                <ReplaceMessageDialog
                    replacementName={replacement.pending.name}
                    onReplace={replacement.confirm}
                    onCancel={replacement.cancel}
                />
            )}
        </div>
    )
}
