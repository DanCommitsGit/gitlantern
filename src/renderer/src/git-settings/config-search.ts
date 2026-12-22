import { normalizeConfigKey } from '../../../shared/git-config-keys'
import { searchByWords, type WordSearchResult } from '../../../shared/word-search'
import { COMMON_SETTINGS } from './common-settings'
import { itemName, type ConfigItem, type ConfigSection } from './config-model'
import { plainSettingName } from './plain-setting-name'
import { searchWordsOfKey } from './search-words-of-key'

interface SearchableItem {
    item: ConfigItem
    name: string
    plainName: string | undefined
    searchWords: readonly string[]
}

const commonKeys = new Set(COMMON_SETTINGS.map(({ key }) => normalizeConfigKey(key)))

/** Every key, to search. The keys of the Common page come first, so they lead results that match equally well. */
export function searchableItems(sections: readonly ConfigSection[]): SearchableItem[] {
    const searchable = sections.flatMap((section) =>
        section.items.map((item) => {
            const name = itemName(item)
            const documentedName = item.kind === 'key' ? item.key.documentedName : null
            return {
                item,
                name,
                plainName: plainSettingName(name, documentedName),
                searchWords: searchWordsOfKey(name, documentedName)
            }
        })
    )
    const isCommon = ({ name }: SearchableItem): boolean => commonKeys.has(normalizeConfigKey(name))
    return [...searchable.filter(isCommon), ...searchable.filter((entry) => !isCommon(entry))]
}

/** The keys matching the query, the closest match first. None for a blank query. */
export function searchConfigItems(
    searchable: readonly SearchableItem[],
    query: string
): WordSearchResult<ConfigItem> {
    if (query.trim() === '') return { items: [], matchMode: 'words' }
    const { items, matchMode } = searchByWords(searchable, query, ({ name, plainName, searchWords }) => ({
        visible: plainName === undefined ? [name] : [name, plainName],
        searchWords
    }))
    return { items: items.map(({ item }) => item), matchMode }
}
