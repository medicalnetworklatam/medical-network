import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'

// The site's fonts and colour tokens. The fonts are self-hosted (no Google
// servers): Albert Sans and Space Grotesk, SIL Open Font License.
import './styles/global.css'
import './styles/redesign.css'

import AuthProvider from './lib/AuthProvider.tsx'
import ProfileProvider from './lib/ProfileProvider.tsx'
import RequireLogin from './pages/RequireLogin.tsx'
import Home from './pages/Home.tsx'
import Vsl from './pages/Vsl.tsx'
import Impressum from './pages/Impressum.tsx'
import Estados from './pages/Estados.tsx'
import Novedades from './pages/Novedades.tsx'
import NovedadPost from './pages/NovedadPost.tsx'
import IniciarSesion from './pages/IniciarSesion.tsx'
import RecuperarContrasena from './pages/RecuperarContrasena.tsx'
import NuevaContrasena from './pages/NuevaContrasena.tsx'
import Perfil from './pages/Perfil.tsx'
import Chat from './pages/Chat.tsx'
import Contacto from './pages/Contacto.tsx'
import Calendario from './pages/Calendario.tsx'
import Expediente from './pages/Expediente.tsx'
import Documentos from './pages/Documentos.tsx'
import Curriculum from './pages/Curriculum.tsx'
import RequireAdmin from './pages/RequireAdmin.tsx'
import AdminHome from './pages/AdminHome.tsx'
import AdminNotificaciones from './pages/AdminNotificaciones.tsx'
import AdminClientes from './pages/AdminClientes.tsx'
import AdminCliente from './pages/AdminCliente.tsx'
import AdminClienteEstado from './pages/AdminClienteEstado.tsx'
import AdminClienteExpediente from './pages/AdminClienteExpediente.tsx'
import AdminClienteDocumentos from './pages/AdminClienteDocumentos.tsx'
import AdminClienteCurriculum from './pages/AdminClienteCurriculum.tsx'
import AdminNovedades from './pages/AdminNovedades.tsx'
import AdminNovedadNueva from './pages/AdminNovedadNueva.tsx'
import AdminNovedad from './pages/AdminNovedad.tsx'
import AdminNovedadTexto from './pages/AdminNovedadTexto.tsx'
import AdminNovedadArchivos from './pages/AdminNovedadArchivos.tsx'
import AdminDiagnostico from './pages/AdminDiagnostico.tsx'
import AdminVista from './pages/AdminVista.tsx'
import ViewAs, { ViewAsStart } from './pages/ViewAs.tsx'

// The state picker used to keep the chosen states in this browser only
// ("mn_estados"). The state is now saved to the account: remove the old copy.
try {
  localStorage.removeItem('mn_estados')
} catch {
  /* storage blocked (e.g. private mode): nothing to remove */
}

