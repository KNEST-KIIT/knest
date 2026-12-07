/**
 * Student room access: which rooms and equipment a student may use, by level.
 *
 * PLACEHOLDER. The levels exist so the screens and the rest of the console can be built around them; the
 * owner supplies what each level means, which rooms it opens and who gets which. Until `STUDENT_ACCESS_CONFIGURED`
 * is true, no screen grants or checks anything, and the access tab says so plainly.
 *
 * To plug the real list in: fill `ACCESS_LEVELS` (label, summary, rooms), set the flag, then add a column on
 * the student record for the level and an assignment action (audited, like a role change).
 */
export const STUDENT_ACCESS_CONFIGURED = false

export type AccessLevel = { level: 'L1' | 'L2' | 'L3' | 'L4'; label: string; summary: string; rooms: string[] }

export const ACCESS_LEVELS: AccessLevel[] = [
  { level: 'L1', label: 'Level 1', summary: 'To be defined.', rooms: [] },
  { level: 'L2', label: 'Level 2', summary: 'To be defined.', rooms: [] },
  { level: 'L3', label: 'Level 3', summary: 'To be defined.', rooms: [] },
  { level: 'L4', label: 'Level 4', summary: 'To be defined.', rooms: [] },
]
