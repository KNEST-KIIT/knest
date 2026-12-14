import { StatusBadge } from '@/components/ui'
import type { StatusTone } from '@/components/ui'
import type { MentorRequestStatus } from '@/lib/mentors/requests'

const CONFIG: Record<MentorRequestStatus, { label: string; tone: StatusTone; sub: string }> = {
  requested: { label: 'Waiting for the mentor', tone: 'signal', sub: 'The mentor has 14 days to answer.' },
  accepted: { label: 'Accepted', tone: 'positive', sub: 'The KNEST team will email you both to arrange the introduction.' },
  declined: { label: 'Not this time', tone: 'caution', sub: 'You can ask another mentor, or ask the KNEST team to introduce you.' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral', sub: 'You took this request back.' },
  expired: { label: 'No answer in time', tone: 'neutral', sub: 'Ask another mentor, or ask the KNEST team to introduce you.' },
}

export function MentorRequestStatusBadge({ status }: { status: MentorRequestStatus }) {
  return <StatusBadge status={status} config={CONFIG} />
}
