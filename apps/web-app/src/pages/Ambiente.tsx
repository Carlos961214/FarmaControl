import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { FilasEsqueleto } from '../components/Esqueleto'
import Progreso from '../components/Progreso'
import { useSearchParams } from 'react-router-dom'
import * as api from '../api/store'
import type { ApiError, RegistroAmbiental, ZonaAmbiental } from '../api/types'
import { useUsuario } from '../auth/AuthContext'
import { Falta, Tag, Vacio } from '../components/ui'
import { Encabezado, Filtros, Tarjeta } from '../components/diseno'
import { useMovil } from '../utils/useMovil'
import { IcAlerta, IcDescargar, IcMas, IcTermometro } from '../components/iconos'
import { apilar } from '../components/pila'
import { etiquetaJornada, horaInicio, jornadaDe, jornadasDe, type Jornada } from '../utils/jornadas'
import { descargarPlanilla } from '../utils/planillaAmbiental'
import { compartir, guardar, sePuedeCompartir } from '../utils/archivo'
import { fechaHora, hoyISO, sumarDias, toISODate } from '../utils/formato'

// El visor pesa: solo se trae al tocar «Abrir»
const VisorPdf = lazy(() => import('../components/VisorPdf'))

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

/** Lectura en grande: botones, barra o teclado; dice si está dentro o fuera del rango. */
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
  return (
    <div className="d-medida">
      <div className="cab">
        <strong>{etiqueta}</strong>
        <span role="status" className={`d-p ${!hay ? 'mu' : fuera ? 'ba' : 'ok'}`}>{!hay ? 'Sin anotar' : fuera ? 'Fuera de rango' : 'En rango'}</span>
      </div>
      <div className="valor">
        <button type="button" aria-label={`Bajar ${etiqueta.toLowerCase()}`} onClick={() => poner((hay ? n : medio) - paso)}>−</button>
        <label>
          <input type="text" inputMode="decimal" aria-label={`${etiqueta} (${unidad})`} value={valor} placeholder={placeholder} size={Math.max(valor.length || placeholder.length, 1)} onChange={(e) => onCambio(e.target.value)} />
          <span>{unidad}</span>
        </label>
        <button type="button" aria-label={`Subir ${etiqueta.toLowerCase()}`} onClick={() => poner((hay ? n : medio) + paso)}>+</button>
      </div>
      <input className="barra" type="range" aria-label={`${etiqueta}: desliza para elegir`} min={lo} max={hi} step={paso} value={actual}
        onChange={(e) => poner(Number(e.target.value))} onPointerUp={() => { if (!hay) poner(medio) }} />
      <span className="rango">Rango {uno(min)} a {uno(max)} {unidad}</span>
    </div>
  )
}

type Vista = 'hoy' | 'registros' | 'planilla' | 'zonas'
const IconoZona = ({ tipo }: { tipo: ZonaAmbiental['tipo'] }) => <span className={`d-zic ${tipo}`} aria-hidden="true"><IcTermometro size={22} /></span>
const rangoDe = (z: ZonaAmbiental) =>
  `${z.tipo === 'nevera' ? 'Nevera' : 'Área'}, ${uno(z.tempMin)} a ${uno(z.tempMax)} °C${z.tipo === 'ambiente' && z.humedadMin !== null ? `, ${uno(z.humedadMin)} a ${uno(z.humedadMax ?? 0)} %` : ''}`

