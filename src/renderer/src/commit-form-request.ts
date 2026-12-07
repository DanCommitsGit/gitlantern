// Asks the commit form to tick Amend, or to replace its message. Each request is a new object, so repeating one acts
// again.
export type CommitFormRequest = { kind: 'amend' } | { kind: 'message'; summary: string; description: string }
