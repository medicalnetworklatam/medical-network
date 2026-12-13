import { Link } from 'react-router'
import AdminLayout from './AdminLayout.tsx'
import { usePageTitle } from '../lib/usePageTitle.ts'
import { MAP_SHAPES } from '../estados/mapShapes.ts'
import { viewAsPaths } from '../lib/viewAs.ts'
import styles from './Admin.module.css'

/** /admin/vista: "Ver como cliente" starts here (DECISIONS.md, 13 Dec 2026,
    late night). The admin picks one of the 16 Bundesländer (German names);
    each button opens that state's Novedades in the view mode,
    /admin/vista/<state>/novedades. The choice is only in the address:
    nothing is stored. */
export default function AdminVista() {
  usePageTitle('Vista de cliente · Administración')
  return (
    <AdminLayout title="Ver como cliente" compact>
      <div className={styles.card}>
        <p className={styles.note}>
          Elige un estado. Verás sus novedades y su chat como los ve un cliente de ese estado con el paquete completo.
        </p>
        <nav aria-label="Estados">
          <ul className={styles.stateGrid}>
            {MAP_SHAPES.map((s) => (
              <li key={s.id} className={styles.stateItem}>
                <Link className={styles.stateLink} to={viewAsPaths(s.id).list} lang="de">{s.name}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </AdminLayout>
  )
}
