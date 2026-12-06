import { describe, expect, it } from 'vitest'
import { isHttpUrl, safeHttpUrl, validateHttpUrlField } from './safe-http-url'

describe('http(s) URL allowlist', () => {
  it('accepts http and https', () => {
    expect(isHttpUrl('https://example.com/a?b=1')).toBe(true)
    expect(isHttpUrl(' http://example.com ')).toBe(true)
  })

  it('refuses script and data schemes however they are written', () => {
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'data:text/html,<script>1</script>', 'vbscript:x', 'file:///etc/passwd', 'ftp://example.com', '//example.com', 'example.com', '']) {
      expect(isHttpUrl(bad), bad).toBe(false)
    }
    expect(isHttpUrl(42)).toBe(false)
    expect(isHttpUrl(null)).toBe(false)
  })

  it('safeHttpUrl returns a trimmed URL or null', () => {
    expect(safeHttpUrl(' https://example.com ')).toBe('https://example.com')
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull()
    expect(safeHttpUrl(null)).toBeNull()
  })

  it('the Payload validator allows empty and rejects other schemes', () => {
    expect(validateHttpUrlField(undefined)).toBe(true)
    expect(validateHttpUrlField('')).toBe(true)
    expect(validateHttpUrlField('https://example.com')).toBe(true)
    expect(validateHttpUrlField('javascript:alert(1)')).toMatch(/https/)
  })
})
