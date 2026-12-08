import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { init, type ModuleInfos } from 'license-checker-rseidelsohn'
import license from 'rollup-plugin-license'
import type { Plugin } from 'vite'
import type { OpenSourceNotice } from '../src/shared/open-source-notices'

/** The folder the app reads its open source notices from, relative to the project root. */
export const NOTICES_FOLDER = 'out/notices'

function writeNotices(fileName: string, notices: OpenSourceNotice[]): void {
    const filePath = `${NOTICES_FOLDER}/${fileName}`
    mkdirSync(dirname(filePath), { recursive: true })
    writeFileSync(filePath, JSON.stringify(notices))
}

/** Writes the packages bundled into the `main`, `preload`, `renderer` or `renderer-worker` build to `<part>.json`. */
export function bundledNotices(part: string): Plugin {
    return license({
        thirdParty: {
            output: (dependencies) =>
                writeNotices(
                    `${part}.json`,
                    dependencies.map((dependency) => ({
                        name: dependency.name ?? 'Unknown package',
                        version: dependency.version,
                        license: dependency.license,
                        text: dependency.licenseText
                    }))
                )
        }
    }) as Plugin
}

function readInstalledPackages(): Promise<ModuleInfos> {
    return new Promise((resolve, reject) =>
        init(
            {
                start: process.cwd(),
                production: true,
                excludePrivatePackages: true,
                customPath: { licenseText: '' }
            },
            (error, packages) => (error ? reject(error) : resolve(packages))
        )
    )
}

/** Writes the production dependencies in node_modules, and the packages they depend on, to `node-modules.json`. */
export function installedNotices(): Plugin {
    return {
        name: 'gitlantern-installed-notices',
        async closeBundle() {
            const packages = await readInstalledPackages()
            writeNotices(
                'node-modules.json',
                // Keys are "name@version", and a scoped name starts with @ too.
                Object.entries(packages).map(([nameAndVersion, info]) => ({
                    name: nameAndVersion.slice(0, nameAndVersion.lastIndexOf('@')),
                    version: nameAndVersion.slice(nameAndVersion.lastIndexOf('@') + 1),
                    license: Array.isArray(info.licenses)
                        ? info.licenses.join(' OR ')
                        : (info.licenses ?? null),
                    text: info.licenseText || null
                }))
            )
        }
    }
}

/** Packages the renderer loads through CSS or font imports, which the bundler doesn't report. */
export const STYLE_PACKAGES = [
    'tailwindcss',
    '@fontsource-variable/ibm-plex-sans',
    '@fontsource/ibm-plex-mono'
]

function readPackageNotice(packageName: string): OpenSourceNotice {
    const folder = join('node_modules', packageName)
    const { version, license } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as {
        version?: string
        license?: string
    }
    const licenseFile = readdirSync(folder).find((fileName) => /^licen[cs]e/i.test(fileName))
    return {
        name: packageName,
        version: version ?? null,
        license: license ?? null,
        text: licenseFile === undefined ? null : readFileSync(join(folder, licenseFile), 'utf8')
    }
}

/** Writes the packages in STYLE_PACKAGES to `styles.json`. */
export function styleNotices(): Plugin {
    return {
        name: 'gitlantern-style-notices',
        closeBundle() {
            writeNotices('styles.json', STYLE_PACKAGES.map(readPackageNotice))
        }
    }
}
