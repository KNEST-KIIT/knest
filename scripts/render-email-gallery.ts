/**
 * Renders every email template with realistic and edge-case data into a folder of .html and .txt files, plus an
 * index page, so the designs can be reviewed and screenshotted without sending anything.
 *
 *   pnpm exec tsx scripts/render-email-gallery.ts <out-dir>
 *
 * Fictional data only. Nothing is sent and no database is touched.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

process.env.SITE_URL ??= 'https://kiitnest.com'

async function main() {
  const out = process.argv[2] ?? 'email-gallery'
  mkdirSync(out, { recursive: true })
  const t = await import('../src/server/email/templates')
  const n = await import('../src/server/notifications/templates')

  const link = 'https://kiitnest.com/reset/confirm?email=asha.mohanty%40kiit.ac.in&token=9f2c1d7e4b6a8c0e2f4a6b8d0c2e4f6a8b0d2f4e6a8c0e2f4a6b8d0c2e4f6a8b'
  const longName = 'Aadhyasree Bhattacharyya-Venkataramanan'
  const longLab = 'Advanced Robotics, Embedded Systems and Rapid Prototyping Laboratory'
  const longMessage =
    'Please make sure the 3D printers are cleaned after every session this week.\nThe resin vat on printer two was left uncovered on Monday evening and the next booking lost an hour.\n\nIf anything is unclear, reply in the lab console. https://kiitnest.com/dashboard/lab-staff/maker-lab'

  const cases: Record<string, { subject: string; text: string; html: string }> = {
    'E01-activate': t.verifyEmailTemplate(link.replace('/reset/', '/verify/')),
    'E02-account-exists': t.accountExistsTemplate('https://kiitnest.com/login', 'https://kiitnest.com/reset'),
    'E03-reset': t.resetPasswordTemplate(link),
    'E04-add-password': t.setupPasswordTemplate(link),
    'E05-staff-invite': t.staffInviteTemplate('https://kiitnest.com/invite/abc123', 'Program manager', 'Pinaki Pattnaik', 'Welcome aboard. You will run the spring cohort reviews with me.', 'asha.mohanty@kiit.ac.in'),
    'E05-staff-invite-no-note': t.staffInviteTemplate('https://kiitnest.com/invite/abc123', 'Reviewer', 'A KNEST administrator', null),
    'E06-enquiry-alert': n.staffEnquiryAlertTemplate({ name: 'Rohan Das', email: 'rohan.das@example.com', topic: 'Partnering with KNEST', message: 'We run a hardware accelerator in Pune and would like to co-host a demo day with KNEST next semester.', reference: 'enq_7f3a2c' }),
    'E07-mentor-alert': n.staffMentorAlertTemplate({ member: 'Asha Mohanty', memberEmail: 'asha.mohanty@kiit.ac.in', mentor: 'Dr. Priya Raman', reference: 'mr_92ab', accepted: false }),
    'E07b-mentor-accepted-alert': n.staffMentorAlertTemplate({ member: 'Asha Mohanty', memberEmail: 'asha.mohanty@kiit.ac.in', mentor: 'Dr. Priya Raman', reference: 'mr_92ab', accepted: true }),
    'E08-application-received': n.applicationReceivedTemplate('Validation Bootcamp', 'app_123'),
    'E09-under-review': n.applicationStatusChangedTemplate('Validation Bootcamp', 'under_review', 'app_123'),
    'E10-shortlisted': n.applicationStatusChangedTemplate('Validation Bootcamp', 'shortlisted', 'app_123'),
    'E11-interview': n.applicationStatusChangedTemplate('Validation Bootcamp', 'interview', 'app_123', 'We would like to meet on Thursday. A calendar invite will follow from the program team.'),
    'E12-accepted': n.applicationStatusChangedTemplate('Validation Bootcamp', 'accepted', 'app_123', 'Congratulations. The cohort starts on the first Monday of next month.'),
    'E13-waitlisted': n.applicationStatusChangedTemplate('Validation Bootcamp', 'waitlisted', 'app_123'),
    'E14-not-selected': n.applicationStatusChangedTemplate('Validation Bootcamp', 'rejected', 'app_123', 'Your customer interviews were strong. We would encourage you to apply again with a sharper problem statement.'),
    'E15-file-not-accepted': n.documentScreeningFailedTemplate({ fileName: 'pitch-deck-final-v7-really-final.pdf', message: 'The file could not be checked for safety, so it was not added. Upload it again, or save it as a new PDF first.', applicationId: 'app_123' }),
    'E15-long-unbroken-filename': n.documentScreeningFailedTemplate({ fileName: 'Final_Pitch_Deck_KIIT_Incubation_Cohort_2026_Version_17_Reviewed_By_Mentors_APPROVED.pdf', message: 'The file could not be checked for safety, so it was not added.', applicationId: 'app_123' }),
    'E16-event-registered': n.eventRegisteredTemplate({ title: 'Winter 2026 Demo Day', when: 'Tue 15 Dec, 2:30 pm IST', location: 'Campus 15, KIIT Auditorium', path: '/events/winter-demo-day' }),
    'E16-event-no-location': n.eventRegisteredTemplate({ title: 'Founder office hours (online)', when: 'Fri 18 Dec, 5:00 pm IST', location: null, path: '/events/office-hours' }),
    'E17-mentor-request': n.mentorRequestReceivedTemplate({ member: 'Asha Mohanty', need: 'Fundraising', message: 'We are raising a pre-seed round for a campus logistics startup and would value 30 minutes on our deck.', expiryDays: 14 }),
    'E18-mentor-accepted': n.mentorRequestAnsweredTemplate({ mentor: 'Dr. Priya Raman', accepted: true, note: 'Happy to help. Send the deck ahead of time.' }),
    'E19-mentor-declined': n.mentorRequestAnsweredTemplate({ mentor: 'Dr. Priya Raman', accepted: false }),
    'E20-judge-assigned': n.judgeAssignedTemplate({ event: 'KIIT Build Weekend 2026', slug: 'build-weekend', projects: 12 }),
    'E20-judge-more': n.judgeAssignedTemplate({ event: 'KIIT Build Weekend 2026', slug: 'build-weekend', projects: 1, added: true }),
    'E21-lab-invite': t.labStaffInviteTemplate('https://kiitnest.com/invite/lab/xyz', 'Maker Lab', 'the head', 'A KNEST administrator'),
    'E22-lab-added': t.labStaffAddedTemplate('https://kiitnest.com/dashboard/lab-staff/maker-lab', 'Maker Lab', 'an assistant', 'Pinaki Pattnaik'),
    'E23-lab-reminder': t.labMessageTemplate('reminder', 'Maker Lab', 'Please update the opening hours for the exam weeks by Friday.', 'https://kiitnest.com/dashboard/lab-staff/maker-lab', 'Pinaki Pattnaik'),
    'E24-lab-warning-long': t.labMessageTemplate('warning', longLab, longMessage, 'https://kiitnest.com/dashboard/lab-staff/maker-lab', null),
    'E25-booking-request': n.bookingRequestedTemplate({ lab: 'Maker Lab', who: longName, when: 'Thu 10 Dec, 2:00 pm to 4:00 pm IST', purpose: 'Printing enclosure parts for a soil-moisture sensor prototype', people: 3, equipment: '3D printer (resin), soldering station', path: '/dashboard/lab-staff/maker-lab' }),
    'E26-booking-approved': n.bookingDecidedTemplate({ lab: 'Maker Lab', when: 'Thu 10 Dec, 2:00 pm to 4:00 pm IST', decision: 'approved', note: 'Ravi will be there to help with the resin printer.', path: '/dashboard/lab-booking' }),
    'E27-booking-declined': n.bookingDecidedTemplate({ lab: 'Maker Lab', when: 'Thu 10 Dec, 2:00 pm to 4:00 pm IST', decision: 'rejected', note: 'The lab is closed that afternoon for maintenance.', path: '/dashboard/lab-booking' }),
    'E28-booking-alternative': n.bookingAlternativeTemplate({ lab: 'Maker Lab', original: 'Thu 10 Dec, 2:00 pm to 4:00 pm IST', proposed: 'Fri 11 Dec, 10:00 am to 12:00 pm IST', note: null, path: '/dashboard/lab-booking' }),
    'E29-cancelled-to-staff': n.bookingCancelledTemplate({ lab: 'Maker Lab', when: 'Thu 10 Dec, 2:00 pm IST', by: 'Asha Mohanty', note: null, path: '/dashboard/lab-staff/maker-lab', toStaff: true }),
    'E30-cancelled-to-member': n.bookingCancelledTemplate({ lab: 'Maker Lab', when: 'Thu 10 Dec, 2:00 pm IST', by: 'the lab', note: 'The printers are out of service this week.', path: '/dashboard/lab-booking' }),
    'E31-suggestion-declined': n.bookingSuggestionAnsweredTemplate({ lab: 'Maker Lab', who: 'Asha Mohanty', when: 'Thu 10 Dec, 2:00 pm IST', accepted: false, path: '/dashboard/lab-staff/maker-lab' }),
    'E32-suggestion-accepted': n.bookingSuggestionAnsweredTemplate({ lab: 'Maker Lab', who: 'Asha Mohanty', when: 'Fri 11 Dec, 10:00 am to 12:00 pm IST', accepted: true, path: '/dashboard/lab-staff/maker-lab' }),
    'E33-notice': n.noticeEmailTemplate({ title: 'Demo Day applications close on Friday', body: 'Every team in the Ignite and Liftoff rooms can present at Demo Day.\n\nSubmit your two-minute video from your dashboard by Friday at 6 pm. Late videos cannot be included in the running order.', sender: 'Pinaki Pattnaik', audience: 'All students' }),
    'E33-notice-long-title': n.noticeEmailTemplate({ title: 'Reminder: the Maker Lab, the Electronics Lab and the Design Studio will all be closed for the whole of the end-semester examination period', body: longMessage, sender: null, audience: 'Students in Ignite' }),
  }

  const rows: string[] = []
  for (const [name, mail] of Object.entries(cases)) {
    writeFileSync(path.join(out, `${name}.html`), mail.html)
    writeFileSync(path.join(out, `${name}.txt`), `Subject: ${mail.subject}\n\n${mail.text}`)
    rows.push(`<li><a href="${name}.html">${name}</a> - ${mail.subject.replace(/</g, '&lt;')} (<a href="${name}.txt">text</a>)</li>`)
  }
  writeFileSync(path.join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Email gallery</title><h1>Email gallery (${rows.length})</h1><ul>${rows.join('\n')}</ul>`)
  console.log(`rendered ${rows.length} emails to ${out}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
