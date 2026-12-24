import NotFoundPage from '@/components/layout/not-found-page'
export { metadata } from '@/components/layout/not-found-page'

// Reached by people who are not staff at all, before the admin layout runs, so there is no shell
// to supply the `main` landmark.
export default function StaffNotFound() {
  return (
    <main id="main">
      <NotFoundPage />
    </main>
  )
}
