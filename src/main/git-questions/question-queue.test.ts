import { describe, expect, it, vi } from 'vitest'
import type { NewGitQuestion } from '../../shared/git-questions'
import { QuestionQueue } from './question-queue'

const question: NewGitQuestion = { kind: 'other', text: 'Code:', isRetry: false }
const signal = new AbortController().signal

describe('QuestionQueue', () => {
    it('shows questions one after another', async () => {
        const onChange = vi.fn()
        const queue = new QuestionQueue(onChange)
        const first = queue.ask(question, signal)
        const second = queue.ask({ ...question, text: 'Other:' }, signal)

        expect(onChange).toHaveBeenCalledTimes(1)
        queue.answer(queue.current()!.id, { username: '', secret: 'a' })

        await expect(first).resolves.toEqual({ username: '', secret: 'a' })
        expect(queue.current()).toMatchObject({ text: 'Other:' })
        queue.cancelAll()
        await expect(second).resolves.toBeNull()
        expect(onChange).toHaveBeenLastCalledWith(null)
    })

    it('removes a withdrawn question, and asks nothing once closed', async () => {
        const queue = new QuestionQueue(vi.fn())
        const withdrawn = new AbortController()
        const asked = queue.ask(question, withdrawn.signal)

        withdrawn.abort()

        await expect(asked).resolves.toBeNull()
        expect(queue.current()).toBeNull()
        queue.close()
        await expect(queue.ask(question, signal)).resolves.toBeNull()
    })
})
