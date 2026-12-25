import { useState } from 'react'
import { Dialog, DialogActions, DialogContent, DialogTitle, Snackbar } from '@mui/material'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { lotesHistoricos } from '../data/demo'
import { ApiError, type Lote } from '../api/types'
import { Panel, Tag, Tile, Vacio } from '../components/ui'
import { IcAlerta, IcCamion, IcCampana, IcCuarentena, IcHistorial } from '../components/iconos'
import { CabeceraSeccion, MenuSecciones, useSeccion } from '../components/Secciones'
import { diasEntre, diasRestantes, fecha, hoyISO } from '../utils/formato'
import { useMovil } from '../utils/useMovil'
import { BotonSiguiente, PiePasos, PasosDialogo, PreguntaPaso } from '../components/Pasos'

export default function Cuarentena() {
  const usuario = useUsuario()
  const db = api.useDb()
  const movil = useMovil()
  const sec = useSeccion()
  const hoy = hoyISO()
  const lotes = db.lotes
    .filter((l) => (l.estado === 'cuarentena' || l.estado === 'vencido') && l.cantidad > 0)
    .sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))
  const [sel, setSel] = useState<string | null>(null)
  const elegido = lotes.find((l) => l.id === sel) ?? lotes[0]
  const [destino, setDestino] = useState<'proveedor' | 'bodega'>('proveedor')
  const [soporte, setSoporte] = useState('')
  const [cajas, setCajas] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [acta, setActa] = useState<{ incidenteId: string; valor: string } | null>(null)

  const [asistente, setAsistente] = useState(false)
  const [paso, setPaso] = useState(1)

  const cajasN = cajas === '' ? elegido?.cantidad ?? 0 : Number(cajas)

  const devolver = async (): Promise<boolean> => {
    if (!elegido) return false
    setError(null)
    try {
      await api.registrarDevolucion({ loteId: elegido.id, destino, documentoSoporte: soporte, cajas: cajasN })
      setMsg(`Devolución registrada: ${cajasN} cajas de ${elegido.codigo}.`)
      setSoporte(''); setCajas(''); setSel(null)
      return true
    } catch (e) {
      setError((e as ApiError).message)
      return false
    }
  }
  const abrirAsistente = (id: string | null) => {
    if (id) setSel(id)
    setCajas(''); setSoporte(''); setError(null); setPaso(id ? 2 : 1); setAsistente(true)
  }

  const pasos: [string, string, string, string][] = [
    ['30 DÍAS ANTES', 'Pasa a cuarentena', 'Automático. El lote se bloquea para dispensar.', '#B3261E'],
    [`${db.configuracion.diasPlazoSeparacion} DÍA DESPUÉS`, 'El auxiliar lo separa', 'Si no lo confirma, se avisa al regente cada día.', '#C98A12'],
    [`${db.configuracion.diasEscalarAdmin} DÍAS ANTES`, 'El regente lo devuelve', 'Si no hay devolución, se avisa también al administrador.', '#2C6DB0'],
    ['DÍA DEL VENCIMIENTO', 'Incidente', 'Queda registrado y el administrador lo cierra con el acta.', '#191C1B'],
  ]

  // Un incidente cuyo lote ya no está en el teléfono se omite, en vez de dejar toda la pantalla con error
  const incidentesSinSaldo = db.incidentes.flatMap((i) => {
    const l = db.lotes.find((x) => x.id === i.loteId)
    return i.estado === 'abierto' && l && l.cantidad === 0 ? [{ i, l }] : []
  })

  // En el celular la pantalla es un menú y cada parte se abre sola; en computador se ve todo junto
  const titulos: Record<string, string> = { lotes: 'Lotes en cuarentena', plazos: 'Plazos y avisos', devueltos: 'Devueltos recientemente' }
  const abierta = movil && sec.actual && titulos[sec.actual] ? sec.actual : null
  const menu = movil && !abierta
  const ver = (id: string) => !movil || abierta === id

  return (
    <>
      {abierta && <CabeceraSeccion titulo={titulos[abierta]} volver={sec.volver} />}
      {!abierta && <div className="hd">
        <div>
          <h1>Cuarentena y devolución</h1>
          <p>Nada se vence en la farmacia. A {db.configuracion.diasCuarentena} días del vencimiento el lote se bloquea y solo sale por devolución al proveedor o a la bodega.</p>
        </div>
      </div>}

      {ver('lotes') && <div className="cua-lotes" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
        {lotes.length === 0 && <Panel><Vacio>No hay lotes en cuarentena.</Vacio></Panel>}
        {lotes.map((l) => (
          <TarjetaLote
            key={l.id}
            lote={l}
            activo={elegido?.id === l.id}
            onElegir={() => { setSel(l.id); setCajas('') }}
            onDevolver={movil ? () => abrirAsistente(l.id) : undefined}
            hoy={hoy}
            onMensaje={setMsg}
          />
        ))}
      </div>}

      {!abierta && incidentesSinSaldo.map(({ i, l }) => {
        return (
          <div key={i.id} className="msg wa">
            <IcAlerta size={18} />
            <div style={{ flex: 1 }}>
              Incidente de {api.producto(l.productoId).nombreComercial} · {l.codigo}: cajas devueltas, falta cerrarlo con el acta
              {usuario.rol !== 'administrador' ? ' (lo cierra el administrador)' : ''}.
            </div>
            {usuario.rol === 'administrador' && (
              <button type="button" className="b s sm" onClick={() => setActa({ incidenteId: i.id, valor: '' })}>Cerrar con acta</button>
            )}
          </div>
        )
      })}

      {ver('plazos') && <div className="pn">
        {!movil && <div className="ph">
          <div>
            <h2>Plazos y avisos</h2>
            <p>Si un paso no se cumple, el aviso sube al siguiente responsable.</p>
          </div>
        </div>}
        <div className="cua-pasos" style={{ display: 'flex', flexWrap: 'wrap' }}>
          {pasos.map(([cuando, que, detalle, color], i) => (
            <div key={que} style={{ flex: '1 1 200px', padding: '16px 18px', borderLeft: i === 0 ? 0 : '1px solid var(--bd2)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="mono" style={{ width: 20, height: 20, borderRadius: '50%', border: `1.5px solid ${color}`, color, fontSize: 11, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                  {i + 1}
                </span>
                <span className="mono" style={{ fontSize: 11.5, color }}>{cuando}</span>
              </div>
              <b style={{ display: 'block', fontWeight: 500, marginTop: 8 }}>{que}</b>
              <span className="mu" style={{ fontSize: 12.5 }}>{detalle}</span>
            </div>
          ))}
        </div>
      </div>}

      {menu && (
        <MenuSecciones
          onElegir={(id) => (id === 'devolver' ? abrirAsistente(null) : sec.abrir(id))}
          items={[
            { id: 'lotes', titulo: 'Lotes en cuarentena', detalle: lotes.length === 0 ? 'No hay lotes separados' : `${lotes.length} ${lotes.length === 1 ? 'lote' : 'lotes'} por devolver`, icono: <IcCuarentena /> },
            ...(lotes.length > 0 && usuario.rol !== 'auxiliar' ? [{ id: 'devolver', titulo: 'Registrar devolución', detalle: 'Al proveedor o a la bodega, paso a paso', icono: <IcCamion /> }] : []),
            { id: 'devueltos', titulo: 'Devueltos recientemente', detalle: `${db.devoluciones.length} ${db.devoluciones.length === 1 ? 'devolución' : 'devoluciones'}`, icono: <IcHistorial /> },
            { id: 'plazos', titulo: 'Plazos y avisos', detalle: 'Qué pasa y a quién se le avisa', icono: <IcCampana /> },
          ]}
        />
      )}

      <div className="pn cua-dev" id="cua-form" style={movil ? { display: 'none' } : undefined}>
        <div className="ph">
          <div>
            <h2>Registrar devolución</h2>
            <p>{elegido ? `${api.producto(elegido.productoId).nombreComercial} · lote ${elegido.codigo} · ${elegido.cantidad} cajas` : 'No hay lotes para devolver'}</p>
          </div>
          <div className="seg" role="group" aria-label="Destino">
            <button type="button" className={destino === 'proveedor' ? 'on' : ''} onClick={() => setDestino('proveedor')}>Proveedor</button>
            <button type="button" className={destino === 'bodega' ? 'on' : ''} onClick={() => setDestino('bodega')}>Bodega</button>
          </div>
        </div>
        {elegido && (
          <div className="pb" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="g2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
              <label className="fl">
                Documento de soporte
                <input type="text" placeholder={destino === 'proveedor' ? 'Nota crédito 0432' : 'Remisión B-113'} value={soporte} onChange={(e) => setSoporte(e.target.value)} />
              </label>
              <label className="fl">
                Cajas a devolver
                <input type="text" inputMode="numeric" value={cajas === '' ? String(elegido.cantidad) : cajas} onChange={(e) => setCajas(e.target.value.replace(/\D/g, ''))} />
              </label>
            </div>

            {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span className="mu" style={{ fontSize: 12.5 }}>
                {cajasN === elegido.cantidad
                  ? `Al guardar, ${elegido.codigo} queda en 0 cajas y en estado Devuelto.`
                  : `Quedarán ${elegido.cantidad - cajasN} cajas en cuarentena.`}
              </span>
              <button
                type="button"
                className={`b ${!soporte.trim() || !cajasN || usuario.rol === 'auxiliar' ? 'off' : 'p'}`}
                onClick={() => void devolver()}
              >
                <IcCamion size={16} />Registrar devolución
              </button>
            </div>
          </div>
        )}
      </div>

      {ver('devueltos') && <div className="pn" style={{ overflow: 'hidden' }}>
        {!movil && <div className="ph"><h2>Devueltos recientemente</h2></div>}
        {movil && db.devoluciones.length === 0 && <Vacio>Todavía no hay devoluciones.</Vacio>}
        <div className="tbl">
          <table className="tarj cua-tbl">
            <thead>
              <tr><th>Producto</th><th>Estado</th><th>Fecha</th><th>Lote</th><th className="r">Cajas</th><th>Destino</th><th>Soporte</th></tr>
            </thead>
            <tbody>
              {[...db.devoluciones].sort((a, b) => b.fecha.localeCompare(a.fecha)).map((d) => {
                const l = db.lotes.find((x) => x.id === d.loteId)
                const info = l ? { producto: api.producto(l.productoId).nombreComercial, codigo: l.codigo } : lotesHistoricos[d.loteId]
                return (
                  <tr key={d.id}>
                    <td className="cua-prod"><b>{info?.producto}</b></td>
                    <td className="tipo"><Tag>{l && l.cantidad > 0 ? 'Parcial' : 'Devuelto'}</Tag></td>
                    <td data-label="Fecha">{fecha(d.fecha)}</td>
                    <td className="mono" data-label="Lote">{info?.codigo}</td>
                    <td className="r" data-label="Cajas">{d.cantidad}</td>
                    <td data-label="Destino" style={{ textTransform: 'capitalize' }}>{d.destino}</td>
                    <td className="full" data-label="Soporte">{d.documentoSoporte}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>}

      <PasosDialogo
        abierto={movil && asistente && !!elegido}
        onCerrar={() => setAsistente(false)}
        titulo="Registrar devolución"
        etapas={['Lote', 'Destino', 'Cajas', 'Revisión']}
        paso={paso}
        pie={
          paso === 1 ? null
            : paso === 2 ? <PiePasos enDialogo atras={() => setPaso(1)}><BotonSiguiente onClick={() => setPaso(3)} /></PiePasos>
            : paso === 3 ? <PiePasos enDialogo atras={() => setPaso(2)}><BotonSiguiente ok={!!soporte.trim() && cajasN > 0 && cajasN <= (elegido?.cantidad ?? 0)} onClick={() => setPaso(4)} /></PiePasos>
            : <PiePasos enDialogo atras={() => setPaso(3)}>
                <button type="button" className={`b ${usuario.rol === 'auxiliar' ? 'off' : 'p'}`} disabled={usuario.rol === 'auxiliar'} onClick={() => { void devolver().then((ok) => { if (ok) setAsistente(false) }) }}>
                  <IcCamion size={16} />Registrar devolución
                </button>
              </PiePasos>
        }
      >
        {paso === 1 && (
          <>
            <PreguntaPaso titulo="¿Qué lote devuelves?" ayuda="Son los lotes en cuarentena o vencidos que aún tienen cajas." />
            <div className="ent-lista">
              {lotes.map((l) => {
                const p = api.producto(l.productoId)
                return (
                  <button key={l.id} type="button" onClick={() => { setSel(l.id); setCajas(''); setPaso(2) }}>
                    <Tile texto={p.nombreComercial} />
                    <div><b>{p.nombreComercial}</b><span>Lote <span className="mono">{l.codigo}</span> · {l.cantidad} cajas · {l.estado === 'vencido' ? 'venció' : 'vence'} {fecha(l.fechaVencimiento)}</span></div>
                  </button>
                )
              })}
            </div>
          </>
        )}
        {paso >= 2 && elegido && (
          <div className="ent-chip">
            <Tile texto={api.producto(elegido.productoId).nombreComercial} />
            <div><b>{api.producto(elegido.productoId).nombreComercial}</b><span>Lote <span className="mono">{elegido.codigo}</span> · {elegido.cantidad} cajas</span></div>
            {paso < 4 && <button type="button" className="b g sm" onClick={() => setPaso(1)}>Cambiar</button>}
          </div>
        )}
        {paso === 2 && (
          <>
            <PreguntaPaso titulo="¿A dónde van las cajas?" ayuda="Solo salen por devolución al proveedor o a la bodega." />
            <div className="ent-lista">
              {([['proveedor', 'Al proveedor', 'Con nota crédito o remisión del proveedor'], ['bodega', 'A la bodega', 'Con remisión de bodega']] as const).map(([k, t, d]) => (
                <button key={k} type="button" aria-pressed={destino === k} style={destino === k ? { borderColor: 'var(--pr)', boxShadow: '0 0 0 2px var(--prs)' } : undefined} onClick={() => setDestino(k)}>
                  <div><b>{t}</b><span>{d}</span></div>
                </button>
              ))}
            </div>
          </>
        )}
        {paso === 3 && elegido && (
          <>
            <PreguntaPaso titulo="¿Cuántas cajas y con qué soporte?" ayuda={`Tiene ${elegido.cantidad} cajas en cuarentena.`} />
            <div className="ent-cant">
              <button type="button" aria-label="Menos una caja" disabled={cajasN <= 1} onClick={() => setCajas(String(Math.max(1, cajasN - 1)))}>−</button>
              <input type="text" inputMode="numeric" aria-label="Cajas a devolver" value={String(cajasN)} onChange={(e) => setCajas(e.target.value.replace(/\D/g, ''))} />
              <button type="button" aria-label="Más una caja" disabled={cajasN >= elegido.cantidad} onClick={() => setCajas(String(Math.min(elegido.cantidad, cajasN + 1)))}>+</button>
            </div>
            <label className="fl">
              Documento de soporte
              <input type="text" placeholder={destino === 'proveedor' ? 'Nota crédito 0432' : 'Remisión B-113'} value={soporte} onChange={(e) => setSoporte(e.target.value)} />
            </label>
          </>
        )}
        {paso === 4 && elegido && (
          <>
            <PreguntaPaso titulo="Revisa y confirma" ayuda="Si todo coincide con lo que sale de la farmacia, registra la devolución." />
            <div className="ent-tarjeta ent-resumen">
              <div><span>Producto</span><b>{api.producto(elegido.productoId).nombreComercial}</b></div>
              <div><span>Lote</span><b className="mono">{elegido.codigo}</b></div>
              <div><span>Destino</span><b>{destino === 'proveedor' ? 'Proveedor' : 'Bodega'}</b></div>
              <div><span>Soporte</span><b>{soporte.trim()}</b></div>
              <div><span>Cajas</span><b>{cajasN}</b></div>
              <div className="total"><span>Quedará en</span><b>{elegido.cantidad - cajasN} cajas</b></div>
            </div>
            {usuario.rol === 'auxiliar' && <div className="msg wa"><IcAlerta size={18} /><span>La devolución la registra el regente.</span></div>}
            {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
          </>
        )}
      </PasosDialogo>

      <Dialog open={!!acta} onClose={() => setActa(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontSize: 17 }}>Cerrar incidente</DialogTitle>
        <DialogContent>
          <label className="fl">
            Número del acta
            <input autoFocus value={acta?.valor ?? ''} onChange={(e) => acta && setActa({ ...acta, valor: e.target.value })} />
          </label>
        </DialogContent>
        <DialogActions>
          <button type="button" className="b s" onClick={() => setActa(null)}>Cancelar</button>
          <button
            type="button"
            className="b p"
            onClick={() => {
              if (!acta) return
              void api.cerrarIncidente(acta.incidenteId, acta.valor)
                .then(() => {
                  setMsg('Incidente cerrado.')
                  setActa(null)
                })
                .catch((e: unknown) => setMsg((e as ApiError).message))
            }}
          >
            Cerrar incidente
          </button>
        </DialogActions>
      </Dialog>
      <Snackbar open={!!msg} autoHideDuration={3500} onClose={() => setMsg(null)} message={msg} />
    </>
  )
}

function TarjetaLote({ lote: l, activo, onElegir, onDevolver, hoy, onMensaje }: { lote: Lote; activo: boolean; onElegir: () => void; onDevolver?: () => void; hoy: string; onMensaje: (mensaje: string) => void }) {
  const db = api.useDb()
  const p = api.producto(l.productoId)
  const d = diasRestantes(l.fechaVencimiento)
  const vencido = l.estado === 'vencido'
  const plazoSeparar = db.configuracion.diasPlazoSeparacion
  const atraso = l.cuarentenaDesde ? diasEntre(l.cuarentenaDesde, hoy) - plazoSeparar : 0
  const incidente = db.incidentes.find((i) => i.loteId === l.id && i.estado === 'abierto')
  const separadoPor = l.separadoPor ? api.usuario(l.separadoPor)?.nombre.split(' ')[0] : null

  return (
    <div
      className={`pn cua-lote${activo ? ' on' : ''}`}
      onClick={onElegir}
      style={activo ? { borderColor: 'var(--pr)', boxShadow: '0 0 0 3px rgba(30,122,98,.10)', cursor: 'pointer' } : { cursor: 'pointer' }}
    >
      <div className="ph">
        <div className="pc">
          {vencido
            ? <span className="tile" style={{ background: 'var(--bab)', border: '1px solid var(--bal)', color: 'var(--ba)' }}>{p.nombreComercial.charAt(0)}</span>
            : <Tile texto={p.nombreComercial} />}
          <div>
            <b>{p.nombreComercial} · <span className="mono">{l.codigo}</span></b>
            <small>
              {p.principios.map((x) => `${x.nombre} ${x.concentracion} ${x.unidad}`).join(' · ')} · {vencido ? 'venció' : 'vence'} {fecha(l.fechaVencimiento)}
            </small>
          </div>
        </div>
        {vencido ? <Tag tono="dk">Incidente</Tag> : <Tag tono="ba">{d} días</Tag>}
      </div>

      <div className="pb" style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13.5 }}>
        <Fila etiqueta="Cajas" valor={<span className="num">{l.cantidad}</span>} />
        <Fila
          etiqueta={l.separadoEn ? 'Separado' : 'Separación física'}
          valor={l.separadoEn
            ? <span>{fecha(l.separadoEn).slice(0, 5)}{separadoPor ? ` por ${separadoPor}` : ''}</span>
            : <span className={atraso > 0 ? 't wa' : 't mu'}>Pendiente desde el {fecha(l.cuarentenaDesde ?? hoy).slice(0, 5)} · plazo {plazoSeparar} día</span>}
        />
        <Fila
          etiqueta={vencido ? 'Escalado al administrador' : 'Avisos enviados'}
          valor={<span>{vencido ? `desde el ${fecha(l.cuarentenaDesde ?? hoy).slice(0, 5)}` : atraso > 0 ? 'Regente y administrador' : 'Auxiliar'}</span>}
        />
        <Fila
          etiqueta={vencido ? 'Para cerrar' : 'Devolver a más tardar'}
          valor={vencido
            ? <span>{incidente ? 'Devolución y acta del incidente' : 'Devolución'}</span>
            : <b style={{ fontWeight: 600 }}>{fecha(api.devolverAMasTardar(l))}</b>}
        />
        {(!l.separadoEn || onDevolver) && (
          <div className="cua-acc">
        {!l.separadoEn && (
          <button type="button" className="b s sm" style={{ alignSelf: 'flex-start' }} onClick={(e) => {
            e.stopPropagation()
            void api.confirmarSeparacion(l.id)
              .then(() => onMensaje('Separación confirmada.'))
              .catch((error: unknown) => onMensaje((error as ApiError).message))
          }}>
            Confirmar separación
          </button>
        )}
        {onDevolver && (
          <button type="button" className="b p" onClick={(e) => { e.stopPropagation(); onDevolver() }}>
            <IcCamion size={16} />Devolver este lote
          </button>
        )}
          </div>
        )}
      </div>
    </div>
  )
}

function Fila({ etiqueta, valor }: { etiqueta: string; valor: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
      <span className="mu">{etiqueta}</span>
      {valor}
    </div>
  )
}
