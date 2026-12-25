// Which question to ask before a typed line runs.
import { createHash } from 'node:crypto'
import type { TypedCommandQuestion } from '../../shared/gitlantern-api'
import type { CommandQuestion } from '../../shared/typed-command/command-question'
import { questionFor, type LineEffect } from '../../shared/typed-command/line-effect'

export interface QuestionInput {
    effect: LineEffect
    confirmedQuestions: readonly string[]
    // Asks git what the line's pushes would overwrite or delete. Empty when nothing, or when git can't tell.
    checkPushes: () => Promise<CommandQuestion[]>
    needsPushCheck: boolean
}

// The id changes with what the question says would be lost or started.
function identified(
    kind: 'start' | 'push' | 'loss' | 'push-loss',
    question: CommandQuestion
): TypedCommandQuestion {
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
    checkPushes,
    needsPushCheck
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
    const pushQuestions = needsPushCheck ? await checkPushes() : []
    if (pushQuestions.length > 0) {
        return unconfirmed(pushQuestions.map((question) => identified('push', question)))
    }
    // The first question already said what a push loses, unless it was about another command.
    const isPushLossAsked = startsSomething && effect.loss === null
    if (effect.pushLoss === null || isPushLossAsked) return null
    return unconfirmed([identified('push-loss', effect.pushLoss)])
}
