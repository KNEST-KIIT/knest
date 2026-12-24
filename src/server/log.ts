/**
 * Structured single-line redacted logger for KNEST server runtimes.
 * Masks e-mail addresses and credential-shaped strings so operational logs
 * can be shipped safely without leaking member PII or tokens.
 */

const EMAIL_RE = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g
const SECRET_RE = /(Bearer\s+[A-Za-z0-9._~+/=-]+|cookie\s*[:=]\s*[^\s;]+|secret[=:]\s*\S+)/gi

export function redactLogText(input: string, maxLen = 400): string {
  return input
    .replace(/\s+/g, ' ')
    .replace(EMAIL_RE, '<redacted-email>')
    .replace(SECRET_RE, '<redacted-secret>')
    .trim()
    .slice(0, maxLen)
}

export function formatErrorForLog(error: unknown): string {
  if (error instanceof Error) {
    const code = (error as { code?: unknown }).code
    const base = `${error.name}${typeof code === 'string' ? `[${code}]` : ''}: ${error.message}`
    return redactLogText(base)
  }
  return redactLogText(String(error))
}

function writeLog(level: 'info' | 'warn' | 'error', event: string, meta?: Record<string, string | number | boolean | null | undefined>) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta
      ? Object.fromEntries(
          Object.entries(meta)
            .filter(([, v]) => v !== undefined)
            .map(([k, v]) => [k, typeof v === 'string' ? redactLogText(v, 300) : v]),
        )
      : {}),
  }
  const line = JSON.stringify(entry)
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.log(line)
}

export const logInfo = (event: string, meta?: Record<string, string | number | boolean | null | undefined>) => writeLog('info', event, meta)
export const logWarn = (event: string, meta?: Record<string, string | number | boolean | null | undefined>) => writeLog('warn', event, meta)
export const logError = (event: string, meta?: Record<string, string | number | boolean | null | undefined>) => writeLog('error', event, meta)
