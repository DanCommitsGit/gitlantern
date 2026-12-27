// Which question to ask before a typed line runs.
import { createHash } from 'node:crypto'
import type { TypedCommandQuestion } from '../../shared/gitlantern-api'
import type { CommandQuestion } from '../../shared/typed-command/command-question'
import { questionFor, type LineEffect } from '../../shared/typed-command/line-effect'

export interface QuestionInput {
    effect: LineEffect
    confirmedQuestions: readonly string[]
    // The questions about the line's pushes.
    checkPushes: () => Promise<CommandQuestion[]>
}

// The id changes with what the question says would be lost or started.
function identified(kind: 'start' | 'push' | 'loss', question: CommandQuestion): TypedCommandQuestion {
    const content = JSON.stringify([kind, question.title, question.detail])
    return { ...question, id: createHash('sha256').update(content).digest('hex').slice(0, 16) }
}

/**
 * The next question that isn't confirmed, or null when the line can run. A push is checked only once a program the
 * line starts is confirmed, because the check can start that program too.
 */
export async function nextQuestion({
    effect,
    confirmedQuestions,
    checkPushes
}: QuestionInput): Promise<TypedCommandQuestion | null> {
    const unconfirmed = (questions: TypedCommandQuestion[]): TypedCommandQuestion | null =>
        questions.find((question) => !confirmedQuestions.includes(question.id)) ?? null
    const startsSomething = effect.startsPrograms.length > 0 || effect.shellAliases.length > 0

    // What is asked before any push is checked.
    const first = startsSomething ? questionFor(effect) : effect.loss
    if (first !== null) {
        const question = unconfirmed([identified(startsSomething ? 'start' : 'loss', first)])
        if (question !== null) return question
    }
    // The first question already said what a push loses, unless it was about another command.
    const isAsked = ({ title, detail }: CommandQuestion): boolean =>
        startsSomething &&
        effect.loss === null &&
        title === effect.pushLoss?.title &&
        detail === effect.pushLoss.detail
    const pushQuestions = (await checkPushes()).filter((question) => !isAsked(question))
    return unconfirmed(pushQuestions.map((question) => identified('push', question)))
}
