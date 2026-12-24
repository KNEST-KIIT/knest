import { formatDateShort } from '@/lib/dates'

/** "just now", "5 minutes ago", "3 hours ago", "2 days ago", then a date. Plain words, no abbreviations. */
export function timeAgo(date: Date, nowMs: number): string {
  const seconds = Math.max(0, Math.round((nowMs - date.getTime()) / 1000))
  if (seconds < 60) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`
  return formatDateShort(date)
}
