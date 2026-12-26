import { PantallaCarga } from '../components/Esqueleto'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Usuario } from '../api/types'
import * as api from '../api/store'
import { almacenSesion } from '../api/client'

interface AuthValue {
  usuario: Usuario | null
  ingresar: (usuario: string, password: string, recordar?: boolean) => Promise<Usuario>
  cambiarPassword: (actual: string, nueva: string) => Promise<void>
  salir: () => void
}

const AuthContext = createContext<AuthValue | null>(null)
const CLAVE = 'farmacontrol.sesion'

function leerSesion(): Usuario | null {
  try {
    const s = almacenSesion()?.getItem(CLAVE)
    return s ? (JSON.parse(s) as Usuario) : null
  } catch {
    return null
  }
}

function guardarSesion(usuario: Usuario | null) {
  try {
    localStorage.removeItem(CLAVE)
    sessionStorage.removeItem(CLAVE)
    if (usuario) almacenSesion()?.setItem(CLAVE, JSON.stringify(usuario))
  } catch {
    // sin almacenamiento: la sesión dura mientras la pestaña esté abierta
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(leerSesion)
  const [cargando, setCargando] = useState(true)

  useEffect(() => {
    let vivo = true
    api
      .restaurarSesion()
      .then((u) => {
        if (!vivo) return
        setUsuario(u)
        guardarSesion(u)
      })
      .finally(() => vivo && setCargando(false))
    return () => {
      vivo = false
    }
  }, [])

  useEffect(() => {
    const expirada = () => {
      setUsuario(null)
      guardarSesion(null)
    }
    const cambiado = (e: Event) => {
      const u = (e as CustomEvent<Usuario>).detail
      setUsuario(u)
      guardarSesion(u)
    }
    // El administrador restableció la contraseña mientras la sesión estaba abierta
    const temporal = () => {
      setUsuario((u) => {
        if (!u || u.debeCambiarPassword) return u
        const marcado = { ...u, debeCambiarPassword: true }
        guardarSesion(marcado)
        return marcado
      })
    }
    window.addEventListener('farmacontrol:cambiar-password', temporal)
    window.addEventListener('farmacontrol:sesion-expirada', expirada)
    window.addEventListener('farmacontrol:usuario', cambiado)
    return () => {
      window.removeEventListener('farmacontrol:cambiar-password', temporal)
      window.removeEventListener('farmacontrol:sesion-expirada', expirada)
      window.removeEventListener('farmacontrol:usuario', cambiado)
    }
  }, [])

  const ingresar = async (u: string, p: string, recordar = false) => {
    const user = await api.login(u, p, recordar)
    setUsuario(user)
    guardarSesion(user)
    return user
  }

  const cambiarPassword = async (actual: string, nueva: string) => {
    const user = await api.cambiarPassword(actual, nueva)
    setUsuario(user)
    guardarSesion(user)
  }

  const salir = () => {
    api.cerrarSesion()
    setUsuario(null)
    guardarSesion(null)
  }

  if (cargando) return <PantallaCarga etiqueta="Cargando inventario" />

  return <AuthContext.Provider value={{ usuario, ingresar, cambiarPassword, salir }}>{children}</AuthContext.Provider>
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
