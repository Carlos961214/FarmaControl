import { Fragment, Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { FilasEsqueleto } from '../components/Esqueleto'
import Progreso from '../components/Progreso'
import { Dialog, DialogContent, DialogTitle, IconButton, Slide } from '@mui/material'
import * as api from '../api/store'
import type { ApiError, RegistroAmbiental, ZonaAmbiental } from '../api/types'
import { useUsuario } from '../auth/AuthContext'
import { Falta, Panel, Tag, Vacio } from '../components/ui'
import { BotonSiguiente, PiePasos, PasosDialogo, PreguntaPaso } from '../components/Pasos'
import { useMovil } from '../utils/useMovil'
import { IcAjustes, IcAlerta, IcDescargar, IcTermometro } from '../components/iconos'
import { CabeceraSeccion, MenuSecciones, useSeccion } from '../components/Secciones'
import { apilar } from '../components/pila'
import { etiquetaJornada, horaInicio, jornadaDe, jornadasDe, type Jornada } from '../utils/jornadas'
import { descargarPlanilla } from '../utils/planillaAmbiental'
import { compartir, guardar, sePuedeCompartir } from '../utils/archivo'
import { fechaHora, hoyISO, sumarDias, toISODate } from '../utils/formato'

/** Las ventanas suben desde abajo con una curva rápida y suave (solo transform y opacidad). */
// El visor pesa: solo se trae al tocar «Abrir»
const VisorPdf = lazy(() => import('../components/VisorPdf'))

const HOJA = { direction: 'up' as const, easing: { enter: 'cubic-bezier(.22,1,.36,1)', exit: 'cubic-bezier(.4,0,1,1)' } }

const decimal = (v: string) => v.replace(',', '.').replace(/[^\d.-]/g, '')
const num = (v: string) => (v.trim() === '' ? null : Number(decimal(v)))
const unDecimal = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 })
const uno = (n: number) => unDecimal.format(n)

/** Jornadas de los últimos 30 días (y las ya pasadas de hoy) sin lectura, por zona y desde que existe. */
function atrasadasPorZona(zonas: ZonaAmbiental[], recientes: RegistroAmbiental[], momento: string, opera24h: boolean) {
  const [hoy, jActual, horaActual] = momento.split('|')
  const jornadas = jornadasDe(opera24h)
  const hechas = new Set<string>()
  const primeras = new Map<string, string>()
  for (const r of recientes) {
    const d = toISODate(new Date(r.fecha))
    hechas.add(`${r.zonaId}|${d}|${jornadaDe(r.fecha, opera24h)}`)
    if (d < (primeras.get(r.zonaId ?? '') ?? '9999')) primeras.set(r.zonaId ?? '', d)
  }
  const limite = sumarDias(hoy, -30)
  return new Map(zonas.map((z) => {
    const creada = z.creadaEn ? toISODate(new Date(z.creadaEn)) : hoy
    const leida = primeras.get(z.id) ?? creada
    const primera = leida < creada ? leida : creada
    const out: { fecha: string; j: Jornada }[] = []
    for (let d = hoy; d >= (primera > limite ? primera : limite); d = sumarDias(d, -1)) {
      for (const j of [...jornadas].reverse()) {
        if (d === hoy && jornadas.indexOf(j) >= jornadas.indexOf(jActual as Jornada)) continue
        if (d === hoy && opera24h && Number(horaActual) < horaInicio[j]) continue
        if (!hechas.has(`${z.id}|${d}|${j}`)) out.push({ fecha: d, j })
      }
    }
    return [z.id, out] as const
  }))
}

/** Lectura en grande: se escribe o se desliza la barra; muestra el rango permitido y si está dentro o fuera. */
function LecturaGrande({ etiqueta, unidad, valor, onCambio, min, max, fuera, placeholder }: {
  etiqueta: string; unidad: string; valor: string; onCambio: (v: string) => void; min: number; max: number; fuera: boolean; placeholder: string
}) {
  const n = num(valor)
  const hay = n !== null && !Number.isNaN(n)
  const tramo = Math.max(max - min, 1)
  const lo = min - tramo / 2
  const hi = min + tramo * 1.5
  const paso = unidad === '%' ? 1 : 0.1
  const medio = Math.round(((min + max) / 2) / paso) * paso
  const actual = hay ? Math.min(hi, Math.max(lo, n)) : medio
  const poner = (x: number) => onCambio(String(Math.round(Math.min(hi, Math.max(lo, x)) / paso) * paso).replace(/(\.\d)\d+$/, '$1'))
  const fmt = (x: number) => (Math.round(x * 10) / 10).toString()
  return (
    <div className={`amb-lect${hay && fuera ? ' fuera' : ''}`}>
      <span className="amb-lect-et">{etiqueta}</span>
      <div className="amb-lect-v">
        <input type="text" inputMode="decimal" aria-label={`${etiqueta} (${unidad})`} value={valor} placeholder={placeholder} onChange={(e) => onCambio(e.target.value)} />
        <b>{unidad}</b>
      </div>
      <div className="amb-lect-desl">
        <button type="button" className="amb-lect-mm" aria-label={`Bajar ${fmt(paso)} ${unidad}`} onClick={() => poner((hay ? n : medio) - paso)}>−</button>
        <div className={`amb-lect-barra${hay ? '' : ' sin'}`}>
          <input type="range" aria-label={`${etiqueta}: desliza para elegir`} min={lo} max={hi} step={paso} value={actual}
            style={{ ['--p' as string]: `${((actual - lo) / (hi - lo)) * 100}%` }}
            onChange={(e) => poner(Number(e.target.value))}
            onPointerUp={() => { if (!hay) poner(medio) }} />
        </div>
        <button type="button" className="amb-lect-mm" aria-label={`Subir ${fmt(paso)} ${unidad}`} onClick={() => poner((hay ? n : medio) + paso)}>+</button>
      </div>
      <div className="amb-lect-rango" aria-hidden="true"><span style={{ left: '25%' }}>{uno(min)} {unidad}</span><span style={{ left: '75%' }}>{uno(max)} {unidad}</span></div>
      <div className={`amb-lect-est ${!hay ? '' : fuera ? 'ba' : 'ok'}`} role="status">
        {!hay ? 'Desliza la barra o escribe el valor' : fuera ? `Fuera del rango permitido (${uno(min)} a ${uno(max)} ${unidad})` : 'Dentro del rango permitido'}
      </div>
    </div>
  )
}

