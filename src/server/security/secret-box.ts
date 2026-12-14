import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto'

/**
 * Encrypts small secrets stored in the database (staff TOTP secrets, webhook bot tokens), so a copy
 * of a table or a backup is not enough to use them. AES-256-GCM, with a key derived from the
 * application secret that already exists (AUTH_SECRET): there is no new secret to provision.
 *
 * The purpose string is part of the key derivation, so a ciphertext made for one use cannot be
 * decrypted as another. Format: `enc1.<iv>.<tag>.<ciphertext>`, each part base64url.
 *
 * Rotating AUTH_SECRET makes existing ciphertext unreadable. For TOTP that means staff re-enrol
 * (an admin reset); for the webhook token it means pasting it again.
 */

const PREFIX = 'enc1'

function key(purpose: string, env: Record<string, string | undefined>): Buffer {
  const secret = env.AUTH_SECRET
  if (!secret || secret.length < 16) throw new Error('AUTH_SECRET is required to encrypt stored secrets')
  return Buffer.from(hkdfSync('sha256', secret, 'knest-secret-box', purpose, 32))
}

export function encryptSecret(plain: string, purpose: string, env: Record<string, string | undefined> = process.env): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(purpose, env), iv)
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return [PREFIX, iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.')
}

export function isEncryptedSecret(value: string): boolean {
  return value.startsWith(`${PREFIX}.`)
}

/** Throws when the value was not produced by `encryptSecret` for this purpose and key. */
export function decryptSecret(value: string, purpose: string, env: Record<string, string | undefined> = process.env): string {
  const [prefix, iv, tag, body] = value.split('.')
  if (prefix !== PREFIX || !iv || !tag || !body) throw new Error('Not an encrypted secret')
  const decipher = createDecipheriv('aes-256-gcm', key(purpose, env), Buffer.from(iv, 'base64url'))
  decipher.setAuthTag(Buffer.from(tag, 'base64url'))
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8')
}

/** Reads a stored value that may predate encryption: plaintext is returned unchanged. */
export function readStoredSecret(value: string | null, purpose: string, env: Record<string, string | undefined> = process.env): string | null {
  if (!value) return null
  return isEncryptedSecret(value) ? decryptSecret(value, purpose, env) : value
}
