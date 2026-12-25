import type { RepositoryProgramSummary } from '../../../shared/gitlantern-api'

/** The programs a repository's settings and hooks run. */
export function ProgramList({ programs }: { programs: RepositoryProgramSummary[] }): React.JSX.Element {
    return (
        <ul className="output">
            {programs.map((program) => (
                <li key={`${program.kind}:${program.name}`}>
                    {program.kind === 'setting'
                        ? `${program.name} = ${program.value}`
                        : `hooks/${program.name}`}
                </li>
            ))}
        </ul>
    )
}
