import { useEffect, useState } from 'react'
import { FilasEsqueleto } from '../components/Esqueleto'
import { useNavigate } from 'react-router-dom'
import * as api from '../api/store'
import type { ApiError, LibroControl } from '../api/types'
import { Indicadores, Panel, Tag, Vacio } from '../components/ui'
import { IcLibro } from '../components/iconos'
import { fecha, fechaHora, hoyISO } from '../utils/formato'
import { descargarPDF } from '../utils/exportar'

/** Primer y último día del mes YYYY-MM. */
function rangoMes(mes: string): [string, string] {
  const [a, m] = mes.split('-').map(Number)
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate()
  return [`${mes}-01`, `${mes}-${String(ultimo).padStart(2, '0')}`]
}

function descargarCsv(nombre: string, filas: (string | number | null)[][]) {
  const csv = filas.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\n')
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  URL.revokeObjectURL(url)
}

const tipoTexto: Record<string, string> = { entrada: 'Entrada', salida: 'Dispensación', ajuste: 'Ajuste', devolucion: 'Devolución' }

export default function ControlEspecial() {
  const db = api.useDb()
  const nav = useNavigate()
  const [mes, setMes] = useState(() => hoyISO().slice(0, 7))
  const [productoId, setProductoId] = useState('')
  const [libros, setLibros] = useState<LibroControl[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const controlados = db.productos.filter((p) => p.controlEspecial)
  const [desde, hasta] = mes ? rangoMes(mes) : ['', '']

  useEffect(() => {
    if (!desde) return
    let vigente = true
    setCargando(true)
    setError(null)
    api.libroControlEspecial(desde, hasta, productoId || undefined)
      .then((r) => { if (vigente) setLibros(r.productos) })
      .catch((e: ApiError) => { if (vigente) setError(e.message) })
      .finally(() => { if (vigente) setCargando(false) })
    return () => { vigente = false }
    // Nuevas ventas o entradas cambian el libro
  }, [desde, hasta, productoId, db.movimientos.length])

  const totalSalidas = libros.reduce((s, l) => s + l.salidas, 0)
  const totalFormulas = libros.reduce((s, l) => s + l.formulas, 0)
  const sinFormula = libros.reduce((s, l) => s + l.movimientos.filter((m) => m.tipo === 'salida' && !m.formula).length, 0)

  const csvLibro = () => descargarCsv(`libro-control-especial-${mes}.csv`, [
    ['Medicamento', 'Registro INVIMA', 'Fecha', 'Movimiento', 'Lote', 'Vence', 'Entrada', 'Salida', 'Saldo',
      'Comprobante', 'N.º fórmula', 'Fecha fórmula', 'Paciente', 'Documento paciente', 'Médico', 'Registro médico', 'Soporte', 'Responsable'],
    ...libros.flatMap((l) => [
      [l.nombre, l.registroInvima, desde, 'Saldo anterior', '', '', '', '', l.saldoAnterior, '', '', '', '', '', '', '', '', ''],
      ...l.movimientos.map((m) => [
        l.nombre, l.registroInvima, fechaHora(m.fecha), tipoTexto[m.tipo] ?? m.tipo, m.lote, m.vence, m.entrada || '', m.salida || '', m.saldo,
        m.comprobante ?? '', m.formula?.numero ?? '', m.formula?.fecha ?? '', m.formula?.paciente ?? '', m.formula?.documentoPaciente ?? '',
        m.formula?.medico ?? '', m.formula?.registroMedico ?? '', [m.motivo, m.documento].filter(Boolean).join(' · '), m.responsable ?? '',
      ]),
    ]),
  ])

  const pdfLibro = () => void descargarPDF(`libro-control-especial-${mes}.pdf`, {
    titulo: `Libro de control especial · ${mes}`,
    subtitulo: db.configuracion.nombreDrogueria,
    encabezados: ['Medicamento', 'Fecha', 'Movimiento', 'Lote', 'Entrada', 'Salida', 'Saldo', 'Fórmula', 'Paciente', 'Médico', 'Responsable'],
    anchos: [2.2, 1.6, 1.3, 1, 0.8, 0.8, 0.8, 1.1, 1.8, 1.6, 1.4],
    filas: libros.flatMap((l) => [
      [l.nombre, desde, 'Saldo anterior', '', '', '', l.saldoAnterior, '', '', '', ''],
      ...l.movimientos.map((m) => [
        l.nombre, fechaHora(m.fecha), tipoTexto[m.tipo] ?? m.tipo, m.lote, m.entrada || '', m.salida || '', m.saldo,
        m.formula?.numero ?? '', m.formula?.paciente ?? '', m.formula?.medico ?? '', m.responsable ?? '',
      ]),
    ]),
  })

  const csvInforme = () => descargarCsv(`informe-control-especial-${mes}.csv`, [
    ['Medicamento', 'Principio activo', 'Registro INVIMA', 'Laboratorio', 'Saldo anterior', 'Entradas', 'Salidas', 'Saldo final', 'Fórmulas'],
    ...libros.map((l) => [l.nombre, l.principios, l.registroInvima, l.laboratorio, l.saldoAnterior, l.entradas, l.salidas, l.saldoFinal, l.formulas]),
  ])

  return (
    <div className="planilla">
      <div className="hd">
        <div>
          <h1 className="t-barra">Control especial</h1>
          <p className="t-sobra">Libro oficial de medicamentos de control especial e informe mensual de movimientos. Los datos salen de las entradas y de las ventas con fórmula.</p>
        </div>
      </div>

      {controlados.length === 0 ? (
        <Panel>
          <Vacio>
            No hay medicamentos marcados como de control especial.
            <div><button type="button" className="b s" style={{ marginTop: 12 }} onClick={() => nav('/catalogo')}>Marcar en el catálogo</button></div>
          </Vacio>
        </Panel>
      ) : (
        <>
          <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '4px 0 14px' }}>
            <label className="b s sm" style={{ gap: 7 }}>
              Mes
              <input type="month" value={mes} max={hoyISO().slice(0, 7)} onChange={(e) => setMes(e.target.value)} className="selbtn" />
            </label>
            <label className="b g sm" style={{ gap: 7 }}>
              Medicamento
              <select value={productoId} onChange={(e) => setProductoId(e.target.value)} className="selbtn">
                <option value="">Todos</option>
                {controlados.map((p) => <option key={p.id} value={p.id}>{p.nombreComercial}</option>)}
              </select>
            </label>
            <button type="button" className="b s sm" disabled={!libros.length} onClick={csvInforme}>Informe mensual (CSV)</button>
            <button type="button" className="b s sm" disabled={!libros.length} onClick={csvLibro}>Libro (CSV)</button>
            <button type="button" className="b s sm" disabled={!libros.length} onClick={pdfLibro}>Libro (PDF)</button>
            <button type="button" className="b g sm" onClick={() => window.print()}>Imprimir</button>
          </div>

          <Indicadores
            items={[
              { etiqueta: 'Medicamentos', valor: libros.length },
              { etiqueta: 'Unidades dispensadas', valor: totalSalidas },
              { etiqueta: 'Fórmulas registradas', valor: totalFormulas },
              { etiqueta: 'Salidas sin fórmula', valor: sinFormula ? <span className="neg">{sinFormula}</span> : 0, nota: 'Ajustes o ventas previas a marcar el producto' },
            ]}
          />

          {error && <div role="alert" className="msg ba">{error}</div>}
          {cargando && !libros.length && <FilasEsqueleto filas={4} etiqueta="Cargando informe" />}

          <Panel titulo="Informe mensual" subtitulo={`Del ${fecha(desde)} al ${fecha(hasta)}`} sinPadding>
            <div className="tbl">
              <table className="tarj">
                <thead>
                  <tr><th>Medicamento</th><th>Registro INVIMA</th><th className="r">Saldo anterior</th><th className="r">Entradas</th><th className="r">Salidas</th><th className="r">Saldo final</th><th className="r">Fórmulas</th></tr>
                </thead>
                <tbody>
                  {libros.map((l) => (
                    <tr key={l.id}>
                      <td className="full" style={{ fontWeight: 600 }}>{l.nombre}<div className="mu" style={{ fontSize: 12, fontWeight: 400 }}>{l.principios}</div></td>
                      <td className="mono" data-label="Registro INVIMA">{l.registroInvima}</td>
                      <td className="r" data-label="Saldo anterior">{l.saldoAnterior}</td>
                      <td className="r pos" data-label="Entradas">{l.entradas}</td>
                      <td className="r neg" data-label="Salidas">{l.salidas}</td>
                      <td className="r" data-label="Saldo final" style={{ fontWeight: 700 }}>{l.saldoFinal}</td>
                      <td className="r" data-label="Fórmulas">{l.formulas}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {libros.map((l) => (
            <Panel key={l.id} titulo={<span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><IcLibro size={18} />{l.nombre}</span>} subtitulo={`${l.registroInvima} · ${l.laboratorio} · saldo anterior ${l.saldoAnterior}`} sinPadding>
              <div className="tbl">
                <table className="tarj">
                  <thead>
                    <tr><th>Fecha</th><th>Movimiento</th><th>Lote</th><th className="r">Entrada</th><th className="r">Salida</th><th className="r">Saldo</th><th>Fórmula · paciente · médico</th><th>Responsable</th></tr>
                  </thead>
                  <tbody>
                    {l.movimientos.map((m) => (
                      <tr key={m.id}>
                        <td className="mu">{fechaHora(m.fecha)}</td>
                        <td data-label="Movimiento"><Tag tono={m.tipo === 'entrada' ? 'ok' : m.tipo === 'salida' ? 'ba' : 'in'}>{tipoTexto[m.tipo] ?? m.tipo}</Tag></td>
                        <td className="mono" data-label="Lote">{m.lote}</td>
                        <td className="r" data-label="Entrada">{m.entrada || ''}</td>
                        <td className="r" data-label="Salida">{m.salida || ''}</td>
                        <td className="r" data-label="Saldo" style={{ fontWeight: 600 }}>{m.saldo}</td>
                        <td className="full" data-label="Fórmula">
                          {m.formula
                            ? <>N.º {m.formula.numero} ({m.formula.fecha ? fecha(m.formula.fecha) : '—'}) · {m.formula.paciente} ({m.formula.documentoPaciente}) · Dr(a). {m.formula.medico} RP {m.formula.registroMedico}</>
                            : <span className="mu">{[m.motivo, m.documento].filter(Boolean).join(' · ') || (m.tipo === 'salida' ? 'Sin fórmula registrada' : '')}</span>}
                        </td>
                        <td data-label="Responsable">{m.responsable ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {l.movimientos.length === 0 && <Vacio>Sin movimientos en el mes.</Vacio>}
              </div>
            </Panel>
          ))}
        </>
      )}
    </div>
  )
}
