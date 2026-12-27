import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ThemeProvider } from '@mui/material'
import { theme } from '../theme'
import { useAuth } from '../auth/AuthContext'
import { rutaInicial } from '../layout/nav'
import { ApiError } from '../api/types'
import LogoF from '../components/ingreso/LogoF'
import Bienvenida from '../components/ingreso/Bienvenida'
import { Arte } from '../components/Arte'

function Ojo({ tachado }: { tachado: boolean }) {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />
      {tachado && <path d="M4 4l16 16" />}
    </svg>
  )
}

function IngresoPantalla() {
  const { ingresar } = useAuth()
  const nav = useNavigate()
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [recordar, setRecordar] = useState(false)
  const [verClave, setVerClave] = useState(false)
  const [mayus, setMayus] = useState(false)
  const [error, setError] = useState('')
  const [ayuda, setAyuda] = useState(false)
  const [cargando, setCargando] = useState(false)
  const claveRef = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const botonRef = useRef<HTMLButtonElement>(null)
  const [entrando, setEntrando] = useState<{ nombre: string; x: number; y: number; ms: number } | null>(null)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (cargando) return
    setCargando(true)
    setError('')
    try {
      const u = await ingresar(usuario, password, recordar)
      const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const r = botonRef.current?.getBoundingClientRect()
      const ms = reducir ? 0 : 1500
      if (ms) {
        setEntrando({ nombre: u.nombre, x: r ? r.left + r.width / 2 : window.innerWidth / 2, y: r ? r.top + r.height / 2 : window.innerHeight / 2, ms })
        await new Promise((ok) => setTimeout(ok, ms))
      }
      nav(rutaInicial(u.rol), { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo ingresar.')
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        formRef.current?.animate(
          [{ transform: 'none' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }],
          { duration: 450, easing: 'ease' },
        )
      }
    } finally {
      setCargando(false)
    }
  }

  const teclas = (e: KeyboardEvent) => setMayus(e.getModifierState?.('CapsLock') ?? false)
  const esDesktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 901px)').matches

  return (
    <div className="ing">
      <section className="ing-marca">
        <Arte de="inventario" />
        <div className="ing-logo"><span><LogoF sinFondo /></span>FarmaControl</div>
        <p>Cada lote a tiempo</p>
      </section>

      <section className="ing-lado">
        <form ref={formRef} onSubmit={enviar} noValidate>
          <h1>Inicia sesión</h1>
          <label className="ing-campo">
            Usuario o correo
            <span>
              <input value={usuario} onChange={(e) => setUsuario(e.target.value)} aria-label="Usuario o correo electrónico" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus={esDesktop} />
            </span>
          </label>
          <label className="ing-campo">
            Contraseña
            <span>
              <input ref={claveRef} type={verClave ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={teclas} onKeyUp={teclas} onBlur={() => setMayus(false)} aria-label="Contraseña" autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
              <button type="button" aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={verClave} onClick={() => setVerClave((v) => !v)} onMouseDown={(e) => e.preventDefault()}>
                <Ojo tachado={verClave} />
              </button>
            </span>
          </label>

          {mayus && <p className="ing-nota aviso">Bloq Mayús está activado</p>}
          {error && <p className="ing-nota mal" role="alert">{error}</p>}

          <div className="ing-fila">
            <label><input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />Mantener sesión</label>
            <button type="button" aria-expanded={ayuda} onClick={() => setAyuda((v) => !v)}>¿La olvidaste?</button>
          </div>
          {ayuda && <p className="ing-nota info">Pídele al administrador que restablezca tu contraseña.</p>}
          {recordar && <p className="ing-nota">7 días. Úsalo solo en el celular o computador de la droguería.</p>}

          <button type="submit" className="ing-entrar" ref={botonRef} disabled={cargando}>{cargando ? 'Ingresando…' : 'Ingresar'}</button>

          <p className="ing-legal">
            Al ingresar aceptas los <Link to="/terminos">Términos</Link> y la <Link to="/privacidad">Privacidad</Link>.
          </p>
        </form>
      </section>
      {entrando && <Bienvenida {...entrando} />}
    </div>
  )
}

/** El ingreso mantiene su diseño claro aunque el resto de la app esté en modo oscuro. */
export default function Ingreso() {
  return (
    <ThemeProvider theme={theme}>
      <IngresoPantalla />
    </ThemeProvider>
  )
}
