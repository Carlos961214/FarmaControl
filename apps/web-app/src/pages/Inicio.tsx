import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type Producto } from '../api/types'
import { DiasChip, Mono, Tag, Vacio } from '../components/ui'
import { Foto } from '../components/Recepcion'
import { Arte } from '../components/Arte'
import { Objeto3D } from '../components/Objeto3D'
import { useMovil } from '../utils/useMovil'
import { seccionesDe } from '../layout/secciones'
import { diasEntre, diasRestantes, fecha, hoyISO, sumarDias, toISODate } from '../utils/formato'
import { apilar } from '../components/pila'
import { etiquetaJornada, horaInicio, jornadaDe, jornadasDe } from '../utils/jornadas'

export default function Inicio() {
  const usuario = useUsuario()
  const movil = useMovil()
  const db = api.useDb()
  const hoy = hoyISO()
  const lecturasPendientes = useLecturasPendientes(hoy, db.configuracion.opera24h)

  const porVencer = db.lotes.filter((l) => api.conAviso(l) && l.cantidad > 0).sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))
  const cuarentena = db.lotes.filter((l) => l.estado === 'cuarentena' && l.cantidad > 0)

  const tareas: { clave: string; producto?: Producto; titulo: ReactNode; detalle: string; atraso: number; accion?: { texto: string; onClick?: () => void; ruta?: string } }[] = []
  for (const l of cuarentena.filter((x) => !x.separadoEn)) {
    const p = api.producto(l.productoId)
    const atraso = Math.max(0, diasEntre(l.cuarentenaDesde ?? hoy, hoy) - db.configuracion.diasPlazoSeparacion)
    if (usuario.rol === 'auxiliar' || usuario.rol === 'regente') {
      tareas.push({
        clave: `sep-${l.id}`,
        producto: p,
        titulo: <>Separar {p.nombreComercial} · <Mono>{l.codigo}</Mono></>,
        detalle: `Llévalo al área de cuarentena · ${l.cantidad} cajas · vence ${fecha(l.fechaVencimiento)}`,
        atraso,
        accion: {
          texto: 'Confirmar',
          onClick: () => {
            void api.confirmarSeparacion(l.id)
              .catch((error: unknown) => apilar((error as ApiError).message, { tono: 'mal' }))
          },
        },
      })
    }
  }
  if (lecturasPendientes.length) {
    tareas.push({
      clave: 'ambiente',
      titulo: <>Registrar temperatura y humedad</>,
      detalle: lecturasPendientes.length <= 2 ? `Falta la lectura de ${lecturasPendientes.join(' y ')}.` : `Faltan ${lecturasPendientes.length} lecturas de hoy.`,
      atraso: 0,
      accion: { texto: 'Registrar', ruta: '/ambiente' },
    })
  }
  if (usuario.rol !== 'auxiliar') {
    for (const f of db.faltantes.filter((x) => x.estado === 'abierto')) {
      const l = api.lote(f.loteId)
      const p = api.producto(l.productoId)
      tareas.push({
        clave: `fal-${f.id}`,
        producto: p,
        titulo: <>Contar {p.nombreComercial} · <Mono>{l.codigo}</Mono></>,
        detalle: 'Faltante reportado en mostrador. Cuéntalo en Conteos.',
        atraso: 0,
        accion: { texto: 'Contar', ruta: '/conteos' },
      })
    }
    for (const l of db.lotes.filter((x) => (x.estado === 'cuarentena' || x.estado === 'vencido') && x.cantidad > 0)) {
      const p = api.producto(l.productoId)
      tareas.push({
        clave: `dev-${l.id}`,
        producto: p,
        titulo: <>Devolver {p.nombreComercial} · <Mono>{l.codigo}</Mono></>,
        detalle: `${l.cantidad} cajas · ${l.estado === 'vencido' ? 'vencido en la farmacia' : `a más tardar ${fecha(api.devolverAMasTardar(l))}`}`,
        atraso: l.estado === 'vencido' ? -diasRestantes(l.fechaVencimiento) : 0,
        accion: { texto: 'Devolver', ruta: '/cuarentena?s=lotes' },
      })
    }
  }

  const hora = new Date().getHours()
  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches'
  const aviso = db.configuracion.diasAvisoVencimiento
  const secciones = seccionesDe(usuario.rol)

  return (
    <div className="inicio">
      <h1>{saludo}, {usuario.nombre.split(' ')[0]}</h1>

      <nav className="franjas" aria-label="Secciones">
        {secciones.map((s) => (
          <Link key={s.id} to={s.a} className={`franja ${s.id}`} style={{ '--sec': s.color } as CSSProperties}>
            {movil ? <Objeto3D de={s.id} /> : <Arte de={s.id} />}
            <strong>{s.etiqueta}</strong>
            <span>{s.detalle}</span>
          </Link>
        ))}
      </nav>

      <div className="inicio-paneles">
        <section className="pn">
          <div className="ph"><h2>Pendiente de hoy</h2></div>
          {tareas.length === 0 ? <Vacio>Todo al día, no hay nada pendiente.</Vacio> : (
            <ul className="filas">
              {tareas.map((t) => (
                <li key={t.clave}>
                  {t.producto ? <Foto p={t.producto} /> : <span className="filas-ico"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M10 14.5V5a2 2 0 0 1 4 0v9.500a4 4 0 1 1-4 0z" /></svg></span>}
                  <div className="filas-tx">
                    <b>{t.titulo}</b>
                    <small>{t.detalle}</small>
                    {t.atraso > 0 && <Tag tono="wa">Atrasado {t.atraso} {t.atraso === 1 ? 'día' : 'días'}</Tag>}
                  </div>
                  {t.accion && (t.accion.ruta
                    ? <Link className="b s" to={t.accion.ruta}>{t.accion.texto}</Link>
                    : <button type="button" className="b s" onClick={t.accion.onClick}>{t.accion.texto}</button>)}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="pn">
          <div className="ph">
            <h2>Próximos a vencer</h2>
            <Link className="b g sm" to="/inventario?filtro=con_aviso">Ver todos</Link>
          </div>
          {porVencer.length === 0 ? <Vacio>Ningún lote vence en {aviso} días o menos.</Vacio> : (
            <ul className="filas">
              {porVencer.slice(0, 5).map((l) => {
                const p = api.producto(l.productoId)
                return (
                  <li key={l.id}>
                    <Link to={`/inventario?q=${encodeURIComponent(p.nombreComercial)}`}>
                      <Foto p={p} />
                      <div className="filas-tx">
                        <b>{p.nombreComercial}</b>
                        <small>Lote {l.codigo}, {l.cantidad} cajas · vence {fecha(l.fechaVencimiento)}</small>
                      </div>
                      <DiasChip lote={l} />
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

/** Lecturas de temperatura y humedad que faltan hoy en la jornada actual (y la mañana, si ya es tarde). */
function useLecturasPendientes(hoy: string, opera24h: boolean): string[] {
  const [pendientes, setPendientes] = useState<string[]>([])
  useEffect(() => {
    let vigente = true
    const revisar = () => {
      // Un día de margen: el día del servidor (Colombia) y el del dispositivo pueden diferir
      Promise.all([api.conTTL('zonas:activas', 60_000, () => api.zonasAmbientales()), api.conTTL(`amb:inicio:${hoy}`, 60_000, () => api.registrosAmbientales(sumarDias(hoy, -1), hoy))])
        .then(([zonas, { registros: todos }]) => {
          if (!vigente) return
          const registros = todos.filter((r) => toISODate(new Date(r.fecha)) === hoy)
          const hora = new Date().getHours()
          const jornadas = jornadasDe(opera24h).filter((j) => (opera24h ? hora >= horaInicio[j] : j === 'manana' || hora >= 12))
          const faltan: string[] = []
          for (const j of jornadas) {
            for (const z of zonas) {
              if (!registros.some((r) => r.zonaId === z.id && jornadaDe(r.fecha, opera24h) === j)) faltan.push(`${z.nombre} en la ${etiquetaJornada[j].toLowerCase()}`)
            }
          }
          setPendientes(faltan)
        })
        .catch(() => { if (vigente) setPendientes([]) })
    }
    revisar()
    const id = window.setInterval(revisar, 10 * 60 * 1000)
    return () => { vigente = false; window.clearInterval(id) }
  }, [hoy, opera24h])
  return pendientes
}
