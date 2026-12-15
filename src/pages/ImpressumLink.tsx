import { Link } from 'react-router'

/** The small "Impressum" link shown on every page (DECISIONS.md, 16 Dec
    2026). Each page styles it with its own class. */
export default function ImpressumLink({ className }: { className?: string }) {
  return <Link className={className} to="/impressum" lang="de">Impressum</Link>
}
