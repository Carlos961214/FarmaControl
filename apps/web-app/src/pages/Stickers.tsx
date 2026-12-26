import type { CSSProperties } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { Panel } from '../components/ui'
import { IcCaja, IcChequeo, IcDataMatrix, IcEscanear, IcImprimir } from '../components/iconos'

// Trazado fijo que imita un DataMatrix para la vista previa; no es un código real.
const trazado = 'M0 0h1v16H0z M0 15h16v1H0z M2 0h1v1H2z M4 0h1v1H4z M6 0h1v1H6z M8 0h1v1H8z M10 0h1v1h-1z M12 0h1v1h-1z M14 0h1v1h-1z M15 1h1v1h-1z M15 3h1v1h-1z M15 5h1v1h-1z M15 7h1v1h-1z M15 9h1v1h-1z M15 11h1v1h-1z M15 13h1v1h-1z M2 2h3v1H2z M6 2h1v2H6z M9 2h2v1H9z M12 3h2v1h-2z M3 4h1v2H3z M5 5h3v1H5z M10 4h1v3h-1z M2 7h2v1H2z M6 7h1v1H6z M8 7h1v2H8z M12 6h1v1h-1z M13 8h1v2h-1z M3 9h1v1H3z M5 9h2v1H5z M10 9h2v1h-2z M2 11h1v2H2z M4 11h3v1H4z M8 11h1v1H8z M11 11h1v2h-1z M5 13h2v1H5z M9 13h1v1H9z M13 12h1v1h-1z'

const haran = [
  'Imprimir un sticker por caja con producto (01), vencimiento (17) y lote (10).',
  'Al dispensar, leer el lote de la caja y bloquear la que no toca por FEFO.',
  'Imprimir copias cuando un sticker se dañe o la caja no traiga código.',
]

export default function Stickers() {
  return (
    <>
      <div className="hd">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="t-barra">Stickers GS1 DataMatrix</span>
            <span className="soonb"><IcDataMatrix size={13} />Próximamente</span>
          </h1>
          <p>Por ahora FarmaControl trabaja con el código de barras que ya trae cada caja. Esta función se activará en una próxima versión.</p>
        </div>
      </div>

      <div className="col2" style={{ '--c1': '1fr', '--c2min': '0', '--c2': '1.2fr' } as CSSProperties}>
        <div className="pn" style={{ opacity: 0.6 }}>
          <div className="ph">
            <h2>Vista previa</h2>
            <span className="t mu">Ejemplo · 25 × 25 mm</span>
          </div>
          <div
            className="pb"
            style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18,
              background: 'repeating-linear-gradient(45deg, var(--mub, #FAFAF8) 0 8px, var(--bg, #F4F3F0) 8px 16px)',
              borderRadius: '0 0 10px 10px',
            }}
          >
            <div style={{ background: 'var(--sf, #fff)', border: '1px solid var(--bd)', borderRadius: 6, padding: 16, display: 'flex', gap: 16, alignItems: 'center', boxShadow: '0 6px 18px -8px rgba(20,30,28,.18)' }}>
              <svg width="104" height="104" viewBox="0 0 16 16" role="img" aria-label="Ejemplo de código DataMatrix" shapeRendering="crispEdges">
                <path fill="#191C1B" d={trazado} />
              </svg>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <b style={{ fontSize: 13, fontWeight: 600 }}>Analgesil 500</b>
                <span className="mono">(01) 07701234567897</span>
                <span className="mono">(17) 270331</span>
                <span className="mono">(10) L2301</span>
              </div>
            </div>
            <p className="mu" style={{ fontSize: 12.5 }}>Un mismo lote siempre dará el mismo código GS1 DataMatrix.</p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <Panel titulo="Qué hará esta función">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13.5 }}>
              {haran.map((t) => (
                <div key={t} style={{ display: 'flex', gap: 10 }}>
                  <IcChequeo size={20} />
                  <span>{t}</span>
                </div>
              ))}
            </div>
          </Panel>

          <Panel titulo="Mientras tanto">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13.5 }}>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                <IcEscanear size={20} />
                <span>Se escanea el código de barras (EAN) de la caja. Identifica el producto y la app asigna el lote por FEFO.</span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="b off" type="button" disabled><IcImprimir size={16} />Imprimir stickers</button>
                <RouterLink className="b s" to="/entrada"><IcCaja size={16} />Registrar entrada</RouterLink>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </>
  )
}
