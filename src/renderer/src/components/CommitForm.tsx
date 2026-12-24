import { FileText, TriangleAlert } from 'lucide-react'
import {
    useContext,
    useEffect,
    useEffectEvent,
    useRef,
    useState,
    type ClipboardEvent,
    type KeyboardEvent
} from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import { pasteIntoSummary } from '../../../shared/commit-message'
import { hasCommitOption, isDryRun, type CommitRequest } from '../../../shared/commit-options'
import type { Identity } from '../../../shared/gitlantern-api'
import type { Operation } from '../../../shared/repository-types'
import type { CommitFormRequest, FixupTarget } from '../commit-form-request'
import { commitFormActions } from '../command-search/changes-actions'
import { useSearchActions } from '../command-search/use-search-actions'
import { commitButtonOf } from '../commit-button'
import { RepositoryLockContext } from '../repository-lock'
import { errorMessage } from '../error-message'
import { useSettings } from '../settings/settings-context'
import { GLOSSARY } from '../glossary'
import { splitPerson } from '../../../shared/person'
import { summaryCount } from '../summary-count'
import { useAmend, type CommitMessage } from '../use-amend'
import { useAmendAcrossStops } from '../use-amend-across-stops'
import type { OperationSteps } from '../use-operation-steps'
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
import { RunningLabel } from './RunningLabel'
import { SplitCommitButton } from './SplitCommitButton'
import { TextTooltip } from './TextTooltip'
import { isPlainEnter, isSubmitShortcut } from '../submit-shortcut'

// Turns "Name <email>" into "Name, email" for the line under the button.
function authorName(author: string): string {
    const { name, email } = splitPerson(author)
    return email === '' ? name : `${name}, ${email}`
}

interface CommitFormProps {
    repositoryPath: string
    branchName: string | null
    headHash: string | null
    stagedCount: number
    hasUnstagedTrackedChanges: boolean
    hasCommits: boolean
    identity: Identity
    message: CommitMessage
    // While git is stopped with a commit or conflict waiting, the button continues instead of committing.
    operation: Operation | null
    conflictCount: number
    formRequest: CommitFormRequest | null
    // Shows the form and passes it the request.
    onOpenForm(request: CommitFormRequest): void
    steps: OperationSteps
    // Why the button can't be used while git is stopped in a rebase, or null.
    stepBlockedReason: string | null
    // The form is about to commit, continue or split.
    onStep(): void
    onAmendingChange(isAmending: boolean): void
    onMessageChange(message: CommitMessage): void
    // Replaces the message that comes back once git is done.
    onTypedMessageChange(message: CommitMessage): void
    // Unticks Amend and fills the form with the message.
    onMessageRestored(message: CommitMessage): void
    runCommand(command: () => Promise<CommandRecord>): Promise<CommandRecord | null>
}

