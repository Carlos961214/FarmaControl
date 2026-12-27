import { useEffect, useState } from 'react'
import { FilasEsqueleto } from '../components/Esqueleto'
import { useNavigate } from 'react-router-dom'
import * as api from '../api/store'
import type { ApiError, LibroControl } from '../api/types'
import { EnBarra, Encabezado, Miniatura, Tarjeta } from '../components/diseno'
import { useMovil } from '../utils/useMovil'
import { IcDescargar } from '../components/iconos'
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
  const movil = useMovil()
  const [descargas, setDescargas] = useState(false)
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
    api.libroControlEspecial(desde, hasta)
      .then((r) => { if (vigente) setLibros(r.productos) })
      .catch((e: ApiError) => { if (vigente) setError(e.message) })
      .finally(() => { if (vigente) setCargando(false) })
    return () => { vigente = false }
    // Nuevas ventas o entradas cambian el libro
  }, [desde, hasta, db.movimientos.length])

  // El diseño muestra un medicamento a la vez: el elegido o el primero
  const libro = libros.find((l) => l.id === productoId) ?? libros[0]
  const producto = db.productos.find((p) => p.id === (libro?.id ?? productoId))
  const sinFormula = libro?.movimientos.filter((m) => m.tipo === 'salida' && !m.formula).length ?? 0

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

  const acciones = controlados.length > 0 && (
    <>
      <button type="button" className="d-bt" disabled={!libros.length} onClick={csvInforme}><IcDescargar size={20} />Informe (CSV)</button>
      <button type="button" className="d-bt" disabled={!libros.length} onClick={pdfLibro}><IcDescargar size={20} />Libro (PDF)</button>
      <button type="button" className="d-bt" disabled={!libros.length} onClick={csvLibro}><IcDescargar size={20} />Libro (CSV)</button>
      {!movil && <button type="button" className="d-bt" onClick={() => window.print()}>Imprimir</button>}
    </>
  )
  const detalle = (m: LibroControl['movimientos'][number]) => m.formula
    ? { quien: m.formula.paciente, nota: `Fórmula ${m.formula.numero}${m.formula.fecha ? ` del ${fecha(m.formula.fecha)}` : ''}, doc. ${m.formula.documentoPaciente}, Dr(a). ${m.formula.medico} RP ${m.formula.registroMedico}` }
    : { quien: [m.motivo, m.documento].filter(Boolean).join(', ') || (m.tipo === 'salida' ? 'Sin fórmula registrada' : ''), nota: '' }
  const cifras: [string, number][] = libro ? [['Saldo anterior', libro.saldoAnterior], ['Entradas', libro.entradas], ['Salidas', libro.salidas], ['Saldo final', libro.saldoFinal], ['Fórmulas', libro.formulas]] : []

  return (
    <div className="planilla d-pila">
      {movil
        ? (
          <>
            <h1 className="t-barra solo-pc">Control especial</h1>
            {controlados.length > 0 && <EnBarra><button type="button" aria-label="Descargas" aria-expanded={descargas} onClick={() => setDescargas((v) => !v)}><IcDescargar size={22} /></button></EnBarra>}
            {descargas && <div className="d-pila no-print">{acciones}</div>}
          </>
        )
        : <Encabezado titulo="Control especial" bajada="Libro oficial de medicamentos de control especial e informe mensual.">{acciones}</Encabezado>}

      {controlados.length === 0 ? (
        <Tarjeta>
          <p style={{ margin: 0 }}>No hay medicamentos marcados como de control especial.</p>
          <button type="button" className="d-bt" style={{ alignSelf: 'flex-start' }} onClick={() => nav('/catalogo')}>Marcar en el catálogo</button>
        </Tarjeta>
      ) : (
        <>
          <Tarjeta>
            <div className="d-libro">
              <div className="quien">
                <Miniatura producto={producto} size={movil ? 92 : 128} />
                <div>
                  <strong>{libro?.nombre ?? producto?.nombreComercial}</strong>
                  {libro?.principios}
                  {libro && <span>INVIMA {libro.registroInvima}, {libro.laboratorio}</span>}
                </div>
              </div>
              {controlados.length > 1 && (
                <label className="d-campo">Medicamento
                  <select value={libro?.id ?? ''} onChange={(e) => setProductoId(e.target.value)}>
                    {controlados.map((p) => <option key={p.id} value={p.id}>{p.nombreComercial}</option>)}
                  </select>
                </label>
              )}
              <label className="d-campo">Mes<input type="month" value={mes} max={hoyISO().slice(0, 7)} onChange={(e) => e.target.value && setMes(e.target.value)} /></label>
            </div>
          </Tarjeta>

          {error && <div role="alert" className="msg ba">{error}</div>}
          {cargando && !libros.length && <FilasEsqueleto filas={4} etiqueta="Cargando informe" />}

          {libro && (
            <>
              <div className="d-cifras5">
                {cifras.map(([t, v]) => <div key={t}><strong>{v}</strong><span>{t}</span></div>)}
              </div>
              {sinFormula > 0 && <div role="status" className="msg wa"><span>{sinFormula} {sinFormula === 1 ? 'salida' : 'salidas'} sin fórmula en el mes: ajustes o ventas anteriores a marcar el producto.</span></div>}
              <Tarjeta titulo="Libro oficial">
                {libro.movimientos.length === 0 ? <p className="d-gris" style={{ margin: 0 }}>Sin movimientos en el mes.</p> : movil ? (
                  <ul className="d-lecturas">
                    {libro.movimientos.map((m) => {
                      const d = detalle(m)
                      return (
                        <li key={m.id}>
                          <span>
                            <strong>{tipoTexto[m.tipo] ?? m.tipo}, {fecha(m.fecha)}</strong>
                            {d.quien}
                            <small>{d.nota}{d.nota ? '. ' : ''}Lote {m.lote}</small>
                          </span>
                          <span className="f"><strong className="grande">{m.salida ? `−${m.salida}` : `+${m.entrada}`}</strong><small>saldo {m.saldo}</small></span>
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <div className="d-scroll">
                    <table className="d-tabla">
                      <thead><tr><th>Fecha</th><th>Movimiento</th><th>Lote</th><th className="r">Entrada</th><th className="r">Salida</th><th className="r">Saldo</th><th>Fórmula, paciente y médico</th><th>Responsable</th></tr></thead>
                      <tbody>
                        {libro.movimientos.map((m) => {
                          const d = detalle(m)
                          return (
                            <tr key={m.id}>
                              <td><strong>{fecha(m.fecha)}</strong></td>
                              <td>{tipoTexto[m.tipo] ?? m.tipo}</td>
                              <td>{m.lote}</td>
                              <td className="r">{m.entrada || ''}</td>
                              <td className="r">{m.salida || ''}</td>
                              <td className="r"><strong>{m.saldo}</strong></td>
                              <td>{d.quien}{d.nota && <span className="s">{d.nota}</span>}</td>
                              <td>{m.responsable ?? '—'}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Tarjeta>
            </>
          )}
        </>
      )}
    </div>
  )
}
