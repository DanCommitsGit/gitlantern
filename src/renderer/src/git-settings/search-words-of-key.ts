import { normalizeConfigKey, sectionOf } from '../../../shared/git-config-keys'
import { SECTION_SEARCH_WORDS, SETTING_SEARCH_WORDS } from './setting-search-words'

const wordsBySection = new Map(
    Object.entries(SECTION_SEARCH_WORDS).map(([section, words]) => [section.toLowerCase(), words])
)
const wordsByKey = new Map(
    Object.entries(SETTING_SEARCH_WORDS).map(([key, words]) => [normalizeConfigKey(key), words])
)

/**
 * The hidden search words of a key: those of its section and its own. An instance, such as `remote.origin.url`,
 * has the words of its documented key, `remote.<name>.url`.
 */
export function searchWordsOfKey(key: string, documentedName: string | null = null): readonly string[] {
    const name = documentedName ?? key
    return [
        ...(wordsBySection.get(sectionOf(name)) ?? []),
        ...(wordsByKey.get(normalizeConfigKey(name)) ?? [])
    ]
}
