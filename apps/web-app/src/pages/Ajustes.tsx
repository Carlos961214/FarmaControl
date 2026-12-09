import { useState, type CSSProperties } from 'react'
import * as api from '../api/store'
import { ApiError, type MotivoAjuste } from '../api/types'
import { Cantidad, Panel, Tag, Tile, Vacio } from '../components/ui'
import { IcAlerta, IcBandera, IcChequeo } from '../components/iconos'
import { fecha, fechaHora, hoyISO, toISODate } from '../utils/formato'
import { useMovil } from '../utils/useMovil'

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
