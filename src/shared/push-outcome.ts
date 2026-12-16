/** What a push sends and where, for naming the push once it has ended. */
export interface PushTarget {
    /** Empty when no repository was open to push from. */
    repositoryPath: string
    /** The branch or tag, such as "main" or "tag v1.2.0", or null when git couldn't say. */
    subject: string | null
    remote: string | null
}

export interface PushOutcome {
    target: PushTarget
    /** Git's output or the error message when the push failed, or null when it worked. */
    failure: string | null
}

/** What the popup for a finished push shows. */
export interface PushPopupContent {
    title: string
    repositoryName: string
    /** Git's output or the error message, or null when the push worked. */
    failure: string | null
}

export function pushTitleOf({ target, failure }: PushOutcome): string {
    const subject = target.subject === null ? '' : ` ${target.subject}`
    const remote = target.remote === null ? '' : ` to ${target.remote}`
    if (failure === null) return `Pushed${subject}${remote}`
    return `Couldn't push${subject}${remote}`
}
