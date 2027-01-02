import { PantallaCarga } from './components/Esqueleto'
import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { itemsNav, rutaInicial } from './layout/nav'
import Ingreso from './pages/Ingreso'
const CambiarPassword = lazy(() => import('./pages/CambiarPassword'))
const Terminos = lazy(() => import('./pages/legal/Terminos'))
const Privacidad = lazy(() => import('./pages/legal/Privacidad')) // sin carga diferida: la animación de entrada empieza al instante
import type { Rol } from './api/types'
import { precargarAmbiente } from './api/store'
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
const Conteos = lazy(() => import('./pages/Conteos'))
const Ubicaciones = lazy(() => import('./pages/Ubicaciones'))
const Usuarios = lazy(() => import('./pages/Usuarios'))
const Ambiente = lazy(() => import('./pages/Ambiente'))
const Reportes = lazy(() => import('./pages/Reportes'))
const Diagnostico = lazy(() => import('./pages/Diagnostico'))
const ControlEspecial = lazy(() => import('./pages/ControlEspecial'))
const Seccion = lazy(() => import('./pages/Seccion'))
const Tareas = lazy(() => import('./pages/Tareas'))

/** Descarga en segundo plano las pantallas que faltan, para que al tocar una ya esté lista (sin «Cargando…»). */
const precargas = [
  () => import('./layout/AppLayout'), () => import('./pages/Inicio'), () => import('./pages/Inventario'), () => import('./pages/Entrada'),
  () => import('./pages/Vender'), () => import('./pages/Ambiente'), () => import('./pages/Cuarentena'), () => import('./pages/Historial'),
  () => precargarAmbiente(),
  () => import('./pages/ControlEspecial'), () => import('./pages/Conteos'), () => import('./pages/Ubicaciones'), () => import('./pages/Catalogo'), () => import('./pages/Usuarios'),
]
function Precarga() {
  const { usuario } = useAuth()
  useEffect(() => {
    if (!usuario || usuario.debeCambiarPassword) return
    const w = window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }
    let i = 0
    let id = 0
    const paso = () => {
      const siguiente = precargas[i++]
      if (!siguiente) return
      siguiente().catch(() => {})
      id = w.requestIdleCallback ? w.requestIdleCallback(paso, { timeout: 1500 }) : window.setTimeout(paso, 300)
    }
    id = w.requestIdleCallback ? w.requestIdleCallback(paso, { timeout: 2500 }) : window.setTimeout(paso, 800)
    return () => { if (!w.requestIdleCallback) window.clearTimeout(id) }
  }, [usuario])
  return null
}

function rolesDe(ruta: string): Rol[] {
  return itemsNav.find((i) => i.ruta === ruta)?.roles ?? []
}

/** Exige sesión y, si se indica, uno de los roles permitidos para la ruta. */
function Protegida({ ruta, children }: { ruta?: string; children: ReactNode }) {
  const { usuario } = useAuth()
  if (!usuario) return <Navigate to="/ingreso" replace />
  if (usuario.debeCambiarPassword) return <CambiarPassword />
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
        <Precarga />
        <Suspense
          fallback={<PantallaCarga etiqueta="Cargando pantalla" />}
        >
          <Routes>
            <Route path="/ingreso" element={<Ingreso />} />
            <Route path="/terminos" element={<Terminos />} />
            <Route path="/privacidad" element={<Privacidad />} />
            <Route path="/modo" element={<Protegida><Modo /></Protegida>} />
            <Route path="/vender" element={<Protegida ruta="/vender"><Vender /></Protegida>} />
            <Route element={<Protegida><AppLayout /></Protegida>}>
              <Route path="/inicio" element={<Inicio />} />
              <Route path="/seccion/:id" element={<Seccion />} />
              <Route path="/tareas" element={<Tareas />} />
              <Route path="/tareas/:grupo" element={<Tareas />} />
              <Route path="/entrada" element={<Protegida ruta="/entrada"><Entrada /></Protegida>} />
              <Route path="/stickers" element={<Protegida ruta="/stickers"><Stickers /></Protegida>} />
              <Route path="/inventario" element={<Inventario />} />
              <Route path="/historial" element={<Historial />} />
              <Route path="/cuarentena" element={<Protegida ruta="/cuarentena"><Cuarentena /></Protegida>} />
              <Route path="/ubicaciones" element={<Ubicaciones />} />
              <Route path="/conteos" element={<Protegida ruta="/conteos"><Conteos /></Protegida>} />
              <Route path="/catalogo" element={<Protegida ruta="/catalogo"><Catalogo /></Protegida>} />
              <Route path="/catalogo/nuevo" element={<Protegida ruta="/catalogo"><ProductoForm /></Protegida>} />
              <Route path="/catalogo/:id" element={<Protegida ruta="/catalogo"><ProductoForm /></Protegida>} />
              <Route path="/ambiente" element={<Ambiente />} />
              <Route path="/reportes" element={<Protegida ruta="/reportes"><Reportes /></Protegida>} />
              <Route path="/control-especial" element={<Protegida ruta="/control-especial"><ControlEspecial /></Protegida>} />
              <Route path="/diagnostico" element={<Diagnostico />} />
              <Route path="/usuarios" element={<Protegida ruta="/usuarios"><Usuarios /></Protegida>} />
            </Route>
            <Route path="*" element={<Raiz />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  )
}