export default function Ambiente() {
  const db = api.useDb()
  const c = db.configuracion
  const usuario = useUsuario()
  const puedeZonas = usuario.rol !== 'auxiliar'
  const [zonas, setZonas] = useState<ZonaAmbiental[]>([])
  const [zonaId, setZonaId] = useState<string | null>(null)
  const [abierto, setAbierto] = useState(false)
  const movil = useMovil()
  const sec = useSeccion()
  const [paso, setPaso] = useState(1)
  const [dia, setDia] = useState(hoyISO())
  const [jor, setJor] = useState<Jornada | null>(null)
  const [otrasRecientes, setOtrasRecientes] = useState<RegistroAmbiental[]>([])
  const [tardia, setTardia] = useState<{ fecha: string; jornada: Jornada } | null>(null)
  const [otra, setOtra] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [filtroZona, setFiltroZona] = useState('')
  const [zonasVersion, setZonasVersion] = useState(0)
  const [temp, setTemp] = useState('')
  const [hum, setHum] = useState('')
  const [accion, setAccion] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const [desde, setDesde] = useState(() => sumarDias(hoyISO(), -30))
  const [hasta, setHasta] = useState(() => hoyISO())
  const [registros, setRegistros] = useState<RegistroAmbiental[]>([])
  const [cargando, setCargando] = useState(true)
  const [errorLista, setErrorLista] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const [mesPdf, setMesPdf] = useState(() => hoyISO().slice(0, 7))
  const [progreso, setProgreso] = useState<{ paso: string; porciento: number } | null>(null)
  const generando = !!progreso
  const [planilla, setPlanilla] = useState<File | null>(null)
  const [viendo, setViendo] = useState(false)
  const cerrarPlanilla = () => { setViendo(false); setPlanilla(null) }
  const puedeCompartir = !!planilla && sePuedeCompartir(planilla)
  const entregar = () => {
    if (!planilla) return
    if (!puedeCompartir) return guardar(planilla)
    compartir(planilla).catch(() => guardar(planilla))
  }
  // Un segundo toque puede llegar antes de que se pinte la ventana: se descarta aquí
  const descargando = useRef(false)

  const bajarPdf = async () => {
    if (!mesPdf || descargando.current) return
    descargando.current = true
    setProgreso({ paso: 'Consultando las lecturas', porciento: 10 })
    try {
      const [y, m] = mesPdf.split('-').map(Number)
      const ini = `${mesPdf}-01`
      const fin = `${mesPdf}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`
      const datos = await api.registrosAmbientales(ini, fin)
      // Una hoja por zona activa y por cada zona desactivada que tenga lecturas ese mes
      const conLecturas = new Set(datos.registros.map((r) => r.zonaId))
      const hojas = zonas.filter((z) => z.activa || conLecturas.has(z.id))
      const archivo = await descargarPlanilla(
        { mes: mesPdf, opera24h, nombreDrogueria: c.nombreDrogueria, zonas: hojas, registros: datos.registros },
        (parte) => setProgreso({ paso: 'Armando la planilla', porciento: Math.round(30 + parte * 65) }),
      )
      setPlanilla(archivo)
    } catch (e) {
      setError((e as Error).message || 'No se pudo generar el PDF.')
    } finally {
      descargando.current = false
      setProgreso(null)
    }
  }

  useEffect(() => {
    let vigente = true
    api.conCache('zonas:todas', () => api.zonasAmbientales(true), (z) => { if (vigente) setZonas(z) })
      .catch((e: ApiError) => { if (vigente) setErrorLista(e.message) })
    return () => { vigente = false }
  }, [zonasVersion])

  // Las atrasadas miran los últimos 30 días; si la lista ya muestra ese rango, no se vuelve a pedir
  const rangoNormal = desde === sumarDias(hoyISO(), -30) && hasta === hoyISO()
  useEffect(() => {
    if (rangoNormal) return
    let vigente = true
    api.conCache(`amb:${sumarDias(hoyISO(), -30)}:${hoyISO()}`, () => api.registrosAmbientales(sumarDias(hoyISO(), -30), hoyISO()), (r) => { if (vigente) setOtrasRecientes(r.registros) })
      .catch(() => {})
    return () => { vigente = false }
  }, [version, rangoNormal])

  useEffect(() => {
    if (!desde || !hasta || desde > hasta) return
    let vigente = true
    setCargando(true)
    setErrorLista(null)
    api.conCache(`amb:${desde}:${hasta}`, () => api.registrosAmbientales(desde, hasta), (r) => { if (vigente) { setRegistros(r.registros); setCargando(false) } })
      .catch((e: ApiError) => { if (vigente) setErrorLista(e.message) })
      .finally(() => { if (vigente) setCargando(false) })
    return () => { vigente = false }
  }, [desde, hasta, version])

  const recientes = rangoNormal ? registros : otrasRecientes
  const activas = zonas.filter((z) => z.activa)
  const zona = activas.find((z) => z.id === zonaId) ?? activas[0] ?? null
  const esNevera = zona?.tipo === 'nevera'
  const tMin = zona?.tempMin ?? 0
  const tMax = zona?.tempMax ?? 0
  const hMin = zona?.humedadMin ?? 0
  const hMax = zona?.humedadMax ?? 100
  const t = num(temp)
  const h = num(hum)
  const tFuera = !!zona && t !== null && !Number.isNaN(t) && (t < tMin || t > tMax)
  const hFuera = !!zona && !esNevera && h !== null && !Number.isNaN(h) && (h < hMin || h > hMax)
  const fuera = tFuera || hFuera
  const faltanLectura = [!zona && 'elegir la zona', (t === null || Number.isNaN(t)) && 'la temperatura', !esNevera && (h === null || Number.isNaN(h)) && 'la humedad', fuera && !accion.trim() && 'la acción correctiva (la lectura está fuera de rango)', tardia && motivo.trim().length < 5 && 'el motivo del registro tardío'].filter(Boolean) as string[]
  const valido = !!zona && t !== null && !Number.isNaN(t) && (esNevera || (h !== null && !Number.isNaN(h))) && (!fuera || accion.trim().length > 0) && (!tardia || motivo.trim().length >= 5)

  const lecturaOk = !!zona && t !== null && !Number.isNaN(t) && (esNevera || (h !== null && !Number.isNaN(h))) && (!fuera || accion.trim().length > 0)

  const registrar = async () => {
    if (!valido || t === null || !zona) return
    setError(null)
    setGuardando(true)
    try {
      const r = await api.registrarAmbiental({ ...(tardia ? { fecha: tardia.fecha, jornada: tardia.jornada, motivoTardio: motivo.trim() } : {}), zonaId: zona.id, temperatura: t, humedad: esNevera ? null : h, accionCorrectiva: accion.trim() || undefined })
      apilar(r.fueraRango ? 'Lectura registrada fuera de rango. Se avisó al regente.' : 'Lectura registrada.')
      setTemp(''); setHum(''); setAccion(''); setMotivo(''); setTardia(null); setOtra(false)
      setAbierto(false)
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
  const opera24h = c.opera24h
  const jornadas = jornadasDe(opera24h)
  const falta = (z: string, j: Jornada) => !deHoy.some((r) => r.zonaId === z && jornadaDe(r.fecha, opera24h) === j)
  const fueraPeriodo = registros.filter((r) => r.fueraRango).length

  // Se calcula una vez y no en cada redibujo: al mover la barra de la lectura la página se redibuja sin parar
  const ahora = new Date()
  const momento = `${hoy}|${jornadaDe(ahora.toISOString(), opera24h)}|${ahora.getHours()}`
  const atrasadas = useMemo(() => atrasadasPorZona(zonas, recientes, momento, opera24h), [zonas, recientes, momento, opera24h])
  const faltantesDe = (z: ZonaAmbiental) => atrasadas.get(z.id) ?? []
  const faltantes = zona ? faltantesDe(zona) : []
  /** Marca la lectura como tardía si no es la jornada actual de hoy */
  const aplicarMomento = (d: string, j: Jornada) => {
    const esAhora = d === hoy && j === jornadaDe(new Date().toISOString(), opera24h)
    setTardia(esAhora ? null : { fecha: d, jornada: j })
    setOtra(false)
  }
  /** Al elegir el día, propone la primera jornada libre */
  const elegirDia = (d: string) => {
    const act = jornadas.indexOf(jornadaDe(new Date().toISOString(), opera24h))
    const libre = jornadas.find((j) => !registrada(d, j) && (d !== hoy || jornadas.indexOf(j) <= act))
    const actual = jor && !registrada(d, jor) && (d !== hoy || jornadas.indexOf(jor) <= act) ? jor : libre ?? null
    setJor(actual)
    if (actual) aplicarMomento(d, actual); else setTardia(null)
  }
  const registrada = (fecha: string, j: Jornada) => !!zona && recientes.some((r) => r.zonaId === zona.id && toISODate(new Date(r.fecha)) === fecha && jornadaDe(r.fecha, opera24h) === j)
  const etiquetaDia = (f: string) => (f === hoy ? 'Hoy' : f === sumarDias(hoy, -1) ? 'Ayer' : new Date(`${f}T12:00:00`).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' }))
  const estadoDia = (z: ZonaAmbiental, j: Jornada) => (falta(z.id, j) ? 'pend' : 'ok')
  const [verZonas, setVerZonas] = useState(false)
  const totalAtrasadas = activas.reduce((n, z) => n + faltantesDe(z).length, 0)
  const iniciarLectura = (id: string | null) => { setZonaId(id); setError(null); setTardia(null); setOtra(false); setDia(hoyISO()); setJor(null); setPaso(1); setAbierto(true) }
  /** Casilla de la tabla: abre el registro ya en su zona y jornada (si es una jornada anterior, pide el motivo). */
  const tomarCasilla = (id: string, j: Jornada) => {
    iniciarLectura(id)
    setJor(j)
    aplicarMomento(hoy, j)
    setPaso(j === jornadaDe(new Date().toISOString(), opera24h) ? 4 : 3)
  }
  const ponerseAlDia = () => {
    const z = [...activas].sort((x, y) => faltantesDe(y).length - faltantesDe(x).length)[0]
    if (!z) return
    iniciarLectura(z.id)
    setPaso(2)
  }
  const [verTodos, setVerTodos] = useState(false)
  const visibles = registros.filter((r) => !filtroZona || r.zonaId === filtroZona)
  const fmtMes = (() => {
    const [y, m] = mesPdf.split('-').map(Number)
    return y && m ? new Date(y, m - 1, 1).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }) : ''
  })()

  const abierta = movil && (sec.actual === 'estado' || sec.actual === 'planilla') ? sec.actual : null

  return (
    <div className="planilla amb">
      {abierta && <CabeceraSeccion titulo={abierta === 'estado' ? 'Estado de hoy por zona' : 'Planilla mensual'} volver={sec.volver} />}
      {!abierta && <div className="hd">
        <div>
          <h1 className="t-barra">Temperatura y humedad</h1>
          <p className="t-sobra">Registro diario de las neveras y áreas, mañana y tarde. Los registros no se modifican ni se borran.</p>
        </div>
      </div>}

      {/* En el teléfono: menú de secciones; la lectura se toma desde «Estado de hoy por zona» */}
      {movil && !abierta && (
        <>
          <div className="no-print">
            <MenuSecciones
              onElegir={(id) => (id === 'zonas' ? setVerZonas(true) : sec.abrir(id))}
              items={[
                { id: 'estado', titulo: 'Estado de hoy por zona', detalle: `${activas.length} ${activas.length === 1 ? 'zona activa' : 'zonas activas'}`, icono: <IcTermometro /> },
                { id: 'planilla', titulo: 'Planilla mensual', detalle: 'PDF con las lecturas del mes', icono: <IcDescargar /> },
                ...(puedeZonas ? [{ id: 'zonas', titulo: 'Zonas', detalle: 'Neveras y áreas con su rango', icono: <IcAjustes /> }] : []),
              ]}
            />
          </div>
        </>
      )}

      {/* Estado de hoy: una tarjeta por zona; al tocarla se elige para registrar */}
      {/* En el teléfono: tabla del día (zonas × jornadas); cada casilla pendiente abre el registro */}
      {abierta === 'estado' && (
        <section className="no-print amb-tabla" aria-label="Estado de hoy">
          <p className="mu">Toca una casilla con + para registrar.</p>
          <div className="amb-t" style={{ gridTemplateColumns: `minmax(0, 1.5fr) repeat(${jornadas.length}, minmax(0, 1fr))` }}>
            <span />
            {jornadas.map((j) => <b key={j} className={j === jornadaDe(new Date().toISOString(), opera24h) ? 'amb-th ahora' : 'amb-th'}>{etiquetaJornada[j]}</b>)}
            {activas.map((z) => (
              <Fragment key={z.id}>
                <span className="amb-tz"><b>{z.nombre}</b><small>{uno(z.tempMin)}–{uno(z.tempMax)} °C</small></span>
                {jornadas.map((j) => {
                  const lectura = deHoy.find((r) => r.zonaId === z.id && jornadaDe(r.fecha, opera24h) === j)
                  const nombre = `${z.nombre}, ${etiquetaJornada[j]}`
                  if (lectura) {
                    return lectura.fueraRango
                      ? <button key={j} type="button" className="amb-c mal" aria-label={`${nombre}: fuera de rango`} onClick={() => setVerTodos(true)}>!</button>
                      : <span key={j} className="amb-c ok" role="img" aria-label={`${nombre}: registrada`}>✓</span>
                  }
                  const futura = jornadas.indexOf(j) > jornadas.indexOf(jornadaDe(new Date().toISOString(), opera24h)) || (opera24h && new Date().getHours() < horaInicio[j])
                  return futura
                    ? <span key={j} className="amb-c despues" role="img" aria-label={`${nombre}: todavía no`} />
                    : <button key={j} type="button" className="amb-c pend" aria-label={`Registrar ${nombre}`} onClick={() => tomarCasilla(z.id, j)}>+</button>
                })}
              </Fragment>
            ))}
          </div>
          <div className="amb-tk">
            <div><b className="bien">{deHoy.filter((r) => activas.some((z) => z.id === r.zonaId)).length}<small> / {activas.length * jornadas.length}</small></b><span>lecturas hoy</span></div>
            <button type="button" disabled={!fueraPeriodo} onClick={() => setVerTodos(true)}><b className={fueraPeriodo ? 'mal' : 'bien'}>{fueraPeriodo}</b><span>fuera de rango</span></button>
          </div>
          {totalAtrasadas > 0 && (
            <button type="button" className="amb-ponerse" onClick={ponerseAlDia}>
              <span>Ponerse al día · {totalAtrasadas} {totalAtrasadas === 1 ? 'lectura atrasada' : 'lecturas atrasadas'}</span>
              <span aria-hidden="true">›</span>
            </button>
          )}
        </section>
      )}

      {!movil && <section className="no-print" aria-label="Estado de hoy">
        <div className="amb-zonas">
          {activas.map((z) => {
            const sel = zona?.id === z.id
            return (
              <button key={z.id} type="button" className={`amb-z${sel ? ' sel' : ''}`} aria-pressed={sel} onClick={() => iniciarLectura(z.id)}>
                <span className="amb-zh">
                  <span className={`amb-ic ${z.tipo}`}><IcTermometro size={16} /></span>
                  <span className="amb-zn">{z.nombre}</span>
                </span>
                <span className="amb-zr">
                  {z.tipo === 'nevera' ? 'Nevera' : 'Área'} · {uno(z.tempMin)}–{uno(z.tempMax)} °C
                  {z.tipo === 'ambiente' && z.humedadMin !== null && ` · ${uno(z.humedadMin)}–${uno(z.humedadMax ?? 0)} %`}
                </span>
                <span className="amb-js">
                  {jornadas.map((j) => (
                    <span key={j} className={`amb-j ${estadoDia(z, j)}`}>
                      <i aria-hidden="true">{estadoDia(z, j) === 'ok' ? '✓' : '•'}</i>
                      {etiquetaJornada[j]}
                    </span>
                  ))}
                </span>
                {faltantesDe(z).length > 0 && <span className="amb-atr">{faltantesDe(z).length} {faltantesDe(z).length === 1 ? 'lectura atrasada' : 'lecturas atrasadas'}</span>}
              </button>
            )
          })}
          <div className={`amb-z amb-res${fueraPeriodo ? ' mal' : ''}`}>
            <span className="amb-zr">Fuera de rango</span>
            <b>{fueraPeriodo}</b>
            <span className="amb-zr">en las fechas del registro</span>
          </div>
        </div>
      </section>}

      {(!movil || abierta === 'planilla') && <div className="amb-grid no-print">
        <>
          <Panel titulo="Planilla mensual" subtitulo="PDF en el formato oficial, llenado con las lecturas del mes. Una hoja por zona.">
            <div className="amb-pdf">
              <input type="month" aria-label="Mes de la planilla" value={mesPdf} onChange={(e) => setMesPdf(e.target.value)} className="selbtn" />
              <button type="button" className="b p" disabled={generando || !mesPdf} onClick={bajarPdf}>
                {generando ? 'Generando…' : `Descargar ${fmtMes}`}
              </button>
              {progreso && <Progreso titulo={`Preparando ${fmtMes}`} {...progreso} />}
              {planilla && !viendo && (
                <Progreso titulo="Planilla lista" paso="Lista" porciento={100}>
                  <div className="centro-acc">
                    <button type="button" className="fuerte" autoFocus onClick={() => setViendo(true)}>Abrir</button>
                    <button type="button" onClick={entregar}>{puedeCompartir ? 'Compartir o guardar' : 'Descargar'}</button>
                    <button type="button" className="plano" onClick={cerrarPlanilla}>Cerrar</button>
                  </div>
                </Progreso>
              )}
              {planilla && viendo && (
                <Suspense fallback={null}>
                  <VisorPdf archivo={planilla} accion={puedeCompartir ? 'Compartir' : 'Descargar'} onAccion={entregar} onCerrar={() => setViendo(false)} />
                </Suspense>
              )}
            </div>
          </Panel>

          {puedeZonas && !movil && (
            <div className="amb-zp" role="button" tabIndex={0} aria-label="Administrar zonas" onClick={() => setVerZonas(true)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setVerZonas(true) } }}>
              <Panel
                titulo="Zonas"
                subtitulo={`${activas.length} ${activas.length === 1 ? 'activa' : 'activas'} · neveras y áreas con su rango`}
                acciones={<span className="b s sm">Administrar</span>}
              >
                <div className="amb-chips">
                  {zonas.map((z) => <span key={z.id} className={`amb-chip${z.activa ? '' : ' off'}`}>{z.nombre}</span>)}
                </div>
              </Panel>
            </div>
          )}
        </>
      </div>}

      {/* En el teléfono no se muestra la lista de registros: la planilla mensual en PDF los reúne */}
      {!movil && (
        <Panel
          className="amb-reg-pn no-print"
          titulo="Registros"
          subtitulo={`${visibles.length} ${visibles.length === 1 ? 'lectura' : 'lecturas'}${fueraPeriodo ? ` · ${fueraPeriodo} fuera de rango` : ''}`}
          sinPadding
        >
          {errorLista && <div role="alert" className="msg ba" style={{ margin: 16 }}>{errorLista}</div>}
          {!errorLista && !cargando && visibles.length === 0 && <Vacio>No hay lecturas en estas fechas.</Vacio>}
          {cargando && visibles.length === 0 && <FilasEsqueleto filas={3} etiqueta="Cargando lecturas" />}
          <div className="amb-lista">
            {visibles.slice(0, 3).map((r) => <FilaRegistro key={r.id} r={r} />)}
          </div>
          {visibles.length > 0 && (
            <button type="button" className="amb-todos" onClick={() => setVerTodos(true)}>
              Ver todos ({visibles.length}) <span aria-hidden="true">›</span>
            </button>
          )}
        </Panel>
      )}

      <Dialog
        open={verTodos}
        onClose={() => setVerTodos(false)}
        fullWidth
        maxWidth="sm"
        scroll="paper"
        slots={{ transition: Slide }}
        slotProps={{ paper: { sx: { borderRadius: '18px', m: 2, width: 'calc(100% - 32px)' } }, transition: HOJA }}
        transitionDuration={{ enter: 160, exit: 70 }}
      >
        <DialogTitle sx={{ pr: 7, pb: 1 }}>
          <span className="amb-dt">Registros</span>
          <span className="amb-ds">Del más reciente al más antiguo · toca una lectura para ver el detalle</span>
          <IconButton aria-label="Cerrar" onClick={() => setVerTodos(false)} sx={{ position: 'absolute', right: 10, top: 10 }}>
            <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>×</span>
          </IconButton>
        </DialogTitle>
        <div className="amb-filtros" style={{ padding: '0 24px 12px', justifyContent: 'flex-start' }}>
          <span className="b s sm" style={{ gap: 7 }}>
            <input type="date" aria-label="Desde" value={desde} onChange={(e) => setDesde(e.target.value)} className="selbtn" />
            –
            <input type="date" aria-label="Hasta" value={hasta} onChange={(e) => setHasta(e.target.value)} className="selbtn" />
          </span>
          {zonas.length > 1 && (
            <select aria-label="Filtrar por zona" className="selbtn b s sm" value={filtroZona} onChange={(e) => setFiltroZona(e.target.value)}>
              <option value="">Todas las zonas</option>
              {zonas.map((z) => <option key={z.id} value={z.id}>{z.nombre}{z.activa ? '' : ' (desactivada)'}</option>)}
            </select>
          )}
          <button type="button" className="b g sm" onClick={() => { setVerTodos(false); window.setTimeout(() => window.print(), 250) }}>Imprimir</button>
        </div>
        <DialogContent dividers sx={{ p: 0 }}>
          {desde > hasta && <Vacio>La fecha inicial debe ser anterior a la final.</Vacio>}
          {visibles.length === 0 && desde <= hasta && <Vacio>No hay lecturas en estas fechas.</Vacio>}
          <div className="amb-lista">
            {visibles.map((r) => <FilaRegistro key={r.id} r={r} />)}
          </div>
        </DialogContent>
      </Dialog>

      {/* Solo al imprimir: la planilla completa en tabla (en el celular no se dibuja) */}
      {!movil && <div className="solo-print">
        <div className="tbl">
          <table className="tarj">
            <thead>
              <tr><th>Fecha y hora</th><th>Zona</th><th className="r">Temperatura</th><th className="r">Humedad</th><th>Estado</th><th>Acción correctiva</th><th>Responsable</th></tr>
            </thead>
            <tbody>
              {visibles.map((r) => (
                <tr key={r.id}>
                  <td className="mu">{fechaHora(r.fecha)}</td>
                  <td data-label="Zona">{r.zona ?? (r.area === 'nevera' ? 'Nevera' : 'Ambiente')}</td>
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
          {cargando && registros.length === 0 && <FilasEsqueleto filas={3} etiqueta="Cargando lecturas" />}
        </div>
      </div>}

      <PasosDialogo
        abierto={movil && abierto && !!zona}
        onCerrar={() => setAbierto(false)}
        titulo="Registrar lectura"
        etapas={['Zona', 'Día', 'Horario', 'Lectura', 'Revisión']}
        paso={paso}
        bloqueado={guardando}
        pie={
          paso === 1 ? <PiePasos enDialogo><BotonSiguiente ok={!!zona} onClick={() => setPaso(2)} /></PiePasos>
            : paso === 2 ? <PiePasos enDialogo atras={() => setPaso(1)}><BotonSiguiente onClick={() => { elegirDia(dia); setPaso(3) }} /></PiePasos>
            : paso === 3 ? <PiePasos enDialogo atras={() => setPaso(2)}><BotonSiguiente ok={!!jor && (!tardia || motivo.trim().length >= 5)} onClick={() => setPaso(4)} /></PiePasos>
            : paso === 4 ? <PiePasos enDialogo atras={() => setPaso(3)}><BotonSiguiente ok={lecturaOk} onClick={() => setPaso(5)} /></PiePasos>
            : <PiePasos enDialogo atras={() => setPaso(4)}>
                <button type="button" className={`b ${valido && !guardando ? 'p' : 'off'}`} disabled={!valido || guardando} onClick={() => void registrar()}>
                  {guardando ? 'Registrando…' : tardia ? 'Registrar lectura tardía' : 'Registrar lectura'}
                </button>
              </PiePasos>
        }
      >
        {paso === 1 && (
          <>
            <PreguntaPaso titulo="¿Qué zona vas a medir?" ayuda="Elige la nevera o el área." />
            <div className="ent-lista">
              {activas.map((z) => {
                const on = zona?.id === z.id
                return (
                  <button key={z.id} type="button" aria-pressed={on} style={on ? { borderColor: 'var(--pr)', boxShadow: '0 0 0 2px var(--prs)' } : undefined} onClick={() => { setZonaId(z.id); setTemp(''); setHum(''); setAccion(''); setJor(null) }}>
                    <span className={`amb-ic ${z.tipo}`}><IcTermometro size={16} /></span>
                    <div>
                      <b>{z.nombre}</b>
                      <span>{z.tipo === 'nevera' ? 'Nevera' : 'Área'} · {uno(z.tempMin)}–{uno(z.tempMax)} °C{faltantesDe(z).length > 0 ? ` · ${faltantesDe(z).length} atrasadas` : ''}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          </>
        )}
        {paso >= 2 && zona && (
          <div className="ent-chip">
            <span className={`amb-ic ${zona.tipo}`}><IcTermometro size={16} /></span>
            <div><b>{zona.nombre}</b><span>{esNevera ? 'Nevera' : 'Área'} · {uno(tMin)}–{uno(tMax)} °C{!esNevera && ` · humedad ${uno(hMin)}–${uno(hMax)} %`}</span></div>
            {paso < 5 && <button type="button" className="b g sm" onClick={() => setPaso(1)}>Cambiar</button>}
          </div>
        )}
        {paso === 2 && zona && (
          <>
            <PreguntaPaso titulo="¿De qué día es la lectura?" ayuda="Hoy, o el día de una lectura que se olvidó. Los días con punto tienen lecturas sin registrar." />
            <div className="ent-lista">
              <button type="button" aria-pressed={dia === hoy} style={dia === hoy ? { borderColor: 'var(--pr)', boxShadow: '0 0 0 2px var(--prs)' } : undefined} onClick={() => setDia(hoy)}>
                <div><b>Hoy</b><span>{etiquetaDia(hoy) === 'Hoy' ? new Date(`${hoy}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' }) : ''}</span></div>
              </button>
            </div>
            <Calendario hoy={hoy} minimo={sumarDias(hoy, -90)} seleccionado={dia} pendientes={(d) => faltantes.filter((f) => f.fecha === d).length} onElegir={(d) => { setDia(d); setJor(null) }} />
          </>
        )}
        {paso === 3 && zona && (
          <>
            <PreguntaPaso titulo="¿En qué horario?" ayuda={`${dia === hoy ? 'Hoy' : etiquetaDia(dia)}. Las jornadas que ya tienen lectura no se pueden repetir.`} />
            <div className="ent-lista">
              {jornadas.map((j) => {
                const hecha = registrada(dia, j)
                const futura = dia === hoy && jornadas.indexOf(j) > jornadas.indexOf(jornadaDe(new Date().toISOString(), opera24h))
                const off = hecha || futura
                const on = jor === j
                return (
                  <button key={j} type="button" disabled={off} aria-pressed={on} style={on ? { borderColor: 'var(--pr)', boxShadow: '0 0 0 2px var(--prs)' } : off ? { opacity: .55 } : undefined} onClick={() => { setJor(j); aplicarMomento(dia, j) }}>
                    <div>
                      <b>{etiquetaJornada[j]}</b>
                      <span>{hecha ? 'Ya se tomó esta lectura' : futura ? 'Todavía no es la hora' : dia === hoy && j === jornadaDe(new Date().toISOString(), opera24h) ? 'Jornada actual' : 'Lectura atrasada'}</span>
                    </div>
                    {hecha && <Tag tono="ok">✓ Registrada</Tag>}
                  </button>
                )
              })}
            </div>
            {jornadas.every((j) => registrada(dia, j) || (dia === hoy && jornadas.indexOf(j) > jornadas.indexOf(jornadaDe(new Date().toISOString(), opera24h)))) && (
              <div className="msg in" role="status"><span>Ya se tomaron todas las lecturas disponibles de este día. Vuelve atrás y elige otro día.</span></div>
            )}
            {tardia && jor && (
              <label className="fl">
                ¿Por qué no se tomó a tiempo? (obligatorio)
                <input type="text" value={motivo} maxLength={300} placeholder="Ej.: se olvidó, no había personal" onChange={(e) => setMotivo(e.target.value)} />
                <span className="h">Se guarda en su día y jornada, marcada como tardía. Anota solo el valor que realmente se midió.</span>
              </label>
            )}
          </>
        )}
        {paso === 4 && zona && (
          <>
            <PreguntaPaso titulo="¿Qué marca el termómetro?" ayuda={esNevera ? 'Anota la temperatura.' : 'Anota la temperatura y la humedad.'} />
            <LecturaGrande etiqueta="Temperatura actual" unidad="°C" valor={temp} onCambio={(v) => setTemp(decimal(v).slice(0, 5))} min={tMin} max={tMax} fuera={tFuera} placeholder={esNevera ? '5' : '24'} />
            {!esNevera && <LecturaGrande etiqueta="Humedad relativa" unidad="%" valor={hum} onCambio={(v) => setHum(decimal(v).slice(0, 5))} min={hMin} max={hMax} fuera={hFuera} placeholder="55" />}
            {fuera && (
              <div className="amb-accion">
                <b><IcAlerta size={16} /> Lectura fuera de rango</b>
                <label className="fl">
                  ¿Qué acción correctiva tomaste? (obligatoria)
                  <textarea rows={3} value={accion} maxLength={500} placeholder="Ej.: se encendió el aire acondicionado y se avisó al regente" onChange={(e) => setAccion(e.target.value)} />
                  <span className="h">Queda en el registro y se avisa al regente y al administrador.</span>
                </label>
              </div>
            )}
          </>
        )}
        {paso === 5 && zona && (
          <>
            <PreguntaPaso titulo="Revisa y confirma" ayuda="Los registros no se modifican ni se borran." />
            <div className="ent-tarjeta ent-resumen">
              <div><span>Zona</span><b>{zona.nombre}</b></div>
              <div><span>Día</span><b>{dia === hoy ? 'Hoy' : etiquetaDia(dia)}</b></div>
              <div><span>Horario</span><b>{jor ? etiquetaJornada[jor] : ''}{tardia ? ' (tardía)' : ''}</b></div>
              <div><span>Temperatura</span><b className={tFuera ? 'neg' : ''}>{temp} °C{tFuera ? ' · fuera de rango' : ''}</b></div>
              {!esNevera && <div><span>Humedad</span><b className={hFuera ? 'neg' : ''}>{hum} %{hFuera ? ' · fuera de rango' : ''}</b></div>}
              {fuera && <div><span>Acción correctiva</span><b>{accion.trim()}</b></div>}
              {tardia && <div><span>Motivo</span><b>{motivo.trim()}</b></div>}
            </div>
            {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
          </>
        )}
      </PasosDialogo>

      <Dialog
        open={!movil && abierto && !!zona}
        onClose={() => !guardando && setAbierto(false)}
        fullWidth
        maxWidth="xs"
        slots={{ transition: Slide }}
        slotProps={{ paper: { sx: { borderRadius: '18px', m: 2, width: 'calc(100% - 32px)' } }, transition: HOJA }}
        transitionDuration={{ enter: 160, exit: 70 }}
      >
        <DialogTitle sx={{ pr: 7, pb: 0.5 }}>
          <span className="amb-dt">{zona?.nombre}</span>
          <span className="amb-ds">
            {esNevera ? 'Nevera' : 'Área'} · {uno(tMin)}–{uno(tMax)} °C{!esNevera && ` · humedad ${uno(hMin)}–${uno(hMax)} %`}
          </span>
          <IconButton aria-label="Cerrar" onClick={() => setAbierto(false)} sx={{ position: 'absolute', right: 10, top: 10 }}>
            <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>×</span>
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ pt: '14px !important' }}>
          <div className="amb-form">
            {zona && (faltantes.length > 0 || tardia || otra) && (
              <div className="amb-falt">
                <span className="amb-falt-t">¿Se olvidó una lectura? Elige cuál para registrarla</span>
                <div className="amb-falt-c">
                  {faltantes.slice(0, 10).map((f) => {
                    const on = tardia?.fecha === f.fecha && tardia.jornada === f.j
                    return (
                      <button key={f.fecha + f.j} type="button" className={`amb-fchip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => { setTardia(on ? null : { fecha: f.fecha, jornada: f.j }); setOtra(false); setError(null) }}>
                        {etiquetaDia(f.fecha)} · {etiquetaJornada[f.j]}
                      </button>
                    )
                  })}
                  <button type="button" className={`amb-fchip otra${otra ? ' on' : ''}`} onClick={() => { setOtra((v) => !v); if (!otra) setTardia({ fecha: sumarDias(hoy, -1), jornada: 'manana' }); else setTardia(null) }}>
                    Otra fecha…
                  </button>
                </div>
                {otra && tardia && (
                  <div className="amb-otra">
                    <input type="date" aria-label="Día de la lectura" value={tardia.fecha} min={sumarDias(hoy, -90)} max={hoy} onChange={(e) => e.target.value && setTardia({ ...tardia, fecha: e.target.value })} />
                    <select aria-label="Jornada" value={tardia.jornada} onChange={(e) => setTardia({ ...tardia, jornada: e.target.value as Jornada })}>
                      {jornadas.map((j) => <option key={j} value={j}>{etiquetaJornada[j]}</option>)}
                    </select>
                  </div>
                )}
              </div>
            )}
            {tardia && (
              <div className="amb-tardia" role="note">
                <b>Lectura tardía · {etiquetaDia(tardia.fecha)} · {etiquetaJornada[tardia.jornada]}</b>
                <span>Se guarda en su día y jornada, marcada como tardía y con la fecha real en que la registras. Anota solo el valor que realmente se midió.</span>
                <label className="fl">
                  ¿Por qué no se tomó a tiempo? (obligatorio)
                  <input type="text" value={motivo} maxLength={300} placeholder="Ej.: se olvidó, no había personal" onChange={(e) => setMotivo(e.target.value)} />
                </label>
              </div>
            )}
            <div className="amb-campos">
              <label className={tFuera ? 'fl err' : 'fl'}>
                Temperatura (°C)
                <input type="text" inputMode="decimal" value={temp} placeholder={esNevera ? '5' : '24'} onChange={(e) => setTemp(decimal(e.target.value).slice(0, 5))} />
                {zona && <span className="h">{tFuera ? 'Fuera del rango ' : 'Rango '}{uno(tMin)}–{uno(tMax)} °C</span>}
              </label>
              {zona && !esNevera && (
                <label className={hFuera ? 'fl err' : 'fl'}>
                  Humedad relativa (%)
                  <input type="text" inputMode="decimal" value={hum} placeholder="55" onChange={(e) => setHum(decimal(e.target.value).slice(0, 5))} />
                  <span className="h">{hFuera ? 'Fuera del rango ' : 'Rango '}{uno(hMin)}–{uno(hMax)} %</span>
                </label>
              )}
            </div>
            {fuera && (
              <div className="amb-accion">
                <b><IcAlerta size={16} /> Lectura fuera de rango</b>
                <label className="fl">
                  ¿Qué acción correctiva tomaste? (obligatoria)
                  <textarea rows={3} value={accion} maxLength={500} placeholder="Ej.: se encendió el aire acondicionado y se avisó al regente" onChange={(e) => setAccion(e.target.value)} />
                  <span className="h">Queda en el registro y se avisa al regente y al administrador.</span>
                </label>
              </div>
            )}
            {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
            <button type="button" className="b p amb-reg" disabled={!valido || guardando} onClick={() => void registrar()}>
              <IcTermometro size={16} /> {guardando ? 'Registrando…' : tardia ? 'Registrar lectura tardía' : 'Registrar lectura'}
            </button>
            {!valido && <Falta items={faltanLectura} />}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={verZonas}
        onClose={() => setVerZonas(false)}
        fullWidth
        maxWidth="sm"
        scroll="paper"
        slots={{ transition: Slide }}
        slotProps={{ paper: { sx: { borderRadius: '18px', m: 2, width: 'calc(100% - 32px)' } }, transition: HOJA }}
        transitionDuration={{ enter: 160, exit: 70 }}
      >
        <DialogTitle sx={{ pr: 7, pb: 0.5 }}>
          <span className="amb-dt">Zonas de temperatura</span>
          <span className="amb-ds">Agrega tus neveras y áreas, ponles nombre y define el rango de cada una. Cada zona tiene su hoja en el PDF mensual.</span>
          <IconButton aria-label="Cerrar" onClick={() => setVerZonas(false)} sx={{ position: 'absolute', right: 10, top: 10 }}>
            <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>×</span>
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ pt: '14px !important' }}>
          <ZonasPanel opera24h={opera24h} esAdmin={usuario.rol === 'administrador'} zonas={zonas} onCambio={() => setZonasVersion((v) => v + 1)} onMsg={apilar} />
        </DialogContent>
      </Dialog>

    </div>
  )
}

interface Borrador { id?: string; nombre: string; tipo: 'ambiente' | 'nevera'; tMin: string; tMax: string; hMin: string; hMax: string }
const vacio = (tipo: 'ambiente' | 'nevera'): Borrador =>
  tipo === 'nevera'
    ? { nombre: '', tipo, tMin: '2', tMax: '8', hMin: '', hMax: '' }
    : { nombre: '', tipo, tMin: '15', tMax: '25', hMin: '50', hMax: '70' }

/** Alta, nombre y rango de cada nevera o área de almacenamiento. */
function ZonasPanel({ zonas, opera24h, esAdmin, onCambio, onMsg }: { zonas: ZonaAmbiental[]; opera24h: boolean; esAdmin: boolean; onCambio: () => void; onMsg: (m: string) => void }) {
  const [b, setB] = useState<Borrador | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const guardar = async () => {
    if (!b) return
    setError(null)
    const tMin = num(b.tMin), tMax = num(b.tMax), hMin = num(b.hMin), hMax = num(b.hMax)
    if (!b.nombre.trim()) return setError('Escribe el nombre de la zona.')
    if (tMin === null || tMax === null || Number.isNaN(tMin) || Number.isNaN(tMax) || tMin >= tMax) return setError('La temperatura mínima debe ser menor que la máxima.')
    if (b.tipo === 'ambiente' && (hMin === null || hMax === null || Number.isNaN(hMin) || Number.isNaN(hMax) || hMin >= hMax)) return setError('La humedad mínima debe ser menor que la máxima.')
    setGuardando(true)
    try {
      const datos = { nombre: b.nombre.trim(), tempMin: tMin, tempMax: tMax, ...(b.tipo === 'ambiente' ? { humedadMin: hMin, humedadMax: hMax } : {}) }
      if (b.id) await api.actualizarZona(b.id, datos)
      else await api.crearZona({ ...datos, tipo: b.tipo })
      onMsg(b.id ? 'Zona actualizada.' : 'Zona creada.')
      setB(null)
      onCambio()
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setGuardando(false)
    }
  }

  const alternar = async (z: ZonaAmbiental) => {
    setError(null)
    try {
      await api.actualizarZona(z.id, { activa: !z.activa })
      onMsg(z.activa ? `«${z.nombre}» desactivada. Sus lecturas anteriores se conservan.` : `«${z.nombre}» activada.`)
      onCambio()
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  const [porEliminar, setPorEliminar] = useState<ZonaAmbiental | null>(null)
  const eliminar = async (z: ZonaAmbiental) => {
    setError(null)
    try {
      await api.eliminarZona(z.id)
      setPorEliminar(null)
      onMsg(`«${z.nombre}» eliminada.`)
      onCambio()
    } catch (e) {
      setPorEliminar(null)
      setError((e as ApiError).message)
    }
  }

  const campo = (k: 'nombre' | 'tMin' | 'tMax' | 'hMin' | 'hMax') => ({
    value: b?.[k] ?? '',
    onChange: (e: { target: { value: string } }) => setB((x) => (x ? { ...x, [k]: k === 'nombre' ? e.target.value.slice(0, 60) : decimal(e.target.value).slice(0, 5) } : x)),
  })

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 640 }}>
        <label className="amb-24h">
          <input
            type="checkbox"
            checked={opera24h}
            disabled={!esAdmin}
            onChange={(e) => {
              setError(null)
              api.guardarConfiguracionRapido({ opera24h: e.target.checked })
                .then(() => onMsg(e.target.checked ? 'Ahora se toma la temperatura en la mañana, la tarde y la noche.' : 'Ahora se toma la temperatura en la mañana y la tarde.'))
                .catch((err: ApiError) => setError(err.message))
            }}
          />
          <span>
            La droguería funciona las 24 horas
            <small>
              {opera24h ? 'Se toma en 3 jornadas: mañana (5:00–11:59), tarde (12:00–19:59) y noche (20:00–4:59).' : 'Se toma en 2 jornadas: mañana y tarde.'}
              {!esAdmin && ' Solo el administrador puede cambiarlo.'}
            </small>
          </span>
        </label>
        {zonas.map((z) => (
          <div key={z.id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', opacity: z.activa ? 1 : 0.6 }}>
            <div style={{ flex: '1 1 220px', minWidth: 0 }}>
              <strong>{z.nombre}</strong>{!z.activa && <span className="mu"> · desactivada</span>}
              <div className="mu" style={{ fontSize: 12.5 }}>
                {z.tipo === 'nevera' ? 'Nevera' : 'Área'} · {uno(z.tempMin)} a {uno(z.tempMax)} °C
                {z.tipo === 'ambiente' && z.humedadMin !== null && ` · humedad ${uno(z.humedadMin)} a ${uno(z.humedadMax ?? 0)} %`}
              </div>
            </div>
            <button type="button" className="b s sm" onClick={() => { setError(null); setB({ id: z.id, nombre: z.nombre, tipo: z.tipo, tMin: String(z.tempMin), tMax: String(z.tempMax), hMin: z.humedadMin === null ? '' : String(z.humedadMin), hMax: z.humedadMax === null ? '' : String(z.humedadMax) }) }}>Editar</button>
            <button type="button" className="b g sm" onClick={() => void alternar(z)}>{z.activa ? 'Desactivar' : 'Activar'}</button>
            {porEliminar?.id === z.id
              ? (
                <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13, color: 'var(--ba, #B3261E)' }}>¿Eliminar «{z.nombre}»?</span>
                  <button type="button" className="b sm" style={{ background: '#B3261E', borderColor: '#B3261E', color: '#fff' }} onClick={() => void eliminar(z)}>Sí, eliminar</button>
                  <button type="button" className="b g sm" onClick={() => setPorEliminar(null)}>No</button>
                </span>
              )
              : <button type="button" className="b g sm" style={{ color: 'var(--ba, #B3261E)' }} onClick={() => { setError(null); setPorEliminar(z) }}>Eliminar</button>}
          </div>
        ))}

        {!b && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="b p sm" onClick={() => { setError(null); setB(vacio('nevera')) }}>+ Agregar nevera</button>
            <button type="button" className="b s sm" onClick={() => { setError(null); setB(vacio('ambiente')) }}>+ Agregar área</button>
          </div>
        )}

        {b && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 14, border: '1px solid var(--bd, #d9e2dc)', borderRadius: 12 }}>
            <strong>{b.id ? 'Editar zona' : b.tipo === 'nevera' ? 'Nueva nevera' : 'Nueva área'}</strong>
            <label className="fl">
              Nombre
              <input type="text" {...campo('nombre')} placeholder={b.tipo === 'nevera' ? 'Ej.: Nevera 2 – vacunas' : 'Ej.: Bodega, Vitrina, Mostrador'} />
            </label>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <label className="fl" style={{ flex: '1 1 120px' }}>Temperatura mínima (°C)<input type="text" inputMode="decimal" {...campo('tMin')} /></label>
              <label className="fl" style={{ flex: '1 1 120px' }}>Temperatura máxima (°C)<input type="text" inputMode="decimal" {...campo('tMax')} /></label>
            </div>
            {b.tipo === 'ambiente' && (
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <label className="fl" style={{ flex: '1 1 120px' }}>Humedad mínima (%)<input type="text" inputMode="decimal" {...campo('hMin')} /></label>
                <label className="fl" style={{ flex: '1 1 120px' }}>Humedad máxima (%)<input type="text" inputMode="decimal" {...campo('hMax')} /></label>
              </div>
            )}
            {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="b p" disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar zona'}</button>
              <button type="button" className="b s" onClick={() => setB(null)}>Cancelar</button>
            </div>
          </div>
        )}
        {!b && error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
      </div>
    </>
  )
}

