import type { AppDataStore } from '../repository-session'

export function savePushFailure(store: AppDataStore, repositoryPath: string, message: string): void {
    store.set('pushFailures', { ...store.get('pushFailures'), [repositoryPath]: message })
}

export function clearPushFailure(store: AppDataStore, repositoryPath: string): void {
    const pushFailures = { ...store.get('pushFailures') }
    if (!Object.hasOwn(pushFailures, repositoryPath)) return
    delete pushFailures[repositoryPath]
    store.set('pushFailures', pushFailures)
}
