import { describe, expect, it } from 'vitest'
import { parseInline, parseMarkdownLite, safeHref } from './markdown-lite'

describe('safeHref', () => {
  it('accepts http and https', () => {
    expect(safeHref('https://example.com/a?b=1')).toBe('https://example.com/a?b=1')
    expect(safeHref('http://example.com')).toBe('http://example.com/')
  })
  it('refuses every other scheme, relative paths and embedded credentials', () => {
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:x', 'file:///etc/passwd', '//evil.test', '/relative', 'https://user:pass@example.com', ' javascript:alert(1)']) {
      expect(safeHref(bad), bad).toBeNull()
    }
  })
})

describe('parseInline', () => {
  it('parses bold, italic, code and links', () => {
    const nodes = parseInline('a **b** *c* `d` [e](https://x.dev)')
    expect(nodes.map((n) => n.type)).toEqual(['text', 'bold', 'text', 'italic', 'text', 'code', 'text', 'link'])
  })
  it('turns a bare address into a link and leaves trailing punctuation outside it', () => {
    const nodes = parseInline('see https://x.dev/page.')
    expect(nodes).toEqual([
      { type: 'text', value: 'see ' },
      { type: 'link', href: 'https://x.dev/page', label: 'https://x.dev/page' },
      { type: 'text', value: '.' },
    ])
  })
  it('shows a javascript: markdown link as plain text, never as a link', () => {
    const nodes = parseInline('[click me](javascript:alert(1))')
    expect(nodes.some((n) => n.type === 'link')).toBe(false)
    expect(nodes.map((n) => (n.type === 'text' ? n.value : '')).join('')).toContain('click me')
  })
  it('keeps HTML as inert text', () => {
    const nodes = parseInline('<img src=x onerror=alert(1)> <script>alert(1)</script>')
    expect(nodes.every((n) => n.type === 'text')).toBe(true)
    expect(nodes.map((n) => (n.type === 'text' ? n.value : '')).join('')).toContain('<script>')
  })
  it('does not treat a lone asterisk or snake_case as formatting', () => {
    expect(parseInline('2 * 3 and snake_case_name').every((n) => n.type === 'text')).toBe(true)
  })
})

describe('parseMarkdownLite', () => {
  it('splits paragraphs on blank lines and keeps single line breaks inside one', () => {
    const blocks = parseMarkdownLite('one\ntwo\n\nthree')
    expect(blocks).toHaveLength(2)
    expect(blocks[0]).toMatchObject({ type: 'paragraph' })
  })
  it('reads a fenced block as code and formats nothing inside it', () => {
    const blocks = parseMarkdownLite('before\n```\n**not bold** <b>x</b>\n```\nafter')
    expect(blocks.map((b) => b.type)).toEqual(['paragraph', 'code', 'paragraph'])
    expect(blocks[1]).toEqual({ type: 'code', value: '**not bold** <b>x</b>' })
  })
  it('closes an unterminated fence at the end instead of throwing', () => {
    expect(parseMarkdownLite('```\ncode forever')).toEqual([{ type: 'code', value: 'code forever' }])
  })
})
