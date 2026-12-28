import { Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import type { Remote } from '../../../shared/repository-types'
import type { RemoteUrlRule } from '../../../shared/settings'
import { readWithRule } from '../remote-urls/read-remote-url'
import { ruleProblem } from '../remote-urls/rule-problem'
import { RemoteUrlRuleWebPage } from './RemoteUrlRuleWebPage'
import { shortRemoteUrl } from '../remote-urls/short-remote-urls'
import {
    EMPTY_SIMPLE_FIELDS,
    simpleFieldsOf,
    simpleRuleExpression,
    type SimpleRuleFields
} from '../remote-urls/simple-rule'

type RuleForm = 'simple' | 'expression'

const FORM_LABELS: Record<RuleForm, string> = { simple: 'Simple', expression: 'Regular expression' }

interface RemoteUrlRuleEditorProps {
    rule: RemoteUrlRule
    // The open repository's remotes, or null when no repository is open.
    remotes: Remote[] | null
    onChange(rule: RemoteUrlRule): void
    onRemove(): void
}

export function RemoteUrlRuleEditor({
    rule,
    remotes,
    onChange,
    onRemove
}: RemoteUrlRuleEditorProps): React.JSX.Element {
    const fieldId = useId()
    const simpleFields = simpleFieldsOf(rule.expression)
    const [form, setForm] = useState<RuleForm>(simpleFields === null ? 'expression' : 'simple')
    const shownFields = simpleFields ?? EMPTY_SIMPLE_FIELDS
    const problem = ruleProblem(rule)

    function changeFields(fields: Partial<SimpleRuleFields>): void {
        onChange({ ...rule, expression: simpleRuleExpression({ ...shownFields, ...fields }) })
    }

    return (
        <div className="flex flex-col gap-2 rounded-md border border-line p-3">
            <div className="flex items-end gap-2">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <label className="text-label text-ink-2" htmlFor={`${fieldId}-name`}>
                        Site name
                    </label>
                    <input
                        className="input"
                        id={`${fieldId}-name`}
                        value={rule.name}
                        placeholder="Work"
                        onChange={(event) => onChange({ ...rule, name: event.target.value })}
                    />
                </div>
                <button className="button" type="button" onClick={onRemove}>
                    <Trash2 className="size-4" aria-hidden="true" />
                    <span className="centered-label">Remove</span>
                </button>
            </div>
            <div className="segmented self-start" role="group" aria-label="Rule written as">
                {(['simple', 'expression'] as const).map((choice) => (
                    <button
                        key={choice}
                        type="button"
                        aria-pressed={form === choice}
                        onClick={() => setForm(choice)}
                    >
                        {FORM_LABELS[choice]}
                    </button>
                ))}
            </div>
            {form === 'simple' ? (
                <>
                    {simpleFields === null && (
                        <p className="text-small text-attn">
                            Editing these fields replaces the hand-written expression.
                        </p>
                    )}
                    <div className="flex gap-2">
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <label className="text-label text-ink-2" htmlFor={`${fieldId}-host`}>
                                Host
                            </label>
                            <input
                                className="input font-mono"
                                id={`${fieldId}-host`}
                                value={shownFields.host}
                                placeholder="git.example.com"
                                spellCheck={false}
                                onChange={(event) => changeFields({ host: event.target.value })}
                            />
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <label className="text-label text-ink-2" htmlFor={`${fieldId}-path`}>
                                Path
                            </label>
                            <input
                                className="input font-mono"
                                id={`${fieldId}-path`}
                                value={shownFields.path}
                                spellCheck={false}
                                aria-describedby={`${fieldId}-path-help`}
                                onChange={(event) => changeFields({ path: event.target.value })}
                            />
                        </div>
                    </div>
                    <p className="text-small text-ink-2" id={`${fieldId}-path-help`}>
                        Put {'{owner}'} and {'{repo}'} where they come in the path.
                    </p>
                </>
            ) : (
                <div className="flex flex-col gap-1">
                    <label className="text-label text-ink-2" htmlFor={`${fieldId}-expression`}>
                        Regular expression
                    </label>
                    <input
                        className="input font-mono"
                        id={`${fieldId}-expression`}
                        value={rule.expression}
                        spellCheck={false}
                        aria-describedby={`${fieldId}-expression-help`}
                        onChange={(event) => onChange({ ...rule, expression: event.target.value })}
                    />
                    <p className="text-small text-ink-2" id={`${fieldId}-expression-help`}>
                        Name the parts (?&lt;owner&gt;…) and (?&lt;repo&gt;…). The owner can be left out.
                    </p>
                </div>
            )}
            <RemoteUrlRuleWebPage
                webPage={rule.webPage ?? ''}
                onChange={(webPage) => onChange({ ...rule, webPage: webPage || undefined })}
            />
            {problem !== null && (
                <p className="text-small text-danger" aria-live="polite">
                    {problem}
                </p>
            )}
            {problem === null && <RuleTest rule={rule} remotes={remotes} />}
        </div>
    )
}

function RuleTest({ rule, remotes }: { rule: RemoteUrlRule; remotes: Remote[] | null }): React.JSX.Element {
    if (remotes === null) {
        return <p className="text-small text-ink-2">Open a repository to try this rule on its remotes.</p>
    }
    if (remotes.length === 0) return <p className="text-small text-ink-2">This repository has no remotes.</p>
    return (
        <ul
            className="flex flex-col gap-0.5 border-t border-line pt-2 text-small"
            aria-label="This rule on the open repository's remotes"
        >
            {remotes.map((remote) => {
                const read = readWithRule(rule, remote.url)
                return (
                    <li key={remote.name} className="flex gap-2">
                        <span className="flex-none">{remote.name}</span>
                        <span className={read === null ? 'text-ink-2' : 'font-mono'}>
                            {read === null ? 'Not matched' : shortRemoteUrl(read, true)}
                        </span>
                    </li>
                )
            })}
        </ul>
    )
}
