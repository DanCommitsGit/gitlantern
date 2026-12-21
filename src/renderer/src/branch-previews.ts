import {
    createBranchAction,
    setConfigAction,
    setUpstreamAction,
    switchAction,
    type SwitchTarget
} from '../../shared/git-actions'
import { localNameOf } from './branch-switcher-items'
import { previewAction, type CommandPreview } from './command-preview'

export function switchPreview(target: SwitchTarget): CommandPreview {
    return previewAction(
        switchAction(target),
        target.isRemote
            ? `Makes a local branch ${localNameOf(target.name)} that follows ${target.name}, and switches to it`
            : `Makes ${target.name} the current branch and changes your files to match it`
    )
}

export function createBranchPreview(branchName: string): CommandPreview {
    return previewAction(
        createBranchAction(branchName),
        'Makes a new branch at the current commit and switches to it'
    )
}

export function setUpstreamPreview(branchName: string, upstream: string): CommandPreview {
    return previewAction(
        setUpstreamAction(branchName, upstream),
        `Makes ${branchName} pull from ${upstream}, and changes no files`
    )
}

export function setPushRemotePreview(branchName: string, remote: string): CommandPreview {
    return previewAction(
        setConfigAction(`branch.${branchName}.pushRemote`, remote),
        `Makes a plain push of ${branchName} go to ${remote}, and changes no files`
    )
}
