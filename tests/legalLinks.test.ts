/* Tests for who sees the links to the legal texts (src/lib/legalLinks.ts;
   DECISIONS.md, 16 Dec 2026, later).

   Run with:  npm test
   It needs no database and no internet. It ends with
   "ALL LEGAL LINKS TESTS PASSED", or lists what failed.

   Node.js 22 runs this TypeScript file directly. */

import { showLegalLinks, type LegalLinksInput } from '../src/lib/legalLinks.ts'
import type { ProfileStatus } from '../src/lib/profile.ts'

let passed = 0
const failures: string[] = []

function same(name: string, actual: unknown, expected: unknown): void {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a === e) passed++
  else failures.push(`${name}\n    expected ${e}\n    got      ${a}`)
}

function show(profileStatus: ProfileStatus, isAdmin: boolean | undefined, authLoading = false): boolean {
  const input: LegalLinksInput = { authLoading, profileStatus, isAdmin }
  return showLegalLinks(input)
}

/* Logged out: shown */
same('logged out', show('none', undefined), true)

/* Logged in, not an admin: shown (paid or free alike: plan isn't asked) */
same('client', show('ready', false), true)

/* Admin: never shown */
same('admin', show('ready', true), false)

/* Still loading: not shown yet, so it never flashes for an admin */
same('login still being checked', show('none', undefined, true), false)
same('login still being checked, even with an old admin answer', show('ready', true, true), false)
same('login still being checked, even with an old client answer', show('ready', false, true), false)
same('profile still loading', show('loading', undefined), false)
same('profile still loading (is_admin never read)', show('loading', false), false)

/* Profile missing or failed to load: shown */
same('profile missing', show('missing', undefined), true)
same('profile failed to load', show('error', undefined), true)

/* Only 'ready' reads is_admin: a stray true elsewhere changes nothing */
same('missing ignores is_admin', show('missing', true), true)
same('error ignores is_admin', show('error', true), true)
same('logged out ignores is_admin', show('none', true), true)

/* A ready profile without a clear is_admin is a client */
same('ready, is_admin unknown', show('ready', undefined), true)

if (failures.length > 0) {
  console.error(`${failures.length} LEGAL LINKS TEST(S) FAILED (${passed} passed):\n`)
  for (const f of failures) console.error('  ✗ ' + f + '\n')
  process.exit(1)
}
console.log(`ALL LEGAL LINKS TESTS PASSED (${passed} checks)`)
