import { homeFor } from './landing.ts'
import { useProfile } from './profile.ts'

/** Where "Mi área" (the home page and /video) leads: /admin for admins,
    /novedades for clients, straight away, without passing through a
    redirect. null while the profile is still loading: the link waits that
    moment. When the profile can't be loaded, /novedades (its guard shows
    the message, as before). */
export function useHomePath(): string | null {
  const { status, profile } = useProfile()
  if (status === 'loading') return null
  return homeFor(status === 'ready' ? profile : null)
}
