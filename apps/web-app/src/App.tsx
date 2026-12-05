import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { itemsNav, rutaInicial } from './layout/nav'
import Ingreso from './pages/Ingreso'
const Terminos = lazy(() => import('./pages/legal/Terminos'))
const Privacidad = lazy(() => import('./pages/legal/Privacidad')) // sin carga diferida: la animación de entrada empieza al instante
import type { Rol } from './api/types'
const AppLayout = lazy(() => import('./layout/AppLayout'))
const Modo = lazy(() => import('./pages/Modo'))
const Inicio = lazy(() => import('./pages/Inicio'))
const Vender = lazy(() => import('./pages/Vender'))
const Entrada = lazy(() => import('./pages/Entrada'))
const Stickers = lazy(() => import('./pages/Stickers'))
const Catalogo = lazy(() => import('./pages/Catalogo'))
const ProductoForm = lazy(() => import('./pages/ProductoForm'))
const Inventario = lazy(() => import('./pages/Inventario'))
const Historial = lazy(() => import('./pages/Historial'))
const Cuarentena = lazy(() => import('./pages/Cuarentena'))
const Ajustes = lazy(() => import('./pages/Ajustes'))
const Usuarios = lazy(() => import('./pages/Usuarios'))
const Ambiente = lazy(() => import('./pages/Ambiente'))
const ControlEspecial = lazy(() => import('./pages/ControlEspecial'))

function rolesDe(ruta: string): Rol[] {
  return itemsNav.find((i) => i.ruta === ruta)?.roles ?? []
}

/** Exige sesión y, si se indica, uno de los roles permitidos para la ruta. */
function Protegida({ ruta, children }: { ruta?: string; children: ReactNode }) {
  const { usuario } = useAuth()
  if (!usuario) return <Navigate to="/ingreso" replace />
  if (ruta && !rolesDe(ruta).includes(usuario.rol)) return <Navigate to={rutaInicial(usuario.rol)} replace />
  return <>{children}</>
}

function Raiz() {
  const { usuario } = useAuth()
  return <Navigate to={usuario ? rutaInicial(usuario.rol) : '/ingreso'} replace />
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense
          fallback={
            <div role="status" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#6B7B7D', fontFamily: 'system-ui, sans-serif' }}>
              Cargando pantalla…
            </div>
          }
        >
          <Routes>
            <Route path="/ingreso" element={<Ingreso />} />
            <Route path="/terminos" element={<Terminos />} />
            <Route path="/privacidad" element={<Privacidad />} />
            <Route path="/modo" element={<Protegida><Modo /></Protegida>} />
            <Route path="/vender" element={<Protegida ruta="/vender"><Vender /></Protegida>} />
            <Route element={<Protegida><AppLayout /></Protegida>}>
              <Route path="/inicio" element={<Inicio />} />
              <Route path="/entrada" element={<Protegida ruta="/entrada"><Entrada /></Protegida>} />
              <Route path="/stickers" element={<Protegida ruta="/stickers"><Stickers /></Protegida>} />
              <Route path="/inventario" element={<Inventario />} />
              <Route path="/historial" element={<Historial />} />
              <Route path="/cuarentena" element={<Protegida ruta="/cuarentena"><Cuarentena /></Protegida>} />
              <Route path="/ajustes" element={<Protegida ruta="/ajustes"><Ajustes /></Protegida>} />
              <Route path="/catalogo" element={<Protegida ruta="/catalogo"><Catalogo /></Protegida>} />
              <Route path="/catalogo/nuevo" element={<Protegida ruta="/catalogo"><ProductoForm /></Protegida>} />
              <Route path="/catalogo/:id" element={<Protegida ruta="/catalogo"><ProductoForm /></Protegida>} />
              <Route path="/ambiente" element={<Ambiente />} />
              <Route path="/control-especial" element={<Protegida ruta="/control-especial"><ControlEspecial /></Protegida>} />
              <Route path="/usuarios" element={<Protegida ruta="/usuarios"><Usuarios /></Protegida>} />
            </Route>
            <Route path="*" element={<Raiz />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  )
}
