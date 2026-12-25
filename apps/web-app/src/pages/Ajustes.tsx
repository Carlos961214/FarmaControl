import { useMemo, useState, type CSSProperties } from 'react'
import * as api from '../api/store'
import { ApiError, type MotivoAjuste } from '../api/types'
import { Cantidad, Panel, Tag, Tile, Vacio } from '../components/ui'
import { IcAjustes, IcAlerta, IcBandera, IcChequeo, IcHistorial } from '../components/iconos'
import { CabeceraSeccion, MenuSecciones, useSeccion } from '../components/Secciones'
import { fecha, fechaHora, hoyISO, toISODate } from '../utils/formato'
import { useMovil } from '../utils/useMovil'
import { BarraPasos, BotonSiguiente, PiePasos, PreguntaPaso } from '../components/Pasos'

export default function Ajustes() {
  const db = api.useDb()
  const movil = useMovil()
  const lotes = db.lotes.filter((l) => l.estado === 'disponible' && (l.cantidad > 0 || l.retenido)).sort((a, b) => {
    const pa = api.producto(a.productoId).nombreComercial
    const pb = api.producto(b.productoId).nombreComercial
    return pa.localeCompare(pb) || a.fechaVencimiento.localeCompare(b.fechaVencimiento)
  })
  const [conteo, setConteo] = useState<Record<string, number>>({})
  const contado = (id: string, sistema: number) => conteo[id] ?? sistema
  const diferencias = lotes.filter((l) => contado(l.id, l.cantidad) !== l.cantidad)
  // Número de acta por día: no depende de cuántos ajustes hay en memoria
  const hoyActa = hoyISO()
  const ajustesHoy = db.movimientos.filter((m) => m.tipo === 'ajuste' && toISODate(new Date(m.fecha)) === hoyActa).length
  const actaNum = `AC-${hoyActa.replace(/-/g, '')}-${String(ajustesHoy + 1).padStart(2, '0')}`

  const [loteId, setLoteId] = useState('')
  const [tipo, setTipo] = useState<'faltante' | 'sobrante'>('faltante')
  const [cajas, setCajas] = useState('')
  const [motivo, setMotivo] = useState<MotivoAjuste>('faltante_conteo')
  const [soporte, setSoporte] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [hecho, setHecho] = useState<string | null>(null)

  const desdeConteo = (id: string) => {
    const l = api.lote(id)
    const dif = contado(id, l.cantidad) - l.cantidad
    setLoteId(id)
    setTipo(dif < 0 ? 'faltante' : 'sobrante')
    setCajas(String(Math.abs(dif)))
    setMotivo(dif < 0 ? 'faltante_conteo' : 'sobrante_conteo')
    setSoporte(`Acta de conteo ${actaNum}`)
    setHecho(null)
  }

  const puedeGuardar = !!loteId && !!Number(cajas) && !!soporte.trim()

  const guardar = async () => {
    if (!puedeGuardar) return
    setError(null)
    const n = Number(cajas) * (tipo === 'faltante' ? -1 : 1)
    try {
      await api.registrarAjuste({ loteId, cantidad: n, motivo, soporte })
      const l = api.lote(loteId)
      setHecho(`Ajuste de ${api.textoCantidad(n)} cajas en ${l.codigo} registrado en el kardex.`)
      setConteo((x) => { const y = { ...x }; delete y[loteId]; return y })
      setLoteId(''); setCajas(''); setSoporte('')
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  if (movil) return <AjustesMovil lotes={lotes} actaNum={actaNum} />

  const recientes = db.movimientos.filter((m) => m.tipo === 'ajuste').sort((a, b) => b.fecha.localeCompare(a.fecha))
  const loteElegido = loteId ? api.lote(loteId) : null

  return (
    <>
      <div className="hd">
        <div>
          <h1>Ajustes y conteo físico</h1>
          <p>Cuando el estante y el sistema no coinciden, cuentas y registras un ajuste. Queda en el kardex con tu nombre, el motivo y el soporte.</p>
        </div>
      </div>

      <div className="col2" style={{ '--c1': '1.6fr', '--c2min': '300px' } as CSSProperties}>
        <div className="pn" style={{ overflow: 'hidden' }}>
          <div className="ph">
            <div>
              <h2>Conteo físico</h2>
              <p>Acta {actaNum} · {fecha(hoyISO())} · lotes disponibles</p>
            </div>
            <span style={{ fontSize: 12.5, fontWeight: 500, color: diferencias.length ? 'var(--ba)' : 'var(--ok)' }}>
              {diferencias.length ? `${diferencias.length} lote con diferencia` : 'Sin diferencias'}
            </span>
          </div>
          {movil ? (
            <div className="m-list">
              {lotes.map((l) => {
                const p = api.producto(l.productoId)
                const n = contado(l.id, l.cantidad)
                const dif = n - l.cantidad
                const faltante = db.faltantes.find((f) => f.loteId === l.id && f.estado === 'abierto')
                return (
                  <div key={l.id} className={`m-conteo${dif !== 0 ? ' dif' : ''}${faltante ? ' falta' : ''}`}>
                    <div className="m-row">
                      <Tile texto={p.nombreComercial} />
                      <div className="m-row-tx">
                        <b>{p.nombreComercial}</b>
                        <small>Lote <span className="mono">{l.codigo}</span> · sistema {l.cantidad}</small>
                      </div>
                      <span className={`m-dif ${dif > 0 ? 'pos' : dif < 0 ? 'neg' : ''}`}>{dif === 0 ? 'Cuadra' : dif > 0 ? `+${dif}` : `−${-dif}`}</span>
                    </div>
                    {faltante && (
                      <Tag tono="ba"><IcBandera size={13} />&nbsp;Faltante reportado · {api.usuario(faltante.reportadoPor)?.nombre.split(' ')[0]} · {fechaHora(faltante.reportadoEn).split(' · ')[1]}</Tag>
                    )}
                    <div className="m-conteo-acc">
                      <div className="m-step" role="group" aria-label={`Contado de ${p.nombreComercial} ${l.codigo}`}>
                        <button type="button" aria-label="Restar" onClick={() => setConteo((x) => ({ ...x, [l.id]: Math.max(0, n - 1) }))}>−</button>
                        <b className="num">{n}</b>
                        <button type="button" aria-label="Sumar" onClick={() => setConteo((x) => ({ ...x, [l.id]: n + 1 }))}>+</button>
                      </div>
                      {dif !== 0
                        ? <button type="button" className="b p" onClick={() => { desdeConteo(l.id); requestAnimationFrame(() => document.getElementById('aj-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })) }}>Ajustar</button>
                        : <span className="m-conteo-ok">Contado</span>}
                    </div>
                  </div>
                )
              })}
              {lotes.length === 0 && <Vacio>No hay lotes disponibles para contar.</Vacio>}
            </div>
          ) : (
          <div className="tbl">
            <table className="tarj">
              <thead>
                <tr><th>Producto</th><th>Lote</th><th className="r">Sistema</th><th>Contado</th><th className="r">Diferencia</th><th /></tr>
              </thead>
              <tbody>
                {lotes.map((l) => {
                  const p = api.producto(l.productoId)
                  const n = contado(l.id, l.cantidad)
                  const dif = n - l.cantidad
                  const faltante = db.faltantes.find((f) => f.loteId === l.id && f.estado === 'abierto')
                  return (
                    <tr key={l.id} style={faltante ? { background: 'var(--bab, #FFFCFB)' } : undefined}>
                      <td>
                        <b style={{ fontWeight: faltante ? 500 : 400 }}>{p.nombreComercial}</b>
                        {faltante && (
                          <div style={{ marginTop: 4 }}>
                            <Tag tono="ba">
                              <IcBandera size={13} />&nbsp;Faltante reportado · {api.usuario(faltante.reportadoPor)?.nombre.split(' ')[0]} · {fechaHora(faltante.reportadoEn).split(' · ')[1]}
                            </Tag>
                          </div>
                        )}
                      </td>
                      <td className="mono" data-label="Lote">{l.codigo}</td>
                      <td className="r" data-label="Sistema">{l.cantidad}</td>
                      <td data-label="Contado">
                        <div className="step">
                          <button type="button" aria-label="Restar" onClick={() => setConteo((x) => ({ ...x, [l.id]: Math.max(0, n - 1) }))}>−</button>
                          <b>{n}</b>
                          <button type="button" aria-label="Sumar" onClick={() => setConteo((x) => ({ ...x, [l.id]: n + 1 }))}>+</button>
                        </div>
                      </td>
                      <td className="r" data-label="Diferencia"><Cantidad n={dif} /></td>
                      <td className="r acc">
                        {dif !== 0 && <button type="button" className="b s sm" onClick={() => desdeConteo(l.id)}>Ajustar</button>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {lotes.length === 0 && <Vacio>No hay lotes disponibles para contar.</Vacio>}
          </div>
          )}
        </div>

        <div id="aj-form" className="aj-form">
        <Panel titulo="Registrar ajuste">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label className="fl">
              Producto y lote
              <select value={loteId} onChange={(e) => setLoteId(e.target.value)}>
                <option value="">Elige un lote</option>
                {lotes.map((l) => (
                  <option key={l.id} value={l.id}>{api.producto(l.productoId).nombreComercial} · {l.codigo} ({l.cantidad} cajas)</option>
                ))}
              </select>
            </label>

            <div className="g2" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <label className="fl">
                Tipo
                <select value={tipo} onChange={(e) => setTipo(e.target.value as 'faltante' | 'sobrante')}>
                  <option value="faltante">Faltante (−)</option>
                  <option value="sobrante">Sobrante (+)</option>
                </select>
              </label>
              <label className="fl">
                Cajas
                <input type="text" inputMode="numeric" value={cajas} onChange={(e) => setCajas(e.target.value.replace(/\D/g, ''))} />
              </label>
            </div>

            <label className="fl">
              Motivo
              <select value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoAjuste)}>
                {Object.entries(api.MOTIVOS_AJUSTE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>

            <label className="fl">
              Soporte
              <input type="text" placeholder="Acta AC-015 o foto" value={soporte} onChange={(e) => setSoporte(e.target.value)} />
            </label>

            {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
            {hecho && (
              <div role="status" className="msg ok">
                <IcChequeo size={18} />
                <div><b>Ajuste registrado</b><br />{hecho}</div>
              </div>
            )}
            {loteElegido && !hecho && (
              <p className="mu" style={{ fontSize: 12.5 }}>
                {loteElegido.codigo} quedará en {loteElegido.cantidad + Number(cajas || 0) * (tipo === 'faltante' ? -1 : 1)} cajas.
              </p>
            )}

            <button type="button" className={`b ${puedeGuardar ? 'p' : 'off'}`} style={{ width: '100%' }} onClick={() => void guardar()}>
              {loteId && Number(cajas) ? `Registrar ajuste de ${tipo === 'faltante' ? '−' : '+'}${cajas}` : 'Registrar ajuste'}
            </button>
          </div>
        </Panel>
        </div>
      </div>

      <div className="pn" style={{ overflow: 'hidden' }}>
        <div className="ph"><h2>Ajustes recientes</h2></div>
        <div className="tbl">
          <table className="tarj aj-tbl">
            <thead>
              <tr><th>Producto</th><th className="r">Cajas</th><th>Fecha</th><th>Lote</th><th>Motivo</th><th>Soporte</th><th>Regente</th></tr>
            </thead>
            <tbody>
              {recientes.map((m) => {
                const l = api.lote(m.loteId)
                return (
                  <tr key={m.id}>
                    <td className="aj-prod"><b style={{ fontWeight: 600 }}>{api.producto(l.productoId).nombreComercial}</b></td>
                    <td className="r tipo"><Cantidad n={m.cantidad} /></td>
                    <td data-label="Fecha">{fechaHora(m.fecha)}</td>
                    <td className="mono" data-label="Lote">{l.codigo}</td>
                    <td className="full" data-label="Motivo">{m.motivo}</td>
                    <td data-label="Soporte">{m.documento}</td>
                    <td data-label="Regente">{api.usuario(m.usuarioId)?.nombre}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {recientes.length === 0 && <Vacio>Sin ajustes.</Vacio>}
        </div>
      </div>
    </>
  )
}

/** En el celular: menú con «contar y ajustar» y «ajustes recientes», cada uno en su pantalla. */
function AjustesMovil({ lotes, actaNum }: { lotes: ReturnType<typeof api.lote>[]; actaNum: string }) {
  const db = api.useDb()
  const sec = useSeccion()
  const recientes = db.movimientos.filter((m) => m.tipo === 'ajuste').sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 30)
  const faltantes = db.faltantes.filter((f) => f.estado === 'abierto').length

  if (sec.actual === 'contar') {
    return (
      <>
        <CabeceraSeccion titulo="Contar y ajustar" detalle={`Acta ${actaNum}`} volver={sec.volver} />
        <AjustesPasos lotes={lotes} actaNum={actaNum} />
      </>
    )
  }
  if (sec.actual === 'recientes') {
    return (
      <>
        <CabeceraSeccion titulo="Ajustes recientes" detalle="Del más nuevo al más antiguo" volver={sec.volver} />
        {recientes.length === 0 ? <Vacio>Sin ajustes.</Vacio> : (
          <div className="m-card m-list usr-datos">
            {recientes.map((m) => {
              const l = api.lote(m.loteId)
              return (
                <div key={m.id}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ display: 'block', textAlign: 'left' }}>{api.producto(l.productoId).nombreComercial} · <span className="mono">{l.codigo}</span></b>
                    <small>{fechaHora(m.fecha)} · {m.motivo}</small>
                  </span>
                  <Cantidad n={m.cantidad} />
                </div>
              )
            })}
          </div>
        )}
      </>
    )
  }
  return (
    <>
      <div className="hd">
        <div>
          <h1>Ajustes y conteo físico</h1>
          <p>Cuando el estante y el sistema no coinciden, cuentas y registras un ajuste.</p>
        </div>
      </div>
      <MenuSecciones
        onElegir={sec.abrir}
        items={[
          { id: 'contar', titulo: 'Contar y ajustar', detalle: `${lotes.length} ${lotes.length === 1 ? 'lote' : 'lotes'} para contar`, icono: <IcAjustes />, aviso: faltantes ? <Tag tono="ba">{faltantes} {faltantes === 1 ? 'faltante' : 'faltantes'}</Tag> : undefined },
          { id: 'recientes', titulo: 'Ajustes recientes', detalle: recientes[0] ? `Último: ${fechaHora(recientes[0].fecha)}` : 'Todavía no hay ajustes', icono: <IcHistorial /> },
        ]}
      />
    </>
  )
}

const ETAPAS_AJUSTE = ['Lote', 'Conteo', 'Motivo', 'Revisión']

/** Ajuste de inventario en el celular: un paso por pantalla, como Registrar entrada. */
function AjustesPasos({ lotes, actaNum }: { lotes: ReturnType<typeof api.lote>[]; actaNum: string }) {
  const db = api.useDb()
  const [paso, setPaso] = useState(1)
  const [buscar, setBuscar] = useState('')
  const [loteId, setLoteId] = useState('')
  const [contado, setContado] = useState(0)
  const [motivo, setMotivo] = useState<MotivoAjuste>('faltante_conteo')
  const [soporte, setSoporte] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hecho, setHecho] = useState<string | null>(null)

  const lote = loteId ? lotes.find((l) => l.id === loteId) ?? null : null
  const producto = lote ? api.producto(lote.productoId) : null
  const dif = lote ? contado - lote.cantidad : 0
  const sugeridos = useMemo(() => {
    const q = buscar.trim().toLowerCase()
    return lotes.filter((l) => !q || api.producto(l.productoId).nombreComercial.toLowerCase().includes(q) || l.codigo.toLowerCase().includes(q)).slice(0, 30)
  }, [lotes, buscar])

  const elegir = (l: (typeof lotes)[number]) => {
    setLoteId(l.id); setContado(l.cantidad); setHecho(null); setError(null); setPaso(2)
  }
  const irAMotivo = () => {
    setMotivo(dif < 0 ? 'faltante_conteo' : 'sobrante_conteo')
    if (!soporte.trim()) setSoporte(`Acta de conteo ${actaNum}`)
    setPaso(3)
  }
  const guardar = async () => {
    if (!lote || !dif || !soporte.trim()) return
    setError(null); setGuardando(true)
    try {
      await api.registrarAjuste({ loteId: lote.id, cantidad: dif, motivo, soporte })
      setHecho(`Ajuste de ${api.textoCantidad(dif)} cajas en ${lote.codigo} registrado en el kardex.`)
      setLoteId(''); setSoporte(''); setBuscar(''); setPaso(1)
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setGuardando(false)
    }
  }

  const chipLote = lote && producto && (
    <div className="ent-chip">
      <Tile texto={producto.nombreComercial} />
      <div><b>{producto.nombreComercial}</b><span>Lote <span className="mono">{lote.codigo}</span> · sistema {lote.cantidad} cajas</span></div>
      {paso < 4 && <button type="button" className="b g sm" onClick={() => setPaso(1)}>Cambiar</button>}
    </div>
  )

  return (
    <>
      <BarraPasos etapas={ETAPAS_AJUSTE} paso={paso} />
      {hecho && (
        <div role="status" className="msg ok">
          <IcChequeo size={18} />
          <div style={{ flex: 1 }}>{hecho}</div>
          <button type="button" className="b g sm" onClick={() => setHecho(null)}>Cerrar</button>
        </div>
      )}

      <div key={paso} className="ent-vista pagina-anim">
        {paso === 1 && (
          <>
            <PreguntaPaso titulo="¿Qué lote vas a ajustar?" ayuda={`Cuenta las cajas del estante. Acta ${actaNum} · ${fecha(hoyISO())}.`} />
            <label className="fl">
              Busca el producto o el lote
              <input type="text" value={buscar} placeholder="Ej. Amoxidal" onChange={(e) => setBuscar(e.target.value)} />
            </label>
            <div className="ent-lista">
              {sugeridos.map((l) => {
                const p = api.producto(l.productoId)
                const falta = db.faltantes.find((f) => f.loteId === l.id && f.estado === 'abierto')
                return (
                  <button key={l.id} type="button" onClick={() => elegir(l)}>
                    <Tile texto={p.nombreComercial} />
                    <div>
                      <b>{p.nombreComercial}</b>
                      <span>Lote <span className="mono">{l.codigo}</span> · sistema {l.cantidad}{falta ? ' · faltante reportado' : ''}</span>
                    </div>
                    {falta && <Tag tono="ba"><IcBandera size={13} /></Tag>}
                  </button>
                )
              })}
            </div>
            {sugeridos.length === 0 && <Vacio>No hay lotes disponibles para contar.</Vacio>}
          </>
        )}

        {paso === 2 && lote && (
          <>
            {chipLote}
            <PreguntaPaso titulo="¿Cuántas cajas hay en el estante?" ayuda={`El sistema dice ${lote.cantidad}. Escribe lo que contaste.`} />
            <div className="ent-cant">
              <button type="button" aria-label="Menos una caja" disabled={contado <= 0} onClick={() => setContado(Math.max(0, contado - 1))}>−</button>
              <input type="text" inputMode="numeric" aria-label="Cajas contadas" value={String(contado)} onChange={(e) => setContado(Number(e.target.value.replace(/\D/g, '')) || 0)} />
              <button type="button" aria-label="Más una caja" onClick={() => setContado(contado + 1)}>+</button>
            </div>
            <div className={`msg ${dif === 0 ? 'in' : dif < 0 ? 'ba' : 'wa'}`} role="status">
              <span>{dif === 0 ? 'Cuadra con el sistema: no hay nada que ajustar.' : dif < 0 ? `Faltan ${-dif} cajas respecto al sistema.` : `Sobran ${dif} cajas respecto al sistema.`}</span>
            </div>
            <PiePasos atras={() => setPaso(1)}><BotonSiguiente ok={dif !== 0} onClick={irAMotivo} /></PiePasos>
          </>
        )}

        {paso === 3 && lote && (
          <>
            {chipLote}
            <PreguntaPaso titulo="¿Por qué hay diferencia?" ayuda="Queda en el kardex con tu nombre, el motivo y el soporte." />
            <div className="ent-lista">
              {Object.entries(api.MOTIVOS_AJUSTE).map(([k, v]) => (
                <button key={k} type="button" aria-pressed={motivo === k} style={motivo === k ? { borderColor: 'var(--pr)', boxShadow: '0 0 0 2px var(--prs)' } : undefined} onClick={() => setMotivo(k as MotivoAjuste)}>
                  <div><b style={{ fontWeight: motivo === k ? 650 : 500 }}>{v}</b></div>
                </button>
              ))}
            </div>
            <label className="fl">
              Soporte
              <input type="text" placeholder="Acta AC-015 o foto" value={soporte} onChange={(e) => setSoporte(e.target.value)} />
            </label>
            <PiePasos atras={() => setPaso(2)}><BotonSiguiente ok={!!soporte.trim()} onClick={() => setPaso(4)} /></PiePasos>
          </>
        )}

        {paso === 4 && lote && producto && (
          <>
            <PreguntaPaso titulo="Revisa y confirma" ayuda="Si todo coincide con el conteo, registra el ajuste." />
            <div className="ent-tarjeta ent-resumen">
              <div><span>Producto</span><b>{producto.nombreComercial}</b></div>
              <div><span>Lote</span><b className="mono">{lote.codigo}</b></div>
              <div><span>Sistema</span><b>{lote.cantidad} cajas</b></div>
              <div><span>Contado</span><b>{contado} cajas</b></div>
              <div><span>Ajuste</span><b className={dif > 0 ? 'pos' : ''}>{dif > 0 ? '+' : '−'}{Math.abs(dif)} cajas</b></div>
              <div><span>Motivo</span><b>{api.MOTIVOS_AJUSTE[motivo]}</b></div>
              <div><span>Soporte</span><b>{soporte.trim()}</b></div>
              <div className="total"><span>Quedará en</span><b>{contado} cajas</b></div>
            </div>
            {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
            <PiePasos atras={() => setPaso(3)}>
              <button type="button" className={`b ${guardando ? 'off' : 'p'}`} disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Registrar ajuste'}</button>
            </PiePasos>
          </>
        )}
      </div>
    </>
  )
}
