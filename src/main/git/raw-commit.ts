import { runGit, type GitRepository } from './run-git'

/** A commit as git stores it. The author and message are the stored bytes, in the encoding the commit names. */
export interface RawCommit {
    hash: string
    tree: string
    parentHashes: string[]
    author: Buffer
    // null for UTF-8.
    encoding: string | null
    message: Buffer
}

// latin1 maps each byte to one character and back, so parsing as latin1 keeps every byte.
function bytesOf(latin1Text: string): Buffer {
    return Buffer.from(latin1Text, 'latin1')
}

function parseRawCommit(hash: string, body: string): RawCommit {
    const headerEnd = body.indexOf('\n\n')
    const headers = headerEnd === -1 ? body : body.slice(0, headerEnd)
    const commit: RawCommit = {
        hash,
        tree: '',
        parentHashes: [],
        author: Buffer.alloc(0),
        encoding: null,
        message: bytesOf(headerEnd === -1 ? '' : body.slice(headerEnd + 2))
    }
    // The other headers, such as a signature, don't carry over to a rewritten commit. A header's further lines start
    // with a space, so they match no name.
    for (const line of headers.split('\n')) {
        const nameEnd = line.indexOf(' ')
        const name = line.slice(0, nameEnd)
        const value = line.slice(nameEnd + 1)
        if (name === 'tree') commit.tree = value
        else if (name === 'parent') commit.parentHashes.push(value)
        else if (name === 'author') commit.author = bytesOf(value)
        else if (name === 'encoding') commit.encoding = value
    }
    return commit
}

/** The commits `hashes` name, in the same order. */
export async function readRawCommits(repository: GitRepository, hashes: string[]): Promise<RawCommit[]> {
    const result = await runGit({
        ...repository,
        gitArguments: ['cat-file', '--batch'],
        stdin: hashes.map((hash) => `${hash}\n`).join('')
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())

    const output = result.stdout.toString('latin1')
    let offset = 0
    return hashes.map((hash) => {
        const lineEnd = output.indexOf('\n', offset)
        const [, type, size] = output.slice(offset, lineEnd).split(' ')
        if (type !== 'commit') throw new Error(`${hash} is not a commit`)
        const start = lineEnd + 1
        offset = start + Number(size) + 1
        return parseRawCommit(hash, output.slice(start, start + Number(size)))
    })
}

/** Text a commit stores in `encoding`. Throws for an encoding that can't be read. */
export function decodeCommitText(bytes: Buffer, encoding: string | null): string {
    return new TextDecoder(encoding ?? 'utf-8').decode(bytes)
}
