/**
 * Transactional email copy, taken verbatim from CONTENT_SPEC.md §7.
 *
 * Status-change subjects are deliberately identical regardless of outcome — a
 * subject line that reveals whether someone was accepted or turned away
 * delivers that news in a lock-screen notification preview, in public, with no
 * context. The applicant should read the outcome on a page, not in a preview.
 */

export function verifyEmailTemplate(link: string) {
  return {
    subject: 'Activate your KNEST account',
    text: `Use this link to choose your password and activate your KNEST account:\n\n${link}\n\nThis link expires in 24 hours. If you didn't create a KNEST account, you can ignore this email.`,
  }
}

export function resetPasswordTemplate(link: string) {
  return {
    subject: 'Reset your KNEST password',
    text: `Someone asked to reset the password for this address. If it wasn't you, ignore this — nothing has changed.\n\n${link}\n\nThis link expires in 1 hour.`,
  }
}

export function setupPasswordTemplate(link: string) {
  return {
    subject: 'Add a password to your KNEST account',
    text: `Use this link to add email and password sign-in to your existing KNEST account. Google sign-in will keep working.\n\n${link}\n\nThis link expires in 1 hour. If you didn't ask for it, ignore this email. Nothing has changed.`,
  }
}

export function accountExistsTemplate(loginLink: string, resetLink: string) {
  return {
    subject: 'You already have a KNEST account',
    text: `Someone used this address to sign up for KNEST, but an account already exists for it.

Log in: ${loginLink}
Forgot your password: ${resetLink}

If it wasn't you, ignore this email. Nothing has changed.`,
  }
}

export function staffInviteTemplate(link: string, roleLabel: string, inviterName: string, note: string | null) {
  return {
    subject: 'You are invited to the KNEST team',
    text: `${inviterName} has invited you to join the KNEST team as ${roleLabel}.${note ? `\n\n"${note}"` : ''}

Open this link, sign in or create your account with this email address, and the role is added to it:

${link}

This link works once and expires in 7 days. Staff accounts use a second sign-in step; you will be asked to set it up the first time you open the admin console. If you were not expecting this, ignore this email and nothing will change.`,
  }
}

export function labStaffInviteTemplate(link: string, labName: string, roleLabel: string, inviterName: string) {
  return {
    subject: `You are invited to run ${labName} on KNEST`,
    text: `${inviterName} has invited you to be ${roleLabel} of ${labName} on KNEST.

Open this link, sign in or create your account with this email address, and you will be added to the lab:

${link}

This link works once and expires in 7 days. If you were not expecting this, ignore this email and nothing will change.`,
  }
}

export function labStaffAddedTemplate(consoleLink: string, labName: string, roleLabel: string, inviterName: string) {
  return {
    subject: `You were added to ${labName} on KNEST`,
    text: `${inviterName} added you as ${roleLabel} of ${labName}.

Open the lab console to set its opening hours, block time, and handle booking requests:

${consoleLink}`,
  }
}

export function labMessageTemplate(kind: 'reminder' | 'warning', labName: string, message: string, consoleLink: string) {
  return {
    subject: kind === 'warning' ? `Warning for ${labName}` : `Reminder for ${labName}`,
    text: `${message}

Open the lab console: ${consoleLink}`,
  }
}
