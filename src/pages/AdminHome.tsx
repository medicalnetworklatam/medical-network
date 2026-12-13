import AdminLayout, { BigLinks } from './AdminLayout.tsx'
import { usePageTitle } from '../lib/usePageTitle.ts'

/** /admin, where admins land after logging in (DECISIONS.md, 13 Dec 2026,
    late night): the simplest possible home, for someone who doesn't want
    to think. The title "administración." and four big tiles, each with one
    line saying what it's for. The top bar has "Mi perfil" (there is nothing
    to go back to) and "Cerrar sesión". Nothing is read from the database
    here. (A Notificaciones tile comes in a later task.) */
export default function AdminHome() {
  usePageTitle('Administración · Medical Network')
  return (
    <AdminLayout title="Administración" label={null} body="hub" back={{ to: '/perfil', label: 'Mi perfil', arrow: false }}>
      <BigLinks
        label="Administración"
        items={[
          { to: '/admin/clientes', title: 'Clientes', status: 'Ver el avance de cada cliente y abrir su ficha.' },
          { to: '/admin/novedades', title: 'Publicar', status: 'Escribir una novedad para un estado o para todos.' },
          {
            to: '/admin/vista', title: 'Ver como cliente',
            status: 'Ver las novedades y el chat de un estado como los ve un cliente.',
          },
          { to: '/admin/diagnostico', title: 'Diagnóstico', status: 'Para usar en la llamada de venta. No guarda nada.' },
        ]}
      />
    </AdminLayout>
  )
}
