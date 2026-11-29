import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { IcChevronDerecha, IcEscanear, IcInventario, IcSalir, Marca } from '../components/iconos'
import { Avatar } from '../components/ui'
import { useAuth, useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'

// Franjas del código de barras decorativo de la tarjeta oscura.
const franjas: [number, number][] = [
  [0, 1.46], [2.91, 1.46], [8.74, 2.91], [13.11, 1.46], [17.48, 2.91], [23.3, 1.46], [27.67, 1.46],
  [32.04, 2.91], [36.41, 5.83], [43.69, 1.46], [48.06, 4.37], [53.88, 1.46], [56.8, 2.91], [64.08, 1.46],
  [66.99, 1.46], [69.9, 1.46], [72.82, 1.46], [80.1, 1.46], [83.01, 1.46], [88.83, 1.46], [93.2, 1.46],
  [100.49, 2.91], [104.85, 2.91], [110.68, 2.91], [115.05, 1.46], [117.96, 4.37], [125.24, 1.46],
  [131.07, 1.46], [135.44, 4.37], [141.26, 1.46], [145.63, 1.46], [148.54, 1.46],
]

function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  )
}

export default function Modo() {
  const usuario = useUsuario()
  const { salir } = useAuth()
  const nav = useNavigate()
  const db = api.useDb()
  const avisos = api.notificacionesDe(usuario.rol).filter((n) => !n.leidaPor.includes(usuario.id)).length
  const nombre = usuario.nombre.split(' ')[0]

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (e.key.toLowerCase() === 'v') nav('/vender')
      if (e.key.toLowerCase() === 'i') nav('/inicio')
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [nav])

  return (
    <div className="mw">
      <header className="mt">
        <Marca />
        <b>FarmaControl</b>
        <span className="mu sede" style={{ fontSize: 13 }}>· {db.configuracion.nombreDrogueria}</span>
        <span style={{ flex: 1 }} />
        <Avatar nombre={usuario.nombre} />
        <span className="nom" style={{ fontSize: 13, fontWeight: 500 }}>{usuario.nombre}</span>
        <button type="button" className="ib" aria-label="Cerrar sesión" onClick={() => { salir(); nav('/ingreso') }}>
          <IcSalir size={18} />
        </button>
      </header>

      <div className="mc">
        <div>
          <h1>Hola, {nombre}. ¿Qué vas a hacer?</h1>
          <p className="s">Puedes cambiar de modo cuando quieras desde la barra superior.</p>
        </div>

        <div className="cards">
          <button type="button" className="mode d" onClick={() => nav('/vender')}>
            <span className="art">
              <svg width="150" height="110" viewBox="0 0 150 110" aria-hidden="true" fill="#fff" shapeRendering="crispEdges">
                {franjas.map(([x, w]) => <rect key={x} x={x} y="0" width={w} height="110" />)}
              </svg>
            </span>
            <span className="ico"><IcEscanear size={28} /></span>
            <div>
              <h2>Vender</h2>
              <p style={{ marginTop: 6 }}>Mostrador a pantalla completa. Escaneas el código de barras, la app asigna el lote por FEFO y cobras la venta.</p>
            </div>
            <ul>
              <li><Check />Precio y total al escanear</li>
              <li><Check />Lote FEFO asignado automáticamente</li>
              <li><Check />Bloquea productos apagados o sin INVIMA vigente</li>
            </ul>
            <div className="go">Empezar a vender<span><IcChevronDerecha size={18} /></span></div>
          </button>

          <button type="button" className="mode i" onClick={() => nav('/inicio')}>
            <span className="ico"><IcInventario size={28} /></span>
            <div>
              <h2>Inventario</h2>
              <p style={{ marginTop: 6 }}>Entradas, existencias por lote, kardex y avisos de vencimiento.</p>
            </div>
            <ul>
              <li><Check />Registrar mercancía por lote</li>
              <li><Check />Inventario por lote y kardex</li>
              <li><Check />{avisos} avisos pendientes en la campana</li>
            </ul>
            <div className="go">Ir al inventario<span><IcChevronDerecha size={18} /></span></div>
          </button>
        </div>

        <div className="kbdh">
          <span><kbd>V</kbd> Vender</span>
          <span><kbd>I</kbd> Inventario</span>
        </div>
      </div>
    </div>
  )
}
