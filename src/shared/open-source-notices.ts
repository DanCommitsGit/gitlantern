/** One piece of software that ships inside GitLantern, with its license. */
export interface OpenSourceNotice {
    name: string
    version: string | null
    /** The license's SPDX identifier, such as MIT, or null when the package doesn't name one. */
    license: string | null
    /** The full license text, or null when the package doesn't include one. */
    text: string | null
}
