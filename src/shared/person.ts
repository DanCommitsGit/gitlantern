// Splits "Name <email>", the form git uses for people, into its two parts. Text in another form is all name.
export function splitPerson(person: string): { name: string; email: string } {
    const match = /^(.*?)\s*<(.*)>$/.exec(person.trim())
    return match === null ? { name: person.trim(), email: '' } : { name: match[1], email: match[2] }
}
