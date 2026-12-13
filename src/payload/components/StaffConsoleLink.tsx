import Link from 'next/link'

/**
 * A way back to the staff console from inside the content manager. The two are separate apps that share one
 * sign-in, so people move between them; without this the only way back is the browser's back button.
 */
export function StaffConsoleLink() {
  return (
    <div className="knest-console-link">
      <Link href="/admin/overview">
        <svg aria-hidden="true" viewBox="0 0 16 16" className="knest-console-link__icon" fill="none" stroke="currentColor" strokeWidth="1.75">
          <path d="M13 8H3M7 4 3 8l4 4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>Back to the staff console</span>
      </Link>
    </div>
  )
}
