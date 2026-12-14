import { NextResponse } from 'next/server'

/**
 * Request-boundary checks shared by routes that read a whole body or take a numeric id.
 */

/**
 * Judges a request's declared body length before anything is buffered (BE-02).
 *  - `missing`: no usable Content-Length (chunked transfer, or a bogus value). `request.formData()` would buffer the
 *    whole body before any size check runs, so such a request is refused with 411.
 *  - `too-large`: the declared length is over the limit; refused with 413.
 */
export function declaredBodyLength(contentLength: string | null, maxBytes: number): 'ok' | 'missing' | 'too-large' {
  if (contentLength === null || !/^\d{1,12}$/.test(contentLength.trim())) return 'missing'
  return Number(contentLength) > maxBytes ? 'too-large' : 'ok'
}

/** Returns the refusal response for an upload whose declared size is unknown or too big, or null to carry on. */
export function refuseUnboundedBody(request: Request, maxBytes: number, tooLargeMessage: string): NextResponse | null {
  const verdict = declaredBodyLength(request.headers.get('content-length'), maxBytes)
  if (verdict === 'too-large') return NextResponse.json({ error: tooLargeMessage }, { status: 413 })
  if (verdict === 'missing') {
    return NextResponse.json({ error: 'Send the upload with a Content-Length header.' }, { status: 411 })
  }
  return null
}

const MAX_INT4 = 2_147_483_647

/** A positive Postgres `integer` id from a URL segment, or null (BE-18): 0, negatives, fractions and 1e10 are all refused. */
export function parseIntegerId(raw: string): number | null {
  if (!/^\d{1,10}$/.test(raw)) return null
  const n = Number(raw)
  return Number.isSafeInteger(n) && n > 0 && n <= MAX_INT4 ? n : null
}

/**
 * Reads a request body as text, stopping as soon as it grows past `maxBytes` instead of buffering all of it (BE-02).
 * Returns `null` when the body is too large. A chunked body without Content-Length is counted as it arrives.
 */
export async function readTextCapped(request: Request, maxBytes: number): Promise<string | null> {
  const declared = request.headers.get('content-length')
  if (declared !== null && /^\d{1,12}$/.test(declared.trim()) && Number(declared) > maxBytes) return null
  if (!request.body) return ''
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined)
      return null
    }
    chunks.push(value)
  }
  return new TextDecoder().decode(Buffer.concat(chunks))
}

/** The largest JSON body an ordinary route accepts. Forms here are a few hundred bytes to a few KB; this is generous. */
export const DEFAULT_JSON_BODY_BYTES = 64 * 1024

/**
 * A drop-in for `request.json().catch(() => null)` that stops reading once the body passes `maxBytes` (SEC-11),
 * so a huge or endless body cannot be buffered whole before validation. Too large, empty and malformed all come
 * back as null, which every caller already answers as a bad request.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function readJsonCapped(request: Request, maxBytes: number = DEFAULT_JSON_BODY_BYTES): Promise<any> {
  const text = await readTextCapped(request, maxBytes).catch(() => null)
  if (text === null) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
