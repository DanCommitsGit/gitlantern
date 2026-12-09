const XML_ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' }

/** `text` from an XML file with its named character entities, such as `&amp;`, decoded. */
export function unescapeXml(text: string): string {
    return text.replace(/&(amp|quot|apos|lt|gt);/g, (_entity, name: string) => XML_ENTITIES[name])
}
