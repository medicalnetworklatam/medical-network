/* Who sees the links to the legal texts (the Impressum today; the
   Datenschutzerklärung, AGB and Widerrufsbelehrung once they exist).
   DECISIONS.md, 16 Dec 2026, later: admins never see them, on any page.

   One plain function, so tests/legalLinks.test.ts can check it without a
   browser or a database. Every legal link asks it (through
   useShowLegalLinks.ts), so later ones follow the same rule. */

import type { ProfileStatus } from './profile.ts'

export interface LegalLinksInput {
  /** True while the saved login is still being checked (AuthState.loading) */
  authLoading: boolean
  /** The profile's status (ProfileState.status): 'none' means logged out */
  profileStatus: ProfileStatus
  /** The loaded profile's is_admin; only read when the status is 'ready' */
  isAdmin: boolean | undefined
}

/** True when the legal links may be shown:
    - logged out: shown
    - logged in, not an admin: shown
    - admin: never shown
    - the login or the profile still loading: not shown yet, so the link
      never flashes for an admin
    - the profile missing or failed to load: shown */
export function showLegalLinks({ authLoading, profileStatus, isAdmin }: LegalLinksInput): boolean {
  if (authLoading) return false
  switch (profileStatus) {
    case 'none': return true
    case 'loading': return false
    case 'missing':
    case 'error': return true
    case 'ready': return isAdmin !== true
  }
}
