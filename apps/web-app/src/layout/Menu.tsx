// Menú lateral (computador): secciones con nombre, las opciones de la sección abierta y la cuenta abajo. Se puede comprimir.
import { useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useMediaQuery } from '@mui/material'
import { useUsuario } from '../auth/AuthContext'
import { seccionDe, seccionesDe, type SeccionId } from './secciones'
import { IcPanel, Marca } from '../components/iconos'

const trazos: Record<SeccionId | 'inicio', string> = {
  inicio: 'M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z',
  vender: 'M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M8 9v6M12 9v6M16 9v6',
  recibir: 'M4 8.5l8-4 8 4V16l-8 4-8-4zM4 8.5l8 4 8-4M12 12.5V20',
  inventario: 'M4 4v16M20 4v16M4 11h16M4 18.5h16M7.5 11V7h4v4M13.5 18.5v-4h4v4',
  normativa: 'M6 3.5h8.5L18 7v13.5H6zM9 12.5l2.2 2.2L15 11',
  administracion: 'M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9M15 5.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM9 14.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
}

function Trazo({ de }: { de: keyof typeof trazos }) {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={trazos[de]} />
    </svg>
  )
}

const CLAVE = 'fc.menu.mini'

export default function Menu({ pendientes, cuenta }: { pendientes: Record<string, number>; cuenta: (mini: boolean) => ReactNode }) {
  const usuario = useUsuario()
  const loc = useLocation()
  const angosta = useMediaQuery('(max-width:1080px)')
  const [elegido, setElegido] = useState<boolean | null>(() => {
    const v = localStorage.getItem(CLAVE)
    return v === null ? null : v === '1'
  })
  const mini = elegido ?? angosta
  const alternar = () => {
    setElegido(!mini)
    try {
      localStorage.setItem(CLAVE, mini ? '0' : '1')
    } catch {
      /* sin almacenamiento: el menú funciona igual */
    }
  }

  const actual = loc.pathname.startsWith('/seccion/') ? loc.pathname.split('/')[2] : seccionDe(loc.pathname)
  const enlace = (a: string, etiqueta: string, icono: keyof typeof trazos, on: boolean, aqui: boolean, n: number) => (
    <Link to={a} title={etiqueta} className={on ? 'sec on' : 'sec'} aria-current={aqui ? 'page' : undefined}>
      <Trazo de={icono} />
      <span className="tx">{etiqueta}</span>
      {n > 0 && <span className="n">{n}</span>}
    </Link>
  )

  return (
    <aside className={mini ? 'lado mini' : 'lado'}>
      <div className="lado-in">
        <Link to="/inicio" className="lg" aria-label="FarmaControl, inicio">
          <Marca size={34} />
          <span className="tx">FarmaControl</span>
        </Link>
        <nav aria-label="Menú principal">
          {enlace('/inicio', 'Inicio', 'inicio', loc.pathname === '/inicio', loc.pathname === '/inicio', 0)}
          {seccionesDe(usuario.rol).map((s) => {
            const on = actual === s.id
            const total = s.opciones.reduce((t, o) => t + (pendientes[o.a] ?? 0), 0)
            return (
              <div key={s.id}>
                {enlace(s.a, s.etiqueta, s.id, on, loc.pathname === s.a, on && !mini ? 0 : total)}
                {on && !mini && s.opciones.length > 0 && (
                  <div className="sub">
                    {s.opciones.map((o) => {
                      // «Un producto» y «Caja con varios» comparten pantalla: los separa ?caja=1
                      const [ruta, consulta] = o.a.split('?')
                      const aqui = loc.pathname.startsWith(ruta) && (ruta !== '/entrada' || loc.search.includes('caja=1') === !!consulta)
                      return (
                        <Link key={o.a} to={o.a} className={aqui ? 'on' : undefined} aria-current={aqui ? 'page' : undefined}>
                          <span>{o.corta ?? o.etiqueta}</span>
                          {pendientes[o.a] > 0 && <span className="n">{pendientes[o.a]}</span>}
                        </Link>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </nav>
        {cuenta(mini)}
        <button type="button" className="plegar" aria-expanded={!mini} title={mini ? 'Expandir menú' : 'Comprimir menú'} onClick={alternar}>
          <IcPanel />
          <span className="tx">{mini ? 'Expandir menú' : 'Comprimir menú'}</span>
        </button>
      </div>
    </aside>
  )
}
