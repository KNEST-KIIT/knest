import { renderEmail } from './layout'

/**
 * Account, invitation and lab-staff email copy (CONTENT_SPEC.md §7), rendered through the one email layout into a
 * plain-text and an HTML version.
 *
 * Status-change subjects are deliberately identical regardless of outcome — a
 * subject line that reveals whether someone was accepted or turned away
 * delivers that news in a lock-screen notification preview, in public, with no
 * context. The applicant should read the outcome on a page, not in a preview.
 * (Those templates live in src/server/notifications/templates.ts.)
 *
 * Sign-in links print their address under the button as well, so a reader whose client strips buttons can paste it.
 */

/** "the head" or "an assistant" reads well in a sentence; a details row and a preview want "Head" or "Assistant". */
const roleName = (label: string) => {
  const bare = label.replace(/^(the|an|a)\s+/i, '')
  return bare.charAt(0).toUpperCase() + bare.slice(1)
}

const ACCOUNT_REASON = 'You’re receiving this because this address was used on KNEST.'

export function verifyEmailTemplate(link: string) {
  return renderEmail({
    subject: 'Activate your KNEST account',
    preheader: 'Choose a password to finish setting up your account. The link works for 24 hours.',
    kicker: 'Account',
    heading: 'Finish setting up your account',
    paragraphs: ['Use this link to choose your password and activate your KNEST account.'],
    action: { label: 'Choose a password', url: link, showUrl: true },
    notes: ['This link works once and expires in 24 hours. If it has expired, ask for a new one from the sign-in page.', "If you didn't create a KNEST account, you can ignore this email. Nothing will change."],
    reason: 'You’re receiving this because someone signed up for KNEST with this address.',
  })
}

export function resetPasswordTemplate(link: string) {
  return renderEmail({
    subject: 'Reset your KNEST password',
    preheader: "Use the link inside within 1 hour. If you didn't ask for this, ignore it.",
    kicker: 'Account security',
    heading: 'Reset your password',
    paragraphs: ["Someone asked to reset the password for this address. If it wasn't you, ignore this — nothing has changed."],
    action: { label: 'Choose a new password', url: link, showUrl: true },
    notes: ['This link works once and expires in 1 hour.'],
    reason: ACCOUNT_REASON,
  })
}

export function setupPasswordTemplate(link: string) {
  return renderEmail({
    subject: 'Add a password to your KNEST account',
    preheader: 'Sign in with your email and a password as well as Google. The link works for 1 hour.',
    kicker: 'Account security',
    heading: 'Add a password',
    paragraphs: ['Use this link to add email and password sign-in to your existing KNEST account. Google sign-in will keep working.'],
    action: { label: 'Add a password', url: link, showUrl: true },
    notes: ["This link works once and expires in 1 hour. If you didn't ask for it, ignore this email. Nothing has changed."],
    reason: ACCOUNT_REASON,
  })
}

export function accountExistsTemplate(loginLink: string, resetLink: string) {
  return renderEmail({
    subject: 'You already have a KNEST account',
    preheader: 'Someone tried to sign up with this address. Log in instead, or reset your password.',
    kicker: 'Account',
    heading: 'You already have an account',
    paragraphs: ['Someone used this address to sign up for KNEST, but an account already exists for it. Log in to carry on. If you signed up with Google, use Continue with Google.'],
    action: { label: 'Log in', url: loginLink },
    links: [{ label: 'Forgot your password? Reset it', url: resetLink }],
    notes: ["If it wasn't you, ignore this email. Nothing has changed."],
    reason: ACCOUNT_REASON,
  })
}

/** `inviterName` is a person's name or "A KNEST administrator"; callers must never pass an email address. */
export function staffInviteTemplate(link: string, roleLabel: string, inviterName: string, note: string | null, invitedEmail?: string) {
  return renderEmail({
    subject: 'You are invited to the KNEST team',
    preheader: `Join as ${roleLabel}. The invitation works for 7 days.`,
    kicker: 'Team invitation',
    heading: `Join the KNEST team as ${roleLabel}`,
    paragraphs: [`${inviterName} has invited you to join the KNEST team as ${roleLabel}.`],
    quote: note ? { attribution: `${inviterName} wrote`, text: note } : undefined,
    details: [{ label: 'Role', value: roleLabel }, ...(invitedEmail ? [{ label: 'Use this address', value: invitedEmail }] : [])],
    action: { label: 'Accept the invitation', url: link },
    notes: [
      'Sign in or create your account with this email address, and the role is added to it.',
      'Staff accounts use a second sign-in step; you will be asked to set it up the first time you open the admin console.',
      'This link works once and expires in 7 days. If you were not expecting this, ignore this email and nothing will change.',
    ],
    reason: 'You’re receiving this because a KNEST administrator invited this address to the team.',
  })
}

export function labStaffInviteTemplate(link: string, labName: string, roleLabel: string, inviterName: string) {
  return renderEmail({
    subject: `You are invited to run ${labName} on KNEST`,
    preheader: `Join ${labName} as ${roleName(roleLabel).toLowerCase()}. The invitation works for 7 days.`,
    kicker: 'Lab invitation',
    heading: `Help run ${labName}`,
    paragraphs: [`${inviterName} has invited you to be ${roleLabel} of ${labName} on KNEST. Lab staff set opening hours and handle booking requests.`],
    details: [
      { label: 'Lab', value: labName },
      { label: 'Role', value: roleName(roleLabel) },
    ],
    action: { label: 'Accept the invitation', url: link },
    notes: [
      'Sign in or create your account with this email address, and you will be added to the lab.',
      'This link works once and expires in 7 days. If you were not expecting this, ignore this email and nothing will change.',
    ],
    reason: 'You’re receiving this because a KNEST lab administrator invited this address.',
  })
}

export function labStaffAddedTemplate(consoleLink: string, labName: string, roleLabel: string, inviterName: string) {
  return renderEmail({
    subject: `You were added to ${labName} on KNEST`,
    preheader: `You’re now ${roleLabel} of ${labName}. Set its hours and handle booking requests.`,
    kicker: 'Lab',
    heading: `You’re on the ${labName} team`,
    paragraphs: [`${inviterName} added you as ${roleLabel} of ${labName}.`],
    action: { label: 'Open the lab console', url: consoleLink },
    notes: ['From the console you can set opening hours, block time and handle booking requests.'],
    reason: `You’re receiving this because you were added to the staff of ${labName}.`,
  })
}

/** A reminder or warning a lab administrator sends to a lab's staff. `sender` is the administrator's name. */
export function labMessageTemplate(kind: 'reminder' | 'warning', labName: string, message: string, consoleLink: string, sender?: string | null) {
  const warning = kind === 'warning'
  return renderEmail({
    subject: warning ? `Warning for ${labName}` : `Reminder for ${labName}`,
    preheader: message.replace(/\s+/g, ' ').slice(0, 90),
    kicker: warning ? 'Lab warning' : 'Lab reminder',
    heading: warning ? `A warning about ${labName}` : `A reminder about ${labName}`,
    paragraphs: warning ? [`KNEST lab administration has sent a warning to the staff of ${labName}. Please read it and act on it.`] : undefined,
    quote: { attribution: sender ? `${sender}, KNEST lab administration` : 'KNEST lab administration', text: message },
    action: { label: 'Open the lab console', url: consoleLink },
    notes: ['Replies to this email are not delivered. To respond, contact KNEST lab administration.'],
    reason: `You’re receiving this because you’re on the staff of ${labName}.`,
  })
}
