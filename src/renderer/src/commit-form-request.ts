// Asks the commit form to replace its message. Each request is a new object, so the same message sent twice is applied twice.
export type CommitFormRequest = { kind: 'message'; summary: string; description: string }
