import { shortHashOf } from '../../../shared/short-hash'
import { keptByText, REWORD_EXPLANATION } from '../rewrite-text'
import { RewriteDialog, type RewriteDialogProps } from './RewriteDialog'

export function RewordDialog(props: RewriteDialogProps): React.JSX.Element {
    const shortHash = shortHashOf(props.commitHash)
    return (
        <RewriteDialog
            {...props}
            readDetails={window.api.readRewriteDetails}
            rewrite={window.api.rewordCommit}
            title={() => `Reword ${shortHash}`}
            pushedWarning={(_details, remote) =>
                `${shortHash} is already on ${remote}. Rewording it will mean a force push.`
            }
            keptText={(keptBy) => keptByText(keptBy, 'commit')}
            canSubmitUnchanged={false}
            submitLabel="Reword"
            explanation={REWORD_EXPLANATION}
        />
    )
}
