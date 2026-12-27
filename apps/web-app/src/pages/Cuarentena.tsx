import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Dialog, DialogContent } from '@mui/material'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type Lote } from '../api/types'
import { Encabezado, Filtros, Miniatura, Tarjeta, principios } from '../components/diseno'
import { IcAlerta, IcCamion } from '../components/iconos'
import { diasEntre, diasRestantes, fecha, hoyISO } from '../utils/formato'
import { useMovil } from '../utils/useMovil'
import { apilar } from '../components/pila'

type Vista = 'lotes' | 'plazos' | 'devueltos'
type Destino = 'proveedor' | 'bodega'

const nCajas = (n: number) => `${n} ${n === 1 ? 'caja' : 'cajas'}`
const DESTINOS: [Destino, string, string][] = [
  ['proveedor', 'Al proveedor', 'Con nota crédito o remisión del proveedor'],
  ['bodega', 'A la bodega', 'Con remisión de bodega'],
]

export default function Cuarentena() {
  const usuario = useUsuario()
  const db = api.useDb()
  const movil = useMovil()
  const [params, setParams] = useSearchParams()
  const devolviendo = params.get('devolver') !== null
  const hoy = hoyISO()
  const lotes = db.lotes
    .filter((l) => (l.estado === 'cuarentena' || l.estado === 'vencido') && l.cantidad > 0)
    .sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))
  const [vista, setVista] = useState<Vista>('lotes')
  const [sel, setSel] = useState<string | null>(null)
  const elegido = lotes.find((l) => l.id === sel) ?? null
  const [destino, setDestino] = useState<Destino>('proveedor')
  const [soporte, setSoporte] = useState('')
  const [cajas, setCajas] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [hecha, setHecha] = useState<{ cajas: number; producto: string; codigo: string } | null>(null)
  const [acta, setActa] = useState<{ incidenteId: string; texto: string; valor: string } | null>(null)

  const cajasN = Math.min(cajas ?? elegido?.cantidad ?? 0, elegido?.cantidad ?? 0)
  const puedeDevolver = usuario.rol !== 'auxiliar'

  const abrirDevolucion = (id?: string) => {
    setSel(id ?? (lotes.length === 1 ? lotes[0].id : null))
    setCajas(null); setSoporte(''); setError(null); setHecha(null)
    setParams({ devolver: id ?? '' })
  }
  const volver = () => { setHecha(null); setParams({}, { replace: true }) }

  const devolver = async () => {
    if (!elegido) return
    setError(null)
    setGuardando(true)
    try {
      await api.registrarDevolucion({ loteId: elegido.id, destino, documentoSoporte: soporte, cajas: cajasN })
      setHecha({ cajas: cajasN, producto: api.producto(elegido.productoId).nombreComercial, codigo: elegido.codigo })
      setSoporte(''); setCajas(null); setSel(null)
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setGuardando(false)
    }
  }

  // ---- Registrar devolución: una sola página ----
  if (devolviendo) {
    if (hecha) {
      return (
        <section role="status" className="d-listo">
          <span className="d-check" aria-hidden="true">✓</span>
          <h2>Devolución registrada</h2>
          <p>{nCajas(hecha.cajas)} de {hecha.producto}, lote {hecha.codigo}.</p>
          <div><button type="button" className="d-bt p g" onClick={volver}>Volver a cuarentena</button></div>
        </section>
      )
    }
    const nombre = elegido ? api.producto(elegido.productoId).nombreComercial : ''
    return (
      <>
        {!movil && <Encabezado titulo="Registrar devolución"><button type="button" className="d-bt" onClick={volver}>Volver</button></Encabezado>}
        <div className="d-mitades">
          <div className="d-pila">
            <Tarjeta titulo="¿Qué lote devuelves?">
              {lotes.length === 0 && <p className="d-gris" style={{ margin: 0 }}>No hay lotes en cuarentena.</p>}
              <div className="d-elegir">
                {lotes.map((l) => {
                  const p = api.producto(l.productoId)
                  return (
                    <button key={l.id} type="button" aria-pressed={sel === l.id} onClick={() => { setSel(l.id); setCajas(null) }}>
                      <Miniatura producto={p} size={60} />
                      <span><strong>{p.nombreComercial}</strong><small>Lote {l.codigo}, {nCajas(l.cantidad)}</small></span>
                    </button>
                  )
                })}
              </div>
            </Tarjeta>
            <Tarjeta titulo="¿A dónde van las cajas?">
              <div className="d-elegir">
                {DESTINOS.map(([k, t, d]) => (
                  <button key={k} type="button" aria-pressed={destino === k} onClick={() => setDestino(k)}>
                    <span><strong>{t}</strong><small>{d}</small></span>
                  </button>
                ))}
              </div>
            </Tarjeta>
          </div>
          <div className="d-pila">
            <Tarjeta titulo="¿Cuántas y con qué soporte?">
              <div className="d-interruptor">
                <span>{elegido ? `Cajas (máximo ${elegido.cantidad})` : 'Cajas'}</span>
                <span className="d-pasito">
                  <button type="button" aria-label="Quitar una caja" disabled={cajasN <= 1} onClick={() => setCajas(cajasN - 1)}>−</button>
                  <span aria-live="polite">{cajasN}</span>
                  <button type="button" aria-label="Agregar una caja" disabled={!elegido || cajasN >= elegido.cantidad} onClick={() => setCajas(cajasN + 1)}>+</button>
                </span>
              </div>
              <label className="d-campo">Documento de soporte<input type="text" placeholder={destino === 'proveedor' ? 'Nota crédito 0432' : 'Remisión B-113'} value={soporte} onChange={(e) => setSoporte(e.target.value)} /></label>
            </Tarjeta>
            <Tarjeta titulo="Revisión">
              {elegido ? (
                <dl className="d-datos">
                  <div><dt>Producto</dt><dd>{nombre}</dd></div>
                  <div><dt>Lote</dt><dd>{elegido.codigo}</dd></div>
                  <div><dt>Destino</dt><dd>{destino === 'proveedor' ? 'Proveedor' : 'Bodega'}</dd></div>
                  <div><dt>Soporte</dt><dd>{soporte.trim() || '—'}</dd></div>
                  <div><dt>Quedarán en cuarentena</dt><dd>{nCajas(elegido.cantidad - cajasN)}</dd></div>
                </dl>
              ) : <p className="d-gris" style={{ margin: 0 }}>Elige un lote para comenzar.</p>}
              {!puedeDevolver && <div className="msg wa"><IcAlerta size={18} /><span>La devolución la registra el regente.</span></div>}
              {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
              <button type="button" className="d-bt p g ancho" disabled={!puedeDevolver || !elegido || !soporte.trim() || !cajasN || guardando} onClick={() => void devolver()}>
                {guardando ? 'Registrando…' : 'Registrar devolución'}
              </button>
            </Tarjeta>
          </div>
        </div>
      </>
    )
  }

  const pasos: [string, string, string, string][] = [
    [`${db.configuracion.diasCuarentena} días antes`, 'Pasa a cuarentena', 'Automático. El lote se bloquea para dispensar.', '#8CC9A8'],
    [`${db.configuracion.diasPlazoSeparacion} día después`, 'El auxiliar lo separa', 'Si no lo confirma, se avisa al regente cada día.', '#E7C98F'],
    [`${db.configuracion.diasEscalarAdmin} días antes`, 'El regente lo devuelve', 'Si no hay devolución, se avisa también al administrador.', '#D9A25C'],
    ['Si vence', 'Incidente', 'Queda registrado y el administrador lo cierra con el acta.', '#C5695D'],
  ]

  // Un incidente cuyo lote ya no está en el teléfono se omite, en vez de dejar toda la pantalla con error
  const incidentesSinSaldo = db.incidentes.flatMap((i) => {
    const l = db.lotes.find((x) => x.id === i.loteId)
    return i.estado === 'abierto' && l && l.cantidad === 0 ? [{ i, l }] : []
  })
  const cerrarConActa = (incidenteId: string, l: Lote) =>
    setActa({ incidenteId, texto: `${api.producto(l.productoId).nombreComercial}, lote ${l.codigo}.`, valor: '' })
  const devueltos = [...db.devoluciones].sort((a, b) => b.fecha.localeCompare(a.fecha))

  const boton = puedeDevolver && lotes.length > 0 && (
    <button type="button" className={movil ? 'd-bt p g ancho' : 'd-bt p'} onClick={() => abrirDevolucion()}><IcCamion size={20} />Registrar devolución</button>
  )

  return (
    <div className="d-pila">
      {movil
        ? <h1 className="t-barra solo-pc">Cuarentena</h1>
        : <Encabezado titulo="Cuarentena" bajada={`A ${db.configuracion.diasCuarentena} días del vencimiento el lote se bloquea y solo sale por devolución.`}>{boton}</Encabezado>}
      <div className="d-vistas"><Filtros etiqueta="Vista" opciones={[['lotes', 'Lotes'], ['plazos', 'Plazos'], ['devueltos', 'Devueltos']]} valor={vista} elegir={(v) => setVista(v as Vista)} /></div>

      {vista === 'lotes' && (
        <>
          {incidentesSinSaldo.map(({ i, l }) => (
            <div key={i.id} className="msg wa">
              <IcAlerta size={18} />
              <span style={{ flex: 1 }}>
                Incidente de {api.producto(l.productoId).nombreComercial}, lote {l.codigo}: cajas devueltas, falta cerrarlo con el acta
                {usuario.rol !== 'administrador' ? ' (lo cierra el administrador)' : ''}.
              </span>
              {usuario.rol === 'administrador' && <button type="button" className="d-bt" onClick={() => cerrarConActa(i.id, l)}>Cerrar con acta</button>}
            </div>
          ))}
          {lotes.length === 0 ? (
            <Tarjeta><p className="d-gris" style={{ margin: 0 }}>No hay lotes en cuarentena.</p></Tarjeta>
          ) : (
            <div className="d-lotes">
              {lotes.map((l) => (
                <TarjetaLote key={l.id} lote={l} hoy={hoy} movil={movil} puedeDevolver={puedeDevolver} onDevolver={() => abrirDevolucion(l.id)} />
              ))}
            </div>
          )}
        </>
      )}

      {vista === 'plazos' && (
        <Tarjeta>
          <ol className="d-plazos">
            {pasos.map(([cuando, que, detalle, color]) => (
              <li key={que} style={{ borderTopColor: color }}>
                <span>{cuando}</span>
                <strong>{que}</strong>
                {detalle}
              </li>
            ))}
          </ol>
        </Tarjeta>
      )}

      {vista === 'devueltos' && (
        <Tarjeta>
          {devueltos.length === 0 ? <p className="d-gris" style={{ margin: 0 }}>Todavía no hay devoluciones.</p> : (
            <ul className="d-devueltos">
              {devueltos.map((d) => {
                const l = db.lotes.find((x) => x.id === d.loteId)
                const p = l ? api.producto(l.productoId) : undefined
                return (
                  <li key={d.id}>
                    <Miniatura producto={p} size={60} />
                    <span>
                      <strong>{p?.nombreComercial ?? 'Producto'}</strong>
                      <small>Lote {l?.codigo ?? '—'}. {d.destino === 'proveedor' ? 'Proveedor' : 'Bodega'}, {d.documentoSoporte}, {fecha(d.fecha)}</small>
                    </span>
                    <strong>{nCajas(d.cantidad)}</strong>
                  </li>
                )
              })}
            </ul>
          )}
        </Tarjeta>
      )}

      {movil && boton && <div className="d-pie">{boton}</div>}

      <Dialog open={!!acta} onClose={() => setActa(null)} maxWidth="xs" fullWidth slotProps={{ paper: { sx: { borderRadius: '14px' } } }}>
        <DialogContent>
          <div className="d-dialogo">
            <h2>Cerrar incidente</h2>
            <p>{acta?.texto}</p>
            <label className="d-campo">Número del acta<input autoFocus type="text" placeholder="Acta 018" value={acta?.valor ?? ''} onChange={(e) => acta && setActa({ ...acta, valor: e.target.value })} /></label>
            <div className="d-fila">
              <button type="button" className="d-bt" onClick={() => setActa(null)}>Cancelar</button>
              <button
                type="button" className="d-bt p" style={{ flex: 1 }} disabled={!acta?.valor.trim()}
                onClick={() => {
                  if (!acta) return
                  void api.cerrarIncidente(acta.incidenteId, acta.valor)
                    .then(() => { apilar('Incidente cerrado.'); setActa(null) })
                    .catch((e: unknown) => apilar((e as ApiError).message, { tono: 'mal' }))
                }}
              >
                Cerrar con acta
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function TarjetaLote({ lote: l, hoy, movil, puedeDevolver, onDevolver }: { lote: Lote; hoy: string; movil: boolean; puedeDevolver: boolean; onDevolver: () => void }) {
  const db = api.useDb()
  const p = api.producto(l.productoId)
  const d = diasRestantes(l.fechaVencimiento)
  const vencido = l.estado === 'vencido'
  const atraso = l.cuarentenaDesde ? diasEntre(l.cuarentenaDesde, hoy) - db.configuracion.diasPlazoSeparacion : 0
  const incidente = db.incidentes.find((i) => i.loteId === l.id && i.estado === 'abierto')
  const separadoPor = l.separadoPor ? api.usuario(l.separadoPor)?.nombre.split(' ')[0] : null
  const datos: [string, string][] = vencido
    ? [['Venció', fecha(l.fechaVencimiento)], ['Escalado a', 'Regente y administrador'], ['Para cerrar', incidente ? 'Devolución y acta' : 'Devolución']]
    : [
        ['Vence', `${fecha(l.fechaVencimiento)}, ${d} ${d === 1 ? 'día' : 'días'}`],
        l.separadoEn
          ? ['Separó', `${separadoPor ?? '—'}, ${fecha(l.separadoEn).slice(0, 5)}`]
          : ['En cuarentena desde', fecha(l.cuarentenaDesde ?? hoy).slice(0, 5)],
        l.separadoEn
          ? ['Devolver a más tardar', fecha(api.devolverAMasTardar(l))]
          : ['Avisos enviados', atraso > 0 ? 'Regente y administrador' : 'Auxiliar'],
      ]
  return (
    <Tarjeta>
      <div className="d-lote-cab">
        <Miniatura producto={p} size={movil ? 76 : 96} />
        <div>
          <strong>{p.nombreComercial}</strong>
          <span title={principios(p)}>Lote {l.codigo}, {nCajas(l.cantidad)}</span>
          <span className={`d-p ${vencido ? 'ba' : l.separadoEn ? 'ok' : 'ba'}`}>{vencido ? 'Incidente: venció aquí' : l.separadoEn ? 'Separado' : 'Sin separar'}</span>
        </div>
      </div>
      <dl className="d-datos">{datos.map(([t, v]) => <div key={t}><dt>{t}</dt><dd>{v}</dd></div>)}</dl>
      {!l.separadoEn && !vencido && (
        <button type="button" className="d-bt p ancho" onClick={() => {
          void api.confirmarSeparacion(l.id)
            .then(() => apilar('Separación confirmada.'))
            .catch((e: unknown) => apilar((e as ApiError).message, { tono: 'mal' }))
        }}>
          Confirmar separación
        </button>
      )}
      {(l.separadoEn || vencido) && puedeDevolver && <button type="button" className="d-bt p ancho" onClick={onDevolver}>Registrar devolución</button>}
    </Tarjeta>
  )
}