/** Una lectura en una línea; al tocarla muestra el detalle. */
function FilaRegistro({ r }: { r: RegistroAmbiental }) {
  const [abierta, setAbierta] = useState(false)
  const d = new Date(r.fecha)
  const hora = d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false })
  const fecha = d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' })
  return (
    <div className={`amb-fila${abierta ? ' on' : ''}`}>
      <button type="button" className="amb-fh" aria-expanded={abierta} onClick={() => setAbierta((v) => !v)}>
        <span className="amb-fz">
          <b>{r.zona ?? (r.area === 'nevera' ? 'Nevera' : 'Ambiente')}</b>
          <small>{fecha} · {hora}{r.tardio ? ' · tardía' : ''}</small>
        </span>
        <span className="amb-fv">
          {uno(r.temperatura)} °C{r.humedad !== null && ` · ${uno(r.humedad)} %`}
        </span>
        <span className={`amb-dot ${r.fueraRango ? 'mal' : 'ok'}`} title={r.fueraRango ? 'Fuera de rango' : 'En rango'} />
      </button>
      {abierta && (
        <div className="amb-fd">
          <span><small>Estado</small>{r.fueraRango ? 'Fuera de rango' : 'En rango'}</span>
          <span><small>Responsable</small>{r.responsable ?? '—'}</span>
          {r.tardio && <span className="full"><small>Registro tardío</small>{r.motivoTardio} · registrado el {new Date(r.registradoEn).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}</span>}
          {r.accionCorrectiva && <span className="full"><small>Acción correctiva</small>{r.accionCorrectiva}</span>}
        </div>
      )}
    </div>
  )
}

