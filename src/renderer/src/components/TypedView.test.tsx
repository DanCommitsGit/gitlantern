import { Autocomplete } from '@base-ui/react/autocomplete'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { typedGroups } from '../typed-command/typed-groups'
import { TypedCommandList } from './TypedCommandList'
import { TypedLogBar } from './TypedLogBar'

describe('TypedLogBar', () => {
    it('shows the command and the way back', () => {
        const markup = renderToStaticMarkup(<TypedLogBar line="git log --author=Ada" onClose={() => {}} />)
        expect(markup).toContain('git log --author=Ada')
        expect(markup).toContain('aria-label="Close these commits"')
    })
})

describe('the rows of a line with a view', () => {
    it('show the view with the Enter hint, then Run', () => {
        const groups = typedGroups({
            run: { line: 'git log', disabledReason: null, isChecking: false },
            view: { kind: 'history', scope: 'this-branch' },
            buttons: [],
            suggestions: []
        })
        const markup = renderToStaticMarkup(
            <Autocomplete.Root inline open items={groups}>
                <TypedCommandList tabRow={null} onChoose={() => {}} />
            </Autocomplete.Root>
        )
        const text = markup.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
        expect(text.trim()).toBe('Open History, this branch Enter Run git log')
    })
})
