/**
 * Feature flags. A flag that gates a server action must be checked inside the
 * action as well as on the page: server actions are POST endpoints that can be
 * called without ever rendering the page that hosts them.
 *
 * Every feature ships ON. A flag is an emergency switch, not a launch gate: it turns a feature
 * off only when set to exactly "false". Unset, empty or any other value leaves it on, so a
 * missing environment variable can never silently remove a contracted module.
 */

type Env = Record<string, string | undefined>

/**
 * Lab booking (contract modules 25 to 32) is on unless `FEATURE_LAB_BOOKING` is exactly "false".
 */
export function isLabBookingEnabled(env: Env = process.env): boolean {
  return env.FEATURE_LAB_BOOKING !== 'false'
}

/**
 * QR attendance (signed passes, two-sided scan, offline outbox, PWA; modules 30, 31, 36 to 38) is
 * on unless `FEATURE_LAB_ATTENDANCE_QR` is exactly "false", and it needs lab booking on. The
 * threat model is docs/delivery/LAB-ATTENDANCE-THREAT-MODEL.md and the real-device protocol is
 * docs/delivery/LAB-DEVICE-TEST-PROTOCOL.md; the code records attendance and opens no door.
 */
export function isLabAttendanceQrEnabled(env: Env = process.env): boolean {
  return isLabBookingEnabled(env) && env.FEATURE_LAB_ATTENDANCE_QR !== 'false'
}
