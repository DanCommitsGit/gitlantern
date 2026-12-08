import type { RemoteUrlRule } from '../../../shared/settings'
import { compileRuleExpression } from './read-remote-url'
import { REPO_PLACEHOLDER, simpleFieldsOf } from './simple-rule'

/** What stops `rule` from reading any URL, or null when nothing does. */
export function ruleProblem(rule: RemoteUrlRule): string | null {
    if (rule.name.trim() === '') return 'Give the site a name.'
    const fields = simpleFieldsOf(rule.expression)
    if (fields !== null) {
        if (fields.host === '') return 'Add the host.'
        if (!fields.path.includes(REPO_PLACEHOLDER)) return `Add ${REPO_PLACEHOLDER} to the path.`
        return null
    }
    if (compileRuleExpression(rule.expression) === null) return "This isn't a valid regular expression."
    if (!rule.expression.includes('(?<repo>')) return 'Add (?<repo>…) around the repository name.'
    return null
}
