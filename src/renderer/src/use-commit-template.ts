import { useEffect, useState } from 'react'
import type { CommitMessage } from '../../shared/commit-message'
import { logError } from './report-errors'

// The repository's commit.template message, read when the commit form opens. null while reading or when there's none.
export function useCommitTemplate(): CommitMessage | null {
    const [template, setTemplate] = useState<CommitMessage | null>(null)
    useEffect(() => {
        window.api.readCommitTemplate().then(setTemplate, logError)
    }, [])
    return template
}
