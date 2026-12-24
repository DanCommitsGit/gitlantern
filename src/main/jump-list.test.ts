import { describe, expect, it } from 'vitest'
import { jumpListItems, repositoriesToForget } from './jump-list'

const program = 'C:\\Apps\\GitLantern.exe'

describe('jumpListItems', () => {
    it('opens each repository by its quoted path', () => {
        expect(jumpListItems(['C:\\work\\my site'], [], program)).toEqual([
            {
                type: 'task',
                title: 'my site',
                args: '"C:\\work\\my site"',
                description: 'C:\\work\\my site',
                program,
                iconPath: program,
                iconIndex: 0
            }
        ])
    })

    it('lists the 10 most recent, without the removed ones', () => {
        const paths = Array.from({ length: 12 }, (_, index) => `C:\\work\\${index}`)

        const titles = jumpListItems(paths, ['"C:\\work\\1"'], program).map((item) => item.title)

        expect(titles).toEqual(['0', '2', '3', '4', '5', '6', '7', '8', '9', '10'])
    })

    it('names a drive root by its path', () => {
        expect(jumpListItems(['D:\\'], [], program)[0].title).toBe('D:\\')
    })

    it('leaves out a description that is too long', () => {
        expect(jumpListItems([`C:\\${'a'.repeat(260)}`], [], program)[0]).not.toHaveProperty('description')
    })
})

describe('repositoriesToForget', () => {
    it('matches removed items by their arguments', () => {
        expect(repositoriesToForget(['C:\\a', 'C:\\b'], ['"C:\\b"', '"C:\\c"'], [])).toEqual(['C:\\b'])
    })

    it('keeps a repository that is open in a window', () => {
        const removed = ['"C:\\a"', '"C:\\b"']

        expect(repositoriesToForget(['C:\\a', 'C:\\b'], removed, ['C:\\a'])).toEqual(['C:\\b'])
    })
})
