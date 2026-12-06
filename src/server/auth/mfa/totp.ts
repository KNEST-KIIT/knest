import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

/**
 * TOTP, RFC 6238 (HMAC-SHA1, 6 digits, 30-second step), over HOTP, RFC 4226. These are the
 * parameters every authenticator app supports by default.
 */

export const TOTP_STEP_SECONDS = 30
export const TOTP_DIGITS = 6
/** Accept one step either side of now, for clock drift between the phone and the server. */
export const TOTP_WINDOW = 1

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0
  let value = 0
  let out = ''
  for (const byte of bytes) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31]
  return out
}

export function base32Decode(input: string): Buffer {
  const clean = input.replace(/[\s=-]/g, '').toUpperCase()
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const char of clean) {
    const index = ALPHABET.indexOf(char)
    if (index < 0) throw new Error('Invalid base32 character')
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

/** A fresh 160-bit secret, base32 encoded (the length authenticator apps expect). */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20))
}

export function hotp(secret: Buffer, counter: number): string {
  const message = Buffer.alloc(8)
  message.writeBigUInt64BE(BigInt(counter))
  const hmac = createHmac('sha1', secret).update(message).digest()
  const offset = hmac[hmac.length - 1]! & 0x0f
  const binary =
    ((hmac[offset]! & 0x7f) << 24) | (hmac[offset + 1]! << 16) | (hmac[offset + 2]! << 8) | hmac[offset + 3]!
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0')
}

export function totpStep(atMs: number = Date.now()): number {
  return Math.floor(atMs / 1000 / TOTP_STEP_SECONDS)
}

export function totpCode(secretBase32: string, atMs: number = Date.now()): string {
  return hotp(base32Decode(secretBase32), totpStep(atMs))
}

/**
 * Returns the step the code matches, or null. The caller records the step and refuses it (and
 * anything older) afterwards, so one code cannot be used twice.
 */
export function verifyTotp(secretBase32: string, code: string, atMs: number = Date.now(), lastUsedStep: number | null = null): number | null {
  const normalised = code.replace(/\s/g, '')
  if (!/^\d{6}$/.test(normalised)) return null
  const secret = base32Decode(secretBase32)
  const now = totpStep(atMs)
  let match: number | null = null
  // Check every step in the window without stopping early, so timing does not show which one matched.
  for (let step = now - TOTP_WINDOW; step <= now + TOTP_WINDOW; step++) {
    const expected = Buffer.from(hotp(secret, step))
    const given = Buffer.from(normalised)
    if (timingSafeEqual(expected, given) && (lastUsedStep === null || step > lastUsedStep)) match = step
  }
  return match
}

export function otpauthUri(secretBase32: string, accountEmail: string, issuer = 'KNEST'): string {
  const label = encodeURIComponent(`${issuer}:${accountEmail}`)
  const params = new URLSearchParams({ secret: secretBase32, issuer, algorithm: 'SHA1', digits: String(TOTP_DIGITS), period: String(TOTP_STEP_SECONDS) })
  return `otpauth://totp/${label}?${params.toString()}`
}
