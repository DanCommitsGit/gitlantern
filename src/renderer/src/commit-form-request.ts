// Asks the commit form to tick Amend, or to replace its message. Each request is a new object, so repeating one acts
// again. With askFirstAs, the form leaves Amend alone and asks before replacing its text. The dialog says "Your
// summary and description will be replaced by {askFirstAs}", for example "the message of a1b2c3d".
export type CommitFormRequest =
    { kind: 'amend' } | { kind: 'message'; summary: string; description: string; askFirstAs?: string }
