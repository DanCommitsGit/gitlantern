import { fuzzyFilter } from '../../../shared/text-search'
import { itemName, type ConfigItem, type ConfigSection } from './config-model'
import { plainSettingName } from './plain-setting-name'

interface SearchableItem {
    item: ConfigItem
    name: string
    plainName: string | undefined
    sectionName: string
}

/** Every key, to search. */
export function searchableItems(sections: readonly ConfigSection[]): SearchableItem[] {
    return sections.flatMap((section) =>
        section.items.map((item) => ({
            item,
            name: itemName(item),
            plainName: plainSettingName(itemName(item), item.kind === 'key' ? item.key.documentedName : null),
            sectionName: section.name
        }))
    )
}

/** The keys that loosely match the query, the closest match first. */
export function searchConfigItems(searchable: readonly SearchableItem[], query: string): ConfigItem[] {
    if (query.trim() === '') return []
    return fuzzyFilter(searchable, query, [
        { name: 'name', weight: 2 },
        { name: 'plainName', weight: 2 },
        { name: 'sectionName', weight: 1 }
    ]).map(({ item }) => item)
}
