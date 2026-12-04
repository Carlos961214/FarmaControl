import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { IcAlerta, Marca } from '../components/iconos'
import { useAuth } from '../auth/AuthContext'
import { rutaInicial } from '../layout/nav'
import { ApiError } from '../api/types'

const puntos = [
  ['Código de barras', 'reconoce el producto al instante'],
  ['FEFO obligatorio', 'sale primero lo que vence antes'],
  ['Cuarentena a 30 días', 'nada se vence en la farmacia'],
]

// Franjas del código de barras decorativo del mockup: [x, ancho].
const franjas: [number, number][] = [
  [0, 4.08], [8.16, 4.08], [24.47, 8.16], [36.7, 4.08], [48.93, 8.16], [65.24, 4.08], [77.48, 4.08],
  [89.71, 8.16], [101.94, 16.31], [122.33, 4.08], [134.56, 12.23], [150.87, 4.08], [159.03, 8.16],
  [179.42, 4.08], [187.57, 4.08], [195.73, 4.08], [203.88, 4.08], [224.27, 4.08], [232.43, 4.08],
  [248.74, 4.08], [260.97, 4.08], [281.36, 8.16], [293.59, 8.16], [309.9, 8.16], [322.14, 4.08],
  [330.29, 12.23], [350.68, 4.08], [366.99, 4.08], [379.22, 12.23], [395.53, 4.08], [407.77, 4.08], [415.92, 4.08],
]

export default function Ingreso() {
  const { ingresar } = useAuth()
  const nav = useNavigate()
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [recordar, setRecordar] = useState(false)
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (cargando) return
    setCargando(true)
    setError('')
    try {
      const u = await ingresar(usuario, password, recordar)
      nav(rutaInicial(u.rol), { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo ingresar.')
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="ing-page" style={{ minHeight: '100vh', display: 'flex', flexWrap: 'wrap', background: '#fff' }}>
      <section className="ing-hero" style={{ flex: '1 1 420px', background: '#14323A', color: '#DCE7E8', padding: '44px 56px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 40, position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', right: -40, bottom: -30, opacity: 0.07, pointerEvents: 'none' }}>
          <svg width="420" height="260" viewBox="0 0 420 260" aria-hidden="true" fill="#BFE8DA" shapeRendering="crispEdges">
            {franjas.map(([x, w]) => <rect key={x} x={x} y="0" width={w} height="260" />)}
          </svg>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, position: 'relative' }}>
          <Marca />
          <b style={{ fontSize: 16, fontWeight: 600, color: '#fff' }}>FarmaControl</b>
        </div>

        <div style={{ position: 'relative', maxWidth: 440, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <span className="mono" style={{ color: '#7FD8BC', fontSize: 12 }}>INVENTARIO POR LOTE Y VENCIMIENTO</span>
          <h1 style={{ fontSize: 38, lineHeight: 1.1, fontWeight: 600, letterSpacing: '-.03em', color: '#fff' }}>
            Cada caja con su lote.<br />Cada lote a tiempo.
          </h1>
          <p className="ing-txt" style={{ fontSize: 15, lineHeight: 1.6, color: '#A9BFC2' }}>
            Lee el código de la caja y FarmaControl decide qué sale primero, avisa lo que está por vencer y separa lo que ya no se puede dispensar.
          </p>
        </div>

        <div className="ing-pts" style={{ position: 'relative', display: 'flex', gap: 28, flexWrap: 'wrap', fontSize: 13, color: '#A9BFC2', borderTop: '1px solid #2B4B53', paddingTop: 18 }}>
          {puntos.map(([t, d]) => (
            <span key={t}><b style={{ color: '#fff', fontWeight: 500 }}>{t}</b><br />{d}</span>
          ))}
        </div>
      </section>

      <section className="ing-form" style={{ flex: '1 1 420px', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '48px 24px', background: '#fff' }}>
        <form onSubmit={enviar} style={{ width: '100%', maxWidth: 360, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 6 }}>
            <h1 style={{ fontSize: 24 }}>Ingresa a tu cuenta</h1>
            <p className="mu" style={{ fontSize: 14 }}>Verás solo las funciones de tu rol.</p>
          </div>

          <label className="fl">
            Usuario
            <input type="text" value={usuario} autoComplete="username" autoFocus onChange={(e) => setUsuario(e.target.value)} />
          </label>

          <label className="fl">
            <span style={{ display: 'flex', justifyContent: 'space-between' }}>
              Contraseña
              <span className="mu" style={{ fontWeight: 400 }}>El administrador la restablece</span>
            </span>
            <input type="password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} />
          </label>

          {error && (
            <div role="alert" className="msg ba">
              <IcAlerta size={18} />
              <span>{error}</span>
            </div>
          )}

          <label className="recordar">
            <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />
            <span>
              Mantener la sesión abierta en este equipo
              <small>7 días. Úsalo solo en el celular o computador de la droguería.</small>
            </span>
          </label>

          <button type="submit" className="b p lg" style={{ width: '100%', marginTop: 4 }} disabled={cargando}>
            {cargando ? 'Ingresando…' : 'Ingresar'}
          </button>

          <p className="mu" style={{ fontSize: 12.5, textAlign: 'center' }}>Droguería San Rafael · FarmaControl</p>
          <p className="mu" style={{ fontSize: 12, textAlign: 'center', marginTop: -10 }}>
            Demo: <b>apineda</b> · <b>cfonseca</b> · <b>arueda</b> — la contraseña está en el README.
          </p>
        </form>
      </section>
    </div>
  )
}
