import { getPayload } from 'payload'
import Link from 'next/link'
import configPromise from '@payload-config'
import { requireStaff } from '@/server/auth/guards'
import { canAccessArea } from '@/server/auth/roles'

export const BeforeDashboard = async () => {
  const user = await requireStaff()
  const payload = await getPayload({ config: configPromise })
  const role = user.staffRole ?? null
  const now = new Date().toISOString()
  const [startups, events, mentors, programs] = await Promise.all([
    canAccessArea(role, 'startups') ? payload.count({ collection: 'startups', where: { _status: { equals: 'published' } } }) : null,
    canAccessArea(role, 'content') ? payload.count({ collection: 'events', where: { and: [{ _status: { equals: 'published' } }, { startsAt: { greater_than: now } }] } }) : null,
    canAccessArea(role, 'mentors') ? payload.count({ collection: 'mentors', where: { _status: { equals: 'published' } } }) : null,
    canAccessArea(role, 'programs') ? payload.count({ collection: 'programs', where: { _status: { equals: 'published' } } }) : null,
  ])
  const tasks = [
    ...(startups ? [{ title: 'Published startups', count: startups.totalDocs, href: '/admin/collections/startups/create', action: 'Add a startup' }] : []),
    ...(events ? [{ title: 'Upcoming published events', count: events.totalDocs, href: '/admin/collections/events/create', action: 'Create an event' }] : []),
    ...(mentors ? [{ title: 'Mentor profiles', count: mentors.totalDocs, href: '/admin/collections/mentors', action: 'Review mentor profiles' }] : []),
    ...(programs ? [{ title: 'Programs', count: programs.totalDocs, href: '/admin/collections/programs', action: 'Manage programs' }] : []),
  ]
  return (
    <section className="knest-dashboard" aria-labelledby="knest-cms-heading">
      <div className="knest-dashboard__header">
        <div>
          <p className="knest-dashboard__eyebrow">KNEST Editorial Studio</p>
          <h1 id="knest-cms-heading">Content management</h1>
          <p className="knest-dashboard__lead">
            Create drafts, review details, and publish when ready. The collections below show the content available to your role.
          </p>
        </div>
        <div className="knest-dashboard__actions">
          <Link href="/admin/overview" className="btn btn--style-primary knest-dashboard__action">
            Staff overview
          </Link>
          {canAccessArea(role, 'enquiries') && (
            <Link href="/admin/enquiries" className="btn btn--style-secondary knest-dashboard__action">
              Read enquiries
            </Link>
          )}
          {canAccessArea(role, 'users') && (
            <Link href="/admin/members" className="btn btn--style-secondary knest-dashboard__action">
              Manage member access
            </Link>
          )}
          <Link href="/?public=1" className="btn btn--style-secondary knest-dashboard__action">
            View website
          </Link>
        </div>
      </div>

      {tasks.length > 0 ? (
        <div className="knest-dashboard__grid">
          {tasks.map((task) => (
            <div key={task.href} className="knest-dashboard__card">
              <h2>{task.title}</h2>
              {'count' in task && <p className="knest-dashboard__count">{task.count}</p>}
              <Link href={task.href} className="knest-dashboard__card-link">
                <span>{task.action}</span>
                <svg aria-hidden="true" viewBox="0 0 16 16" className="knest-dashboard__arrow" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            </div>
          ))}
        </div>
      ) : (
        <p className="knest-dashboard__empty">
          Your current staff role focuses on operational queues in the{' '}
          <Link href="/admin/overview">Staff overview</Link> rather than public CMS authoring.
        </p>
      )}
    </section>
  )
}
