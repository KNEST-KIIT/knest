import nodemailer from 'nodemailer'

/**
 * A single send function used everywhere an email goes out.
 *
 * Three ways, chosen by environment:
 *  - EMAIL_TRANSPORT=ses : Amazon SES through the AWS SDK, signed with the host's IAM
 *    role. No SMTP user or password exists anywhere. This is what runs on AWS.
 *  - SMTP_HOST set       : SMTP (any provider; also the test suite's stub).
 *  - neither             : the message is logged to the console, so the verification and
 *    reset links are visible during local development without a mailbox.
 */

/** `html` is the designed version (src/server/email/layout.ts); `text` is always sent alongside it as the plain-text part. */
export type Message = { to: string; subject: string; text: string; html?: string | null }

const DEFAULT_FROM = 'KNEST <no-reply@knest.kiit.ac.in>'

export type SesLikeClient = { send: (command: unknown) => Promise<unknown> }

/** Sends one message (plain text, plus HTML when there is one) through an SES v2 client. Exported so it can be tested with a stand-in client. */
export async function sendViaSes(client: SesLikeClient, message: Message, from: string, configurationSet?: string, replyTo?: string): Promise<void> {
  const { SendEmailCommand } = await import('@aws-sdk/client-sesv2')
  await client.send(
    new SendEmailCommand({
      FromEmailAddress: from,
      ...(replyTo ? { ReplyToAddresses: [replyTo] } : {}),
      Destination: { ToAddresses: [message.to] },
      Content: {
        Simple: {
          Subject: { Data: message.subject, Charset: 'UTF-8' },
          Body: {
            Text: { Data: message.text, Charset: 'UTF-8' },
            ...(message.html ? { Html: { Data: message.html, Charset: 'UTF-8' } } : {}),
          },
        },
      },
      ...(configurationSet ? { ConfigurationSetName: configurationSet } : {}),
    }),
  )
}

const smtpTransporter = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
      // nodemailer waits minutes by default; a stuck provider must fail, so the outbox can retry it.
      connectionTimeout: 5_000,
      greetingTimeout: 5_000,
      socketTimeout: 15_000,
    })
  : null

let sesClient: SesLikeClient | undefined
async function ses(): Promise<SesLikeClient> {
  if (sesClient) return sesClient
  const { SESv2Client } = await import('@aws-sdk/client-sesv2')
  const client = new SESv2Client({
    region: process.env.AWS_REGION || process.env.S3_REGION,
    // The SDK has no overall request timeout by default; a hung call must fail so the outbox can retry it.
    requestHandler: { connectionTimeout: 3_000, requestTimeout: 10_000 },
    maxAttempts: 2,
  }) as unknown as SesLikeClient
  sesClient = client
  return client
}

/**
 * The public entry point. Mail is written to the durable outbox first and then attempted at
 * once; a failed attempt is retried by the worker (src/server/email/outbox.ts), so a provider
 * outage no longer loses a verification or reset link. If the outbox itself cannot be written
 * (the database is down) the message is attempted directly and that error reaches the caller.
 *
 * EMAIL_OUTBOX=off sends directly with no retry (unit tests and tools that have no database).
 */
export async function sendEmail(input: Message, options: { ttlMs?: number } = {}): Promise<void> {
  if (process.env.EMAIL_OUTBOX === 'off') return sendEmailDirect(input)
  const { sendDurably } = await import('./outbox')
  return sendDurably(input, options.ttlMs)
}

/** One immediate attempt through the configured transport. Throws on failure. */
export async function sendEmailDirect(input: Message): Promise<void> {
  const from = process.env.EMAIL_FROM ?? DEFAULT_FROM
  // Mail goes out from a no-reply address. When a monitored inbox is configured, replies land there instead of nowhere.
  const replyTo = process.env.EMAIL_REPLY_TO?.trim() || undefined

  if (process.env.EMAIL_TRANSPORT === 'ses') {
    await sendViaSes(await ses(), input, from, process.env.SES_CONFIGURATION_SET || undefined, replyTo)
    return
  }

  if (!smtpTransporter) {
    // A reset or verification link is a credential. Production configuration is refused at boot
    // without a transport (src/server/env.ts); this keeps the body out of the logs even if that
    // check is bypassed.
    if (process.env.NODE_ENV === 'production') {
      throw new Error('No mail transport is configured; refusing to log the message body.')
    }
    console.log(
      `\n── EMAIL (no mail transport configured, logged instead) ──\nTo: ${input.to}\nSubject: ${input.subject}\n\n${input.text}\n──────────────────────────────────────────────\n`,
    )
    return
  }

  await smtpTransporter.sendMail({ from, ...(replyTo ? { replyTo } : {}), to: input.to, subject: input.subject, text: input.text, ...(input.html ? { html: input.html } : {}) })
}
