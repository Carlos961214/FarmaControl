import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import AppLayout from './layout/AppLayout'
import { itemsNav, rutaInicial } from './layout/nav'
import type { Rol } from './api/types'
import Ingreso from './pages/Ingreso'
import Modo from './pages/Modo'
import Inicio from './pages/Inicio'
import Vender from './pages/Vender'
import Entrada from './pages/Entrada'
import Stickers from './pages/Stickers'
import Catalogo from './pages/Catalogo'
import ProductoForm from './pages/ProductoForm'
import Inventario from './pages/Inventario'
import Historial from './pages/Historial'
import Cuarentena from './pages/Cuarentena'
import Ajustes from './pages/Ajustes'
import Usuarios from './pages/Usuarios'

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
        <Routes>
          <Route path="/ingreso" element={<Ingreso />} />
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
            <Route path="/usuarios" element={<Protegida ruta="/usuarios"><Usuarios /></Protegida>} />
          </Route>
          <Route path="*" element={<Raiz />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
