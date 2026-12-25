/**
 * Whether the window may read the repository: not while a typed command that changes something runs ('held'), and
 * once after it, also when the window isn't focused ('read-next').
 */
export type TypedCommandHold = 'free' | 'held' | 'read-next'
