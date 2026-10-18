import { createContext, useContext, useState, type ReactNode } from 'react'
import type { Usuario } from '../api/types'
import * as api from '../api/store'

interface AuthValue {
  usuario: Usuario | null
  ingresar: (usuario: string, password: string) => Usuario
  salir: () => void
}

const AuthContext = createContext<AuthValue | null>(null)
const CLAVE = 'farmacontrol.sesion'

function leerSesion(): Usuario | null {
  try {
    const s = sessionStorage.getItem(CLAVE)
    return s ? (JSON.parse(s) as Usuario) : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(leerSesion)

  const ingresar = (u: string, p: string) => {
    const user = api.login(u, p)
    setUsuario(user)
    try {
      sessionStorage.setItem(CLAVE, JSON.stringify(user))
    } catch {
      // sin almacenamiento: la sesión dura mientras la pestaña esté abierta
    }
    return user
  }

  const salir = () => {
    setUsuario(null)
    try {
      sessionStorage.removeItem(CLAVE)
    } catch {
      // nada que limpiar
    }
  }

  return <AuthContext.Provider value={{ usuario, ingresar, salir }}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth fuera de AuthProvider')
  return ctx
}

/** Usuario de la sesión; las rutas protegidas garantizan que existe. */
// eslint-disable-next-line react-refresh/only-export-components
export function useUsuario(): Usuario {
  const { usuario } = useAuth()
  if (!usuario) throw new Error('Sin sesión')
  return usuario
}

// eslint-disable-next-line react-refresh/only-export-components
export const nombreRol: Record<Usuario['rol'], string> = {
  auxiliar: 'Auxiliar de farmacia',
  regente: 'Regente de farmacia',
  administrador: 'Administrador',
}
