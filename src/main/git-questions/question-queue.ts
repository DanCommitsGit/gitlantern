import type { GitQuestion, GitQuestionAnswer, NewGitQuestion } from '../../shared/git-questions'

interface Waiting {
    question: GitQuestion
    resolve(answer: GitQuestionAnswer | null): void
}

// Ids are unique across windows.
let lastId = 0

/** The questions waiting for one window's user, shown one at a time in the order they arrived. */
export class QuestionQueue {
    private waiting: Waiting[] = []
    private isClosed = false

    /** `onChange` runs when the question to show changes, with null when none is left. */
    constructor(private readonly onChange: (question: GitQuestion | null) => void) {}

    current(): GitQuestion | null {
        return this.waiting[0]?.question ?? null
    }

    readonly ask = (question: NewGitQuestion, signal: AbortSignal): Promise<GitQuestionAnswer | null> => {
        if (this.isClosed || signal.aborted) return Promise.resolve(null)
        return new Promise((resolve) => {
            const id = ++lastId
            this.waiting.push({ question: { ...question, id }, resolve })
            signal.addEventListener('abort', () => this.answer(id, null), { once: true })
            if (this.waiting.length === 1) this.onChange(this.current())
        })
    }

    /** Does nothing when the question is no longer waiting. */
    answer(id: number, answer: GitQuestionAnswer | null): void {
        const index = this.waiting.findIndex((waiting) => waiting.question.id === id)
        if (index === -1) return
        const [{ resolve }] = this.waiting.splice(index, 1)
        resolve(answer)
        if (index === 0) this.onChange(this.current())
    }

    cancelAll(): void {
        if (this.waiting.length === 0) return
        const cancelled = this.waiting
        this.waiting = []
        for (const { resolve } of cancelled) resolve(null)
        this.onChange(null)
    }

    /** Cancels every question, and every later one, for a window that is gone. */
    close(): void {
        this.isClosed = true
        this.cancelAll()
    }
}
