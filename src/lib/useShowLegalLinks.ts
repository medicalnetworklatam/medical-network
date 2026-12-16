import { useAuth } from './auth.ts'
import { useProfile } from './profile.ts'
import { showLegalLinks } from './legalLinks.ts'

/** Whether this page may show its legal links, for the person looking at
    it (the rule is showLegalLinks in legalLinks.ts). When false, the link
    and its wrapper are both left out. */
export function useShowLegalLinks(): boolean {
  const { loading } = useAuth()
  const { status, profile } = useProfile()
  return showLegalLinks({ authLoading: loading, profileStatus: status, isAdmin: profile?.is_admin })
}
