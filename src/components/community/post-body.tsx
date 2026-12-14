import { parseMarkdownLite, type Inline } from '@/lib/community/markdown-lite'

function InlineNode({ node }: { node: Inline }) {
  switch (node.type) {
    case 'bold':
      return <strong className="font-semibold">{node.value}</strong>
    case 'italic':
      return <em>{node.value}</em>
    case 'code':
      return <code className="rounded-[var(--radius-sm)] bg-[var(--color-paper-soft)] px-1 font-[family-name:var(--font-mono)] text-[length:var(--text-small)]">{node.value}</code>
    case 'link':
      return (
        <a href={node.href} target="_blank" rel="noopener noreferrer nofollow ugc" className="break-words font-medium text-[var(--color-signal)] underline underline-offset-4 [overflow-wrap:anywhere]">
          {node.label}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      )
    default:
      return <>{node.value}</>
  }
}

/**
 * A post body. The text is parsed to a small tree and rendered as React elements: no HTML is ever built from what
 * a member typed, so there is nothing for a script to hide in.
 */
export function PostBody({ body, className }: { body: string; className?: string }) {
  const blocks = parseMarkdownLite(body)
  return (
    <div className={className}>
      {blocks.map((block, i) =>
        block.type === 'code' ? (
          <pre key={i} className="mt-2 overflow-x-auto rounded-[var(--radius-md)] bg-[var(--color-paper-soft)] p-2 font-[family-name:var(--font-mono)] text-[length:var(--text-small)]" tabIndex={0}>
            <code>{block.value}</code>
          </pre>
        ) : (
          <p key={i} className="mt-2 whitespace-pre-wrap leading-relaxed text-[var(--color-ink)] first:mt-0 [overflow-wrap:anywhere]">
            {block.children.map((node, j) => (
              <InlineNode key={j} node={node} />
            ))}
          </p>
        ),
      )}
    </div>
  )
}
