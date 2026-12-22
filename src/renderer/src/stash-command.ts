import type { RepositoryStatus } from '../../shared/repository-types'
import { planStash, type StashPlan, type StashRequest } from '../../shared/stash-plan'
import { errorMessage } from './error-message'

export type PlannedStash = { plan: StashPlan; problem: null } | { plan: null; problem: string }

/** The plan for a request, or why git can't make that stash. */
export function tryPlanStash(request: StashRequest, status: RepositoryStatus): PlannedStash {
    try {
        return { plan: planStash(request, status), problem: null }
    } catch (error) {
        return { plan: null, problem: errorMessage(error) }
    }
}
