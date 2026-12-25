import { countOf } from '../../shared/count-text'
import type { BisectStep } from '../../shared/gitlantern-api'
import type { Bisect, ShortCommit } from '../../shared/repository-types'
import { bisectAction } from '../../shared/git-actions'
import { previewAction, type CommandPreview } from './command-preview'

export interface BisectBannerText {
    title: string
    details: string[]
}

const commitText = ({ shortHash, summary }: ShortCommit): string => `${shortHash} ${summary}`

const withArticle = (word: string): string => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`

export function bisectBannerText(bisect: Bisect): BisectBannerText {
    const { goodTerm, badTerm } = bisect
    switch (bisect.step) {
        case 'mark': {
            const marks = {
                good: `${withArticle(goodTerm)} commit`,
                bad: `${withArticle(badTerm)} commit`,
                both: `${withArticle(goodTerm)} and ${withArticle(badTerm)} commit`
            }
            return {
                title: `Bisecting: mark ${marks[bisect.missing]}`,
                details: [`${commitText(bisect.commit)} is checked out`]
            }
        }
        case 'test':
            return {
                title: `Testing ${commitText(bisect.commit)}`,
                details: [`about ${countOf(bisect.stepsLeft, 'step')} left`]
            }
        case 'found':
            return { title: `${commitText(bisect.commit)} is the first ${badTerm} commit`, details: [] }
        case 'stuck':
            return { title: 'Bisecting: no commit left to test', details: [] }
        case 'undecided':
            return {
                title: `git can't tell which commit is the first ${badTerm} one`,
                details: [countOf(bisect.commitCount, 'possible commit')]
            }
    }
}

export interface BisectButton {
    step: BisectStep
    label: string
    runningLabel: string
    preview: CommandPreview
    // Why the button is off, or null.
    blockedReason: string | null
}

function bisectButton(
    step: BisectStep,
    word: string,
    label: string,
    runningLabel: string,
    explanation: string,
    blockedReason: string | null = null
): BisectButton {
    return {
        step,
        label,
        runningLabel,
        preview: previewAction(bisectAction(word), explanation),
        blockedReason
    }
}

const capitalized = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1)

/** The buttons of the banner that run git, in order. Marks and Skip commit only show while a commit can be marked. */
export function bisectButtons(bisect: Bisect): BisectButton[] {
    const { goodTerm, badTerm } = bisect
    const isTesting = bisect.step === 'test'
    const marking = (step: 'good' | 'bad', term: string, meaning: string): BisectButton =>
        bisectButton(
            step,
            term,
            capitalized(term),
            'Marking…',
            `Marks this commit as ${term === step ? meaning : term}${isTesting ? ' and moves to the next one to test' : ''}.`,
            blockedReasonOf(step)
        )
    // A commit marked both ways leaves git nothing to test.
    const blockedReasonOf = (step: 'good' | 'bad'): string | null => {
        const markedAs = 'markedAs' in bisect ? bisect.markedAs : null
        if (markedAs === null || markedAs === step) return null
        return `This commit is marked ${markedAs === 'good' ? goodTerm : badTerm}. Switch to another commit first.`
    }
    const end = bisectButton(
        'reset',
        'reset',
        'End bisect',
        'Ending…',
        'Goes back to where the bisect started.'
    )
    if (bisect.step !== 'mark' && bisect.step !== 'test') return [end]
    return [
        marking('good', goodTerm, 'working'),
        marking('bad', badTerm, 'broken'),
        bisectButton(
            'skip',
            'skip',
            'Skip commit',
            'Skipping…',
            isTesting
                ? 'Leaves this commit untested and moves to another one.'
                : 'Leaves this commit untested.'
        ),
        end
    ]
}

/**
 * What to say before ending a bisect that would lose something: commits on no branch, or marks while a
 * commit can still be marked. Null when nothing would be lost.
 */
export function endWarning(bisect: Bisect): string | null {
    if (bisect.hasCommitsOnNoBranch) return 'Commits that are on no branch will be left behind.'
    const isLosingMarks = bisect.step === 'test' || (bisect.step === 'mark' && bisect.missing !== 'both')
    return isLosingMarks ? 'The marks you made will be lost.' : null
}