// The home page's "Menú" used to switch between five colour palettes and
// remembered the choice in this browser ("mnl-palette"). The palette is now
// chosen for good (Flatline): remove the old choice.
try {
  localStorage.removeItem('mnl-palette')
} catch {
  /* storage blocked (e.g. private mode): nothing to remove */
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <ProfileProvider>
        <BrowserRouter>
          <Routes>
            {/* Public */}
            <Route path="/" element={<Home />} />
            {/* The draft video sales page: not linked, noindex (DECISIONS.md, 11 Dec 2026) */}
            <Route path="/video" element={<Vsl />} />
            <Route path="/iniciar-sesion" element={<IniciarSesion />} />
            <Route path="/recuperar-contrasena" element={<RecuperarContrasena />} />
            <Route path="/nueva-contrasena" element={<NuevaContrasena />} />
            {/* The Impressum: public, for everyone (DECISIONS.md, 16 Dec 2026) */}
            <Route path="/impressum" element={<Impressum />} />

            {/* Need a login: logged-out visitors go to /iniciar-sesion, and
                logged-in users without a first name to /perfil first. Admins
                opening a page drawn inside the dark column (or /estados, or
                any address under them) go to /admin (src/lib/landing.ts). */}
            <Route element={<RequireLogin />}>
              <Route path="/perfil" element={<Perfil />} />
              <Route path="/estados" element={<Estados />} />
              {/* An address under the map or Mis documentos: the page itself */}
              <Route path="/estados/*" element={<Navigate to="/estados" replace />} />
              <Route path="/novedades" element={<Novedades />} />
              <Route path="/novedades/:id" element={<NovedadPost />} />
              {/* Mi expediente and its screens (/expediente/1, /sobre…) */}
              <Route path="/expediente/*" element={<Expediente />} />
              <Route path="/documentos" element={<Documentos />} />
              <Route path="/documentos/*" element={<Navigate to="/documentos" replace />} />
              {/* Comunidad MNL is hidden for now (DECISIONS.md, 30 Nov
                  2026), for everyone: its page, code and posts stay.
                  "replace": /comunidad is swapped for /novedades in the
                  browser's history, so Back still works. To bring it
                  back: <Comunidad /> here and its row in AreaLayout. */}
              <Route path="/comunidad" element={<Navigate to="/novedades" replace />} />
              <Route path="/chat" element={<Chat />} />
              <Route path="/contacto" element={<Contacto />} />
              <Route path="/calendario" element={<Calendario />} />
              <Route path="/curriculum/*" element={<Curriculum />} />

              {/* Admins only: everyone else is sent to /novedades */}
              <Route element={<RequireAdmin />}>
                <Route path="/admin" element={<AdminHome />} />
                {/* What clients did (migration 13): read per admin */}
                <Route path="/admin/notificaciones" element={<AdminNotificaciones />} />
                <Route path="/admin/clientes" element={<AdminClientes />} />
                <Route path="/admin/clientes/:id" element={<AdminCliente />} />
                <Route path="/admin/clientes/:id/estado" element={<AdminClienteEstado />} />
                <Route path="/admin/clientes/:id/expediente" element={<AdminClienteExpediente />} />
                <Route path="/admin/clientes/:id/documentos" element={<AdminClienteDocumentos />} />
                <Route path="/admin/clientes/:id/curriculum" element={<AdminClienteCurriculum />} />
                {/* Any other address under a client: their hub */}
                <Route path="/admin/clientes/:id/*" element={<AdminCliente />} />
                <Route path="/admin/novedades" element={<AdminNovedades />} />
                <Route path="/admin/novedades/nueva" element={<AdminNovedadNueva />} />
                <Route path="/admin/novedades/:id" element={<AdminNovedad />} />
                <Route path="/admin/novedades/:id/texto" element={<AdminNovedadTexto />} />
                <Route path="/admin/novedades/:id/archivos" element={<AdminNovedadArchivos />} />
                {/* Any other address under a post: its hub */}
                <Route path="/admin/novedades/:id/*" element={<AdminNovedad />} />
                {/* The owner's diagnostic for his sales calls: nothing stored */}
                <Route path="/admin/diagnostico" element={<AdminDiagnostico />} />
                {/* "Ver como cliente" (DECISIONS.md, 13 Dec 2026, late night):
                    pick a state, then its Novedades and chat as a paid
                    client of that state sees them. The state is only in
                    the address (src/lib/viewAs.ts). */}
                <Route path="/admin/vista" element={<AdminVista />} />
                <Route path="/admin/vista/:estado" element={<ViewAs />}>
                  <Route path="novedades" element={<Novedades />} />
                  <Route path="novedades/:id" element={<NovedadPost />} />
                  <Route path="chat" element={<Chat />} />
                  {/* The state's address itself, or anything else under it */}
                  <Route index element={<ViewAsStart />} />
                  <Route path="*" element={<ViewAsStart />} />
                </Route>
              </Route>
            </Route>

            {/* Unknown addresses show the home page */}
            <Route path="*" element={<Home />} />
          </Routes>
        </BrowserRouter>
      </ProfileProvider>
    </AuthProvider>
  </StrictMode>,
)
