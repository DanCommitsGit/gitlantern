// A description's paragraphs are separated by a blank line, and `code` is between backticks.
export function ConfigDescription({ text }: { text: string }): React.JSX.Element {
    return (
        <>
            {text.split('\n\n').map((paragraph, paragraphIndex) => (
                <p key={paragraphIndex} className="whitespace-pre-line text-ink-2">
                    {paragraph.split(/(`[^`]+`)/).map((part, index) =>
                        index % 2 === 1 ? (
                            <code key={index} className="font-mono text-code text-ink">
                                {part.slice(1, -1)}
                            </code>
                        ) : (
                            part
                        )
                    )}
                </p>
            ))}
        </>
    )
}
