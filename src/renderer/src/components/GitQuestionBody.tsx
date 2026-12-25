import type { GitQuestion } from '../../../shared/git-questions'

/** What the question is about, shown between the title and the fields. */
export function GitQuestionBody({ question }: { question: GitQuestion }): React.JSX.Element | null {
    switch (question.kind) {
        case 'sign-in':
        case 'edit-file':
            return null
        case 'server-password':
            return <p className="wrap-anywhere">You&apos;re signing in as {question.user}.</p>
        case 'passphrase':
            return <p className="font-mono text-small wrap-anywhere text-ink-2">{question.keyPath}</p>
        case 'new-server':
            return (
                <>
                    <p className="wrap-anywhere">
                        This computer hasn&apos;t connected to {question.host} over SSH before. Check that
                        this key is one the server&apos;s owner publishes.
                    </p>
                    <p className="output">
                        {question.keyType} {question.fingerprint}
                    </p>
                </>
            )
        case 'touch-key':
            return <p className="wrap-anywhere whitespace-pre-wrap">{question.text}</p>
        case 'other':
            return <p className="output">{question.text}</p>
    }
}
