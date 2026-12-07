import { useEffect, useState } from 'react'

const NAME_CHECK_DELAY_MILLISECONDS = 150

/**
 * Whether `check` accepts `name`, asked shortly after the name stops changing. Null while the answer for this name
 * isn't in yet, and for an empty name. A check that throws counts as invalid. `check` must be the same function on every render.
 */
export function useNameValidity(name: string, check: (name: string) => Promise<boolean>): boolean | null {
    const [checkedName, setCheckedName] = useState<{ name: string; isValid: boolean } | null>(null)

    useEffect(() => {
        if (name === '') return
        let isCurrent = true
        const timer = setTimeout(() => {
            check(name).then(
                (isValid) => isCurrent && setCheckedName({ name, isValid }),
                () => isCurrent && setCheckedName({ name, isValid: false })
            )
        }, NAME_CHECK_DELAY_MILLISECONDS)
        return () => {
            isCurrent = false
            clearTimeout(timer)
        }
    }, [name, check])

    return name !== '' && checkedName?.name === name ? checkedName.isValid : null
}
