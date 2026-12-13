import { useEffect, useState } from 'react'
import AdminLayout, { BigLinks } from './AdminLayout.tsx'
import { usePageTitle } from '../lib/usePageTitle.ts'
import { supabase } from '../lib/supabase.ts'
import { loadUnreadCount, unreadText } from '../lib/notifications.ts'

/** /admin, where admins land after logging in (DECISIONS.md, 13 Dec 2026,
    late night): the simplest possible home, for someone who doesn't want
    to think. The title "administración." and five big tiles, each with one
    line saying what it's for. The top bar has "Mi perfil" (there is nothing
    to go back to) and "Cerrar sesión".

    The only thing read from the database here: the number of unread
    notifications of this admin (migration 13), said in words on the
    Notificaciones tile ("3 sin leer", "Nada sin leer"). While it loads,
    or if it can't be loaded, the tile says so and still works. */
export default function AdminHome() {
  usePageTitle('Administración · Medical Network')

  /* null = loading; '' = couldn't be loaded (also: no connection set up) */
  const [unread, setUnread] = useState<string | null>(() => supabase ? null : '')
  useEffect(() => {
    if (!supabase) return
    const db = supabase
    let cancelled = false
    loadUnreadCount(db).then(
      ({ count, cut }) => { if (!cancelled) setUnread(unreadText(count, cut)) },
      () => { if (!cancelled) setUnread('') },
    )
    return () => { cancelled = true }
  }, [])
  const notifStatus = unread === null ? 'Cargando…'
    : unread === '' ? 'No se pudo cargar cuántas hay sin leer.'
    : unread + '. Lo que hicieron tus clientes.'

  return (
    <AdminLayout title="Administración" label={null} body="hub" back={{ to: '/perfil', label: 'Mi perfil', arrow: false }}>
      <BigLinks
        label="Administración"
        items={[
          { to: '/admin/notificaciones', title: 'Notificaciones', status: notifStatus },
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
