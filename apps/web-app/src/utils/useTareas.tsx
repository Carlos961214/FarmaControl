import { useEffect, useState, type ReactNode } from 'react'
import { useUsuario } from '../auth/AuthContext'
import * as api from '../api/store'
import { ApiError, type Producto, type Rol, type TipoNotificacion } from '../api/types'
import { DiasChip, Mono } from '../components/ui'
import { apilar } from '../components/pila'
import { diasEntre, diasRestantes, fecha, hoyISO, sumarDias, toISODate } from './formato'
import { useMovil } from './useMovil'
import { etiquetaJornada, horaInicio, jornadaDe, jornadasDe } from './jornadas'

export type Grupo = 'cuarentena' | 'vencido' | 'porvencer' | 'agotado' | 'poragotarse' | 'temperatura' | 'faltantes' | 'otros'

export interface Tarea {
  grupo: Grupo
  /** Dato corto junto al título (p. ej. los días para vencer). */
  extra?: ReactNode
  clave: string
  producto?: Producto
  titulo: ReactNode
  detalle: string
  atraso: number
  accion?: { texto: string; onClick?: () => void; ruta?: string }
  /** Aviso que antes salía en la campana (no tiene producto ni es una lectura). */
  aviso?: boolean
}

/** Avisos que ya aparecen como tarea para ese rol: no se repiten. */
const YA_ES_TAREA: Record<Rol, TipoNotificacion[]> = {
  auxiliar: ['sin_separar', 'cuarentena'],
  regente: ['sin_separar', 'cuarentena', 'devolucion_pendiente', 'vencido', 'faltante'],
  administrador: ['cuarentena', 'devolucion_pendiente', 'vencido', 'faltante'],
}

const GRUPO_DE_AVISO: Partial<Record<TipoNotificacion, Grupo>> = {
  sin_separar: 'cuarentena', cuarentena: 'cuarentena', devolucion_pendiente: 'cuarentena',
  vencido: 'vencido', faltante: 'faltantes', ambiente_fuera_rango: 'temperatura',
}

/** Lo que falta por hacer hoy, según el rol. */
export function useTareas(): Tarea[] {
  const usuario = useUsuario()
  const db = api.useDb()
  const movil = useMovil()
  const hoy = hoyISO()
  const lecturasPendientes = useLecturasPendientes(hoy, db.configuracion.opera24h)
  const cuarentena = db.lotes.filter((l) => l.estado === 'cuarentena' && l.cantidad > 0)

  const tareas: Tarea[] = []
  for (const l of cuarentena.filter((x) => !x.separadoEn)) {
    const p = api.producto(l.productoId)
    const atraso = Math.max(0, diasEntre(l.cuarentenaDesde ?? hoy, hoy) - db.configuracion.diasPlazoSeparacion)
    if (usuario.rol === 'auxiliar' || usuario.rol === 'regente') {
      tareas.push({
        grupo: 'cuarentena',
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
      grupo: 'temperatura',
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
        grupo: 'faltantes',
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
        grupo: l.estado === 'vencido' ? 'vencido' : 'cuarentena',
        clave: `dev-${l.id}`,
        producto: p,
        titulo: <>Devolver {p.nombreComercial} · <Mono>{l.codigo}</Mono></>,
        detalle: `${l.cantidad} cajas · ${l.estado === 'vencido' ? 'vencido en la farmacia' : `a más tardar ${fecha(api.devolverAMasTardar(l))}`}`,
        atraso: l.estado === 'vencido' ? -diasRestantes(l.fechaVencimiento) : 0,
        accion: { texto: 'Devolver', ruta: '/cuarentena?s=lotes' },
      })
    }
  }

  // En el celular no hay campana ni panel de vencimientos: todo lo pendiente se junta aquí
  if (movil) {
    const porVencer = db.lotes.filter((l) => api.conAviso(l) && l.cantidad > 0).sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))
    for (const l of porVencer) {
      const p = api.producto(l.productoId)
      tareas.push({
        grupo: 'porvencer',
        clave: `ven-${l.id}`,
        producto: p,
        titulo: <>{p.nombreComercial} · <Mono>{l.codigo}</Mono></>,
        detalle: `${l.cantidad} ${l.cantidad === 1 ? 'caja' : 'cajas'} · vence ${fecha(l.fechaVencimiento)}`,
        extra: <DiasChip lote={l} />,
        atraso: 0,
        accion: { texto: 'Ver', ruta: `/inventario?q=${encodeURIComponent(p.nombreComercial)}` },
      })
    }
    // Existencias en vivo: sale de aquí apenas entra mercancía
    for (const p of db.productos.filter((x) => x.activo)) {
      const { disponibles } = api.stock(p.id)
      if (disponibles > 0 && disponibles >= p.stockMinimo) continue
      tareas.push({
        grupo: disponibles === 0 ? 'agotado' : 'poragotarse',
        clave: `sto-${p.id}`,
        producto: p,
        titulo: p.nombreComercial,
        detalle: disponibles === 0 ? `Sin cajas para vender · mínimo ${p.stockMinimo}` : `${disponibles === 1 ? 'Queda 1 caja' : `Quedan ${disponibles} cajas`} · mínimo ${p.stockMinimo}`,
        atraso: 0,
        accion: { texto: 'Ver', ruta: `/inventario?q=${encodeURIComponent(p.nombreComercial)}` },
      })
    }
    for (const n of api.notificacionesDe(usuario.rol)) {
      // Vencimientos y existencias ya salen arriba, calculados con lo que hay ahora
      if (n.tipo === 'vence_pronto' || n.tipo === 'stock_bajo' || n.tipo === 'sin_stock') continue
      if (YA_ES_TAREA[usuario.rol].includes(n.tipo) || n.leidaPor.includes(usuario.id)) continue
      tareas.push({
        grupo: GRUPO_DE_AVISO[n.tipo] ?? 'otros',
        aviso: true,
        clave: `avi-${n.id}`,
        titulo: n.titulo,
        detalle: n.detalle,
        atraso: 0,
        accion: { texto: 'Entendido', onClick: () => { void api.marcarLeida(n.id, usuario.id) } },
      })
    }
  }

  return tareas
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
