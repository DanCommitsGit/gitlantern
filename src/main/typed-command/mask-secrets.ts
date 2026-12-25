import { withoutUrlCredentials } from '../../shared/url-credentials'

/** Hides the passwords and tokens in URLs and in `extraheader` settings, which usually hold a token. */
export function maskSecrets(text: string): string {
    return withoutUrlCredentials(text).replace(/(extraheader["']?(=|\s+))[^\n]+/gi, '$1***')
}
