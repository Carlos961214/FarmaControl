import { Encabezado, Tarjeta } from '../components/diseno'
import { IcAlerta, IcChequeo } from '../components/iconos'

// Trazado fijo que imita un DataMatrix para la vista previa; no es un código real.
const trazado = 'M0 0h1v16H0z M0 15h16v1H0z M2 0h1v1H2z M4 0h1v1H4z M6 0h1v1H6z M8 0h1v1H8z M10 0h1v1h-1z M12 0h1v1h-1z M14 0h1v1h-1z M15 1h1v1h-1z M15 3h1v1h-1z M15 5h1v1h-1z M15 7h1v1h-1z M15 9h1v1h-1z M15 11h1v1h-1z M15 13h1v1h-1z M2 2h3v1H2z M6 2h1v2H6z M9 2h2v1H9z M12 3h2v1h-2z M3 4h1v2H3z M5 5h3v1H5z M10 4h1v3h-1z M2 7h2v1H2z M6 7h1v1H6z M8 7h1v2H8z M12 6h1v1h-1z M13 8h1v2h-1z M3 9h1v1H3z M5 9h2v1H5z M10 9h2v1h-2z M2 11h1v2H2z M4 11h3v1H4z M8 11h1v1H8z M11 11h1v2h-1z M5 13h2v1H5z M9 13h1v1H9z M13 12h1v1h-1z'

const hara = [
  'Imprimir un sticker por caja con producto, vencimiento y lote.',
  'Al dispensar, leer el lote de la caja y bloquear la que no toca.',
  'Imprimir copias cuando un sticker se dañe o la caja no traiga código.',
]

export default function Stickers() {
  return (
    <div className="d-pila">
      <Encabezado titulo="Stickers GS1" />
      <div role="status" className="msg in">
        <IcAlerta size={20} />
        <span><b>Próximamente.</b> Por ahora FarmaControl trabaja con el código de barras que ya trae cada caja.</span>
      </div>
      <div className="d-campos">
        <Tarjeta titulo="Vista previa">
          <div className="d-sticker">
            <svg width="120" height="120" viewBox="0 0 16 16" role="img" aria-label="Ejemplo de código DataMatrix" shapeRendering="crispEdges">
              <path fill="#191C1B" d={trazado} />
            </svg>
          </div>
          <dl className="d-datos">
            <div><dt>Producto</dt><dd>Analgesil 500</dd></div>
            <div><dt>Lote</dt><dd>L2301</dd></div>
            <div><dt>Vence</dt><dd>12/06/2027</dd></div>
            <div><dt>Tamaño</dt><dd>25 × 25 mm</dd></div>
          </dl>
        </Tarjeta>
        <Tarjeta titulo="Qué hará">
          {hara.map((t) => <div key={t} className="d-punto"><IcChequeo size={20} /><span>{t}</span></div>)}
          <p className="d-gris" style={{ margin: 0 }}>Un mismo lote siempre dará el mismo código GS1 DataMatrix.</p>
        </Tarjeta>
      </div>
    </div>
  )
}