const DIAS_SEMANA = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

/** Calendario del mes: los días con lecturas pendientes llevan un punto. Se elige un día para registrar esa lectura. */
function Calendario({ hoy, minimo, seleccionado, pendientes, onElegir }: {
  hoy: string
  minimo: string
  seleccionado: string | null
  pendientes: (dia: string) => number
  onElegir: (dia: string) => void
}) {
  const [mes, setMes] = useState((seleccionado ?? hoy).slice(0, 7))
  const [y, m] = mes.split('-').map(Number)
  const primero = new Date(y, m - 1, 1)
  const diasMes = new Date(y, m, 0).getDate()
  const hueco = (primero.getDay() + 6) % 7
  const iso = (d: number) => `${mes}-${String(d).padStart(2, '0')}`
  const mover = (n: number) => { const f = new Date(y, m - 1 + n, 1); setMes(`${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}`) }
  const hayAntes = mes > minimo.slice(0, 7)
  const hayDespues = mes < hoy.slice(0, 7)
  return (
    <div className="cal">
      <div className="cal-hd">
        <button type="button" aria-label="Mes anterior" disabled={!hayAntes} onClick={() => mover(-1)}>‹</button>
        <b>{primero.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })}</b>
        <button type="button" aria-label="Mes siguiente" disabled={!hayDespues} onClick={() => mover(1)}>›</button>
      </div>
      <div className="cal-g">
        {DIAS_SEMANA.map((d) => <span key={d} className="cal-s">{d}</span>)}
        {Array.from({ length: hueco }, (_, i) => <span key={`h${i}`} />)}
        {Array.from({ length: diasMes }, (_, i) => {
          const d = iso(i + 1)
          const fuera = d > hoy || d < minimo
          const n = fuera ? 0 : pendientes(d)
          return (
            <button key={d} type="button" disabled={fuera} aria-pressed={seleccionado === d} aria-label={`${i + 1}${n ? `, ${n} sin registrar` : ''}`}
              className={`cal-d${d === hoy ? ' hoy' : ''}${seleccionado === d ? ' sel' : ''}${n ? ' falta' : ''}`} onClick={() => onElegir(d)}>
              {i + 1}
            </button>
          )
        })}
      </div>
      <p className="cal-ley"><i /> Día con lecturas sin registrar</p>
    </div>
  )
}
