import type { Identity } from '../../shared/gitlantern-api'
import { splitPerson } from '../../shared/person'
import { runGit, type GitRepository } from './run-git'

const MAX_AUTHORS = 50
const COMMITS_READ = 5000
const HALF_LIFE_DAYS = 90
// A commit shared with you starts at 30 times an ordinary one, and the extra halves every 14 days.
const SHARED_COMMIT_EXTRA = 29
const SHARED_EXTRA_HALF_LIFE_DAYS = 14
const DAY_MILLISECONDS = 24 * 60 * 60 * 1000

export interface PeopleCommit {
    time: number
    author: string
    coAuthors: string[]
}

function personKey(person: string): string {
    const { name, email } = splitPerson(person)
    return (email === '' ? name : email).toLowerCase()
}

function isBot(person: string): boolean {
    return person.toLowerCase().includes('[bot]')
}

function isYou(person: string, you: Identity): boolean {
    const { email } = splitPerson(person)
    return (
        you.email !== null &&
        you.email.trim() !== '' &&
        email.toLowerCase() === you.email.trim().toLowerCase()
    )
}

// Scores each person by the commits they are on. A commit's weight halves every 90 days. A commit you are on
// (as author or co-author) is worth up to 30 times as much to the other people on it, and that bonus fades to
// an ordinary commit's weight over about two months. A bot scores only its newest commit. You are left out.
export function rankPeople(commits: PeopleCommit[], you: Identity, now: number): string[] {
    const people = new Map<string, { person: string; score: number }>()
    for (const commit of commits) {
        const onCommit = [commit.author, ...commit.coAuthors].map((person) => person.trim()).filter(Boolean)
        const youAreOnCommit = onCommit.some((person) => isYou(person, you))
        const ageDays = Math.max(0, now - commit.time) / DAY_MILLISECONDS
        const weight = 0.5 ** (ageDays / HALF_LIFE_DAYS)
        const sharedFactor = youAreOnCommit
            ? 1 + SHARED_COMMIT_EXTRA * 0.5 ** (ageDays / SHARED_EXTRA_HALF_LIFE_DAYS)
            : 1
        for (const person of onCommit) {
            if (isYou(person, you)) continue
            const key = personKey(person)
            const entry = people.get(key)
            const score = isBot(person) ? weight : weight * sharedFactor
            if (entry === undefined) people.set(key, { person, score })
            else entry.score = isBot(person) ? Math.max(entry.score, score) : entry.score + score
        }
    }
    return [...people.values()]
        .sort((first, second) => second.score - first.score)
        .slice(0, MAX_AUTHORS)
        .map((entry) => entry.person)
}

// Ranked people from the newest commits of HEAD that aren't merges, as "Name <email>".
// Empty when git log fails, such as before the first commit.
export async function readAuthors(repository: GitRepository, you: Identity): Promise<string[]> {
    const result = await runGit({
        ...repository,
        gitArguments: [
            'log',
            '--no-show-signature',
            '--no-merges',
            `--max-count=${COMMITS_READ}`,
            '--format=%at%x00%aN <%aE>%x00%(trailers:key=Co-authored-by,valueonly,separator=%x00)%x1e',
            'HEAD'
        ]
    })
    if (result.exitCode !== 0) return []
    const commits = result.stdout
        .toString()
        .split('\x1e')
        .filter((record) => record.trim() !== '')
        .map((record): PeopleCommit => {
            const [time, author, ...coAuthors] = record.replace(/^\n/, '').split('\0')
            return { time: Number(time) * 1000, author, coAuthors }
        })
    return rankPeople(commits, you, Date.now())
}