export function CommitForm({
    repositoryPath,
    branchName,
    headHash,
    stagedCount,
    hasUnstagedTrackedChanges,
    hasCommits,
    identity,
    message,
    operation,
    conflictCount,
    formRequest,
    onOpenForm,
    steps,
    stepBlockedReason,
    onStep,
    onAmendingChange,
    onMessageChange: setMessage,
    onTypedMessageChange: keepTypedMessage,
    onMessageRestored,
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
    const reportAmending = useEffectEvent((amending: boolean) => onAmendingChange(amending))
    useEffect(() => reportAmending(amend), [amend])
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
    const authorOption = optionsState.added.find((option) => option.definition.name === '--author')
    const shortcutLabel = window.api.platform === 'darwin' ? 'Cmd+Enter' : 'Ctrl+Enter'

    const button = commitButtonOf({
        operation,
        request,
        branchName,
        fixup: activeFixup,
        amendedHash: lastCommit?.shortHash ?? null,
        stagedCount,
        isCountingFiles: fileListStyle === 'checkboxes',
        conflictCount,
        hasUnstagedTrackedChanges,
        canCommit,
        hasSomethingToCommit,
        needsSummary
    })
    // Whether git has a commit or conflict waiting, which the form's message belongs to.
    const isAwaitingContinue = operation !== null && operation.pause === undefined
    const isRunning = steps.runningStep !== null
    const isRunningThis =
        (steps.runningStep === 'continue' || steps.runningStep === 'amend-and-continue') &&
        button.kind !== 'commit'

    useSearchActions(
        commitFormActions({
            button,
            hasSomethingToCommit,
            conflictCount,
            isStepRunning: isRunning,
            stepBlockedReason,
            lockReason: useContext(RepositoryLockContext),
            isAmendDisabled: !hasCommits || isAwaitingContinue || activeFixup !== null,
            focusSummary: () => onOpenForm({ kind: 'focus' }),
            amend: () => onOpenForm({ kind: 'amend' })
        })
    )

    async function commit(): Promise<void> {
        if (button.isDisabled || isRunning || stepBlockedReason !== null) return
        // A dry run leaves git where it is.
        if (button.kind === 'continue' || !isDryRun(request)) onStep()
        if (button.kind === 'continue') {
            await steps.continueOperation(message)
            return
        }
        if (button.kind === 'amend-and-continue') {
            const outcome = await steps.amendAndContinue(request)
            if (outcome === null) return
            setFailureMessage(outcome.failureMessage)
            // The next stop, or the end of the rebase, sets the message and Amend.
            if (outcome.failureMessage === null) optionsState.clear()
            return
        }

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

    async function splitCommit(): Promise<void> {
        // Read before the reset, which moves HEAD and so unticks Amend.
        const hasText = message.summary.trim() !== '' || message.description.trim() !== ''
        const keptMessage = lastCommit !== null || hasText ? message : operation?.pause?.headMessage
        onStep()
        const record = await steps.splitCommit()
        if (record === null) return
        setFailureMessage(record.exitCode === 0 ? null : record.output)
        if (record.exitCode === 0 && keptMessage !== undefined) onMessageRestored(keptMessage)
    }

    function setAmend(nextAmend: boolean): void {
        amendState.setAmend(nextAmend).catch((error: unknown) => setFailureMessage(errorMessage(error)))
    }

    useAmendAcrossStops({
        operation,
        branchName,
        headHash,
        amendState,
        setAmend,
        keepTypedMessage,
        onNewStop: () => setFailureMessage(null)
    })

    // The message lives above the form and ticking Amend reads the last commit, so requests wait for an effect.
    const handledFormRequest = useRef<CommitFormRequest | null>(null)
    useEffect(() => {
        if (formRequest === null || formRequest === handledFormRequest.current) return
        handledFormRequest.current = formRequest
        if (formRequest.kind === 'focus') {
            summaryField.current?.focus()
        } else if (formRequest.kind === 'amend') {
            if (!amend) setAmend(true)
        } else if (formRequest.kind === 'fixup') {
            // A fixup can't start while git is stopped, so Amend stays as it is.
            if (amend && operation === null) setAmend(false)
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

    const summaryField = useRef<HTMLTextAreaElement>(null)
    const descriptionField = useRef<HTMLTextAreaElement>(null)

    // Enter moves to the description. Shift+Enter adds a summary line.
    function moveToDescriptionOnEnter(event: KeyboardEvent<HTMLTextAreaElement>): void {
        if (!isPlainEnter(event)) return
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
        if (isSubmitShortcut(event)) {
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
                ref={summaryField}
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
                {template !== null && !isAwaitingContinue && activeFixup === null && (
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
            <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex min-h-[1lh] items-center gap-2 text-ink-2">
                    <input
                        type="checkbox"
                        checked={amend}
                        disabled={!hasCommits || isAwaitingContinue || activeFixup !== null}
                        onChange={(event) => setAmend(event.target.checked)}
                    />
                    <span className="centered-label">Amend last commit</span>
                </label>
                {operation?.pause?.canSplit && (
                    <SplitCommitButton
                        hasStagedFiles={stagedCount > 0}
                        isStepRunning={isRunning}
                        stepBlockedReason={stepBlockedReason}
                        onSplit={() => void splitCommit()}
                    />
                )}
                <div className="ml-auto">
                    <CommitOptionMenu
                        addedNames={optionsState.added.map((option) => option.definition.name)}
                        onAdd={optionsState.add}
                    />
                </div>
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
            <CommandButton
                className="button button-primary min-h-8.5 px-3.5 disabled:data-running:cursor-progress disabled:data-running:opacity-100"
                data-running={isRunningThis || undefined}
                // A disabled button shows no hover note, so a blocked one is aria-disabled only.
                disabled={stepBlockedReason === null && (button.isDisabled || isRunning)}
                aria-disabled={stepBlockedReason !== null || undefined}
                note={stepBlockedReason ?? undefined}
                preview={button.preview}
                onClick={() => void commit()}
            >
                {isRunningThis ? <RunningLabel label="Continuing…" /> : button.label}
            </CommandButton>
            <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-small text-ink-3">
                    {button.hint ??
                        (authorOption !== undefined && authorOption.value.trim() !== ''
                            ? `As ${authorName(authorOption.value)}`
                            : `As ${identity.name}, ${identity.email}`)}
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
