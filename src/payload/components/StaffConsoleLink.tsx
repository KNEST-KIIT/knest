import Link from 'next/link'

/**
 * A way back to the staff console from inside the content manager. The two are separate apps that share one
 * sign-in, so people move between them; without this the only way back is the browser's back button.
 */
export function StaffConsoleLink() {
  return (
    <div className="knest-console-link">
      <Link href="/admin/overview">Back to the staff console</Link>
    </div>
  )
}
