import { describe, expect, it } from 'vitest'
import { commitLineCount, parseTodo } from './rebase-todo'

const hash = 'a'.repeat(40)

describe('parseTodo', () => {
    it('reads full and one-letter commands, skipping comments and empty lines', () => {
        const lines = parseTodo(
            `p ${hash} # Subject\r\n\n# pick ${hash}\nx npm run a b\nmerge -C ${hash} side\n`
        )
        expect(lines).toEqual([
            { command: 'pick', argument: `${hash} # Subject`, commitHash: hash },
            { command: 'exec', argument: 'npm run a b', commitHash: null },
            { command: 'merge', argument: `-C ${hash} side`, commitHash: hash }
        ])
        expect(commitLineCount(lines)).toBe(2)
    })
})