export default function Ambiente() {
  const db = api.useDb()
  const c = db.configuracion
  const usuario = useUsuario()
  const puedeZonas = usuario.rol !== 'auxiliar'
  const [zonas, setZonas] = useState<ZonaAmbiental[]>([])
  const [zonaId, setZonaId] = useState<string | null>(null)
  const movil = useMovil()
  const [params, setParams] = useSearchParams()
  const abierto = params.get('lectura') === '1'
  const [vista, setVista] = useState<Vista>('hoy')
  const [hecha, setHecha] = useState<{ zona: string; resumen: string } | null>(null)
  const [dia, setDia] = useState(hoyISO())
  const [jor, setJor] = useState<Jornada | null>(null)
  const [otrasRecientes, setOtrasRecientes] = useState<RegistroAmbiental[]>([])
  const [tardia, setTardia] = useState<{ fecha: string; jornada: Jornada } | null>(null)
  const [otra, setOtra] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [filtroZona, setFiltroZona] = useState('')
  const [verMas, setVerMas] = useState(50)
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

  const registrar = async () => {
    if (!valido || t === null || !zona) return
    setError(null)
    setGuardando(true)
    try {
      const r = await api.registrarAmbiental({ ...(tardia ? { fecha: tardia.fecha, jornada: tardia.jornada, motivoTardio: motivo.trim() } : {}), zonaId: zona.id, temperatura: t, humedad: esNevera ? null : h, accionCorrectiva: accion.trim() || undefined })
      apilar(r.fueraRango ? 'Lectura registrada fuera de rango. Se avisó al regente.' : 'Lectura registrada.')
      setHecha({ zona: zona.nombre, resumen: `${uno(t)} °C${esNevera || h === null ? '' : `, ${uno(h)} %`}${r.fueraRango ? ', fuera de rango' : ''}` })
      setTemp(''); setHum(''); setAccion(''); setMotivo(''); setTardia(null); setOtra(false)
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
  const totalAtrasadas = activas.reduce((n, z) => n + faltantesDe(z).length, 0)
  const etiquetaDia = (f: string) => (f === hoy ? 'Hoy' : f === sumarDias(hoy, -1) ? 'Ayer' : new Date(`${f}T12:00:00`).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' }))
  const jornadaActual = () => jornadaDe(new Date().toISOString(), opera24h)
  const esFutura = (d: string, j: Jornada) => d === hoy && (jornadas.indexOf(j) > jornadas.indexOf(jornadaActual()) || (opera24h && new Date().getHours() < horaInicio[j]))
  const registradaEn = (z: string, d: string, j: Jornada) => recientes.some((r) => r.zonaId === z && toISODate(new Date(r.fecha)) === d && jornadaDe(r.fecha, opera24h) === j)

  /** Deja elegidos zona, día y jornada; si no se piden, propone la primera libre. */
  const elegir = (id: string, d: string, pedida?: Jornada | null) => {
    const libres = jornadas.filter((j) => !registradaEn(id, d, j) && !esFutura(d, j))
    const j = pedida && libres.includes(pedida) ? pedida : libres.includes(jornadaActual()) && d === hoy ? jornadaActual() : libres[0] ?? null
    setZonaId(id); setDia(d); setJor(j)
    if (j) aplicarMomento(d, j); else setTardia(null)
  }
  const iniciarLectura = (id?: string, d: string = hoy, j?: Jornada) => {
    const z = id ?? activas.find((x) => jornadas.some((jj) => !registradaEn(x.id, hoy, jj) && !esFutura(hoy, jj)))?.id ?? activas[0]?.id
    setTemp(''); setHum(''); setAccion(''); setMotivo(''); setError(null); setHecha(null); setOtra(d !== hoy && d !== sumarDias(hoy, -1))
    if (z) elegir(z, d, j)
    setParams({ lectura: '1' })
  }
  const cerrarLectura = () => { setHecha(null); setParams({}, { replace: true }) }
  // Si la página se abre directo (recarga), propone la jornada cuando llegan las zonas y lecturas
  useEffect(() => {
    if (abierto && zona && !jor && !cargando) elegir(zona.id, dia)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir o cambiar de zona
  }, [abierto, zona?.id, cargando])
  const ponerseAlDia = () => {
    const z = [...activas].sort((x, y) => faltantesDe(y).length - faltantesDe(x).length)[0]
    const f = z && faltantesDe(z)[0]
    if (z && f) iniciarLectura(z.id, f.fecha, f.j)
  }

  const visibles = registros.filter((r) => !filtroZona || r.zonaId === filtroZona)
  const fmtMes = (() => {
    const [y, m] = mesPdf.split('-').map(Number)
    return y && m ? new Date(y, m - 1, 1).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }) : ''
  })()
  const moverMes = (n: number) => {
    const [y, m] = mesPdf.split('-').map(Number)
    const f = new Date(y, m - 1 + n, 1)
    setMesPdf(`${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}`)
  }

  // ---- Registrar lectura: una sola página ----
  if (abierto) {
    if (hecha) {
      return (
        <section role="status" className="d-listo">
          <span className="d-check" aria-hidden="true">✓</span>
          <h2>Lectura registrada</h2>
          <p>{hecha.zona}: {hecha.resumen}.</p>
          <div>
            <button type="button" className="d-bt p g" onClick={() => iniciarLectura()}>Registrar otra zona</button>
            <button type="button" className="d-bt g" onClick={() => { setVista('hoy'); cerrarLectura() }}>Ver el estado de hoy</button>
          </div>
        </section>
      )
    }
    const otroDia = otra || (dia !== hoy && dia !== sumarDias(hoy, -1))
    const guardarBoton = (
      <button type="button" className="d-bt p g ancho" disabled={!valido || !jor || guardando} onClick={() => void registrar()}>
        {guardando ? 'Guardando…' : tardia ? 'Guardar lectura tardía' : 'Guardar lectura'}
      </button>
    )
    return (
      <>
        {!movil && <Encabezado titulo="Registrar lectura"><button type="button" className="d-bt" onClick={cerrarLectura}>Volver</button></Encabezado>}
        <div className="d-mitades">
          <Tarjeta titulo="¿Qué zona y cuándo?">
            <div className="d-zonas">
              {activas.map((z) => (
                <button key={z.id} type="button" aria-pressed={zona?.id === z.id} onClick={() => { setTemp(''); setHum(''); setAccion(''); elegir(z.id, dia, jor) }}>
                  <IconoZona tipo={z.tipo} />
                  <span><strong>{z.nombre}</strong><small>{rangoDe(z)}</small></span>
                </button>
              ))}
            </div>
            <div className="d-cuando">
              <div>
                <strong>Día</strong>
                <Filtros
                  etiqueta="Día"
                  opciones={[['hoy', 'Hoy'], ['ayer', 'Ayer'], ['otro', otroDia ? etiquetaDia(dia) : 'Otro día']]}
                  valor={otroDia ? 'otro' : dia === hoy ? 'hoy' : 'ayer'}
                  elegir={(v) => { setOtra(v === 'otro'); if (v !== 'otro' && zona) elegir(zona.id, v === 'hoy' ? hoy : sumarDias(hoy, -1)) }}
                />
              </div>
              <div>
                <strong>Horario</strong>
                <div role="group" aria-label="Horario" className="d-filtros">
                  {jornadas.map((j) => {
                    const ya = !!zona && registradaEn(zona.id, dia, j)
                    return (
                      <button key={j} type="button" aria-pressed={jor === j} disabled={ya || esFutura(dia, j)} onClick={() => { setJor(j); aplicarMomento(dia, j) }}>
                        {etiquetaJornada[j]}{ya ? ' ✓' : ''}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
            {otroDia && zona && (
              <Calendario hoy={hoy} minimo={sumarDias(hoy, -90)} seleccionado={dia} pendientes={(d) => faltantes.filter((f) => f.fecha === d).length} onElegir={(d) => { elegir(zona.id, d) }} />
            )}
            {!jor && <div role="status" className="msg in"><span>Ya se tomaron las lecturas disponibles de este día. Elige otro día u otra zona.</span></div>}
            {tardia && jor && (
              <>
                <div role="status" className="msg wa"><span>Se guarda en su día, marcada como tardía. Anota solo el valor que realmente se midió.</span></div>
                <label className="d-campo">¿Por qué se registra tarde?<input type="text" maxLength={300} placeholder="Ej.: no había personal" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
              </>
            )}
          </Tarjeta>
          {zona && (
            <Tarjeta titulo="¿Qué marca el termómetro?">
              <LecturaGrande etiqueta="Temperatura" unidad="°C" valor={temp} onCambio={(v) => setTemp(decimal(v).slice(0, 5))} min={tMin} max={tMax} fuera={tFuera} placeholder={esNevera ? '5' : '24'} />
              {!esNevera && <LecturaGrande etiqueta="Humedad" unidad="%" valor={hum} onCambio={(v) => setHum(decimal(v).slice(0, 5))} min={hMin} max={hMax} fuera={hFuera} placeholder="55" />}
              {fuera && (
                <>
                  <div role="status" className="msg ba"><IcAlerta size={18} /><span><b>Lectura fuera de rango.</b> Se avisa al regente y al administrador.</span></div>
                  <label className="d-campo">Acción correctiva<input type="text" maxLength={500} placeholder="Ej.: se ajustó el termostato" value={accion} onChange={(e) => setAccion(e.target.value)} /></label>
                </>
              )}
              {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
              {!movil && guardarBoton}
              {!valido && <Falta items={faltanLectura} />}
            </Tarjeta>
          )}
        </div>
        {movil && <div className="d-pie">{guardarBoton}</div>}
      </>
    )
  }

  const vistas: [Vista, string][] = [['hoy', 'Hoy'], ['registros', 'Registros'], ['planilla', 'Planilla'], ...(puedeZonas ? [['zonas', 'Zonas'] as [Vista, string]] : [])]
  const botonRegistrar = <button type="button" className={movil ? 'd-bt p g ancho' : 'd-bt p'} disabled={!activas.length} onClick={() => iniciarLectura()}><IcMas size={20} />Registrar lectura</button>
  const nombreZona = (r: RegistroAmbiental) => r.zona ?? (r.area === 'nevera' ? 'Nevera' : 'Ambiente')
  const lectura = (r: RegistroAmbiental) => `${uno(r.temperatura)} °C${r.humedad === null ? '' : `, ${uno(r.humedad)} %`}`
  const estado = (r: RegistroAmbiental) => <span className={`d-p ${r.fueraRango ? 'ba' : 'ok'}`}>{r.fueraRango ? 'Fuera de rango' : 'En rango'}</span>

  return (
    <div className="planilla d-pila">
      <div className="no-print d-pila">
        {movil ? <h1 className="t-barra solo-pc">Temperatura y humedad</h1> : <Encabezado titulo="Temperatura y humedad">{botonRegistrar}</Encabezado>}
        <div className="d-vistas"><Filtros etiqueta="Vista" opciones={vistas} valor={vista} elegir={setVista} /></div>
        {errorLista && <div role="alert" className="msg ba">{errorLista}</div>}
        {error && <div role="alert" className="msg ba">{error}</div>}

        {vista === 'hoy' && (
          <Tarjeta titulo="Estado de hoy por zona">
            <div className="d-hoy">
              {activas.map((z) => (
                <div key={z.id}>
                  <span className="z">
                    <IconoZona tipo={z.tipo} />
                    <span><strong>{z.nombre}</strong><small>{rangoDe(z)}</small>{faltantesDe(z).length > 0 && <small className="atr">{faltantesDe(z).length} {faltantesDe(z).length === 1 ? 'lectura atrasada' : 'lecturas atrasadas'}</small>}</span>
                  </span>
                  <span className="c">
                    {jornadas.map((j) => {
                      const r = deHoy.find((x) => x.zonaId === z.id && jornadaDe(x.fecha, opera24h) === j)
                      if (r) return <span key={j} className={`v ${r.fueraRango ? 'mal' : 'ok'}`}><span>{etiquetaJornada[j]}{r.fueraRango ? ', fuera de rango' : ''}</span><strong>{lectura(r)}</strong></span>
                      if (esFutura(hoy, j)) return <span key={j} className="v luego"><span>{etiquetaJornada[j]}</span><strong>Más tarde</strong></span>
                      return <button key={j} type="button" className="v pend" aria-label={`Registrar ${z.nombre}, ${etiquetaJornada[j]}`} onClick={() => iniciarLectura(z.id, hoy, j)}><IcMas size={18} />{etiquetaJornada[j]}</button>
                    })}
                  </span>
                </div>
              ))}
              {activas.length === 0 && <p className="d-gris">Todavía no hay zonas. Agrégalas en la pestaña Zonas.</p>}
            </div>
            {totalAtrasadas > 0 && <button type="button" className="d-bt ancho" onClick={ponerseAlDia}>Ponerse al día ({totalAtrasadas} {totalAtrasadas === 1 ? 'lectura atrasada' : 'lecturas atrasadas'})</button>}
          </Tarjeta>
        )}

        {vista === 'registros' && (
          <Tarjeta>
            <div className="d-registros">
              <label className="d-campo">Zona
                <select value={filtroZona} onChange={(e) => setFiltroZona(e.target.value)}>
                  <option value="">Todas las zonas</option>
                  {zonas.map((z) => <option key={z.id} value={z.id}>{z.nombre}{z.activa ? '' : ' (desactivada)'}</option>)}
                </select>
              </label>
              <label className="d-campo">Desde<input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
              <label className="d-campo">Hasta<input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
              {!movil && <button type="button" className="d-bt" onClick={() => window.print()}>Imprimir</button>}
            </div>
            {desde > hasta && <Vacio>La fecha inicial debe ser anterior a la final.</Vacio>}
            {!errorLista && !cargando && desde <= hasta && visibles.length === 0 && <Vacio>No hay lecturas en estas fechas.</Vacio>}
            {cargando && visibles.length === 0 && <FilasEsqueleto filas={3} etiqueta="Cargando lecturas" />}
            {visibles.length > 0 && (movil ? (
              <ul className="d-lecturas">
                {visibles.slice(0, verMas).map((r) => (
                  <li key={r.id}>
                    <span>
                      <strong>{nombreZona(r)}</strong>
                      <small>{fechaHora(r.fecha)}, {r.responsable ?? '—'}{r.tardio ? ', tardía' : ''}</small>
                      {r.accionCorrectiva && <small>{r.accionCorrectiva}</small>}
                      {r.tardio && r.motivoTardio && <small>{r.motivoTardio}</small>}
                    </span>
                    <span className="f"><strong>{lectura(r)}</strong>{estado(r)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="d-scroll">
                <table className="d-tabla">
                  <thead><tr><th>Fecha y hora</th><th>Zona</th><th className="r">Temperatura</th><th className="r">Humedad</th><th>Estado</th><th>Acción correctiva</th><th>Responsable</th></tr></thead>
                  <tbody>
                    {visibles.slice(0, verMas).map((r) => (
                      <tr key={r.id}>
                        <td><strong>{fechaHora(r.fecha)}</strong>{r.tardio && <span className="s">Tardía: {r.motivoTardio}</span>}</td>
                        <td>{nombreZona(r)}</td>
                        <td className="r">{uno(r.temperatura)} °C</td>
                        <td className="r">{r.humedad === null ? '—' : `${uno(r.humedad)} %`}</td>
                        <td>{estado(r)}</td>
                        <td>{r.accionCorrectiva ?? ''}</td>
                        <td>{r.responsable ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
            {visibles.length > verMas && <button type="button" className="d-bt ancho" onClick={() => setVerMas((n) => n + 50)}>Ver {Math.min(50, visibles.length - verMas)} más</button>}
            <span className="d-gris">Los registros no se modifican ni se borran.</span>
          </Tarjeta>
        )}

        {vista === 'planilla' && (
          <Tarjeta titulo="Planilla mensual" className="d-860">
            <div className="d-mes">
              <button type="button" className="d-bt" aria-label="Mes anterior" onClick={() => moverMes(-1)}>‹</button>
              <strong role="status">{fmtMes}</strong>
              <button type="button" className="d-bt" aria-label="Mes siguiente" disabled={mesPdf >= hoy.slice(0, 7)} onClick={() => moverMes(1)}>›</button>
            </div>
            <p className="d-gris">PDF en el formato oficial, llenado con las lecturas del mes. Una hoja por zona.</p>
            <button type="button" className="d-bt p g ancho" disabled={generando || !mesPdf} onClick={bajarPdf}><IcDescargar size={20} />{generando ? 'Generando…' : 'Descargar planilla'}</button>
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
          </Tarjeta>
        )}

        {vista === 'zonas' && puedeZonas && (
          <ZonasPanel opera24h={opera24h} esAdmin={usuario.rol === 'administrador'} zonas={zonas} onCambio={() => setZonasVersion((v) => v + 1)} onMsg={apilar} />
        )}
        {movil && vista !== 'zonas' && <div className="d-pie">{botonRegistrar}</div>}
      </div>

      {/* Solo al imprimir: la tabla completa (en el celular no se dibuja) */}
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
                  <td data-label="Zona">{nombreZona(r)}</td>
                  <td className="r" data-label="Temperatura">{uno(r.temperatura)} °C</td>
                  <td className="r" data-label="Humedad">{r.humedad === null ? '—' : `${uno(r.humedad)} %`}</td>
                  <td data-label="Estado"><Tag tono={r.fueraRango ? 'ba' : 'ok'}>{r.fueraRango ? 'Fuera de rango' : 'En rango'}</Tag></td>
                  <td className="full" data-label="Acción correctiva">{r.accionCorrectiva ?? ''}</td>
                  <td data-label="Responsable">{r.responsable ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>}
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

  if (b) {
    return (
      <Tarjeta titulo={b.id ? 'Editar zona' : b.tipo === 'nevera' ? 'Nueva nevera' : 'Nueva área'} className="d-640">
        {!b.id && <Filtros etiqueta="Tipo de zona" opciones={[['nevera', 'Nevera'], ['ambiente', 'Área']]} valor={b.tipo} elegir={(tipo) => setB({ ...vacio(tipo as Borrador['tipo']), nombre: b.nombre })} />}
        <label className="d-campo">Nombre<input type="text" {...campo('nombre')} placeholder={b.tipo === 'nevera' ? 'Ej.: Nevera 2, vacunas' : 'Ej.: Bodega, Vitrina'} /></label>
        <div className="d-dos">
          <label className="d-campo">Temperatura mínima (°C)<input type="text" inputMode="decimal" {...campo('tMin')} /></label>
          <label className="d-campo">Máxima (°C)<input type="text" inputMode="decimal" {...campo('tMax')} /></label>
        </div>
        {b.tipo === 'ambiente' && (
          <div className="d-dos">
            <label className="d-campo">Humedad mínima (%)<input type="text" inputMode="decimal" {...campo('hMin')} /></label>
            <label className="d-campo">Máxima (%)<input type="text" inputMode="decimal" {...campo('hMax')} /></label>
          </div>
        )}
        {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
        <button type="button" className="d-bt p g ancho" disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar zona'}</button>
        <button type="button" className="d-bt ancho" onClick={() => { setError(null); setB(null) }}>Cancelar</button>
      </Tarjeta>
    )
  }

  return (
    <>
      <Tarjeta titulo="Zonas de temperatura">
        <ul className="d-zlista">
          {zonas.map((z) => (
            <li key={z.id} style={z.activa ? undefined : { opacity: 0.6 }}>
              <IconoZona tipo={z.tipo} />
              <span className="tx">
                <strong>{z.nombre}</strong>
                <small>{rangoDe(z)}{z.activa ? '' : ', desactivada'}</small>
                <span className="acc">
                  <button type="button" className="d-enlace" onClick={() => { setError(null); setB({ id: z.id, nombre: z.nombre, tipo: z.tipo, tMin: String(z.tempMin), tMax: String(z.tempMax), hMin: z.humedadMin === null ? '' : String(z.humedadMin), hMax: z.humedadMax === null ? '' : String(z.humedadMax) }) }}>Editar</button>
                  {porEliminar?.id === z.id ? (
                    <>
                      <button type="button" className="d-enlace peligro" onClick={() => void eliminar(z)}>Sí, eliminar «{z.nombre}»</button>
                      <button type="button" className="d-enlace" onClick={() => setPorEliminar(null)}>No</button>
                    </>
                  ) : <button type="button" className="d-enlace peligro" onClick={() => { setError(null); setPorEliminar(z) }}>Eliminar</button>}
                </span>
              </span>
              <button type="button" role="switch" aria-checked={z.activa} aria-label={`Zona activa: ${z.nombre}`} className="d-sw" onClick={() => void alternar(z)}><span /></button>
            </li>
          ))}
        </ul>
        {error && <div role="alert" className="msg ba"><IcAlerta size={18} /><span>{error}</span></div>}
        <div className="d-fila">
          <button type="button" className="d-bt" onClick={() => { setError(null); setB(vacio('nevera')) }}><IcMas size={20} />Agregar nevera</button>
          <button type="button" className="d-bt" onClick={() => { setError(null); setB(vacio('ambiente')) }}><IcMas size={20} />Agregar área</button>
        </div>
      </Tarjeta>
      <Tarjeta>
        <div className="d-interruptor">
          <span>
            <strong>La droguería funciona las 24 horas</strong>
            <small>
              {opera24h ? 'Se toma en 3 jornadas: mañana (5:00–11:59), tarde (12:00–19:59) y noche (20:00–4:59).' : 'Se toma en 2 jornadas: mañana y tarde.'}
              {!esAdmin && ' Solo el administrador puede cambiarlo.'}
            </small>
          </span>
          <button
            type="button" role="switch" aria-checked={opera24h} aria-label="La droguería funciona las 24 horas" className="d-sw" disabled={!esAdmin}
            onClick={() => {
              setError(null)
              api.guardarConfiguracionRapido({ opera24h: !opera24h })
                .then(() => onMsg(!opera24h ? 'Ahora se toma la temperatura en la mañana, la tarde y la noche.' : 'Ahora se toma la temperatura en la mañana y la tarde.'))
                .catch((err: ApiError) => setError(err.message))
            }}
          ><span /></button>
        </div>
      </Tarjeta>
    </>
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
