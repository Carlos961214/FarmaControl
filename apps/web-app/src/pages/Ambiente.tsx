import { useEffect, useState } from 'react'
import { Snackbar } from '@mui/material'
import * as api from '../api/store'
import type { ApiError, AreaAmbiental, RegistroAmbiental } from '../api/types'
import { Indicadores, Panel, Tag, Vacio } from '../components/ui'
import { IcAlerta, IcTermometro } from '../components/iconos'
import { descargarPlanilla } from '../utils/planillaAmbiental'
import { fechaHora, hoyISO, sumarDias, toISODate } from '../utils/formato'

const decimal = (v: string) => v.replace(',', '.').replace(/[^\d.-]/g, '')
const num = (v: string) => (v.trim() === '' ? null : Number(decimal(v)))
const uno = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 1 })

/** Jornada de la lectura: la norma pide al menos una en la mañana y otra en la tarde. */
function jornada(iso: string): 'manana' | 'tarde' {
  return new Date(iso).getHours() < 12 ? 'manana' : 'tarde'
}

export default function Ambiente() {
  const db = api.useDb()
  const c = db.configuracion
  const [area, setArea] = useState<AreaAmbiental>('ambiente')
  const [temp, setTemp] = useState('')
  const [hum, setHum] = useState('')
  const [accion, setAccion] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const [desde, setDesde] = useState(() => sumarDias(hoyISO(), -30))
  const [hasta, setHasta] = useState(() => hoyISO())
  const [registros, setRegistros] = useState<RegistroAmbiental[]>([])
  const [cargando, setCargando] = useState(true)
  const [errorLista, setErrorLista] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const [mesPdf, setMesPdf] = useState(() => hoyISO().slice(0, 7))
  const [generando, setGenerando] = useState(false)

  const bajarPdf = async () => {
    if (!mesPdf) return
    setGenerando(true)
    try {
      const [y, m] = mesPdf.split('-').map(Number)
      const ini = `${mesPdf}-01`
      const fin = `${mesPdf}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`
      const areasPdf: AreaAmbiental[] = c.usaNevera ? ['ambiente', 'nevera'] : ['ambiente']
      const datos = await api.registrosAmbientales(ini, fin)
      await descargarPlanilla({
        mes: mesPdf,
        config: c,
        areas: areasPdf,
        registros: {
          ambiente: datos.registros.filter((r) => r.area === 'ambiente'),
          nevera: datos.registros.filter((r) => r.area === 'nevera'),
        },
      })
      setMsg('Planilla descargada.')
    } catch (e) {
      setError((e as Error).message || 'No se pudo generar el PDF.')
    } finally {
      setGenerando(false)
    }
  }

  useEffect(() => {
    if (!desde || !hasta || desde > hasta) return
    let vigente = true
    setCargando(true)
    setErrorLista(null)
    api.registrosAmbientales(desde, hasta)
      .then((r) => { if (vigente) setRegistros(r.registros) })
      .catch((e: ApiError) => { if (vigente) setErrorLista(e.message) })
      .finally(() => { if (vigente) setCargando(false) })
    return () => { vigente = false }
  }, [desde, hasta, version])

  const [tMin, tMax] = area === 'nevera' ? [c.tempNeveraMin, c.tempNeveraMax] : [c.tempAmbienteMin, c.tempAmbienteMax]
  const t = num(temp)
  const h = num(hum)
  const tFuera = t !== null && !Number.isNaN(t) && (t < tMin || t > tMax)
  const hFuera = area === 'ambiente' && h !== null && !Number.isNaN(h) && (h < c.humedadMin || h > c.humedadMax)
  const fuera = tFuera || hFuera
  const valido = t !== null && !Number.isNaN(t) && (area === 'nevera' || (h !== null && !Number.isNaN(h))) && (!fuera || accion.trim().length > 0)

  const registrar = async () => {
    if (!valido || t === null) return
    setError(null)
    setGuardando(true)
    try {
      const r = await api.registrarAmbiental({ area, temperatura: t, humedad: area === 'ambiente' ? h : null, accionCorrectiva: accion.trim() || undefined })
      setMsg(r.fueraRango ? 'Lectura registrada fuera de rango. Se avisó al regente.' : 'Lectura registrada.')
      setTemp(''); setHum(''); setAccion('')
      setVersion((v) => v + 1)
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setGuardando(false)
    }
  }

  // Lecturas de hoy por jornada y área
  const hoy = hoyISO()
  const deHoy = registros.filter((r) => toISODate(new Date(r.fecha)) === hoy)
  const falta = (a: AreaAmbiental, j: 'manana' | 'tarde') => !deHoy.some((r) => r.area === a && jornada(r.fecha) === j)
  const areas: AreaAmbiental[] = c.usaNevera ? ['ambiente', 'nevera'] : ['ambiente']
  const fueraPeriodo = registros.filter((r) => r.fueraRango).length

  return (
    <div className="planilla">
      <div className="hd">
        <div>
          <h1>Temperatura y humedad</h1>
          <p>Registro diario de condiciones de almacenamiento: mañana y tarde. Los registros no se modifican ni se borran.</p>
        </div>
      </div>

      <Indicadores
        items={[
          ...areas.flatMap((a) => (['manana', 'tarde'] as const).map((j) => ({
            etiqueta: `${a === 'nevera' ? 'Nevera' : 'Ambiente'} · ${j === 'manana' ? 'mañana' : 'tarde'}`,
            valor: falta(a, j) ? <span style={{ color: 'var(--ba)' }}>Pendiente</span> : <span style={{ color: 'var(--ok)' }}>Registrada</span>,
          }))),
          { etiqueta: 'Fuera de rango en el periodo', valor: fueraPeriodo ? <span style={{ color: 'var(--ba)' }}>{fueraPeriodo}</span> : 0 },
        ]}
      />

      <div className="no-print"><Panel titulo="Nueva lectura" subtitulo={area === 'nevera'
        ? `Rango de la nevera: ${uno(c.tempNeveraMin)} a ${uno(c.tempNeveraMax)} °C`
        : `Rango: ${uno(c.tempAmbienteMin)} a ${uno(c.tempAmbienteMax)} °C · humedad ${uno(c.humedadMin)} a ${uno(c.humedadMax)} %`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 560 }}>
          {c.usaNevera && (
            <div className="seg" role="group" aria-label="Lugar de la lectura" style={{ display: 'flex', gap: 8 }}>
              {(['ambiente', 'nevera'] as const).map((a) => (
                <button key={a} type="button" className={area === a ? 'b p' : 'b s'} aria-pressed={area === a} onClick={() => { setArea(a); setError(null) }}>
                  {a === 'ambiente' ? 'Área de almacenamiento' : 'Nevera (cadena de frío)'}
                </button>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <label className={tFuera ? 'fl err' : 'fl'} style={{ flex: '1 1 160px' }}>
              Temperatura (°C)
              <input type="text" inputMode="decimal" value={temp} placeholder={area === 'nevera' ? '5' : '24'} onChange={(e) => setTemp(decimal(e.target.value).slice(0, 5))} />
              {tFuera && <span className="h">Fuera del rango {uno(tMin)}–{uno(tMax)} °C</span>}
            </label>
            {area === 'ambiente' && (
              <label className={hFuera ? 'fl err' : 'fl'} style={{ flex: '1 1 160px' }}>
                Humedad relativa (%)
                <input type="text" inputMode="decimal" value={hum} placeholder="55" onChange={(e) => setHum(decimal(e.target.value).slice(0, 5))} />
                {hFuera && <span className="h">Fuera del rango {uno(c.humedadMin)}–{uno(c.humedadMax)} %</span>}
              </label>
            )}
          </div>
          {fuera && (
            <label className="fl">
              Acción correctiva (obligatoria)
              <textarea rows={2} value={accion} maxLength={500} placeholder="Ej.: se encendió el aire acondicionado y se avisó al regente" onChange={(e) => setAccion(e.target.value)} />
              <span className="h">Queda en el registro y se avisa al regente y al administrador.</span>
            </label>
          )}
          {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
          <div>
            <button type="button" className="b p" disabled={!valido || guardando} onClick={() => void registrar()}>
              <IcTermometro size={16} /> {guardando ? 'Registrando…' : 'Registrar lectura'}
            </button>
          </div>
        </div>
      </Panel></div>

      <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '18px 0 10px' }}>
        <span className="b s sm" style={{ gap: 7 }}>
          <input type="date" aria-label="Desde" value={desde} onChange={(e) => setDesde(e.target.value)} className="selbtn" />
          –
          <input type="date" aria-label="Hasta" value={hasta} onChange={(e) => setHasta(e.target.value)} className="selbtn" />
        </span>
        <button type="button" className="b g sm" onClick={() => window.print()}>Imprimir planilla</button>
        <span className="b s sm" style={{ gap: 7, marginLeft: 'auto' }}>
          <input type="month" aria-label="Mes de la planilla" value={mesPdf} onChange={(e) => setMesPdf(e.target.value)} className="selbtn" />
          <button type="button" className="b p sm" disabled={generando || !mesPdf} onClick={bajarPdf}>
            {generando ? 'Generando…' : 'Descargar PDF mensual'}
          </button>
        </span>
      </div>

      <Panel sinPadding>
        <div className="tbl">
          <table className="tarj">
            <thead>
              <tr><th>Fecha y hora</th><th>Lugar</th><th className="r">Temperatura</th><th className="r">Humedad</th><th>Estado</th><th>Acción correctiva</th><th>Responsable</th></tr>
            </thead>
            <tbody>
              {registros.map((r) => (
                <tr key={r.id}>
                  <td className="mu">{fechaHora(r.fecha)}</td>
                  <td data-label="Lugar">{r.area === 'nevera' ? 'Nevera' : 'Ambiente'}</td>
                  <td className="r" data-label="Temperatura">{uno(r.temperatura)} °C</td>
                  <td className="r" data-label="Humedad">{r.humedad === null ? '—' : `${uno(r.humedad)} %`}</td>
                  <td data-label="Estado"><Tag tono={r.fueraRango ? 'ba' : 'ok'}>{r.fueraRango ? 'Fuera de rango' : 'En rango'}</Tag></td>
                  <td className="full" data-label="Acción correctiva">{r.accionCorrectiva ?? ''}</td>
                  <td data-label="Responsable">{r.responsable ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {desde > hasta && <Vacio>La fecha inicial debe ser anterior a la final.</Vacio>}
          {errorLista && <div role="alert" className="msg ba" style={{ margin: 16 }}>{errorLista}</div>}
          {!errorLista && !cargando && registros.length === 0 && <Vacio>No hay lecturas en estas fechas.</Vacio>}
          {cargando && registros.length === 0 && <Vacio>Cargando…</Vacio>}
        </div>
      </Panel>

      <Snackbar open={!!msg} autoHideDuration={3500} onClose={() => setMsg(null)} message={msg} />
    </div>
  )
}
