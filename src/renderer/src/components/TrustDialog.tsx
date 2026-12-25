import { AlertDialog } from '@base-ui/react/alert-dialog'
import type { RepositoryProgramSummary } from '../../../shared/gitlantern-api'
import { TRUST_DESCRIPTION, TRUST_TITLE } from '../trust-question'
import { DimWindowControls } from './DimWindowControls'
import { ProgramList } from './ProgramList'

interface TrustDialogProps {
    path: string
    programs: RepositoryProgramSummary[]
    onTrust(): void
    onCancel(): void
}

export function TrustDialog({ path, programs, onTrust, onCancel }: TrustDialogProps): React.JSX.Element {
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">{TRUST_TITLE}</AlertDialog.Title>
                    <p className="font-mono text-small text-ink-2">{path}</p>
                    <AlertDialog.Description>{TRUST_DESCRIPTION}</AlertDialog.Description>
                    <ProgramList programs={programs} />
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Don&apos;t open</AlertDialog.Close>
                        <button className="button button-primary" type="button" onClick={onTrust}>
                            Trust and open
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
